import "@typespec/http";
import "@typespec/openapi";

using TypeSpec.Http;
using TypeSpec.OpenAPI;

@service(#{ title: "PM Intelligent API" })
namespace PMIntelligent;

model HealthResponse {
  status: string;
}

@route("/health")
@get
@operationId("getHealth")
op getHealth(): HealthResponse;
