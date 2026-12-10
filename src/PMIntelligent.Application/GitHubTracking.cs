using System.Net;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public interface IGitHubIssues
{
    Task<RepositoryIssuePage> ListAsync(GitHubRepository repository, string token, string state, int page,
        CancellationToken cancellationToken);

    Task<RepositoryIssue?> GetAsync(GitHubRepository repository, string token, int number,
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
