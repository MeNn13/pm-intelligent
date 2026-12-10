using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Npgsql;
using PMIntelligent.API;
using PMIntelligent.API.Contracts;
using PMIntelligent.Infrastructure;

var builder = WebApplication.CreateBuilder(args);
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
app.MapGet("/api/products", async (ClaimsPrincipal user, HttpContext context, EmployeeCatalog catalog, CancellationToken cancellationToken) =>
{
    context.Response.Headers.CacheControl = "private, no-store";

    var employeeId = Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);
    var products = await catalog.ListProductsAsync(employeeId, cancellationToken);
    return products.Select(product => new CatalogProduct { Id = product.Id.ToString(), Name = product.Name });
}).RequireAuthorization();
app.Run();

public partial class Program;
