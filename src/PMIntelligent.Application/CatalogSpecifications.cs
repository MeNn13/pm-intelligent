using Ardalis.Specification;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public sealed class EmployeeByIdentity : SingleResultSpecification<EmployeeEntity>
{
    public EmployeeByIdentity(string issuer, string subject)
    {
        _ = Query.Where(employee => employee.Issuer == issuer && employee.Subject == subject);
    }
}

public sealed record ProductSummary(Guid Id, string Name);

public sealed class ProductCatalogForEmployee : Specification<ProductAggregate, ProductSummary>
{
    public ProductCatalogForEmployee(Guid employeeId)
    {
        _ = Query.Where(product => product.Memberships.Any(member => member.EmployeeId == employeeId))
            .OrderBy(product => product.Name).ThenBy(product => product.Id);
        Query.Select(product => new ProductSummary(product.Id, product.Name));
    }
}

public sealed class ProductForEmployee : SingleResultSpecification<ProductAggregate>
{
    public ProductForEmployee(Guid productId, Guid employeeId, bool trackChanges = false)
    {
        _ = Query.Where(product => product.Id == productId
            && product.Memberships.Any(member => member.EmployeeId == employeeId));
        if (!trackChanges)
        {
            _ = Query.AsNoTracking();
        }
    }
}
