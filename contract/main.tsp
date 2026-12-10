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

@tag("Catalog")
@summary("Start employee sign-in")
@doc("Redirects the browser to the corporate OpenID Connect provider.")
@route("/auth/login")
@get
op login(): {
  @statusCode statusCode: 302;
  @header location: string;
};
