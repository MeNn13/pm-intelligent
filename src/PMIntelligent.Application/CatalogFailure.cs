using FluentResults;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public enum CatalogFailureKind
{
    NotFound,
    Forbidden,
    LastProductAdmin,
    ConnectionMissing,
    ConnectionUnavailable,
    InvalidIssueEdit,
    InvalidTrackerToken,
    TrackerRepositoryUnavailable,
    TrackerRateLimited,
    TrackerIssueEditRejected,
    TrackerIssueDescriptionQuickAction,
    TrackerUnavailable
}

public sealed class CatalogFailure(CatalogFailureKind kind, RepositoryProvider? provider = null) : Error(kind.ToString())
{
    public CatalogFailureKind Kind { get; } = kind;
    public RepositoryProvider? Provider { get; } = provider;
}
