using System.Security.Claims;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Npgsql;
using PMIntelligent.API;
using PMIntelligent.API.Contracts;
using PMIntelligent.Infrastructure;

var builder = WebApplication.CreateBuilder(args);
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull);
builder.Services.Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = false);
var protection = builder.Services.AddDataProtection().SetApplicationName("PMIntelligent");
if (builder.Configuration["Catalog:KeyRingPath"] is { Length: > 0 } keyRingPath)
{
    _ = protection.PersistKeysToFileSystem(new DirectoryInfo(keyRingPath));
}
builder.Services.AddHttpClient<GitHubIssues>(client =>
{
    var origin = new Uri("https://api.github.com/");
    if (builder.Environment.IsDevelopment()
        && Uri.TryCreate(builder.Configuration["GitHub:TestOrigin"], UriKind.Absolute, out var testOrigin)
        && testOrigin.IsLoopback
        && testOrigin.Scheme == Uri.UriSchemeHttp)
    {
        origin = testOrigin;
    }
    client.BaseAddress = origin;
    client.Timeout = TimeSpan.FromSeconds(15);
    client.DefaultRequestHeaders.UserAgent.ParseAdd("PM-Intelligent");
    client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
    client.DefaultRequestHeaders.Add("X-GitHub-Api-Version", "2022-11-28");
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
{
    AllowAutoRedirect = false,
    UseCookies = false
}).RedactLoggedHeaders(["Authorization"]);
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(
    builder.Configuration.GetConnectionString("catalog") ?? throw new InvalidOperationException("Missing catalog connection string")));
builder.Services.AddSingleton<EmployeeCatalog>();
builder.Services.AddMemoryCache();
builder.Services.AddSingleton<SessionTickets>();
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options =>
    {
        options.Cookie.Name = "pm.session";
        options.SlidingExpiration = false;
        options.Events.OnRedirectToLogin = context =>
        {
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return Task.CompletedTask;
        };
    })
    .AddOpenIdConnect(options =>
    {
        options.Authority = builder.Configuration["Oidc:Authority"];
        options.ClientId = builder.Configuration["Oidc:ClientId"];
        options.ClientSecret = builder.Configuration["Oidc:ClientSecret"];
        options.CallbackPath = "/auth/callback";
        options.ResponseType = OpenIdConnectResponseType.Code;
        options.ResponseMode = OpenIdConnectResponseMode.Query;
        options.MapInboundClaims = false;
        if (builder.Environment.IsDevelopment())
        {
            options.RequireHttpsMetadata = false;
            options.CorrelationCookie.SameSite = SameSiteMode.Lax;
            options.NonceCookie.SameSite = SameSiteMode.Lax;
            options.CorrelationCookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
            options.NonceCookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
        }
        options.Events.OnTicketReceived = async context =>
        {
            var subject = context.Principal!.FindFirst("sub") ?? throw new InvalidOperationException("Missing OIDC subject");
            var catalog = context.HttpContext.RequestServices.GetRequiredService<EmployeeCatalog>();
            var id = await catalog.ResolveEmployeeAsync(subject.Issuer, subject.Value, context.HttpContext.RequestAborted);
            context.Principal = new ClaimsPrincipal(new ClaimsIdentity(
                [new Claim(ClaimTypes.NameIdentifier, id.ToString())], CookieAuthenticationDefaults.AuthenticationScheme));
        };
    });
builder.Services.AddOptions<CookieAuthenticationOptions>(CookieAuthenticationDefaults.AuthenticationScheme)
    .Configure<SessionTickets>((options, tickets) => options.SessionStore = tickets);
builder.Services.AddAuthorization();

var app = builder.Build();
app.MapGet("/health", () => TypedResults.Ok(new HealthResponse { Status = "ok" }));
app.MapGet("/auth/login", () => Results.Challenge(new AuthenticationProperties { RedirectUri = "/" },
    [OpenIdConnectDefaults.AuthenticationScheme]));
if (app.Configuration.GetValue<bool>("Catalog:ApplyGitHubMigration"))
{
    using var migration = typeof(Program).Assembly.GetManifestResourceStream("Catalog.GitHubConnections.sql")!;
    using var reader = new StreamReader(migration);
    var database = app.Services.GetRequiredService<NpgsqlDataSource>();
    await using var command = database.CreateCommand(await reader.ReadToEndAsync());
    _ = await command.ExecuteNonQueryAsync();
}
app.MapProductEndpoints();
app.Run();

public partial class Program;
