import "@typespec/http";
import "@typespec/openapi";

using TypeSpec.Http;
using TypeSpec.OpenAPI;

@service(#{ title: "PM Intelligent API" })
@doc("HTTP API for PM Intelligent. The health endpoint reports whether the API process is responsive.")
@server("/", "Current origin")
@tagMetadata("Health", #{ description: "API process health checks" })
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
