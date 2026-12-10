using Ardalis.Specification;
using FluentResults;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public sealed class ConnectProduct(IRepositoryBase<ProductAggregate> products, IGitHubIssues github, IConnectionTokens tokens)
{
    public async Task<Result<ProductAggregate>> ExecuteAsync(Guid employeeId, string name, GitHubRepositoryValueObject repository, string token,
        CancellationToken cancellationToken)
    {
        var access = await GitHubTracking.RequestAsync(
            () => github.ListAsync(repository, token, "open", 1, cancellationToken), cancellationToken);
        if (access.IsFailed)
        {
            return access.ToResult<ProductAggregate>();
        }

        var productId = Guid.NewGuid();
        var connection = new GitHubConnectionValueObject(repository, tokens.Protect(productId, token));
        var product = ProductAggregate.Create(productId, name, employeeId, connection);
        return Result.Ok(await products.AddAsync(product, cancellationToken));
    }
}
