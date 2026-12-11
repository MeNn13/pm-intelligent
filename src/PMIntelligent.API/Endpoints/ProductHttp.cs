using System.Security.Claims;
using FluentResults;
using PMIntelligent.API.Contracts;
using PMIntelligent.Application;
using PMIntelligent.Domain;

namespace PMIntelligent.API.Endpoints;

internal static class ProductHttp
{
    public static Guid EmployeeId(ClaimsPrincipal user) => Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);

    public static bool IsValidConnectionToken(string? token) =>
        token?.Trim() is { Length: > 0 and <= 512 } value
        && value.All(character => character is >= '!' and <= '~');

    public static ProductConnection MapProduct(ProductAggregate product, Guid employeeId) => new()
    {
        Id = product.Id.ToString(),
        Name = product.Name,
        RepositoryUrl = product.Connection?.RepositoryUrl,
        Role = MapRole(product.RoleFor(employeeId)!.Value)
    };

    public static Contracts.ProductRole MapRole(Domain.ProductRole role) => role switch
    {
        Domain.ProductRole.Admin => Contracts.ProductRole.Admin,
        Domain.ProductRole.Editor => Contracts.ProductRole.Editor,
        Domain.ProductRole.Reader => Contracts.ProductRole.Reader,
        _ => throw new ArgumentOutOfRangeException(nameof(role))
    };

    public static IResult Error(IError error, int invalidConnectionStatus = 502)
    {
        var failure = error is CatalogFailure catalogFailure
            ? catalogFailure
            : throw new InvalidOperationException("Unsupported catalog error.");
        return failure.Kind switch
        {
            CatalogFailureKind.NotFound => Results.NotFound(),
            CatalogFailureKind.Forbidden => Results.StatusCode(403),
            CatalogFailureKind.LastProductAdmin => Results.Conflict(new ProductAccessError
            {
                Code = ProductAccessErrorCode.LastProductAdmin
            }),
            CatalogFailureKind.ConnectionMissing => Error(ProductErrorCode.ConnectionMissing, 409),
            CatalogFailureKind.ConnectionUnavailable => Error(ProductErrorCode.ConnectionUnavailable, 502),
            CatalogFailureKind.InvalidTrackerToken => Error(ProductErrorCode.GithubInvalidToken, invalidConnectionStatus, failure.Provider),
            CatalogFailureKind.TrackerRepositoryUnavailable => Error(ProductErrorCode.GithubRepositoryUnavailable, invalidConnectionStatus, failure.Provider),
            CatalogFailureKind.TrackerRateLimited => Error(ProductErrorCode.GithubRateLimited, 502, failure.Provider),
            CatalogFailureKind.TrackerUnavailable => Error(ProductErrorCode.GithubUnavailable, 502, failure.Provider),
            _ => throw new InvalidOperationException("Unsupported catalog error.")
        };
    }

    private static IResult Error(ProductErrorCode code, int status, RepositoryProvider? provider = null) =>
        Results.Json(new ProductError
        {
            Code = code,
            Provider = provider == RepositoryProvider.GitLab ? ProductErrorProvider.Gitlab : null
        }, statusCode: status);
}
