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

@doc("The product name and credentials for its GitHub or GitLab repository.")
model CreateProductRequest {
  @doc("Product name.")
  @minLength(1) @maxLength(120) name: string;
  @doc("HTTPS URL of the repository on GitHub.com, GitLab.com, or a configured GitLab server.")
  @maxLength(512) repositoryUrl: string;
  @doc("Connection token with permission to read repository issues.")
  @minLength(1) @maxLength(512) token: string;
}

@doc("A product and its configured tracker connection, if present.")
model ProductConnection {
  @doc("Product identifier.")
  id: string;
  @doc("Product name.")
  name: string;
  @doc("The signed-in employee's role in this product.")
  role: ProductRole;
  @doc("Repository address. Omitted for a product without a connection.")
  repositoryUrl?: string;
}

@doc("Issue lifecycle state in the connected tracker.")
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

@doc("A page of issues from the connected repository.")
model IssuePage {
  @doc("Issues on this page.")
  issues: IssueSummary[];
  @doc("Whether the connected tracker reports a subsequent page.")
  hasNextPage: boolean;
}

@doc("An issue and its original tracker address.")
model IssueDetail extends IssueSummary {
  @doc("Current issue state.")
  state: IssueState;
  @doc("Issue description, if set.")
  description?: string;
  @doc("Original issue URL in the connected tracker.")
  url: string;
  @doc("Labels currently attached to the issue, by name.")
  labels?: string[];
  @doc("Assignees currently attached to the issue, by tracker login.")
  assignees?: string[];
}

@doc("An application error with a stable identifier for display.")
model ProductError {
  @doc("Application error code.")
  code: ProductErrorCode;
  @doc("Originating tracker for GitLab errors. Tracker errors use the legacy github-prefixed codes for compatibility.")
  provider?: "gitlab";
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
@summary("Create a product with a GitHub or GitLab connection")
@doc("Validates access to repository issues and grants the creator the administrator role.")
@useAuth(EmployeeSession)
@route("/api/products")
@post
op createProduct(@doc("Product and tracker connection to create.") @body input: CreateProductRequest):
  { @statusCode statusCode: 201; @body product: ProductConnection; }
  | UnauthorizedResponse
  | { @statusCode statusCode: 400; @body error: ProductError; }
  | { @statusCode statusCode: 415; @body error: ProductError; }
  | { @statusCode statusCode: 422; @body error: ProductError; }
  | { @statusCode statusCode: 502; @body error: ProductError; };

@tag("Catalog")
@summary("Read a product")
@doc("Returns connection metadata and the caller's role to a product member.")
@useAuth(EmployeeSession)
@route("/api/products/{id}")
@get
op getProduct(@doc("Product identifier.") @path id: string): ProductConnection | UnauthorizedResponse | NotFoundResponse;

@doc("Replacement credentials for the existing repository connection.")
model ReplaceConnectionTokenRequest {
  @doc("New token with permission to read issues in the connected repository.")
  @minLength(1) @maxLength(512) token: string;
}

@tag("Catalog")
@summary("Replace a product's connection token")
@doc("Requires the product admin role. Validates the new token against the connected repository before saving it.")
@useAuth(EmployeeSession)
@route("/api/products/{id}/connection")
@put
op replaceConnectionToken(
  @doc("Product identifier.") @path id: string,
  @doc("Replacement connection token.") @body input: ReplaceConnectionTokenRequest,
): NoContentResponse | UnauthorizedResponse | ForbiddenResponse | NotFoundResponse
  | { @statusCode statusCode: 400; @body error: ProductError; }
  | { @statusCode statusCode: 409; @body error: ProductError; }
  | { @statusCode statusCode: 415; @body error: ProductError; }
  | { @statusCode statusCode: 422; @body error: ProductError; }
  | { @statusCode statusCode: 502; @body error: ProductError; };

@doc("Product roles, in order of increasing permissions. Readers can view issues, editors can also edit them, and admins can also manage access and the connection.")
enum ProductRole {
  reader,
  editor,
  admin,
}

@doc("An employee who has signed in to PM Intelligent.")
model ProductEmployee {
  @doc("Internal employee identifier.")
  id: string;
  @doc("Employee login, when provided by the identity provider.")
  username?: string;
  @doc("Employee name, when provided by the identity provider.")
  name?: string;
}

@doc("An employee and their role in the product.")
model ProductMembership {
  @doc("Employee who has access to the product.")
  employee: ProductEmployee;
  @doc("Role of the employee in this product.")
  role: ProductRole;
}

@doc("Role to assign to an employee in the product.")
model SetProductRoleRequest {
  @doc("The new role in this product.")
  role: ProductRole;
}

@doc("An error caused by a product membership change.")
model ProductAccessError {
  @doc("Reason the access change was refused.")
  code: ProductAccessErrorCode;
}

@doc("Stable error identifiers for access changes.")
enum ProductAccessErrorCode {
  lastProductAdmin,
}

@tag("Catalog")
@summary("List product memberships")
@doc("Returns employees who have access to the product. Requires the product admin role.")
@useAuth(EmployeeSession)
@route("/api/products/{id}/access")
@get
op listProductMemberships(@doc("Product identifier.") @path id: string):
  ProductMembership[] | UnauthorizedResponse | ForbiddenResponse | NotFoundResponse;

@tag("Catalog")
@summary("Find employees for a product")
@doc("Searches employees who have signed in and do not have access to the selected product, by name, login or exact employee ID. Returns at most 20 matches. Requires the product admin role.")
@useAuth(EmployeeSession)
@route("/api/products/{id}/access/employees")
@get
op findProductEmployees(
  @doc("Product identifier.") @path id: string,
  @doc("Employee name, login or identifier.") @query @minLength(1) @maxLength(120) q: string,
): ProductEmployee[] | UnauthorizedResponse | ForbiddenResponse | NotFoundResponse
  | { @statusCode statusCode: 400; @body error: ProductError; };

@tag("Catalog")
@summary("Grant or change an employee's product role")
@doc("Sets the role in the selected product. Requires the product admin role and preserves its last admin.")
@useAuth(EmployeeSession)
@route("/api/products/{id}/access/{employeeId}")
@put
op setProductRole(
  @doc("Product identifier.") @path id: string,
  @doc("Employee identifier.") @path employeeId: string,
  @doc("Role to assign.") @body input: SetProductRoleRequest,
): NoContentResponse | UnauthorizedResponse | ForbiddenResponse | NotFoundResponse
  | { @statusCode statusCode: 400; @body error: ProductError; }
  | { @statusCode statusCode: 409; @body error: ProductAccessError; }
  | { @statusCode statusCode: 415; @body error: ProductError; };

@tag("Catalog")
@summary("Revoke an employee's product access")
@doc("Removes the employee's membership if present. Requires the product admin role and preserves its last admin.")
@useAuth(EmployeeSession)
@route("/api/products/{id}/access/{employeeId}")
@delete
op revokeProductAccess(
  @doc("Product identifier.") @path id: string,
  @doc("Employee identifier.") @path employeeId: string,
): NoContentResponse | UnauthorizedResponse | ForbiddenResponse | NotFoundResponse
  | { @statusCode statusCode: 409; @body error: ProductAccessError; };

@tag("Catalog")
@summary("List repository issues")
@doc("Returns a page of issues for a product member. A page may be empty when it contains only pull requests.")
@useAuth(EmployeeSession)
@route("/api/products/{id}/issues")
@get
op listIssues(
  @doc("Product identifier.") @path id: string,
  @doc("The requested issue state. Defaults to open.") @query state?: IssueState,
  @doc("The page to read from the connected tracker. Defaults to 1.") @query @minValue(1) page?: int32,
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

@doc("The original and requested values of an edited issue field.")
model IssueTextChange {
  @doc("Value originally read from the tracker. An absent description is represented as an empty string.")
  original: string;
  @doc("Draft value. An empty description clears it.")
  value: string;
}

@doc("The original and requested lifecycle state.")
model IssueStateChange {
  @doc("Lifecycle state originally read from the tracker.")
  @pattern("^(open|closed)$")
  original: string;
  @doc("Desired lifecycle state.")
  @pattern("^(open|closed)$")
  value: string;
}

@doc("The original and requested set of label names or tracker logins. Order is ignored. GitLab label names are case-sensitive.")
model IssueSelectionChange {
  @doc("Values originally read from the tracker.")
  original: string[];
  @doc("Desired values. An empty array clears the field.")
  value: string[];
}

@doc("Edits to a GitHub or GitLab issue. Omit fields that the employee did not edit.")
model EditIssueRequest {
  @doc("A title change. The new title must contain non-whitespace text.")
  title?: IssueTextChange;
  @doc("A description change.")
  description?: IssueTextChange;
  @doc("A lifecycle state change.")
  state?: IssueStateChange;
  @doc("A replacement for the issue's label names.")
  labels?: IssueSelectionChange;
  @doc("A replacement for the issue's assignee logins.")
  assignees?: IssueSelectionChange;
}

@doc("The tracker changed at least one of the edited fields since it was read.")
model IssueEditConflict {
  @doc("Stable conflict identifier.")
  code: "issueEditConflict";
  @doc("Fresh issue from the tracker.")
  current: IssueDetail;
  @doc("Whether the edited title no longer matches its original value.")
  titleChanged: boolean;
  @doc("Whether the edited description no longer matches its original value.")
  descriptionChanged: boolean;
  @doc("Whether the edited state no longer matches its original value.")
  stateChanged?: boolean;
  @doc("Whether the edited labels no longer match their original values.")
  labelsChanged?: boolean;
  @doc("Whether the edited assignees no longer match their original values.")
  assigneesChanged?: boolean;
}

@doc("Stable rejection codes for editing repository issues.")
enum IssueEditErrorCode {
  issueEditingUnavailable,
  @doc("Legacy code for edits rejected by either GitHub or GitLab.")
  githubIssueEditRejected,
}

@doc("An issue edit that the connection or tracker could not accept.")
model IssueEditError {
  @doc("Reason the edit was rejected.")
  code: IssueEditErrorCode;
  @doc("Set to gitlab when the connected tracker is GitLab.")
  provider?: "gitlab";
  @doc("Set when a GitLab description contains a line that could run a quick action.")
  descriptionContainsQuickActions?: true;
  @doc("Issue returned by the tracker when it accepted the request but did not apply every change.")
  current?: IssueDetail;
}

@doc("Available choices for editing an issue in the connected GitHub or GitLab repository.")
model IssueEditOptions {
  @doc("Label names available in the repository.")
  labels: string[];
  @doc("User logins assignable in the repository.")
  assignees: string[];
}

@tag("Catalog")
@summary("Read issue edit options")
@doc("Returns available labels and assignable users to product editors and administrators.")
@useAuth(EmployeeSession)
@route("/api/products/{id}/issues/edit-options")
@get
op getIssueEditOptions(
  @doc("Product identifier.") @path id: string,
): IssueEditOptions | UnauthorizedResponse | ForbiddenResponse | NotFoundResponse
  | { @statusCode statusCode: 409; @body error: ProductError; }
  | { @statusCode statusCode: 422; @body error: IssueEditError; }
  | { @statusCode statusCode: 502; @body error: ProductError; };

@tag("Catalog")
@summary("Edit a repository issue")
@doc("Requires the product editor role. Checks the original values of edited fields against the tracker before writing. A conflict detected by this check leaves all fields unwritten. Returns the issue confirmed by the tracker.")
@useAuth(EmployeeSession)
@route("/api/products/{id}/issues/{number}")
@patch
op editIssue(
  @doc("Product identifier.") @path id: string,
  @doc("Issue number within the repository.") @path @minValue(1) number: int32,
  @doc("The original and requested values of edited fields.") @body input: EditIssueRequest,
): IssueDetail | UnauthorizedResponse | ForbiddenResponse | NotFoundResponse
  | { @statusCode statusCode: 400; @body error: ProductError; }
  | { @statusCode statusCode: 409; @body error: IssueEditConflict | ProductError; }
  | { @statusCode statusCode: 415; @body error: ProductError; }
  | { @statusCode statusCode: 422; @body error: IssueEditError; }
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
