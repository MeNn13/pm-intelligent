using PMIntelligent.API.Contracts;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

_ = app.MapGet("/health", () => TypedResults.Ok(new HealthResponse { Status = "ok" }));

app.Run();

public partial class Program;
