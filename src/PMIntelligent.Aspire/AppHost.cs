bool browserTest = Environment.GetEnvironmentVariable("TEST_ASPIRE") == "1";
var builder = DistributedApplication.CreateBuilder(new DistributedApplicationOptions
{
    Args = args,
    DisableDashboard = browserTest
});

int webPort = browserTest ? 5174 : 5173;
string webOrigin = $"http://localhost:{webPort}";
const string projectLabel = "io.pm-intelligent.project=pm-intelligent";
var postgres = builder.AddPostgres("postgres")
    .WithContainerRuntimeArgs("--label", projectLabel)
    .WithInitFiles("database");
var database = postgres.AddDatabase("catalog", "postgres");

var keycloak = builder.AddContainer("keycloak", "quay.io/keycloak/keycloak", "26.8.2")
    .WithContainerRuntimeArgs("--label", projectLabel)
    .WithHttpEndpoint(port: browserTest ? null : 8180, targetPort: 8080)
    .WithEnvironment("PM_WEB_ORIGIN", webOrigin)
    .WithBindMount("realm", "/opt/keycloak/data/import", isReadOnly: true)
    .WithArgs("start-dev", "--import-realm")
    .WithHttpHealthCheck("/realms/pm/.well-known/openid-configuration");

if (!browserTest)
{
    _ = postgres.WithDataVolume("pm-intelligent-catalog");
    _ = keycloak.WithVolume("pm-keycloak-data", "/opt/keycloak/data");
}

var api = builder.AddProject<Projects.PMIntelligent_API>("api")
    .WithEnvironment("Oidc__Authority", ReferenceExpression.Create($"{keycloak.GetEndpoint("http")}/realms/pm"))
    .WithEnvironment("Catalog__ApplyGitHubMigration", "true")
    .WithReference(database)
    .WaitFor(database)
    .WaitFor(keycloak)
    .WithHttpHealthCheck("/health");

if (browserTest)
{
    _ = api.WithEndpoint("http", endpoint => endpoint.Port = null);
    if (Environment.GetEnvironmentVariable("TEST_GITHUB_ORIGIN") is { } githubOrigin)
    {
        _ = api.WithEnvironment("GitHub__TestOrigin", githubOrigin);
    }
}

_ = builder.AddViteApp("webapp", "../PMIntelligent.WebApp")
    .WithEnvironment("PM_API_ORIGIN", api.GetEndpoint("http"))
    .WithEnvironment("TEST_ASPIRE", browserTest ? "1" : "0")
    .WithNpm(install: false)
    .WithEndpoint("http", endpoint => endpoint.Port = webPort)
    .WithReference(api)
    .WaitFor(api);

builder.Build().Run();
