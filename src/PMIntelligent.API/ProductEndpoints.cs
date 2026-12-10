using System.Net;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using PMIntelligent.API.Contracts;
using PMIntelligent.Infrastructure;

namespace PMIntelligent.API;

internal static class ProductEndpoints
{
    private enum GitHubOperation
    {
        Connect,
        ListIssues,
        ReadIssue
    }

    public static void MapProductEndpoints(this WebApplication app)
    {
        _ = app.UseStatusCodePages(async context =>
        {
            var http = context.HttpContext;
            if (http.Request.Path.StartsWithSegments("/api/products")
                && http.Response.StatusCode is 400 or 415)
            {
                var code = http.Response.StatusCode == 400
                    ? ProductErrorCode.InvalidRequest
                    : ProductErrorCode.UnsupportedMediaType;
                http.Response.Headers.CacheControl = "private, no-store";
                await http.Response.WriteAsJsonAsync(new ProductError { Code = code }, http.RequestAborted);
            }
        });
        var products = app.MapGroup("/api/products").RequireAuthorization();
        _ = products.AddEndpointFilter(async (context, next) =>
        {
            context.HttpContext.Response.Headers.CacheControl = "private, no-store";
            return await next(context);
        });
        _ = products.MapGet("", ListProductsAsync);
        _ = products.MapPost("", CreateProductAsync);
        _ = products.MapGet("/{id:guid}", GetProductAsync);
        _ = products.MapGet("/{id:guid}/issues", ListIssuesAsync);
        _ = products.MapGet("/{id:guid}/issues/{number:int:min(1)}", GetIssueAsync);
    }

    private static async Task<IEnumerable<CatalogProduct>> ListProductsAsync(ClaimsPrincipal user,
        EmployeeCatalog catalog, CancellationToken cancellationToken)
    {
        var products = await catalog.ListProductsAsync(EmployeeId(user), cancellationToken);
        return products.Select(product => new CatalogProduct { Id = product.Id.ToString(), Name = product.Name });
    }

    private static async Task<IResult> CreateProductAsync(CreateProductRequest input, ClaimsPrincipal user,
        EmployeeCatalog catalog, GitHubIssues github, IDataProtectionProvider protection, CancellationToken cancellationToken)
    {
        string? name = input.Name?.Trim();
        string? token = input.Token?.Trim();
        var repository = GitHubRepository.Parse(input.RepositoryUrl);
        if (string.IsNullOrEmpty(name) || name.Length > 120 || name.Contains('\0'))
        {
            return Error(ProductErrorCode.InvalidProductName, 400);
        }
        if (repository is null)
        {
            return Error(ProductErrorCode.InvalidRepositoryUrl, 400);
        }
        if (string.IsNullOrEmpty(token) || token.Length > 512 || token.Any(character => character is < '!' or > '~'))
        {
            return Error(ProductErrorCode.InvalidToken, 400);
        }

        var id = Guid.NewGuid();
        return await CallGitHubAsync(async () =>
        {
            _ = await github.ListAsync(repository, token, "open", 1, cancellationToken);
            string protectedToken = TokenProtector(protection, id).Protect(token);
            await catalog.CreateProductAsync(EmployeeId(user), id, name,
                new GitHubConnection(repository.Owner, repository.Name, protectedToken), cancellationToken);
            return Results.Created($"/api/products/{id}",
                new ProductConnection { Id = id.ToString(), Name = name, RepositoryUrl = repository.Url });
        }, cancellationToken, GitHubOperation.Connect);
    }

    private static async Task<IResult> GetProductAsync(Guid id, ClaimsPrincipal user, EmployeeCatalog catalog,
        CancellationToken cancellationToken)
    {
        var product = await catalog.FindProductAsync(EmployeeId(user), id, cancellationToken);
        return product is null ? Results.NotFound() : Results.Ok(new ProductConnection
        {
            Id = id.ToString(),
            Name = product.Name,
            RepositoryUrl = product.Connection is { } connection ? Repository(connection).Url : null
        });
    }

    private static Task<IResult> ListIssuesAsync(Guid id, string? state, int? page, ClaimsPrincipal user,
        EmployeeCatalog catalog, GitHubIssues github, IDataProtectionProvider protection, CancellationToken cancellationToken)
    {
        string issueState = state ?? "open";
        int issuePage = page ?? 1;
        return issueState is not ("open" or "closed") || issuePage < 1
            ? Task.FromResult(Error(ProductErrorCode.InvalidIssuePage, 400))
            : WithConnectionAsync(id, user, catalog, protection,
                async (repository, token) =>
                    Results.Ok(await github.ListAsync(repository, token, issueState, issuePage, cancellationToken)),
                cancellationToken, GitHubOperation.ListIssues);
    }

    private static Task<IResult> GetIssueAsync(Guid id, int number, ClaimsPrincipal user, EmployeeCatalog catalog,
        GitHubIssues github, IDataProtectionProvider protection, CancellationToken cancellationToken) =>
        WithConnectionAsync(id, user, catalog, protection, async (repository, token) =>
        {
            var issue = await github.GetAsync(repository, token, number, cancellationToken);
            return issue is null ? Results.NotFound() : Results.Ok(issue);
        }, cancellationToken, GitHubOperation.ReadIssue);

    private static async Task<IResult> WithConnectionAsync(Guid id, ClaimsPrincipal user, EmployeeCatalog catalog,
        IDataProtectionProvider protection, Func<GitHubRepository, string, Task<IResult>> read,
        CancellationToken cancellationToken, GitHubOperation operation)
    {
        var product = await catalog.FindProductAsync(EmployeeId(user), id, cancellationToken);
        if (product is null)
        {
            return Results.NotFound();
        }
        if (product.Connection is not { } connection)
        {
            return Error(ProductErrorCode.ConnectionMissing, 409);
        }

        string token;
        try
        {
            token = TokenProtector(protection, id).Unprotect(connection.ProtectedToken);
        }
        catch (CryptographicException)
        {
            return Error(ProductErrorCode.ConnectionUnavailable, 502);
        }
        return await CallGitHubAsync(() => read(Repository(connection), token), cancellationToken, operation);
    }

    private static async Task<IResult> CallGitHubAsync(Func<Task<IResult>> request, CancellationToken cancellationToken,
        GitHubOperation operation)
    {
        try
        {
            return await request();
        }
        catch (GitHubRequestException error)
        {
            int credentialsErrorStatus = operation == GitHubOperation.Connect ? 422 : 502;
            return error.Status switch
            {
                _ when error.RateLimited => Error(ProductErrorCode.GithubRateLimited, 502),
                HttpStatusCode.NotFound or HttpStatusCode.Gone when operation == GitHubOperation.ReadIssue => Results.NotFound(),
                HttpStatusCode.Unauthorized => Error(ProductErrorCode.GithubInvalidToken, credentialsErrorStatus),
                HttpStatusCode.Forbidden or HttpStatusCode.NotFound or HttpStatusCode.Gone
                    => Error(ProductErrorCode.GithubRepositoryUnavailable, credentialsErrorStatus),
                _ => Error(ProductErrorCode.GithubUnavailable, 502)
            };
        }
        catch (Exception error) when (error is JsonException or HttpRequestException
            || (error is OperationCanceledException && !cancellationToken.IsCancellationRequested))
        {
            return Error(ProductErrorCode.GithubUnavailable, 502);
        }
    }

    private static Guid EmployeeId(ClaimsPrincipal user) => Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);
    private static GitHubRepository Repository(GitHubConnection connection) => new(connection.Owner, connection.Repository);
    private static IDataProtector TokenProtector(IDataProtectionProvider provider, Guid productId) =>
        provider.CreateProtector("GitHub repository token", productId.ToString());
    private static IResult Error(ProductErrorCode code, int status) => Results.Json(new ProductError { Code = code }, statusCode: status);
}
