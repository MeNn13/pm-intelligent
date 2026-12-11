using FluentResults;

namespace PMIntelligent.Application;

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
