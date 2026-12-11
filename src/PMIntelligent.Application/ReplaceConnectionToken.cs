using Ardalis.Specification;
using FluentResults;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public sealed class ReplaceConnectionToken(
    IRepositoryBase<ProductAggregate> products,
    IProductAccessTransaction transaction,
    RepositoryTracking tracking,
    IConnectionTokens tokens)
{
    public Task<Result> ExecuteAsync(Guid productId, Guid employeeId, string token, CancellationToken cancellationToken) =>
        transaction.ExecuteAsync(productId, async () =>
        {
            var product = await products.SingleOrDefaultAsync(
                new ProductForEmployee(productId, employeeId, trackChanges: true), cancellationToken);
            if (product is null)
            {
                return Result.Fail(new CatalogFailure(CatalogFailureKind.NotFound));
            }
            if (!product.Allows(employeeId, ProductRole.Admin))
            {
                return Result.Fail(new CatalogFailure(CatalogFailureKind.Forbidden));
            }
            if (product.Connection is not { } connection)
            {
                return Result.Fail(new CatalogFailure(CatalogFailureKind.ConnectionMissing));
            }

            var access = await tracking.ListAsync(connection.Repository, token, "open", 1, cancellationToken);
            if (access.IsFailed)
            {
                return access.ToResult();
            }

            product.ReplaceConnectionToken(tokens.Protect(productId, token));
            _ = await products.SaveChangesAsync(cancellationToken);
            return Result.Ok();
        }, cancellationToken);
}
