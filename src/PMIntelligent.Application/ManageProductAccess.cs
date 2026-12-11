using Ardalis.Specification;
using FluentResults;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public sealed record ProductMembership(EmployeeEntity Employee, ProductRole Role);

public interface IProductAccessTransaction
{
    Task<T> ExecuteAsync<T>(Guid productId, Func<Task<T>> change, CancellationToken cancellationToken);
}

public sealed class ManageProductAccess(
    IRepositoryBase<ProductAggregate> products,
    IReadRepositoryBase<EmployeeEntity> employees,
    IProductAccessTransaction transaction)
{
    public Task<Result<List<ProductMembership>>> ListAsync(Guid productId, Guid actorId, CancellationToken cancellationToken) =>
        WithAdminAsync(productId, actorId, async product =>
        {
            var roles = product.Memberships.ToDictionary(member => member.EmployeeId, member => member.Role);
            var members = await employees.ListAsync(new EmployeesById(roles.Keys.ToArray()), cancellationToken);
            return Result.Ok(members.ConvertAll(employee => new ProductMembership(employee, roles[employee.Id])));
        }, cancellationToken);

    public Task<Result<List<EmployeeEntity>>> FindEmployeesAsync(Guid productId, Guid actorId, string query,
        CancellationToken cancellationToken) => WithAdminAsync(productId, actorId, async product =>
        {
            var memberIds = product.Memberships.Select(member => member.EmployeeId).ToArray();
            return Result.Ok(await employees.ListAsync(new EmployeesMatching(query, memberIds), cancellationToken));
        }, cancellationToken);

    public Task<Result> ChangeMembershipAsync(Guid productId, Guid actorId, Guid employeeId, ProductRole? role,
        CancellationToken cancellationToken) => transaction.ExecuteAsync(productId, async () =>
    {
        var result = await WithAdminAsync(productId, actorId, async product =>
        {
            if (role is not null && product.RoleFor(employeeId) is null
                && !await employees.AnyAsync(new EmployeesById([employeeId]), cancellationToken))
            {
                return Result.Fail<bool>(new CatalogFailure(CatalogFailureKind.NotFound));
            }
            if (!product.TryChangeMembership(employeeId, role))
            {
                return Result.Fail<bool>(new CatalogFailure(CatalogFailureKind.LastProductAdmin));
            }

            _ = await products.SaveChangesAsync(cancellationToken);
            return Result.Ok(true);
        }, cancellationToken, trackChanges: true);
        return result.ToResult();
    }, cancellationToken);

    private async Task<Result<T>> WithAdminAsync<T>(Guid productId, Guid actorId,
        Func<ProductAggregate, Task<Result<T>>> action, CancellationToken cancellationToken, bool trackChanges = false)
    {
        var product = await products.SingleOrDefaultAsync(new ProductForEmployee(productId, actorId, trackChanges), cancellationToken);
        return product switch
        {
            null => Result.Fail<T>(new CatalogFailure(CatalogFailureKind.NotFound)),
            _ when product.Allows(actorId, ProductRole.Admin) => await action(product),
            _ => Result.Fail<T>(new CatalogFailure(CatalogFailureKind.Forbidden))
        };
    }

    private sealed class EmployeesById : Specification<EmployeeEntity>
    {
        public EmployeesById(Guid[] ids)
        {
            _ = Query.Where(employee => ids.Contains(employee.Id))
                .OrderBy(employee => employee.Name).ThenBy(employee => employee.Username).ThenBy(employee => employee.Id)
                .AsNoTracking();
        }
    }

    private sealed class EmployeesMatching : Specification<EmployeeEntity>
    {
        public EmployeesMatching(string query, Guid[] memberIds)
        {
            string value = query.ToUpperInvariant();
            Guid? employeeId = Guid.TryParse(query, out var id) ? id : null;
            _ = Query.Where(employee => !memberIds.Contains(employee.Id) && (employee.Id == employeeId
                || (employee.Name != null && employee.Name.ToUpper().Contains(value))
                || (employee.Username != null && employee.Username.ToUpper().Contains(value))));
            _ = Query.OrderByDescending(employee => employee.Id == employeeId
                    || (employee.Username != null && employee.Username.ToUpper() == value))
                .ThenBy(employee => employee.Name).ThenBy(employee => employee.Username).ThenBy(employee => employee.Id)
                .Take(20).AsNoTracking();
        }
    }
}
