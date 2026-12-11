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

public interface IIssueEditTransaction
{
    Task<T> ExecuteAsync<T>(RepositoryValueObject repository, int number, Func<Task<T>> edit,
        CancellationToken cancellationToken);
}

public sealed class ProductIssues(IReadRepositoryBase<ProductAggregate> products, RepositoryTracking tracking,
    IConnectionTokens tokens, IIssueEditTransaction issueEdits)
{
    public Task<Result<RepositoryIssuePage>> ListAsync(Guid productId, Guid employeeId, string state, int page,
        CancellationToken cancellationToken) =>
        WithConnectionAsync(productId, employeeId, (repository, token) =>
            tracking.ListAsync(repository, token, state, page, cancellationToken), cancellationToken);

    public Task<Result<RepositoryIssue>> GetAsync(Guid productId, Guid employeeId, int number,
        CancellationToken cancellationToken) =>
        WithConnectionAsync(productId, employeeId, (repository, token) =>
            GetIssueAsync(repository, token, number, cancellationToken), cancellationToken);

    public async Task<Result<RepositoryIssue>> EditAsync(Guid productId, Guid employeeId, int number,
        IssueTextEdit? title, IssueTextEdit? description, CancellationToken cancellationToken)
    {
        var connection = await GetConnectionAsync(productId, employeeId, ProductRole.Editor, cancellationToken);
        if (connection.IsFailed)
        {
            return Result.Fail<RepositoryIssue>(connection.Errors);
        }

        var repository = connection.Value.Repository;
        if (repository.Provider != RepositoryProvider.GitHub)
        {
            return Result.Fail<RepositoryIssue>(new CatalogFailure(CatalogFailureKind.IssueEditingUnavailable));
        }

        // Check the caller and load the token again after waiting for another edit.
        return await issueEdits.ExecuteAsync(repository, number, () =>
            WithConnectionAsync(productId, employeeId, (currentRepository, token) =>
                EditGitHubAsync(currentRepository, token, number, title, description, cancellationToken),
                cancellationToken, ProductRole.Editor), cancellationToken);
    }

    private async Task<Result<RepositoryIssue>> EditGitHubAsync(RepositoryValueObject repository, string token, int number,
        IssueTextEdit? title, IssueTextEdit? description, CancellationToken cancellationToken)
    {
        var result = await GetIssueAsync(repository, token, number, cancellationToken);
        if (result.IsFailed)
        {
            return result;
        }

        var titleEdit = title is { HasChanged: true } ? title : null;
        var descriptionEdit = description is { HasChanged: true } ? description : null;
        if (titleEdit is null && descriptionEdit is null)
        {
            return result;
        }

        var current = result.Value;
        bool titleChanged = titleEdit is not null && titleEdit.Original != current.Title;
        bool descriptionChanged = descriptionEdit is not null && descriptionEdit.Original != (current.Description ?? "");
        return titleChanged || descriptionChanged
            ? Result.Fail<RepositoryIssue>(new IssueTextConflict(current, titleChanged, descriptionChanged))
            : await tracking.EditGitHubAsync(repository, token, number, titleEdit?.Value, descriptionEdit?.Value, cancellationToken);
    }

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
        var result = await GetConnectionAsync(productId, employeeId, minimumRole, cancellationToken);
        if (result.IsFailed)
        {
            return Result.Fail<T>(result.Errors);
        }

        var connection = result.Value;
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

    private async Task<Result<RepositoryConnectionValueObject>> GetConnectionAsync(Guid productId, Guid employeeId,
        ProductRole minimumRole, CancellationToken cancellationToken)
    {
        var product = await products.SingleOrDefaultAsync(new ProductForEmployee(productId, employeeId), cancellationToken);
        return product switch
        {
            null => Result.Fail<RepositoryConnectionValueObject>(new CatalogFailure(CatalogFailureKind.NotFound)),
            _ when !product.Allows(employeeId, minimumRole) =>
                Result.Fail<RepositoryConnectionValueObject>(new CatalogFailure(CatalogFailureKind.Forbidden)),
            { Connection: { } connection } => Result.Ok(connection),
            _ => Result.Fail<RepositoryConnectionValueObject>(new CatalogFailure(CatalogFailureKind.ConnectionMissing))
        };
    }
}
