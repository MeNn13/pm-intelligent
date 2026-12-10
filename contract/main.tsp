import "@typespec/http";
import "@typespec/openapi";

using TypeSpec.Http;
using TypeSpec.OpenAPI;

@service(#{ title: "PM Intelligent API" })
@doc("Employee sign-in, product catalog and API health for PM Intelligent.")
@server("/", "Current origin")
@tagMetadata("Health", #{ description: "API process health checks" })
@tagMetadata("Catalog", #{ description: "Employee product catalog" })
namespace PMIntelligent;

@doc("Result of the API process health check.")
@example(#{ status: "ok" })
model HealthResponse {
  @doc("Current API process status.")
  @example("ok")
  status: string;
}

@tag("Health")
@summary("Check API process health")
@doc("Returns the status of the API process.")
@opExample(#{ returnType: #{ status: "ok" } })
@route("/health")
@get
@operationId("getHealth")
op getHealth(): HealthResponse;

@doc("A product available to the signed-in employee.")
model CatalogProduct {
  @doc("Product identifier.")
  @example("e038939c-7115-4430-b224-494077193246")
  id: string;
  @doc("Product name.")
  @example("PM Intelligent")
  name: string;
}

@doc("Browser cookie referencing the employee session on the API server.")
model EmployeeSession is ApiKeyAuth<ApiKeyLocation.cookie, "pm.session">;

@tag("Catalog")
@summary("List available products")
@doc("Returns products for which the signed-in employee has a membership.")
@returnsDoc("The accessible products, sorted by name. A new employee receives an empty array.")
@useAuth(EmployeeSession)
@route("/api/products")
@get
op listProducts(): CatalogProduct[] | UnauthorizedResponse;

@doc("The product name and credentials for its GitHub.com repository.")
model CreateProductRequest {
  @doc("Product name.")
  @minLength(1) @maxLength(120) name: string;
  @doc("HTTPS URL of the GitHub.com repository.")
  @maxLength(512) repositoryUrl: string;
  @doc("GitHub token with permission to read repository issues.")
  @minLength(1) @maxLength(512) token: string;
}

@doc("A product and its configured GitHub.com connection, if present.")
model ProductConnection {
  @doc("Product identifier.")
  id: string;
  @doc("Product name.")
  name: string;
  @doc("Repository address. Omitted for a product without a connection.")
  repositoryUrl?: string;
}

@doc("Issue lifecycle state in GitHub.")
enum IssueState {
  open,
  closed,
}

@doc("An issue from the connected repository.")
model IssueSummary {
  @doc("Issue number within the repository.")
  number: int32;
  @doc("Issue title.")
  title: string;
}

@doc("A page of GitHub results with pull requests filtered out.")
model IssuePage {
  @doc("Issues on this page.")
  issues: IssueSummary[];
  @doc("Whether GitHub reports a subsequent page.")
  hasNextPage: boolean;
}

@doc("An issue and its original GitHub address.")
model IssueDetail extends IssueSummary {
  @doc("Current issue state.")
  state: IssueState;
  @doc("Issue description, if set.")
  description?: string;
  @doc("Original issue URL on GitHub.")
  url: string;
}

@doc("An application error with a stable identifier for display.")
model ProductError {
  @doc("Application error code.")
  code: ProductErrorCode;
}

@doc("Stable error identifiers for the product API.")
enum ProductErrorCode {
  invalidRequest,
  unsupportedMediaType,
  invalidProductName,
  invalidRepositoryUrl,
  invalidToken,
  invalidIssuePage,
  connectionMissing,
  connectionUnavailable,
  githubInvalidToken,
  githubRepositoryUnavailable,
  githubRateLimited,
  githubUnavailable,
}

@tag("Catalog")
@summary("Create a product with a GitHub connection")
@doc("Validates access to repository issues and grants the creator the administrator role.")
@useAuth(EmployeeSession)
@route("/api/products")
@post
op createProduct(@doc("Product and GitHub connection to create.") @body input: CreateProductRequest):
  { @statusCode statusCode: 201; @body product: ProductConnection; }
  | UnauthorizedResponse
  | { @statusCode statusCode: 400; @body error: ProductError; }
  | { @statusCode statusCode: 415; @body error: ProductError; }
  | { @statusCode statusCode: 422; @body error: ProductError; }
  | { @statusCode statusCode: 502; @body error: ProductError; };

@tag("Catalog")
@summary("Read the product connection")
@doc("Returns connection metadata to a product member.")
@useAuth(EmployeeSession)
@route("/api/products/{id}")
@get
op getProduct(@doc("Product identifier.") @path id: string): ProductConnection | UnauthorizedResponse | NotFoundResponse;

@tag("Catalog")
@summary("List repository issues")
@doc("Returns a page of issues for a product member. A page may be empty when it contains only pull requests.")
@useAuth(EmployeeSession)
@route("/api/products/{id}/issues")
@get
op listIssues(
  @doc("Product identifier.") @path id: string,
  @doc("The requested issue state. Defaults to open.") @query state?: IssueState,
  @doc("The page to read from GitHub. Defaults to 1.") @query @minValue(1) page?: int32,
): IssuePage | UnauthorizedResponse | NotFoundResponse
  | { @statusCode statusCode: 400; @body error: ProductError; }
  | { @statusCode statusCode: 409; @body error: ProductError; }
  | { @statusCode statusCode: 502; @body error: ProductError; };

@tag("Catalog")
@summary("Read a repository issue")
@doc("Returns an issue to a product member. Pull requests are excluded.")
@useAuth(EmployeeSession)
@route("/api/products/{id}/issues/{number}")
@get
op getIssue(
  @doc("Product identifier.") @path id: string,
  @doc("Issue number within the repository.") @path @minValue(1) number: int32,
):
  IssueDetail | UnauthorizedResponse | NotFoundResponse
  | { @statusCode statusCode: 409; @body error: ProductError; }
  | { @statusCode statusCode: 502; @body error: ProductError; };

@tag("Catalog")
@summary("Start employee sign-in")
@doc("Redirects the browser to the corporate OpenID Connect provider.")
@route("/auth/login")
@get
op login(): {
  @statusCode statusCode: 302;
  @header location: string;
};
