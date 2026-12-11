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
public sealed record RepositoryIssue(int Number, string Title, string? Description, bool IsOpen, string Url);

public sealed class RepositoryRequestException(HttpStatusCode status, bool rateLimited) : Exception
{
    public HttpStatusCode Status { get; } = status;
    public bool RateLimited { get; } = rateLimited;
}

public sealed class RepositoryTracking(IGitHubIssues github, IGitLabIssues gitlab)
{
    public Task<Result<RepositoryIssuePage>> ListAsync(RepositoryValueObject repository, string token, string state,
        int page, CancellationToken cancellationToken) =>
        RequestAsync(repository, tracker => tracker.ListAsync(repository, token, state, page, cancellationToken),
            cancellationToken);

    public Task<Result<RepositoryIssue?>> GetAsync(RepositoryValueObject repository, string token, int number,
        CancellationToken cancellationToken) =>
        RequestAsync(repository, tracker => tracker.GetAsync(repository, token, number, cancellationToken),
            cancellationToken, readingIssue: true);

    private async Task<Result<T>> RequestAsync<T>(RepositoryValueObject repository, Func<IRepositoryIssues, Task<T>> request,
        CancellationToken cancellationToken, bool readingIssue = false)
    {
        try
        {
            return Result.Ok(await request(repository.Provider == RepositoryProvider.GitHub ? github : gitlab));
        }
        catch (RepositoryRequestException error)
        {
            var failure = error.Status switch
            {
                _ when error.RateLimited => CatalogFailureKind.TrackerRateLimited,
                HttpStatusCode.NotFound or HttpStatusCode.Gone when readingIssue => CatalogFailureKind.NotFound,
                HttpStatusCode.Unauthorized => CatalogFailureKind.InvalidTrackerToken,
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
}
