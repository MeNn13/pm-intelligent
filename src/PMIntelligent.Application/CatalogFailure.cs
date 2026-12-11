using FluentResults;

namespace PMIntelligent.Application;

public enum CatalogFailureKind
{
    NotFound,
    Forbidden,
    LastProductAdmin,
    ConnectionMissing,
    ConnectionUnavailable,
    InvalidTrackerToken,
    TrackerRepositoryUnavailable,
    TrackerRateLimited,
    TrackerUnavailable
}

public sealed class CatalogFailure(CatalogFailureKind kind, bool isGitHub = false) : Error(kind.ToString())
{
    public CatalogFailureKind Kind { get; } = kind;
    public bool IsGitHub { get; } = isGitHub;
}
