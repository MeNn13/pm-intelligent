using Aspire.Hosting.ApplicationModel;
using Aspire.Hosting.JavaScript;
using Aspire.Hosting.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace PMIntelligent.Aspire.Tests;

public sealed class AppHostTests
{
    [Fact]
    public async Task AppHostRegistersApiAndWebApp()
    {
        await using var builder = await DistributedApplicationTestingBuilder
            .CreateAsync<Projects.PMIntelligent_Aspire>();
        await using var app = await builder.BuildAsync();
        var resources = app.Services.GetRequiredService<DistributedApplicationModel>().Resources;

        Assert.Contains(resources, resource => resource is ProjectResource && resource.Name == "api");
        Assert.Contains(resources, resource => resource is ViteAppResource && resource.Name == "webapp");
    }
}
