using System.Security.Claims;
using System.Text.Json.Serialization;
using FastEndpoints;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using PMIntelligent.API;
using PMIntelligent.API.Contracts;
using PMIntelligent.Application;
using PMIntelligent.Infrastructure;
using PMIntelligent.Infrastructure.Data;
using Serilog;
using Serilog.Formatting.Compact;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSerilog((_, logger) => logger.ReadFrom.Configuration(builder.Configuration)
    .Enrich.FromLogContext().WriteTo.Console(new RenderedCompactJsonFormatter()));
builder.Services.AddFastEndpoints(options =>
{
    options.DisableAutoDiscovery = true;
    options.Assemblies = [typeof(Program).Assembly];
});
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull);
var protection = builder.Services.AddDataProtection().SetApplicationName("PMIntelligent");
if (builder.Configuration["Catalog:KeyRingPath"] is { Length: > 0 } keyRingPath)
{
    _ = protection.PersistKeysToFileSystem(new DirectoryInfo(keyRingPath));
}
builder.Services.AddSingleton<IConnectionTokens, ConnectionTokens>();
builder.Services.AddScoped<ConnectProduct>();
builder.Services.AddScoped<ReplaceConnectionToken>();
builder.Services.AddScoped<ProductIssues>();
builder.Services.AddScoped<RepositoryTracking>();
builder.Services.AddScoped<ManageProductAccess>();
builder.Services.AddScoped<ResolveEmployeeIdentity>();
// Disable the built-in loggers on tracker clients: Trace can expose credentials in structured header properties.
builder.Services.AddHttpClient<IGitHubIssues, GitHubIssues>("GitHubIssues", client =>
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
}).RemoveAllLoggers();
builder.Services.AddSingleton(new GitLabServers(
    builder.Configuration.GetSection("GitLab:AllowedBaseUrls").Get<string[]>() ?? []));
builder.Services.AddHttpClient<IGitLabIssues, GitLabIssues>("GitLabIssues", client =>
{
    if (builder.Environment.IsDevelopment()
        && Uri.TryCreate(builder.Configuration["GitLab:TestOrigin"], UriKind.Absolute, out var testOrigin)
        && testOrigin.IsLoopback
        && testOrigin.Scheme == Uri.UriSchemeHttp)
    {
        client.BaseAddress = testOrigin;
    }
    client.Timeout = TimeSpan.FromSeconds(15);
    client.DefaultRequestHeaders.Accept.ParseAdd("application/json");
}).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler
{
    AllowAutoRedirect = false,
    UseCookies = false
}).RemoveAllLoggers();
builder.Services.AddCatalogPersistence(() => builder.Configuration.GetConnectionString("catalog")
    ?? throw new InvalidOperationException("Missing catalog connection string"));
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
            var identity = context.HttpContext.RequestServices.GetRequiredService<ResolveEmployeeIdentity>();
            var id = await identity.ExecuteAsync(subject.Issuer, subject.Value,
                context.Principal.FindFirstValue("preferred_username"), context.Principal.FindFirstValue("name"),
                context.HttpContext.RequestAborted);
            context.Principal = new ClaimsPrincipal(new ClaimsIdentity(
                [new Claim(ClaimTypes.NameIdentifier, id.ToString())], CookieAuthenticationDefaults.AuthenticationScheme));
        };
    });
builder.Services.AddOptions<CookieAuthenticationOptions>(CookieAuthenticationDefaults.AuthenticationScheme)
    .Configure<SessionTickets>((options, tickets) => options.SessionStore = tickets);
builder.Services.AddAuthorization();

var app = builder.Build();
app.UseSerilogRequestLogging();
app.Use(async (http, next) =>
{
    if (http.Request.Path.StartsWithSegments("/api/products"))
    {
        http.Response.Headers.CacheControl = "private, no-store";
    }
    await next(http);
});
app.UseStatusCodePages(async context =>
{
    var http = context.HttpContext;
    if (http.Request.Path.StartsWithSegments("/api/products") && http.Response.StatusCode == 415)
    {
        await http.Response.WriteAsJsonAsync(
            new ProductError { Code = ProductErrorCode.UnsupportedMediaType }, http.RequestAborted);
    }
});
app.UseAuthentication();
app.UseAuthorization();
app.UseFastEndpoints(options =>
{
    options.Errors.ResponseBuilder = (failures, _, _) =>
    {
        string? error = failures.FirstOrDefault()?.ErrorCode;
        var code = Enum.TryParse<ProductErrorCode>(error, out var validated)
            ? validated
            : ProductErrorCode.InvalidRequest;
        return new ProductError { Code = code };
    };
});
if (app.Configuration.GetValue<bool>("Catalog:MigrateOnStartup"))
{
    await app.Services.MigrateCatalogAsync();
}
app.Run();

public partial class Program;
