using System.Net;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.Json;
using PMIntelligent.API.Contracts;
using PMIntelligent.Application;
using PMIntelligent.Domain;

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
        IProductRepository products, CancellationToken cancellationToken)
    {
        var catalog = await products.ListForEmployeeAsync(EmployeeId(user), cancellationToken);
        return catalog.Select(product => new CatalogProduct { Id = product.Id.ToString(), Name = product.Name });
    }

    private static async Task<IResult> CreateProductAsync(CreateProductRequest input, ClaimsPrincipal user,
        ConnectProduct connectProduct, CancellationToken cancellationToken)
    {
        string? name = Product.NormalizeName(input.Name);
        string? token = input.Token?.Trim();
        var repository = GitHubRepository.Parse(input.RepositoryUrl);
        if (name is null)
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

        var employeeId = EmployeeId(user);
        return await CallGitHubAsync(async () =>
        {
            var product = await connectProduct.ExecuteAsync(employeeId, name, repository, token, cancellationToken);
            return Results.Created($"/api/products/{product.Id}", MapProduct(product));
        }, cancellationToken, GitHubOperation.Connect);
    }

    private static async Task<IResult> GetProductAsync(Guid id, ClaimsPrincipal user, IProductRepository products,
        CancellationToken cancellationToken)
    {
        var product = await products.FindForEmployeeAsync(id, EmployeeId(user), cancellationToken);
        return product is null ? Results.NotFound() : Results.Ok(MapProduct(product));
    }

    private static Task<IResult> ListIssuesAsync(Guid id, string? state, int? page, ClaimsPrincipal user,
        IProductRepository products, IGitHubIssues github, IConnectionTokens tokens, CancellationToken cancellationToken)
    {
        string issueState = state ?? "open";
        int issuePage = page ?? 1;
        return issueState is not ("open" or "closed") || issuePage < 1
            ? Task.FromResult(Error(ProductErrorCode.InvalidIssuePage, 400))
            : WithConnectionAsync(id, user, products, tokens, async (repository, token) =>
            {
                var result = await github.ListAsync(repository, token, issueState, issuePage, cancellationToken);
                return Results.Ok(new IssuePage
                {
                    Issues = result.Issues.Select(issue => new IssueSummary { Number = issue.Number, Title = issue.Title }).ToArray(),
                    HasNextPage = result.HasNextPage
                });
            }, cancellationToken, GitHubOperation.ListIssues);
    }

    private static Task<IResult> GetIssueAsync(Guid id, int number, ClaimsPrincipal user, IProductRepository products,
        IGitHubIssues github, IConnectionTokens tokens, CancellationToken cancellationToken) =>
        WithConnectionAsync(id, user, products, tokens, async (repository, token) =>
        {
            var issue = await github.GetAsync(repository, token, number, cancellationToken);
            return issue is null ? Results.NotFound() : Results.Ok(new IssueDetail
            {
                Number = issue.Number,
                Title = issue.Title,
                Description = issue.Description,
                State = issue.IsOpen ? IssueState.Open : IssueState.Closed,
                Url = issue.Url
            });
        }, cancellationToken, GitHubOperation.ReadIssue);

    private static async Task<IResult> WithConnectionAsync(Guid id, ClaimsPrincipal user, IProductRepository products,
        IConnectionTokens tokens, Func<GitHubRepository, string, Task<IResult>> read,
        CancellationToken cancellationToken, GitHubOperation operation)
    {
        var product = await products.FindForEmployeeAsync(id, EmployeeId(user), cancellationToken);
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
            token = tokens.Unprotect(id, connection.ProtectedToken);
        }
        catch (CryptographicException)
        {
            return Error(ProductErrorCode.ConnectionUnavailable, 502);
        }
        return await CallGitHubAsync(() => read(connection.Repository, token), cancellationToken, operation);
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

    private static ProductConnection MapProduct(Product product) => new()
    {
        Id = product.Id.ToString(),
        Name = product.Name,
        RepositoryUrl = product.Connection?.Repository.Url
    };

    private static Guid EmployeeId(ClaimsPrincipal user) => Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);
    private static IResult Error(ProductErrorCode code, int status) => Results.Json(new ProductError { Code = code }, statusCode: status);
}
