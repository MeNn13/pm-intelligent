var builder = DistributedApplication.CreateBuilder(args);

var api = builder.AddProject<Projects.PMIntelligent_API>("api")
    .WithHttpHealthCheck("/health");

_ = builder.AddViteApp("webapp", "../PMIntelligent.WebApp")
    .WithNpm(install: false)
    .WithReference(api)
    .WaitFor(api);

builder.Build().Run();
