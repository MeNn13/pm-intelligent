namespace PMIntelligent.Domain;

public interface IEmployeeRepository
{
    Task<Guid> ResolveIdentityAsync(string issuer, string subject, CancellationToken cancellationToken);
}

public interface IProductRepository
{
    Task<IReadOnlyList<ProductSummary>> ListForEmployeeAsync(Guid employeeId, CancellationToken cancellationToken);
    Task<Product?> FindForEmployeeAsync(Guid productId, Guid employeeId, CancellationToken cancellationToken);
    Task<Product> AddAsync(Product product, CancellationToken cancellationToken);
}
