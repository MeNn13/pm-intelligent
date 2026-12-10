using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using PMIntelligent.API.Contracts;
using Testcontainers.PostgreSql;
using Xunit;

namespace PMIntelligent.API.Tests;

public sealed class EmployeeSessionTests
{
    [Fact]
    public async Task ReturningEmployeeSeesOnlyAssignedProducts()
    {
        await using var postgres = new PostgreSqlBuilder("postgres:18.3")
            .WithLabel("io.pm-intelligent.project", "pm-intelligent")
            .Build();
        await postgres.StartAsync();
        await using var database = NpgsqlDataSource.Create(postgres.GetConnectionString());
        await using var schema = database.CreateCommand(await File.ReadAllTextAsync(Path.Combine(AppContext.BaseDirectory, "catalog.sql")));
        _ = await schema.ExecuteNonQueryAsync();

        const string issuer = "https://identity.example";
        using var rsa = RSA.Create(2048);
        var key = new RsaSecurityKey(rsa) { KeyId = "test" };
        string nonce = "";
        string subject = "employee-a";

        using var original = new WebApplicationFactory<Program>();
        using var application = original.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            _ = services.AddSingleton(database);
            _ = services.PostConfigure<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme, options =>
            {
                var metadata = new OpenIdConnectConfiguration { Issuer = issuer, AuthorizationEndpoint = issuer + "/authorize" };
                metadata.SigningKeys.Add(key);
                options.ConfigurationManager = new Microsoft.IdentityModel.Protocols.StaticConfigurationManager<OpenIdConnectConfiguration>(metadata);
                options.Events.OnAuthorizationCodeReceived = context =>
                {
                    var token = new JwtSecurityToken(issuer, options.ClientId,
                        [new Claim("sub", subject), new Claim("nonce", nonce), new Claim("iat", DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString(), ClaimValueTypes.Integer64)],
                        DateTime.UtcNow.AddMinutes(-1), DateTime.UtcNow.AddMinutes(5),
                        new SigningCredentials(key, SecurityAlgorithms.RsaSha256));
                    context.HandleCodeRedemption("test-access", new JwtSecurityTokenHandler().WriteToken(token));
                    return Task.CompletedTask;
                };
            });
        }));

        async Task<HttpClient> SignInAsync()
        {
            var client = application.CreateClient(new() { AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost") });
            using var challenge = await client.GetAsync("/auth/login");
            Assert.Equal(HttpStatusCode.Redirect, challenge.StatusCode);
            var parameters = QueryHelpers.ParseQuery(challenge.Headers.Location!.Query);
            nonce = parameters["nonce"].ToString();
            using var callback = await client.GetAsync(QueryHelpers.AddQueryString("/auth/callback?code=test", "state", parameters["state"].ToString()));
            Assert.Equal(HttpStatusCode.Redirect, callback.StatusCode);
            Assert.Equal("/", callback.Headers.Location!.OriginalString);
            return client;
        }

        using var firstLogin = await SignInAsync();
        Assert.Empty((await firstLogin.GetFromJsonAsync<CatalogProduct[]>("/api/products"))!);
        await using var seed = database.CreateCommand("""
            INSERT INTO products (name) VALUES ('Assigned'), ('Private');
            INSERT INTO product_memberships (employee_id, product_id, role)
            SELECT employees.id, products.id, 'reader' FROM employees CROSS JOIN products
            WHERE employees.subject = 'employee-a' AND products.name = 'Assigned';
            """);
        _ = await seed.ExecuteNonQueryAsync();

        using var returning = await SignInAsync();
        Assert.Equal("Assigned", Assert.Single((await returning.GetFromJsonAsync<CatalogProduct[]>("/api/products"))!).Name);
        subject = "employee-b";
        using var colleague = await SignInAsync();
        Assert.Empty((await colleague.GetFromJsonAsync<CatalogProduct[]>("/api/products"))!);
    }
}
