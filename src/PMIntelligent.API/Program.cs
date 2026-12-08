using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Npgsql;
using PMIntelligent.API;
using PMIntelligent.API.Contracts;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(
    builder.Configuration.GetConnectionString("catalog") ?? throw new InvalidOperationException("Missing catalog connection string")));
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
            var database = context.HttpContext.RequestServices.GetRequiredService<NpgsqlDataSource>();
            await using var command = database.CreateCommand("""
                INSERT INTO employees (issuer, subject) VALUES ($1, $2)
                ON CONFLICT (issuer, subject) DO UPDATE SET subject = EXCLUDED.subject
                RETURNING id
                """);
            _ = command.Parameters.AddWithValue(subject.Issuer);
            _ = command.Parameters.AddWithValue(subject.Value);
            var id = (Guid)(await command.ExecuteScalarAsync(context.HttpContext.RequestAborted))!;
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
app.MapGet("/api/products", async (ClaimsPrincipal user, HttpContext context, NpgsqlDataSource database, CancellationToken cancellationToken) =>
{
    context.Response.Headers.CacheControl = "private, no-store";

    await using var query = database.CreateCommand("""
        SELECT p.id, p.name FROM products p
        JOIN product_memberships m ON m.product_id = p.id
        WHERE m.employee_id = $1 ORDER BY p.name, p.id
        """);
    _ = query.Parameters.AddWithValue(Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!));
    await using var reader = await query.ExecuteReaderAsync(cancellationToken);
    var products = new List<CatalogProduct>();
    while (await reader.ReadAsync(cancellationToken))
    {
        products.Add(new CatalogProduct { Id = reader.GetGuid(0).ToString(), Name = reader.GetString(1) });
    }
    return products;
}).RequireAuthorization();
app.Run();

public partial class Program;
