using System.Net;
using System.Text.Json;
using FluentResults;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public interface IGitHubIssues
{
    Task<RepositoryIssuePage> ListAsync(GitHubRepositoryValueObject repository, string token, string state, int page,
        CancellationToken cancellationToken);

    Task<RepositoryIssue?> GetAsync(GitHubRepositoryValueObject repository, string token, int number,
        CancellationToken cancellationToken);
}

public interface IConnectionTokens
{
    string Protect(Guid productId, string token);
    string Unprotect(Guid productId, string protectedToken);
}

public sealed record RepositoryIssueSummary(int Number, string Title);
public sealed record RepositoryIssuePage(IReadOnlyList<RepositoryIssueSummary> Issues, bool HasNextPage);
public sealed record RepositoryIssue(int Number, string Title, string? Description, bool IsOpen, string Url);

public sealed class GitHubRequestException(HttpStatusCode status, bool rateLimited) : Exception
{
    public HttpStatusCode Status { get; } = status;
    public bool RateLimited { get; } = rateLimited;
}

public enum CatalogFailureKind
{
    NotFound,
    Forbidden,
    LastProductAdmin,
    ConnectionMissing,
    ConnectionUnavailable,
    InvalidGitHubToken,
    GitHubRepositoryUnavailable,
    GitHubRateLimited,
    GitHubUnavailable
}

public sealed class CatalogFailure(CatalogFailureKind kind) : Error(kind.ToString())
{
    public CatalogFailureKind Kind { get; } = kind;
}

internal static class GitHubTracking
{
    public static async Task<Result<T>> RequestAsync<T>(Func<Task<T>> request, CancellationToken cancellationToken,
        bool readingIssue = false)
    {
        try
        {
            return Result.Ok(await request());
        }
        catch (GitHubRequestException error)
        {
            var failure = error.Status switch
            {
                _ when error.RateLimited => CatalogFailureKind.GitHubRateLimited,
                HttpStatusCode.NotFound or HttpStatusCode.Gone when readingIssue => CatalogFailureKind.NotFound,
                HttpStatusCode.Unauthorized => CatalogFailureKind.InvalidGitHubToken,
                HttpStatusCode.Forbidden or HttpStatusCode.NotFound or HttpStatusCode.Gone
                    => CatalogFailureKind.GitHubRepositoryUnavailable,
                _ => CatalogFailureKind.GitHubUnavailable
            };
            return Result.Fail<T>(new CatalogFailure(failure));
        }
        catch (Exception error) when (error is JsonException or HttpRequestException
            || (error is OperationCanceledException && !cancellationToken.IsCancellationRequested))
        {
            return Result.Fail<T>(new CatalogFailure(CatalogFailureKind.GitHubUnavailable));
        }
    }
}
