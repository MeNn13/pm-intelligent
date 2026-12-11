using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Npgsql;
using PMIntelligent.API.Contracts;
using PMIntelligent.Application;
using Testcontainers.PostgreSql;
using Xunit;

namespace PMIntelligent.API.Tests;

public sealed class ProductConnectionTests
{
    [Fact]
    public async Task AdminCanRestoreIssueAccessWithAValidatedReplacementToken()
    {
        const string replacement = "replacement-fixture-token";
        const string rejected = "invalid-fixture-token";
        const string originalToken = "valid-fixture-token";
        await using var postgres = new PostgreSqlBuilder("postgres:18.3")
            .WithLabel("io.pm-intelligent.project", "pm-intelligent").Build();
        await postgres.StartAsync();
        using var original = new WebApplicationFactory<Program>();
        var github = new GitHubFixture();
        using var application = ConfigureApplication(original, postgres, github);
        await using var scope = application.Services.CreateAsyncScope();
        var identity = scope.ServiceProvider.GetRequiredService<ResolveEmployeeIdentity>();
        var adminId = await identity.ExecuteAsync("test", "admin", CancellationToken.None);
        var colleagueId = await identity.ExecuteAsync("test", "colleague", CancellationToken.None);
        using var admin = CreateClient(application, adminId);
        using var colleague = CreateClient(application, colleagueId);
        string product = await CreateProductAsync(admin, "Planning");
        string productUrl = $"/api/products/{product}";
        string connectionUrl = $"{productUrl}/connection";
        var before = (await admin.GetFromJsonAsync<ProductConnection>(productUrl))!;

        using var hidden = await colleague.PutAsJsonAsync(connectionUrl, new { token = replacement });
        Assert.Equal(HttpStatusCode.NotFound, hidden.StatusCode);
        foreach (string role in new[] { "reader", "editor" })
        {
            using var granted = await SetRoleAsync(admin, product, colleagueId, role);
            Assert.Equal(HttpStatusCode.NoContent, granted.StatusCode);
            using var forbidden = await colleague.PutAsJsonAsync(connectionUrl, new { token = replacement });
            Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);
        }

        using var invalid = await admin.PutAsJsonAsync(connectionUrl, new { token = " " });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        Assert.Equal(ProductErrorCode.InvalidToken, (await invalid.Content.ReadFromJsonAsync<ProductError>())!.Code);
        using var tooLong = await admin.PutAsJsonAsync(connectionUrl, new { token = new string('a', 512) + " " });
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
        Assert.Equal(ProductErrorCode.InvalidToken, (await tooLong.Content.ReadFromJsonAsync<ProductError>())!.Code);

        using var refused = await admin.PutAsJsonAsync(connectionUrl, new { token = rejected });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, refused.StatusCode);
        Assert.Equal(ProductErrorCode.GithubInvalidToken, (await refused.Content.ReadFromJsonAsync<ProductError>())!.Code);
        Assert.DoesNotContain(rejected, await refused.Content.ReadAsStringAsync());
        Assert.Equal(7, Assert.Single((await colleague.GetFromJsonAsync<IssuePage>($"{productUrl}/issues"))!.Issues).Number);

        github.AcceptedToken = replacement;
        using var expired = await colleague.GetAsync($"{productUrl}/issues");
        Assert.Equal(HttpStatusCode.BadGateway, expired.StatusCode);
        Assert.Equal(ProductErrorCode.GithubInvalidToken, (await expired.Content.ReadFromJsonAsync<ProductError>())!.Code);
        Assert.DoesNotContain(originalToken, await expired.Content.ReadAsStringAsync());
        using var rotated = await admin.PutAsJsonAsync(connectionUrl, new { token = replacement });
        Assert.Equal(HttpStatusCode.NoContent, rotated.StatusCode);
        Assert.Empty(await rotated.Content.ReadAsStringAsync());
        Assert.Equal(7, Assert.Single((await colleague.GetFromJsonAsync<IssuePage>($"{productUrl}/issues"))!.Issues).Number);

        string metadata = await admin.GetStringAsync(productUrl);
        Assert.DoesNotContain(originalToken, metadata);
        Assert.DoesNotContain(replacement, metadata);
        var after = (await admin.GetFromJsonAsync<ProductConnection>(productUrl))!;
        Assert.Equal(before.RepositoryUrl, after.RepositoryUrl);
        Assert.Equal(before.Role, after.Role);
        Assert.Equal(ProductRole.Editor, (await colleague.GetFromJsonAsync<ProductConnection>(productUrl))!.Role);

        await using var database = new NpgsqlConnection(postgres.GetConnectionString());
        await database.OpenAsync();
        await using var stored = new NpgsqlCommand("SELECT protected_token FROM repository_connections WHERE product_id = $1", database);
        _ = stored.Parameters.AddWithValue(Guid.Parse(product));
        string ciphertext = Assert.IsType<string>(await stored.ExecuteScalarAsync());
        Assert.DoesNotContain(originalToken, ciphertext);
        Assert.DoesNotContain(replacement, ciphertext);
    }

    [Fact]
    public async Task GitHubIssueStateLabelsAndAssigneesUseEditorPermissionsAndFieldConflicts()
    {
        await using var postgres = new PostgreSqlBuilder("postgres:18.3")
            .WithLabel("io.pm-intelligent.project", "pm-intelligent").Build();
        await postgres.StartAsync();
        using var original = new WebApplicationFactory<Program>();
        var github = new GitHubFixture { State = "open", Labels = ["bug"], Assignees = ["alice"] };
        using var application = ConfigureApplication(original, postgres, github);
        await using var scope = application.Services.CreateAsyncScope();
        var identity = scope.ServiceProvider.GetRequiredService<ResolveEmployeeIdentity>();
        var adminId = await identity.ExecuteAsync("test", "admin", CancellationToken.None);
        var editorId = await identity.ExecuteAsync("test", "editor", CancellationToken.None);
        using var admin = CreateClient(application, adminId);
        using var editor = CreateClient(application, editorId);
        string product = await CreateProductAsync(admin, "Planning");
        string issues = $"/api/products/{product}/issues";
        string url = $"{issues}/8";
        string options = $"{issues}/edit-options";
        var change = new
        {
            state = new { original = "open", value = "closed" },
            labels = new { original = new[] { "bug" }, value = new[] { "enhancement" } },
            assignees = new { original = new[] { "alice" }, value = new[] { "bob" } }
        };

        using var readerRole = await SetRoleAsync(admin, product, editorId, "reader");
        Assert.Equal(HttpStatusCode.NoContent, readerRole.StatusCode);
        using var forbidden = await editor.PatchAsJsonAsync(url, change);
        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);
        using var forbiddenOptions = await editor.GetAsync(options);
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenOptions.StatusCode);
        Assert.Equal("open", github.State);

        using var editorRole = await SetRoleAsync(admin, product, editorId, "editor");
        Assert.Equal(HttpStatusCode.NoContent, editorRole.StatusCode);
        var choices = await editor.GetFromJsonAsync<JsonElement>(options);
        Assert.Equal(@"[""bug"",""enhancement""]", choices.GetProperty("labels").GetRawText());
        Assert.Equal(@"[""alice"",""bob""]", choices.GetProperty("assignees").GetRawText());

        using var invalid = await editor.PatchAsJsonAsync(url, new { state = new { original = "open", value = 1 } });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        using var invalidLabels = await editor.PatchAsJsonAsync(url, new { labels = new { original = new[] { "bug" }, value = new string?[] { null } } });
        Assert.Equal(HttpStatusCode.BadRequest, invalidLabels.StatusCode);
        using var unknownLabel = await editor.PatchAsJsonAsync(url, new { labels = new { original = new[] { "bug" }, value = new[] { "unknown" } } });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, unknownLabel.StatusCode);

        github.OnReadingLabels = () => github.Labels = ["enhancement", "bug"];
        using var concurrent = await editor.PatchAsJsonAsync(url, new { change.labels });
        Assert.Equal(HttpStatusCode.Conflict, concurrent.StatusCode);
        Assert.Equal(new[] { "enhancement", "bug" }, github.Labels);
        github.OnReadingLabels = null;

        github.State = "closed";
        github.Labels = ["enhancement", "bug"];
        github.Assignees = ["alice", "bob"];
        using var conflict = await editor.PatchAsJsonAsync(url, change);
        Assert.Equal(HttpStatusCode.Conflict, conflict.StatusCode);
        var conflictBody = await conflict.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(conflictBody.GetProperty("stateChanged").GetBoolean());
        Assert.True(conflictBody.GetProperty("labelsChanged").GetBoolean());
        Assert.True(conflictBody.GetProperty("assigneesChanged").GetBoolean());
        Assert.Equal(@"[""enhancement"",""bug""]", conflictBody.GetProperty("current").GetProperty("labels").GetRawText());
        Assert.Equal(new[] { "alice", "bob" }, github.Assignees);

        var resolved = new
        {
            state = new { original = "closed", value = "open" },
            labels = new { original = new[] { "bug", "enhancement" }, value = Array.Empty<string>() },
            assignees = new { original = new[] { "Bob", "ALICE" }, value = Array.Empty<string>() }
        };
        github.IgnoreMetadata = true;
        using var ignored = await editor.PatchAsJsonAsync(url, resolved);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, ignored.StatusCode);
        var partial = (await ignored.Content.ReadFromJsonAsync<IssueEditError>())!.Current!;
        Assert.Equal(IssueState.Open, partial.State);
        Assert.Equal(new[] { "enhancement", "bug" }, partial.Labels);
        github.IgnoreMetadata = false;
        github.Description = "Updated directly in GitHub";
        using var reopened = await editor.PatchAsJsonAsync(url, new { resolved.labels, resolved.assignees });
        Assert.Equal(HttpStatusCode.OK, reopened.StatusCode);
        Assert.Equal("open", github.State);
        Assert.Empty(github.Labels);
        Assert.Empty(github.Assignees);
        Assert.Equal("Updated directly in GitHub", github.Description);
        Assert.Contains((await editor.GetFromJsonAsync<IssuePage>(issues))!.Issues, issue => issue.Number == 8);

        using var closed = await editor.PatchAsJsonAsync(url, new
        {
            change.state,
            labels = new { original = Array.Empty<string>(), change.labels.value },
            assignees = new { original = Array.Empty<string>(), change.assignees.value }
        });
        Assert.Equal(HttpStatusCode.OK, closed.StatusCode);
        Assert.Equal("closed", github.State);
        Assert.Equal("enhancement", Assert.Single(github.Labels));
        Assert.Equal("bob", Assert.Single(github.Assignees));
        Assert.DoesNotContain((await editor.GetFromJsonAsync<IssuePage>(issues))!.Issues, issue => issue.Number == 8);
        Assert.Equal(8, Assert.Single((await editor.GetFromJsonAsync<IssuePage>($"{issues}?state=closed"))!.Issues).Number);
    }

    [Fact]
    public async Task GitHubEditsRequireWriteAccessAndPreserveConcurrentChanges()
    {
        await using var postgres = new PostgreSqlBuilder("postgres:18.3")
            .WithLabel("io.pm-intelligent.project", "pm-intelligent").Build();
        await postgres.StartAsync();
        using var original = new WebApplicationFactory<Program>();
        var github = new GitHubFixture();
        using var application = ConfigureApplication(original, postgres, github);
        await using var scope = application.Services.CreateAsyncScope();
        var identity = scope.ServiceProvider.GetRequiredService<ResolveEmployeeIdentity>();
        var adminId = await identity.ExecuteAsync("test", "admin", CancellationToken.None);
        var editorId = await identity.ExecuteAsync("test", "editor", CancellationToken.None);
        using var admin = CreateClient(application, adminId);
        using var editor = CreateClient(application, editorId);
        string product = await CreateProductAsync(admin, "Planning");
        string url = $"/api/products/{product}/issues/8";
        var change = new { title = new { original = "Release", value = "Release planning" } };

        using var hidden = await editor.PatchAsJsonAsync(url, change);
        Assert.Equal(HttpStatusCode.NotFound, hidden.StatusCode);
        using var readerRole = await SetRoleAsync(admin, product, editorId, "reader");
        Assert.Equal(HttpStatusCode.NoContent, readerRole.StatusCode);
        using var forbidden = await editor.PatchAsJsonAsync(url, change);
        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);
        Assert.Equal("Release", (await editor.GetFromJsonAsync<IssueDetail>(url))!.Title);

        using var editorRole = await SetRoleAsync(admin, product, editorId, "editor");
        Assert.Equal(HttpStatusCode.NoContent, editorRole.StatusCode);
        github.Description = "Updated directly in GitHub";
        using var saved = await editor.PatchAsJsonAsync(url, change);
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var confirmed = (await saved.Content.ReadFromJsonAsync<IssueDetail>())!;
        Assert.Equal("Release planning", confirmed.Title);
        Assert.Equal("Updated directly in GitHub", confirmed.Description);

        using var conflict = await editor.PatchAsJsonAsync(url, new
        {
            title = new { original = "Release", value = "My draft" },
            description = new { original = "Updated directly in GitHub", value = "Unsent draft" }
        });
        Assert.Equal(HttpStatusCode.Conflict, conflict.StatusCode);
        var conflictBody = await conflict.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("issueEditConflict", conflictBody.GetProperty("code").GetString());
        Assert.True(conflictBody.GetProperty("titleChanged").GetBoolean());
        Assert.False(conflictBody.GetProperty("descriptionChanged").GetBoolean());
        Assert.Equal("Release planning", conflictBody.GetProperty("current").GetProperty("title").GetString());
        Assert.Equal("Updated directly in GitHub", (await editor.GetFromJsonAsync<IssueDetail>(url))!.Description);

        var resolved = new
        {
            title = new { original = "Release planning", value = "My draft" },
            description = new { original = "Updated directly in GitHub", value = "" }
        };
        github.WriteFailure = HttpStatusCode.Forbidden;
        using var rejected = await editor.PatchAsJsonAsync(url, resolved);
        Assert.Equal(HttpStatusCode.BadGateway, rejected.StatusCode);
        Assert.Equal("Release planning", (await editor.GetFromJsonAsync<IssueDetail>(url))!.Title);

        using var unchanged = await editor.PatchAsJsonAsync(url, new { title = new { original = "Release", value = "Release" } });
        Assert.Equal(HttpStatusCode.OK, unchanged.StatusCode);

        github.WriteFailure = HttpStatusCode.UnprocessableEntity;
        using var invalidAtTracker = await editor.PatchAsJsonAsync(url, resolved);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, invalidAtTracker.StatusCode);
        Assert.Equal(IssueEditErrorCode.GithubIssueEditRejected, (await invalidAtTracker.Content.ReadFromJsonAsync<IssueEditError>())!.Code);

        github.WriteFailure = null;
        using var retried = await editor.PatchAsJsonAsync(url, resolved);
        Assert.Equal(HttpStatusCode.OK, retried.StatusCode);
        var actual = (await editor.GetFromJsonAsync<IssueDetail>(url))!;
        Assert.Equal("My draft", actual.Title);
        Assert.True(string.IsNullOrEmpty(actual.Description));
        using var invalid = await editor.PatchAsJsonAsync(url, new { title = new { original = "My draft", value = " " } });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        using var pullRequest = await editor.PatchAsJsonAsync($"/api/products/{product}/issues/9", change);
        Assert.Equal(HttpStatusCode.NotFound, pullRequest.StatusCode);

        string secondProduct = await CreateProductAsync(editor, "Another product with the same repository");
        github.WriteDelay = TimeSpan.FromMilliseconds(250);
        var updates = await Task.WhenAll(
            admin.PatchAsJsonAsync(url, new { description = new { original = "", value = "Admin draft" } }),
            editor.PatchAsJsonAsync($"/api/products/{secondProduct}/issues/8",
                new { description = new { original = "", value = "Editor draft" } }));
        using var first = updates[0];
        using var second = updates[1];
        var winner = Assert.Single(updates, update => update.StatusCode == HttpStatusCode.OK);
        var loser = Assert.Single(updates, update => update.StatusCode == HttpStatusCode.Conflict);
        var descriptionConflict = await loser.Content.ReadFromJsonAsync<IssueEditConflict>();
        Assert.True(descriptionConflict!.DescriptionChanged);
        Assert.False(descriptionConflict.TitleChanged);
        Assert.Equal((await winner.Content.ReadFromJsonAsync<IssueDetail>())!.Description, descriptionConflict.Current.Description);
    }

    [Theory]
    [InlineData("https://gitlab.com")]
    [InlineData("https://git.company.test:8443")]
    [InlineData("https://git.company.test:8443/tools/~gitlab")]
    public async Task EmployeesReadAndEditIssuesInNestedGitLabProject(string serverUrl)
    {
        await using var postgres = new PostgreSqlBuilder("postgres:18.3")
            .WithLabel("io.pm-intelligent.project", "pm-intelligent").Build();
        await postgres.StartAsync();
        using var original = new WebApplicationFactory<Program>();
        using var configured = ConfigureApplication(original, postgres);
        var gitlab = new GitLabFixture(new Uri(serverUrl));
        using var application = configured.WithWebHostBuilder(builder =>
        {
            _ = builder.UseSetting("GitLab:AllowedBaseUrls:0", "https://git.company.test:8443");
            _ = builder.UseSetting("GitLab:AllowedBaseUrls:1", "https://git.company.test:8443/tools/~gitlab");
            _ = builder.ConfigureServices(services => services.AddHttpClient("GitLabIssues")
                .ConfigurePrimaryHttpMessageHandler(() => gitlab));
        });
        await using var scope = application.Services.CreateAsyncScope();
        var identity = scope.ServiceProvider.GetRequiredService<ResolveEmployeeIdentity>();
        var creator = await identity.ExecuteAsync("test", "creator", CancellationToken.None);
        var colleague = await identity.ExecuteAsync("test", "colleague", CancellationToken.None);
        using var client = CreateClient(application, creator);
        using var reader = CreateClient(application, colleague);
        const string token = "valid-fixture-token";
        string repositoryUrl = $"{serverUrl}/acme/platform/planning";

        using var invalid = await client.PostAsJsonAsync("/api/products",
            new { name = "Planning", repositoryUrl, token = "expired-fixture-token" });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, invalid.StatusCode);
        var error = (await invalid.Content.ReadFromJsonAsync<ProductError>())!;
        Assert.Equal(ProductErrorCode.GithubInvalidToken, error.Code);
        Assert.Equal(ProductErrorProvider.Gitlab, error.Provider);
        Assert.DoesNotContain("expired-fixture-token", await invalid.Content.ReadAsStringAsync());
        Assert.Empty((await client.GetFromJsonAsync<CatalogProduct[]>("/api/products"))!);

        using var created = await client.PostAsJsonAsync("/api/products", new { name = "Planning", repositoryUrl, token });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        Assert.DoesNotContain(token, await created.Content.ReadAsStringAsync());
        var product = (await created.Content.ReadFromJsonAsync<ProductConnection>())!;
        Assert.Equal(repositoryUrl, product.RepositoryUrl);
        Assert.Equal(ProductRole.Admin, product.Role);
        string url = $"/api/products/{product.Id}";
        using var forbidden = await reader.GetAsync($"{url}/issues/8");
        Assert.Equal(HttpStatusCode.NotFound, forbidden.StatusCode);
        using var grant = await SetRoleAsync(client, product.Id, colleague, "reader");
        Assert.True(grant.IsSuccessStatusCode);

        var open = (await reader.GetFromJsonAsync<IssuePage>($"{url}/issues"))!;
        Assert.Equal(7, Assert.Single(open.Issues).Number);
        Assert.True(open.HasNextPage);
        var second = (await reader.GetFromJsonAsync<IssuePage>($"{url}/issues?page=2"))!;
        Assert.Equal(9, Assert.Single(second.Issues).Number);
        Assert.False(second.HasNextPage);
        var closed = (await reader.GetFromJsonAsync<IssuePage>($"{url}/issues?state=closed"))!;
        Assert.Equal(8, Assert.Single(closed.Issues).Number);

        var issue = (await reader.GetFromJsonAsync<IssueDetail>($"{url}/issues/8"))!;
        Assert.Equal(8, issue.Number);
        Assert.Equal(IssueState.Closed, issue.State);
        Assert.Equal("Confirm release date", issue.Description);
        Assert.Equal($"{repositoryUrl}/-/issues/8", issue.Url);
        Assert.Equal(new[] { "bug" }, issue.Labels);
        Assert.Equal(new[] { "alice" }, issue.Assignees);
        string issueUrl = $"{url}/issues/8";
        string optionsUrl = $"{url}/issues/edit-options";
        var title = new { original = issue.Title, value = "  Release planning  " };
        using var forbiddenEdit = await reader.PatchAsJsonAsync(issueUrl, new { title });
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenEdit.StatusCode);
        using var forbiddenOptions = await reader.GetAsync(optionsUrl);
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenOptions.StatusCode);
        Assert.Equal("Release", gitlab.Title);

        using var grantEditor = await SetRoleAsync(client, product.Id, colleague, "editor");
        Assert.Equal(HttpStatusCode.NoContent, grantEditor.StatusCode);
        var options = (await reader.GetFromJsonAsync<IssueEditOptions>(optionsUrl))!;
        Assert.Equal(new[] { "bug", "Bug" }, options.Labels);
        Assert.Equal(new[] { "alice", "bob" }, options.Assignees);

        gitlab.Description = "Updated directly in GitLab";
        var state = new { original = "closed", value = "open" };
        var labels = new { original = new[] { "bug" }, value = new[] { "Bug" } };
        var assignees = new { original = new[] { "alice" }, value = new[] { "bob" } };
        using var reopened = await reader.PatchAsJsonAsync(issueUrl, new { title, state, labels, assignees });
        Assert.Equal(HttpStatusCode.OK, reopened.StatusCode);
        Assert.Equal("Release planning", gitlab.Title);
        Assert.Equal("Updated directly in GitLab", gitlab.Description);
        Assert.Equal("opened", gitlab.State);
        Assert.Equal(new[] { "Bug" }, gitlab.Labels);
        Assert.Equal(new[] { 22 }, gitlab.AssigneeIds);

        using var conflict = await reader.PatchAsJsonAsync(issueUrl, new
        {
            description = new { original = issue.Description, value = "My draft" },
            state = new { original = "open", value = "closed" }
        });
        Assert.Equal(HttpStatusCode.Conflict, conflict.StatusCode);
        var conflictBody = (await conflict.Content.ReadFromJsonAsync<IssueEditConflict>())!;
        Assert.True(conflictBody.DescriptionChanged);
        Assert.Equal("Updated directly in GitLab", conflictBody.Current.Description);
        Assert.Equal("opened", gitlab.State);

        var resolved = new
        {
            description = new { original = conflictBody.Current.Description, value = "My draft\r\n" },
            state = new { original = "open", value = "closed" },
            labels = new { original = new[] { "Bug" }, value = Array.Empty<string>() },
            assignees = new { original = new[] { "bob" }, value = Array.Empty<string>() }
        };
        gitlab.DenyWrite = true;
        using var rejected = await client.PatchAsJsonAsync(issueUrl, resolved);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, rejected.StatusCode);
        var rejectedBody = (await rejected.Content.ReadFromJsonAsync<IssueEditError>())!;
        Assert.Equal(IssueEditErrorCode.GithubIssueEditRejected, rejectedBody.Code);
        Assert.Equal(IssueEditErrorProvider.Gitlab, rejectedBody.Provider);
        Assert.Equal("Updated directly in GitLab", gitlab.Description);
        gitlab.DenyWrite = false;
        using var closedAgain = await client.PatchAsJsonAsync(issueUrl, resolved);
        Assert.Equal(HttpStatusCode.OK, closedAgain.StatusCode);
        Assert.Equal("My draft", gitlab.Description);
        Assert.Equal("closed", gitlab.State);
        Assert.Empty(gitlab.Labels);
        Assert.Empty(gitlab.AssigneeIds);

        using var unknownLabel = await reader.PatchAsJsonAsync(issueUrl,
            new { labels = new { original = Array.Empty<string>(), value = new[] { "BUG" } } });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, unknownLabel.StatusCode);
        Assert.Empty(gitlab.Labels);
        using var conflictWithUnknownLabel = await reader.PatchAsJsonAsync(issueUrl, new
        {
            title,
            labels = new { original = Array.Empty<string>(), value = new[] { "BUG" } }
        });
        Assert.Equal(HttpStatusCode.Conflict, conflictWithUnknownLabel.StatusCode);
        Assert.True((await conflictWithUnknownLabel.Content.ReadFromJsonAsync<IssueEditConflict>())!.TitleChanged);
        using var unknownAssignee = await reader.PatchAsJsonAsync(issueUrl,
            new { assignees = new { original = Array.Empty<string>(), value = new[] { "unknown" } } });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, unknownAssignee.StatusCode);
        Assert.Empty(gitlab.AssigneeIds);

        gitlab.SingleAssigneeOnly = true;
        using var incomplete = await reader.PatchAsJsonAsync(issueUrl, new
        {
            assignees = new { original = Array.Empty<string>(), value = new[] { "alice", "bob" } }
        });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, incomplete.StatusCode);
        var incompleteBody = (await incomplete.Content.ReadFromJsonAsync<IssueEditError>())!;
        Assert.Equal(IssueEditErrorCode.GithubIssueEditRejected, incompleteBody.Code);
        Assert.Equal(IssueEditErrorProvider.Gitlab, incompleteBody.Provider);
        Assert.Equal(new[] { "alice" }, incompleteBody.Current!.Assignees);

        gitlab.SingleAssigneeOnly = false;
        gitlab.AssigneeIds = [44];
        using var keepExisting = await reader.PatchAsJsonAsync(issueUrl, new
        {
            assignees = new { original = new[] { "guest" }, value = new[] { "guest", "bob" } }
        });
        Assert.Equal(HttpStatusCode.OK, keepExisting.StatusCode);
        Assert.Equal(new[] { 44, 22 }, gitlab.AssigneeIds);

        using var descriptionWithQuickAction = await reader.PatchAsJsonAsync(issueUrl, new
        {
            description = new { original = "My draft", value = "New description\n/close" }
        });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, descriptionWithQuickAction.StatusCode);
        Assert.True((await descriptionWithQuickAction.Content.ReadFromJsonAsync<IssueEditError>())!.DescriptionContainsQuickActions);
        Assert.Equal("My draft", gitlab.Description);
        using var missing = await reader.GetAsync($"{url}/issues/99");
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    [Fact]
    public async Task EmployeeConnectsRepositoryAndReadsIssuesWithProductMembership()
    {
        await using var postgres = new PostgreSqlBuilder("postgres:18.3")
            .WithLabel("io.pm-intelligent.project", "pm-intelligent").Build();
        await postgres.StartAsync();
        await using var database = NpgsqlDataSource.Create(postgres.GetConnectionString());
        var creator = Guid.NewGuid();
        var colleague = Guid.NewGuid();

        using var original = new WebApplicationFactory<Program>();
        using var application = ConfigureApplication(original, postgres);

        using var client = CreateClient(application, creator);
        using var outsider = CreateClient(application, colleague);
        await using var employees = database.CreateCommand(
            "INSERT INTO employees (id, issuer, subject) VALUES ($1, 'test', 'creator'), ($2, 'test', 'colleague')");
        _ = employees.Parameters.AddWithValue(creator);
        _ = employees.Parameters.AddWithValue(colleague);
        _ = await employees.ExecuteNonQueryAsync();

        var concurrentSignIns = await Task.WhenAll(Enumerable.Range(0, 8).Select(async _ =>
        {
            await using var scope = application.Services.CreateAsyncScope();
            var identity = scope.ServiceProvider.GetRequiredService<ResolveEmployeeIdentity>();
            return await identity.ExecuteAsync("test", "concurrent-employee", CancellationToken.None);
        }));
        _ = Assert.Single(concurrentSignIns.Distinct());

        const string repository = "https://github.com/acme/planning";
        const string token = "valid-fixture-token";

        using var malformedJson = new StringContent("{", null, "application/json");
        using var malformed = await client.PostAsync("/api/products", malformedJson);
        Assert.Equal(HttpStatusCode.BadRequest, malformed.StatusCode);
        Assert.Contains("\"code\":\"invalidRequest\"", await malformed.Content.ReadAsStringAsync());
        using var plainBody = new StringContent("product");
        using var unsupported = await client.PostAsync("/api/products", plainBody);
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, unsupported.StatusCode);
        Assert.Contains("\"code\":\"unsupportedMediaType\"", await unsupported.Content.ReadAsStringAsync());

        using var invalidUrl = await client.PostAsJsonAsync("/api/products",
            new { name = "Planning", repositoryUrl = "https://github.com.example/acme/planning", token });
        Assert.Equal(HttpStatusCode.BadRequest, invalidUrl.StatusCode);
        Assert.Contains("\"code\":\"invalidRepositoryUrl\"", await invalidUrl.Content.ReadAsStringAsync());

        using var invalid = await client.PostAsJsonAsync("/api/products",
            new { name = "Planning", repositoryUrl = repository, token = "invalid-fixture-token" });
        Assert.Equal(HttpStatusCode.UnprocessableEntity, invalid.StatusCode);
        Assert.Contains("\"code\":\"githubInvalidToken\"", await invalid.Content.ReadAsStringAsync());
        Assert.DoesNotContain("invalid-fixture-token", await invalid.Content.ReadAsStringAsync());
        Assert.Empty((await client.GetFromJsonAsync<CatalogProduct[]>("/api/products"))!);

        using var created = await client.PostAsJsonAsync("/api/products",
            new { name = "Planning", repositoryUrl = repository, token });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        Assert.DoesNotContain(token, await created.Content.ReadAsStringAsync());
        var product = (await created.Content.ReadFromJsonAsync<ProductConnection>())!;
        Assert.Equal(repository, product.RepositoryUrl);
        Assert.Equal(product.Id, Assert.Single((await client.GetFromJsonAsync<CatalogProduct[]>("/api/products"))!).Id);
        string url = $"/api/products/{product.Id}";
        Assert.Equal(url, created.Headers.Location!.OriginalString);

        using var badPage = await client.GetAsync($"{url}/issues?page=invalid");
        Assert.Equal(HttpStatusCode.BadRequest, badPage.StatusCode);
        Assert.Contains("\"code\":\"invalidRequest\"", await badPage.Content.ReadAsStringAsync());
        using var badState = await client.GetAsync($"{url}/issues?state=all");
        Assert.Equal(HttpStatusCode.BadRequest, badState.StatusCode);
        Assert.Contains("\"code\":\"invalidIssuePage\"", await badState.Content.ReadAsStringAsync());

        // The connection's credential is encrypted at rest.
        await using var stored = database.CreateCommand("""
            SELECT role, protected_token FROM product_memberships
            JOIN repository_connections USING (product_id)
            WHERE product_id = $1 AND employee_id = $2
            """);
        _ = stored.Parameters.AddWithValue(Guid.Parse(product.Id));
        _ = stored.Parameters.AddWithValue(creator);
        await using (var row = await stored.ExecuteReaderAsync())
        {
            Assert.True(await row.ReadAsync());
            Assert.Equal("admin", row.GetString(0));
            Assert.DoesNotContain(token, row.GetString(1));
        }

        foreach (string path in new[] { url, $"{url}/issues", $"{url}/issues/7" })
        {
            using var forbidden = await outsider.GetAsync(path);
            Assert.Equal(HttpStatusCode.NotFound, forbidden.StatusCode);
        }

        using var metadata = await client.GetAsync(url);
        Assert.Equal(HttpStatusCode.OK, metadata.StatusCode);
        Assert.DoesNotContain("token", await metadata.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
        var open = (await client.GetFromJsonAsync<IssuePage>($"{url}/issues"))!;
        Assert.Equal(7, Assert.Single(open.Issues).Number);
        Assert.True(open.HasNextPage);

        var second = (await client.GetFromJsonAsync<IssuePage>($"{url}/issues?state=open&page=2"))!;
        Assert.Empty(second.Issues);
        Assert.False(second.HasNextPage);
        var closed = (await client.GetFromJsonAsync<IssuePage>($"{url}/issues?state=closed"))!;
        Assert.Equal(8, Assert.Single(closed.Issues).Number);

        using var issue = await client.GetAsync($"{url}/issues/8");
        Assert.Equal(HttpStatusCode.OK, issue.StatusCode);
        string issueJson = await issue.Content.ReadAsStringAsync();
        Assert.Contains("\"state\":\"closed\"", issueJson);
        var detail = (await issue.Content.ReadFromJsonAsync<IssueDetail>())!;
        Assert.Equal("Confirm release date", detail.Description);
        Assert.Equal($"{repository}/issues/8", detail.Url);
        using var pullRequest = await client.GetAsync($"{url}/issues/9");
        Assert.Equal(HttpStatusCode.NotFound, pullRequest.StatusCode);
        using var missing = await client.GetAsync($"{url}/issues/99");
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        using var failed = await client.GetAsync($"{url}/issues?state=closed&page=2");
        Assert.Equal(HttpStatusCode.BadGateway, failed.StatusCode);
        Assert.Contains("\"code\":\"githubRateLimited\"", await failed.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task AdminManagesEmployeeAccessIndependentlyInEachProduct()
    {
        await using var postgres = new PostgreSqlBuilder("postgres:18.3")
            .WithLabel("io.pm-intelligent.project", "pm-intelligent").Build();
        await postgres.StartAsync();
        using var original = new WebApplicationFactory<Program>();
        using var application = ConfigureApplication(original, postgres);
        await using var scope = application.Services.CreateAsyncScope();
        var identity = scope.ServiceProvider.GetRequiredService<ResolveEmployeeIdentity>();
        var adminId = await identity.ExecuteAsync("test", "admin", CancellationToken.None);
        var employeeId = await identity.ExecuteAsync("test", "another-subject", "colleague", "Test Colleague", CancellationToken.None);
        using var admin = CreateClient(application, adminId);
        using var employee = CreateClient(application, employeeId);
        string first = await CreateProductAsync(admin, "Planning");
        string second = await CreateProductAsync(admin, "Delivery");
        string third = await CreateProductAsync(admin, "Private");

        using var directory = await admin.GetAsync($"/api/products/{first}/access/employees?q=COLLEAGUE");
        Assert.Equal(HttpStatusCode.OK, directory.StatusCode);
        var colleague = Assert.Single((await directory.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
        Assert.Equal(employeeId, colleague.GetProperty("id").GetGuid());
        Assert.Equal("colleague", colleague.GetProperty("username").GetString());
        Assert.Equal("Test Colleague", colleague.GetProperty("name").GetString());

        using var invalidSearch = await admin.GetAsync($"/api/products/{first}/access/employees?q=%20");
        Assert.Equal(HttpStatusCode.BadRequest, invalidSearch.StatusCode);
        using var invalidRole = await admin.PutAsJsonAsync($"/api/products/{first}/access/{employeeId}", new { role = 99 });
        Assert.Equal(HttpStatusCode.BadRequest, invalidRole.StatusCode);

        using var editor = await SetRoleAsync(admin, first, employeeId, "editor");
        using var reader = await SetRoleAsync(admin, second, employeeId, "reader");
        Assert.Equal(HttpStatusCode.NoContent, editor.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, reader.StatusCode);
        var existingEmployee = await admin.GetFromJsonAsync<ProductEmployee[]>($"/api/products/{first}/access/employees?q=colleague");
        Assert.Empty(existingEmployee!);
        Assert.Equal("editor", (await employee.GetFromJsonAsync<JsonElement>($"/api/products/{first}")).GetProperty("role").GetString());
        Assert.Equal("reader", (await employee.GetFromJsonAsync<JsonElement>($"/api/products/{second}")).GetProperty("role").GetString());

        foreach (string product in new[] { first, second })
        {
            using var issues = await employee.GetAsync($"/api/products/{product}/issues");
            Assert.Equal(HttpStatusCode.OK, issues.StatusCode);
            using var members = await employee.GetAsync($"/api/products/{product}/access");
            using var search = await employee.GetAsync($"/api/products/{product}/access/employees?q=admin");
            using var escalation = await SetRoleAsync(employee, product, employeeId, "admin");
            using var forbiddenRevoke = await employee.DeleteAsync($"/api/products/{product}/access/{adminId}");
            Assert.All(new[] { members, search, escalation, forbiddenRevoke },
                response => Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode));
        }

        using var unknown = await SetRoleAsync(admin, first, Guid.NewGuid(), "reader");
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
        using var downgrade = await SetRoleAsync(admin, first, employeeId, "reader");
        Assert.Equal(HttpStatusCode.NoContent, downgrade.StatusCode);
        var updated = (await admin.GetFromJsonAsync<JsonElement>($"/api/products/{first}/access")).EnumerateArray()
            .Single(member => member.GetProperty("employee").GetProperty("id").GetGuid() == employeeId);
        Assert.Equal("reader", updated.GetProperty("role").GetString());

        using var revoked = await admin.DeleteAsync($"/api/products/{first}/access/{employeeId}");
        Assert.Equal(HttpStatusCode.NoContent, revoked.StatusCode);
        Assert.Equal(second, Assert.Single((await employee.GetFromJsonAsync<CatalogProduct[]>("/api/products"))!).Id);
        foreach (string product in new[] { first, third })
        {
            foreach (string suffix in new[] { "", "/issues", "/issues/8", "/access", "/access/employees?q=admin" })
            {
                using var denied = await employee.GetAsync($"/api/products/{product}{suffix}");
                Assert.Equal(HttpStatusCode.NotFound, denied.StatusCode);
            }
        }
    }

    [Fact]
    public async Task ConcurrentDemotionAndRevocationLeaveAnAdmin()
    {
        await using var postgres = new PostgreSqlBuilder("postgres:18.3")
            .WithLabel("io.pm-intelligent.project", "pm-intelligent").Build();
        await postgres.StartAsync();
        using var original = new WebApplicationFactory<Program>();
        using var application = ConfigureApplication(original, postgres);
        await using var scope = application.Services.CreateAsyncScope();
        var identity = scope.ServiceProvider.GetRequiredService<ResolveEmployeeIdentity>();
        var firstId = await identity.ExecuteAsync("test", "first", CancellationToken.None);
        var secondId = await identity.ExecuteAsync("test", "second", CancellationToken.None);
        using var first = CreateClient(application, firstId);
        using var second = CreateClient(application, secondId);
        string product = await CreateProductAsync(first, "Planning");
        string url = $"/api/products/{product}/access";

        using var lastDemotion = await SetRoleAsync(first, product, firstId, "editor");
        using var lastRevocation = await first.DeleteAsync($"{url}/{firstId}");
        Assert.Equal(HttpStatusCode.Conflict, lastDemotion.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, lastRevocation.StatusCode);
        using var grant = await SetRoleAsync(first, product, secondId, "admin");
        Assert.Equal(HttpStatusCode.NoContent, grant.StatusCode);

        var requests = await Task.WhenAll(SetRoleAsync(first, product, firstId, "editor"),
            second.DeleteAsync($"{url}/{secondId}"));
        using var demotion = requests[0];
        using var revocation = requests[1];
        var conflict = Assert.Single(requests, response => response.StatusCode == HttpStatusCode.Conflict);
        Assert.Contains("\"code\":\"lastProductAdmin\"", await conflict.Content.ReadAsStringAsync());
        _ = Assert.Single(requests, response => response.StatusCode == HttpStatusCode.NoContent);

        var remaining = conflict == demotion ? first : second;
        var members = await remaining.GetFromJsonAsync<JsonElement>(url);
        _ = Assert.Single(members.EnumerateArray(), member => member.GetProperty("role").GetString() == "admin");
    }

    private static Task<HttpResponseMessage> SetRoleAsync(HttpClient client, string productId, Guid employeeId, string role) =>
        client.PutAsJsonAsync($"/api/products/{productId}/access/{employeeId}", new { role });

    private static async Task<string> CreateProductAsync(HttpClient client, string name)
    {
        using var created = await client.PostAsJsonAsync("/api/products", new
        {
            name,
            repositoryUrl = "https://github.com/acme/planning",
            token = "valid-fixture-token"
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        return (await created.Content.ReadFromJsonAsync<ProductConnection>())!.Id;
    }

    private static WebApplicationFactory<Program> ConfigureApplication(WebApplicationFactory<Program> original,
        PostgreSqlContainer postgres, GitHubFixture? github = null) => original.WithWebHostBuilder(builder =>
    {
        _ = builder.UseSetting("Catalog:MigrateOnStartup", "true");
        _ = builder.UseSetting("ConnectionStrings:catalog", postgres.GetConnectionString());
        _ = builder.ConfigureServices(services =>
        {
            _ = services.AddAuthentication("TestEmployee").AddScheme<AuthenticationSchemeOptions, EmployeeAuthentication>(
                "TestEmployee", _ => { });
            _ = services.AddHttpClient("GitHubIssues").ConfigurePrimaryHttpMessageHandler(() => github ?? new GitHubFixture());
        });
    });

    private static HttpClient CreateClient(WebApplicationFactory<Program> application, Guid employeeId)
    {
        var client = application.CreateClient();
        client.DefaultRequestHeaders.Add("X-Test-Employee", employeeId.ToString());
        return client;
    }

    private sealed class EmployeeAuthentication(IOptionsMonitor<AuthenticationSchemeOptions> options,
        ILoggerFactory logger, UrlEncoder encoder) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            var identity = new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, Request.Headers["X-Test-Employee"].ToString())], Scheme.Name);
            return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name)));
        }
    }

    private sealed class GitHubFixture : HttpMessageHandler
    {
        public string AcceptedToken { get; set; } = "valid-fixture-token";
        public string Title { get; private set; } = "Release";
        public string Description { get; set; } = "Confirm release date";
        public string State { get; set; } = "closed";
        public string[] Labels { get; set; } = [];
        public string[] Assignees { get; set; } = [];
        public bool IgnoreMetadata { get; set; }
        public Action? OnReadingLabels { get; set; }
        public HttpStatusCode? WriteFailure { get; set; }
        public TimeSpan WriteDelay { get; set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            const string open = """{"number":7,"title":"Planning","state":"open"}""";
            const string pullRequest = """{"number":9,"title":"Code change","state":"open","pull_request":{}}""";

            var uri = request.RequestUri!;
            Assert.Equal("api.github.com", uri.Host);
            const string repository = "/repos/acme/planning/";
            Assert.StartsWith(repository, uri.AbsolutePath);
            Assert.Equal("Bearer", request.Headers.Authorization?.Scheme);
            if (request.Method == HttpMethod.Get)
            {
                Assert.True(request.Headers.CacheControl?.NoCache);
            }
            if (request.Headers.Authorization?.Parameter != AcceptedToken)
            {
                return new HttpResponseMessage(HttpStatusCode.Unauthorized)
                {
                    Content = new StringContent("invalid-fixture-token")
                };
            }

            string path = uri.AbsolutePath[repository.Length..];
            if (path == "labels" && uri.Query == "?per_page=100&page=1")
            {
                OnReadingLabels?.Invoke();
                var first = Json("""[{"name":"bug"}]""");
                first.Headers.Add("Link", """<https://api.github.com/repos/acme/planning/labels?per_page=100&page=2>; rel="next" """);
                return first;
            }
            if (path == "labels" && uri.Query == "?per_page=100&page=2")
            {
                return Json("""[{"name":"enhancement"},{"name":"archived","archived_at":"2026-10-01T00:00:00Z"}]""");
            }
            if (path == "assignees" && uri.Query == "?per_page=100&page=1")
            {
                return Json("""[{"login":"alice"},{"login":"bob"}]""");
            }
            if (request.Method == HttpMethod.Patch)
            {
                Assert.Equal("issues/8", path);
                if (WriteFailure is { } failure)
                {
                    return new HttpResponseMessage(failure);
                }
                var patch = await request.Content!.ReadFromJsonAsync<JsonElement>(cancellationToken);
                await Task.Delay(WriteDelay, cancellationToken);
                foreach (var field in patch.EnumerateObject())
                {
                    switch (field.Name)
                    {
                        case "title": Title = field.Value.GetString()!; break;
                        case "body": Description = field.Value.GetString()!; break;
                        case "state": State = field.Value.GetString()!; break;
                        case "labels" when !IgnoreMetadata: Labels = field.Value.Deserialize<string[]>()!; break;
                        case "assignees" when !IgnoreMetadata: Assignees = field.Value.Deserialize<string[]>()!; break;
                        case "labels" or "assignees": break;
                        default: Assert.Fail($"Unexpected GitHub patch field {field.Name}"); break;
                    }
                }
            }

            string editable = JsonSerializer.Serialize(new
            {
                number = 8,
                title = Title,
                state = State,
                body = Description,
                labels = Labels.Select(name => new { name }),
                assignees = Assignees.Select(login => new { login })
            });
            var response = (path, uri.Query) switch
            {
                ("issues", "?state=open&per_page=30&page=1") => Json(State == "open" ? $"[{open},{pullRequest},{editable}]" : $"[{open},{pullRequest}]"),
                ("issues", "?state=open&per_page=30&page=2") => Json($"[{pullRequest}]"),
                ("issues", "?state=closed&per_page=30&page=1") => Json(State == "closed" ? $"[{editable}]" : "[]"),
                ("issues", "?state=closed&per_page=30&page=2") => new HttpResponseMessage(HttpStatusCode.TooManyRequests),
                ("issues/8", "") => Json(editable),
                ("issues/9", "") => Json(pullRequest),
                _ => new HttpResponseMessage(HttpStatusCode.NotFound)
            };
            if (uri.Query == "?state=open&per_page=30&page=1")
            {
                response.Headers.Add("Link", """<https://api.github.com/repositories/123/issues?page=2>; rel="next", <https://api.github.com/repositories/123/issues?page=2>; rel="last" """);
            }
            return response;
        }

        private static HttpResponseMessage Json(string content) => new(HttpStatusCode.OK)
        {
            Content = new StringContent(content, null, "application/json")
        };
    }

    private sealed class GitLabFixture(Uri server) : HttpMessageHandler
    {
        public string Title { get; private set; } = "Release";
        public string Description { get; set; } = "Confirm release date";
        public string State { get; private set; } = "closed";
        public string[] Labels { get; private set; } = ["bug"];
        public int[] AssigneeIds { get; set; } = [11];
        public bool DenyWrite { get; set; }
        public bool SingleAssigneeOnly { get; set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            string path = $"{server.AbsolutePath.TrimEnd('/')}/api/v4/projects/acme%2Fplatform%2Fplanning/";
            const string first = """{"id":7000,"iid":7,"title":"Planning","state":"opened"}""";
            const string second = """{"id":9000,"iid":9,"title":"Roadmap","state":"opened"}""";
            var uri = request.RequestUri!;
            Assert.Equal(server.GetLeftPart(UriPartial.Authority), uri.GetLeftPart(UriPartial.Authority));
            Assert.StartsWith(path, uri.AbsolutePath);
            if (Assert.Single(request.Headers.GetValues("PRIVATE-TOKEN")) != "valid-fixture-token")
            {
                return new HttpResponseMessage(HttpStatusCode.Unauthorized)
                {
                    Content = new StringContent("expired-fixture-token")
                };
            }

            string resource = uri.AbsolutePath[path.Length..];
            if (request.Method == HttpMethod.Put)
            {
                Assert.Equal("issues/8", resource);
                if (DenyWrite)
                {
                    return new HttpResponseMessage(HttpStatusCode.Forbidden);
                }
                var payload = await request.Content!.ReadFromJsonAsync<JsonElement>(cancellationToken);
                foreach (var field in payload.EnumerateObject())
                {
                    switch (field.Name)
                    {
                        case "title": Title = field.Value.GetString()!.Trim(); break;
                        case "description": Description = field.Value.GetString()!.TrimEnd(); break;
                        case "state_event": State = field.Value.GetString() == "reopen" ? "opened" : "closed"; break;
                        case "labels": Labels = field.Value.GetString()!.Split(',', StringSplitOptions.RemoveEmptyEntries); break;
                        case "assignee_ids":
                            AssigneeIds = field.Value.Deserialize<int[]>()!;
                            if (AssigneeIds is [0])
                            {
                                AssigneeIds = [];
                            }
                            if (SingleAssigneeOnly)
                            {
                                AssigneeIds = AssigneeIds.Take(1).ToArray();
                            }
                            break;
                        default: Assert.Fail($"Unexpected GitLab update field {field.Name}"); break;
                    }
                }
            }
            else
            {
                Assert.Equal(HttpMethod.Get, request.Method);
            }

            string editable = JsonSerializer.Serialize(new
            {
                iid = 8,
                title = Title,
                state = State,
                description = Description,
                labels = Labels,
                assignees = AssigneeIds.Select(id => new { id, username = id switch { 11 => "alice", 22 => "bob", 44 => "guest", _ => throw new InvalidOperationException() } })
            });
            string? json = (resource, uri.Query) switch
            {
                ("issues", "?state=opened&per_page=30&page=1") => State == "opened" ? $"[{first},{editable}]" : $"[{first}]",
                ("issues", "?state=opened&per_page=30&page=2") => $"[{second}]",
                ("issues", "?state=closed&per_page=30&page=1") => State == "closed" ? $"[{editable}]" : "[]",
                ("issues/8", "") => editable,
                ("labels", "?per_page=100&page=1") => """[{"name":"bug"}]""",
                ("labels", "?per_page=100&page=2") => """[{"name":"Bug"},{"name":"retired","archived":true}]""",
                ("users", "?per_page=100&page=1") => """[{"id":11,"username":"alice","state":"active"}]""",
                ("users", "?per_page=100&page=2") => """[{"id":22,"username":"bob","state":"active"},{"id":33,"username":"blocked","state":"blocked"}]""",
                _ => null
            };
            if (json is null)
            {
                return new HttpResponseMessage(HttpStatusCode.NotFound);
            }

            var response = new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(json, null, "application/json")
            };
            if (uri.Query == "?state=opened&per_page=30&page=1" || (resource == "users" && uri.Query == "?per_page=100&page=1"))
            {
                response.Headers.Add("X-Next-Page", "2");
            }
            if (resource == "labels" && uri.Query == "?per_page=100&page=1")
            {
                response.Headers.Add("Link", "<https://unused.example?page=2>; rel=\"next\"");
            }
            return response;
        }
    }
}
