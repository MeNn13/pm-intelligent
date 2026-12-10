using System.Net;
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
}
