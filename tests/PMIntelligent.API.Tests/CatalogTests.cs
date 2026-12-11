using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace PMIntelligent.API.Tests;

public sealed class CatalogTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task AnonymousCatalogRequestReturnsUnauthorized()
    {
        using var client = factory.CreateClient(new() { AllowAutoRedirect = false });
        using var response = await client.GetAsync("/api/products");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task AnonymousEmployeeCannotCreateProductOrFollowDirectLinks()
    {
        using var client = factory.CreateClient(new() { AllowAutoRedirect = false });
        using var create = await client.PostAsJsonAsync("/api/products", new
        {
            name = "Product",
            repositoryUrl = "https://github.com/company/repository",
            token = "test-token"
        });
        Assert.Equal(HttpStatusCode.Unauthorized, create.StatusCode);

        string product = $"/api/products/{Guid.NewGuid()}";
        foreach (string url in new[] { product, $"{product}/issues", $"{product}/issues/1" })
        {
            using var response = await client.GetAsync(url);
            Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        }
    }
}
