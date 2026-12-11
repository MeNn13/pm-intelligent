using System.Security.Cryptography;
using Ardalis.Specification;
using FluentResults;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public sealed class ReadProductIssues(IReadRepositoryBase<ProductAggregate> products, IGitHubIssues github, IConnectionTokens tokens)
{
    public Task<Result<RepositoryIssuePage>> ListAsync(Guid productId, Guid employeeId, string state, int page,
        CancellationToken cancellationToken) =>
        WithConnectionAsync(productId, employeeId, (repository, token) =>
            GitHubTracking.RequestAsync(() => github.ListAsync(repository, token, state, page, cancellationToken),
                cancellationToken), cancellationToken);

    public Task<Result<RepositoryIssue>> GetAsync(Guid productId, Guid employeeId, int number,
        CancellationToken cancellationToken) =>
        WithConnectionAsync(productId, employeeId, async (repository, token) =>
        {
            var issue = await GitHubTracking.RequestAsync(() => github.GetAsync(repository, token, number, cancellationToken),
                cancellationToken, readingIssue: true);
            return issue.Bind(value => value is not null
                ? Result.Ok(value)
                : Result.Fail<RepositoryIssue>(new CatalogFailure(CatalogFailureKind.NotFound)));
        }, cancellationToken);

    private async Task<Result<T>> WithConnectionAsync<T>(Guid productId, Guid employeeId,
        Func<GitHubRepositoryValueObject, string, Task<Result<T>>> read, CancellationToken cancellationToken)
    {
        var product = await products.SingleOrDefaultAsync(new ProductForEmployee(productId, employeeId), cancellationToken);
        if (product is null)
        {
            return Result.Fail<T>(new CatalogFailure(CatalogFailureKind.NotFound));
        }
        if (product.Connection is not { } connection)
        {
            return Result.Fail<T>(new CatalogFailure(CatalogFailureKind.ConnectionMissing));
        }

        string token;
        try
        {
            token = tokens.Unprotect(productId, connection.ProtectedToken);
        }
        catch (CryptographicException)
        {
            return Result.Fail<T>(new CatalogFailure(CatalogFailureKind.ConnectionUnavailable));
        }
        return await read(connection.Repository, token);
    }
}
