using System.Security.Claims;
using FluentResults;
using PMIntelligent.API.Contracts;
using PMIntelligent.Application;
using PMIntelligent.Domain;

namespace PMIntelligent.API.Endpoints;

internal static class ProductHttp
{
    public static Guid EmployeeId(ClaimsPrincipal user) => Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);

    public static ProductConnection MapProduct(ProductAggregate product) => new()
    {
        Id = product.Id.ToString(),
        Name = product.Name,
        RepositoryUrl = product.Connection?.Repository.Url
    };

    public static IResult Error(IError error, int invalidConnectionStatus = 502)
    {
        var kind = error is CatalogFailure failure
            ? failure.Kind
            : throw new InvalidOperationException("Unsupported catalog error.");
        return kind switch
        {
            CatalogFailureKind.NotFound => Results.NotFound(),
            CatalogFailureKind.ConnectionMissing => Error(ProductErrorCode.ConnectionMissing, 409),
            CatalogFailureKind.ConnectionUnavailable => Error(ProductErrorCode.ConnectionUnavailable, 502),
            CatalogFailureKind.InvalidGitHubToken => Error(ProductErrorCode.GithubInvalidToken, invalidConnectionStatus),
            CatalogFailureKind.GitHubRepositoryUnavailable => Error(ProductErrorCode.GithubRepositoryUnavailable, invalidConnectionStatus),
            CatalogFailureKind.GitHubRateLimited => Error(ProductErrorCode.GithubRateLimited, 502),
            _ => Error(ProductErrorCode.GithubUnavailable, 502)
        };
    }

    private static IResult Error(ProductErrorCode code, int status) => Results.Json(new ProductError { Code = code }, statusCode: status);
}
