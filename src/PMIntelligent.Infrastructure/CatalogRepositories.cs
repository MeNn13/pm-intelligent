using Ardalis.Specification;
using Ardalis.Specification.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using PMIntelligent.Domain;

namespace PMIntelligent.Infrastructure;

internal sealed class EmployeeRepository(CatalogDbContext database) : RepositoryBase<Employee>(database), IEmployeeRepository
{
    public async Task<Guid> ResolveIdentityAsync(string issuer, string subject, CancellationToken cancellationToken)
    {
        var specification = new EmployeeByIdentity(issuer, subject);
        var employee = await SingleOrDefaultAsync(specification, cancellationToken);
        if (employee is not null)
        {
            return employee.Id;
        }

        employee = new Employee(issuer, subject);
        try
        {
            _ = await AddAsync(employee, cancellationToken);
            return employee.Id;
        }
        catch (DbUpdateException error) when (error.InnerException is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation,
            ConstraintName: CatalogDbContext.EmployeeIdentityConstraint
        })
        {
            database.Entry(employee).State = EntityState.Detached;
            return (await SingleOrDefaultAsync(specification, cancellationToken))!.Id;
        }
    }

    private sealed class EmployeeByIdentity : SingleResultSpecification<Employee>
    {
        public EmployeeByIdentity(string issuer, string subject)
        {
            _ = Query.Where(employee => employee.Issuer == issuer && employee.Subject == subject).AsNoTracking();
        }
    }
}

internal sealed class ProductRepository(CatalogDbContext database) : RepositoryBase<Product>(database), IProductRepository
{
    public async Task<IReadOnlyList<ProductSummary>> ListForEmployeeAsync(Guid employeeId, CancellationToken cancellationToken) =>
        await ListAsync(new ProductCatalogForEmployee(employeeId), cancellationToken);

    public Task<Product?> FindForEmployeeAsync(Guid productId, Guid employeeId, CancellationToken cancellationToken) =>
        SingleOrDefaultAsync(new ProductForEmployee(productId, employeeId), cancellationToken);

    private sealed class ProductCatalogForEmployee : Specification<Product, ProductSummary>
    {
        public ProductCatalogForEmployee(Guid employeeId)
        {
            _ = Query.Where(product => product.Memberships.Any(member => member.EmployeeId == employeeId))
                .OrderBy(product => product.Name).ThenBy(product => product.Id);
            Query.Select(product => new ProductSummary(product.Id, product.Name));
        }
    }

    private sealed class ProductForEmployee : SingleResultSpecification<Product>
    {
        public ProductForEmployee(Guid productId, Guid employeeId)
        {
            _ = Query.Where(product => product.Id == productId
                && product.Memberships.Any(member => member.EmployeeId == employeeId)).AsNoTracking();
        }
    }
}
