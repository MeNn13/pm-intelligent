var builder = DistributedApplication.CreateBuilder(args);

var database = builder.AddPostgres("postgres")
    .WithDataVolume()
    .WithInitFiles("database")
    .AddDatabase("catalog", "postgres");

var keycloak = builder.AddContainer("keycloak", "quay.io/keycloak/keycloak", "26.8.2")
    .WithHttpEndpoint(port: 8180, targetPort: 8080)
    .WithBindMount("realm", "/opt/keycloak/data/import", isReadOnly: true)
    .WithVolume("pm-keycloak-data", "/opt/keycloak/data")
    .WithArgs("start-dev", "--import-realm")
    .WithHttpHealthCheck("/realms/pm/.well-known/openid-configuration");

var api = builder.AddProject<Projects.PMIntelligent_API>("api")
    .WithEnvironment("Oidc__Authority", "http://localhost:8180/realms/pm")
    .WithEnvironment("Oidc__ClientId", "pm-web")
    .WithReference(database)
    .WaitFor(database)
    .WaitFor(keycloak)
    .WithHttpHealthCheck("/health");

_ = builder.AddViteApp("webapp", "../PMIntelligent.WebApp")
    .WithNpm(install: false)
    .WithEndpoint("http", endpoint => endpoint.Port = 5173)
    .WithReference(api)
    .WaitFor(api);

builder.Build().Run();
