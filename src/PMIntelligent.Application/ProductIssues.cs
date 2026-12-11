using System.Security.Cryptography;
using Ardalis.Specification;
using FluentResults;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public sealed record IssueTextEdit(string Original, string Value)
{
    public bool HasChanged => Original != Value;
}

public sealed class IssueTextConflict(RepositoryIssue current, bool titleChanged, bool descriptionChanged) : Error("Issue edit conflict")
{
    public RepositoryIssue Current { get; } = current;
    public bool TitleChanged { get; } = titleChanged;
    public bool DescriptionChanged { get; } = descriptionChanged;
}

public sealed class ProductIssues(IReadRepositoryBase<ProductAggregate> products, RepositoryTracking tracking,
    IConnectionTokens tokens, IProductTransaction transaction)
{
    public Task<Result<RepositoryIssuePage>> ListAsync(Guid productId, Guid employeeId, string state, int page,
        CancellationToken cancellationToken) =>
        WithConnectionAsync(productId, employeeId, (repository, token) =>
            tracking.ListAsync(repository, token, state, page, cancellationToken), cancellationToken);

    public Task<Result<RepositoryIssue>> GetAsync(Guid productId, Guid employeeId, int number,
        CancellationToken cancellationToken) =>
        WithConnectionAsync(productId, employeeId, (repository, token) =>
            GetIssueAsync(repository, token, number, cancellationToken), cancellationToken);

    public Task<Result<RepositoryIssue>> EditAsync(Guid productId, Guid employeeId, int number,
        IssueTextEdit? title, IssueTextEdit? description, CancellationToken cancellationToken) =>
        transaction.ExecuteAsync(productId, () => WithConnectionAsync(productId, employeeId, async (repository, token) =>
        {
            if (repository.Provider != RepositoryProvider.GitHub)
            {
                return Result.Fail<RepositoryIssue>(new CatalogFailure(CatalogFailureKind.IssueEditingUnavailable));
            }

            var result = await GetIssueAsync(repository, token, number, cancellationToken);
            if (result.IsFailed)
            {
                return result;
            }

            var current = result.Value;
            string? newTitle = title is { HasChanged: true } ? title.Value : null;
            string? newDescription = description is { HasChanged: true } ? description.Value : null;
            if (newTitle is null && newDescription is null)
            {
                return result;
            }

            bool titleChanged = newTitle is not null && title!.Original != current.Title;
            bool descriptionChanged = newDescription is not null && description!.Original != (current.Description ?? "");
            return titleChanged || descriptionChanged
                ? Result.Fail<RepositoryIssue>(new IssueTextConflict(current, titleChanged, descriptionChanged))
                : await tracking.EditGitHubAsync(repository, token, number, newTitle, newDescription, cancellationToken);
        }, cancellationToken, ProductRole.Editor), cancellationToken);

    private async Task<Result<RepositoryIssue>> GetIssueAsync(RepositoryValueObject repository, string token, int number,
        CancellationToken cancellationToken)
    {
        var issue = await tracking.GetAsync(repository, token, number, cancellationToken);
        return issue.Bind(value => value is not null
            ? Result.Ok(value)
            : Result.Fail<RepositoryIssue>(new CatalogFailure(CatalogFailureKind.NotFound)));
    }

    private async Task<Result<T>> WithConnectionAsync<T>(Guid productId, Guid employeeId,
        Func<RepositoryValueObject, string, Task<Result<T>>> action, CancellationToken cancellationToken,
        ProductRole minimumRole = ProductRole.Reader)
    {
        var product = await products.SingleOrDefaultAsync(new ProductForEmployee(productId, employeeId), cancellationToken);
        if (product is null)
        {
            return Result.Fail<T>(new CatalogFailure(CatalogFailureKind.NotFound));
        }
        if (!product.Allows(employeeId, minimumRole))
        {
            return Result.Fail<T>(new CatalogFailure(CatalogFailureKind.Forbidden));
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
        return await action(connection.Repository, token);
    }
}
