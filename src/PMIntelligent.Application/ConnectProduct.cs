using Ardalis.Specification;
using FluentResults;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public sealed class ConnectProduct(IRepositoryBase<ProductAggregate> products, RepositoryTracking tracking, IConnectionTokens tokens)
{
    public async Task<Result<ProductAggregate>> ExecuteAsync(Guid employeeId, string name, RepositoryValueObject repository, string token,
        CancellationToken cancellationToken)
    {
        var access = await tracking.VerifyIssueAccessAsync(repository, token, cancellationToken);
        if (access.IsFailed)
        {
            return access.ToResult<ProductAggregate>();
        }

        var productId = Guid.NewGuid();
        var connection = new RepositoryConnectionValueObject(repository, tokens.Protect(productId, token));
        var product = ProductAggregate.Create(productId, name, employeeId, connection);
        return Result.Ok(await products.AddAsync(product, cancellationToken));
    }
}
