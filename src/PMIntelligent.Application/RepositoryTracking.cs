using System.Net;
using System.Text.Json;
using FluentResults;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public interface IRepositoryIssues
{
    Task<RepositoryIssuePage> ListAsync(RepositoryValueObject repository, string token, string state, int page,
        CancellationToken cancellationToken);

    Task<RepositoryIssue?> GetAsync(RepositoryValueObject repository, string token, int number,
        CancellationToken cancellationToken);
    Task<RepositoryIssueOptions> GetEditOptionsAsync(RepositoryValueObject repository, string token,
        CancellationToken cancellationToken);

    Task<Func<Task<RepositoryIssue>>> PrepareEditAsync(RepositoryValueObject repository, string token, int number, IssueEdits changes,
        CancellationToken cancellationToken);
}

public interface IGitHubIssues : IRepositoryIssues;
public interface IGitLabIssues : IRepositoryIssues;

public interface IConnectionTokens
{
    string Protect(Guid productId, string token);
    string Unprotect(Guid productId, string protectedToken);
}

public sealed record RepositoryIssueSummary(int Number, string Title);
public sealed record RepositoryIssuePage(IReadOnlyList<RepositoryIssueSummary> Issues, bool HasNextPage);
public sealed record RepositoryIssue(int Number, string Title, string? Description, bool IsOpen, string Url,
    IReadOnlyList<string>? Labels = null, IReadOnlyList<string>? Assignees = null);
public sealed record RepositoryIssueOptions(IReadOnlyList<string> Labels, IReadOnlyList<string> Assignees);
public delegate Task<Result<RepositoryIssue>> PreparedIssueEdit();

public sealed class RepositoryRequestException(HttpStatusCode status, bool rateLimited) : Exception
{
    public HttpStatusCode Status { get; } = status;
    public bool RateLimited { get; } = rateLimited;
}

public sealed class RepositoryTracking(IGitHubIssues github, IGitLabIssues gitlab)
{
    public async Task<Result> VerifyIssueAccessAsync(RepositoryValueObject repository, string token,
        CancellationToken cancellationToken) =>
        (await ListAsync(repository, token, "open", 1, cancellationToken)).ToResult();

    public Task<Result<RepositoryIssuePage>> ListAsync(RepositoryValueObject repository, string token, string state,
        int page, CancellationToken cancellationToken) =>
        RequestAsync(repository, () => TrackerFor(repository).ListAsync(repository, token, state, page, cancellationToken),
            IssueOperation.List, cancellationToken);

    public Task<Result<RepositoryIssue?>> GetAsync(RepositoryValueObject repository, string token, int number,
        CancellationToken cancellationToken) =>
        RequestAsync(repository, () => TrackerFor(repository).GetAsync(repository, token, number, cancellationToken),
            IssueOperation.Get, cancellationToken);

    public Task<Result<RepositoryIssueOptions>> GetEditOptionsAsync(RepositoryValueObject repository, string token,
        CancellationToken cancellationToken) =>
        RequestAsync(repository, () => TrackerFor(repository).GetEditOptionsAsync(repository, token, cancellationToken),
            IssueOperation.List, cancellationToken);

    public async Task<Result<PreparedIssueEdit>> PrepareEditAsync(RepositoryValueObject repository, string token,
        int number, IssueEdits changes, CancellationToken cancellationToken)
    {
        var prepared = await RequestAsync(repository,
            () => TrackerFor(repository).PrepareEditAsync(repository, token, number, changes, cancellationToken),
            IssueOperation.PrepareEdit, cancellationToken);
        return prepared.Map<PreparedIssueEdit>(write =>
            () => RequestAsync(repository, write, IssueOperation.Edit, cancellationToken));
    }

    private IRepositoryIssues TrackerFor(RepositoryValueObject repository) =>
        repository.Provider == RepositoryProvider.GitHub ? github : gitlab;

    private static async Task<Result<T>> RequestAsync<T>(RepositoryValueObject repository, Func<Task<T>> request,
        IssueOperation operation, CancellationToken cancellationToken)
    {
        try
        {
            return Result.Ok(await request());
        }
        catch (RepositoryRequestException error)
        {
            var failure = error.Status switch
            {
                _ when error.RateLimited => CatalogFailureKind.TrackerRateLimited,
                HttpStatusCode.NotFound or HttpStatusCode.Gone when operation == IssueOperation.Get => CatalogFailureKind.NotFound,
                HttpStatusCode.Unauthorized => CatalogFailureKind.InvalidTrackerToken,
                HttpStatusCode.UnprocessableEntity when operation is IssueOperation.PrepareEdit or IssueOperation.Edit
                    => CatalogFailureKind.TrackerIssueEditRejected,
                HttpStatusCode.BadRequest when operation == IssueOperation.Edit
                    => CatalogFailureKind.TrackerIssueEditRejected,
                HttpStatusCode.Forbidden when operation == IssueOperation.Edit && repository.Provider == RepositoryProvider.GitLab
                    => CatalogFailureKind.TrackerIssueEditRejected,
                HttpStatusCode.Forbidden or HttpStatusCode.NotFound or HttpStatusCode.Gone
                    => CatalogFailureKind.TrackerRepositoryUnavailable,
                _ => CatalogFailureKind.TrackerUnavailable
            };
            return Result.Fail<T>(new CatalogFailure(failure, repository.Provider));
        }
        catch (Exception error) when (error is JsonException or HttpRequestException
            || (error is OperationCanceledException && !cancellationToken.IsCancellationRequested))
        {
            return Result.Fail<T>(new CatalogFailure(CatalogFailureKind.TrackerUnavailable, repository.Provider));
        }
    }

    private enum IssueOperation
    {
        List,
        Get,
        PrepareEdit,
        Edit
    }
}
