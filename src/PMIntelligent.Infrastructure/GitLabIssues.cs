using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using PMIntelligent.Application;
using PMIntelligent.Domain;

namespace PMIntelligent.Infrastructure;

public sealed class GitLabIssues(HttpClient client, GitLabServers servers) : IGitLabIssues
{
    public async Task<RepositoryIssuePage> ListAsync(RepositoryValueObject repository, string token, string state, int page,
        CancellationToken cancellationToken)
    {
        string gitlabState = state == "open" ? "opened" : state;
        using var response = await SendAsync(HttpMethod.Get, repository, token,
            $"issues?state={gitlabState}&per_page=30&page={page}", cancellationToken);
        var issues = await response.Content.ReadFromJsonAsync<GitLabIssue[]>(cancellationToken) ?? throw new JsonException();
        return new RepositoryIssuePage(issues.Select(issue => new RepositoryIssueSummary(issue.Iid, issue.Title)).ToArray(),
            HasNextPage(response, page));
    }

    public async Task<RepositoryIssue?> GetAsync(RepositoryValueObject repository, string token, int number,
        CancellationToken cancellationToken)
    {
        using var response = await SendAsync(HttpMethod.Get, repository, token, $"issues/{number}", cancellationToken);
        return await ReadIssueAsync(response, repository, cancellationToken);
    }

    public async Task<RepositoryIssueOptions> GetEditOptionsAsync(RepositoryValueObject repository, string token,
        CancellationToken cancellationToken)
    {
        var labels = ReadLabelsAsync(repository, token, cancellationToken);
        var users = ListOptionsAsync<GitLabUser>(repository, token, "users", cancellationToken);
        await Task.WhenAll(labels, users);
        return new RepositoryIssueOptions(
            await labels,
            (await users).Where(user => user.IsActive).Select(user => user.Username).Distinct(StringComparer.OrdinalIgnoreCase).ToArray());
    }

    public async Task<Func<Task<RepositoryIssue>>> PrepareEditAsync(RepositoryValueObject repository, string token, int number,
        IssueEdits changes, CancellationToken cancellationToken)
    {
        var fields = new GitLabIssueUpdate(changes.Title?.Value, changes.Description?.Value,
            changes.IsOpen?.Value switch { true => "reopen", false => "close", null => null },
            changes.Labels is { } labels ? await PrepareLabelsAsync(repository, token, labels, cancellationToken) : null,
            changes.Assignees is { } assignees
                ? await ResolveAssigneesAsync(repository, token, number, assignees, cancellationToken) : null);
        return () => EditAsync(repository, token, number, fields, cancellationToken);
    }

    private async Task<RepositoryIssue> EditAsync(RepositoryValueObject repository, string token, int number,
        GitLabIssueUpdate fields, CancellationToken cancellationToken)
    {
        using var response = await SendAsync(HttpMethod.Put, repository, token, $"issues/{number}", cancellationToken,
            JsonContent.Create(fields));
        return await ReadIssueAsync(response, repository, cancellationToken);
    }

    private async Task<string> PrepareLabelsAsync(RepositoryValueObject repository, string token,
        IssueFieldEdit<IReadOnlyList<string>> edit, CancellationToken cancellationToken) =>
        await IssueSelections.AdditionsAvailableAsync(edit, StringComparer.Ordinal,
            () => ReadLabelsAsync(repository, token, cancellationToken))
            ? string.Join(',', edit.Value)
            : throw new RepositoryRequestException(HttpStatusCode.UnprocessableEntity, rateLimited: false);

    private async Task<IReadOnlyList<string>> ReadLabelsAsync(RepositoryValueObject repository, string token,
        CancellationToken cancellationToken) =>
        (await ListOptionsAsync<GitLabLabel>(repository, token, "labels", cancellationToken))
            .Where(label => !label.Archived)
            .Select(label => label.Name)
            .Distinct(StringComparer.Ordinal)
            .ToArray();

    private async Task<long[]> ResolveAssigneesAsync(RepositoryValueObject repository, string token, int number,
        IssueFieldEdit<IReadOnlyList<string>> edit, CancellationToken cancellationToken)
    {
        if (edit.Value.Count == 0)
        {
            return [0];
        }

        var users = await ListOptionsAsync<GitLabUser>(repository, token, "users", cancellationToken);
        var original = edit.Original.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var ids = users.Where(user => user.IsActive || original.Contains(user.Username))
            .ToLookup(user => user.Username, user => user.Id, StringComparer.OrdinalIgnoreCase);
        GitLabAssignee[] existing = [];
        if (edit.Value.Any(username => original.Contains(username) && !ids.Contains(username)))
        {
            using var response = await SendAsync(HttpMethod.Get, repository, token, $"issues/{number}", cancellationToken);
            existing = (await ReadIssueDataAsync(response, cancellationToken)).Assignees;
        }

        var selectedIds = new List<long>();
        foreach (string username in edit.Value)
        {
            var matches = ids[username];
            long id = original.Contains(username) && !ids.Contains(username)
                ? existing.FirstOrDefault(assignee => string.Equals(assignee.Username, username, StringComparison.OrdinalIgnoreCase))?.Id ?? 0
                : matches.FirstOrDefault();
            if (id <= 0 || matches.Any(match => match != id))
            {
                throw new RepositoryRequestException(HttpStatusCode.UnprocessableEntity, rateLimited: false);
            }
            selectedIds.Add(id);
        }
        return selectedIds.ToArray();
    }

    private async Task<List<T>> ListOptionsAsync<T>(RepositoryValueObject repository, string token, string resource,
        CancellationToken cancellationToken)
    {
        var options = new List<T>();
        for (int page = 1; ; page++)
        {
            using var response = await SendAsync(HttpMethod.Get, repository, token,
                $"{resource}?per_page=100&page={page}", cancellationToken);
            var items = await response.Content.ReadFromJsonAsync<T[]>(cancellationToken) ?? throw new JsonException();
            options.AddRange(items);
            if (!HasNextPage(response, page))
            {
                return options;
            }
        }
    }

    private static bool HasNextPage(HttpResponseMessage response, int page) =>
        (response.Headers.TryGetValues("X-Next-Page", out var pages)
            && pages.Any(value => int.TryParse(value, out int next) && next > page))
        || IssuePagination.HasNextLink(response);

    private static async Task<RepositoryIssue> ReadIssueAsync(HttpResponseMessage response, RepositoryValueObject repository,
        CancellationToken cancellationToken)
    {
        var issue = await ReadIssueDataAsync(response, cancellationToken);
        return new RepositoryIssue(issue.Iid, issue.Title, issue.Description, issue.State switch
        {
            "opened" => true,
            "closed" => false,
            _ => throw new JsonException()
        }, $"{repository.Url}/-/issues/{issue.Iid}", issue.Labels, issue.Assignees.Select(assignee => assignee.Username).ToArray());
    }

    private static async Task<GitLabIssue> ReadIssueDataAsync(HttpResponseMessage response, CancellationToken cancellationToken) =>
        await response.Content.ReadFromJsonAsync<GitLabIssue>(cancellationToken) ?? throw new JsonException();

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, RepositoryValueObject repository, string token,
        string path, CancellationToken cancellationToken, HttpContent? content = null)
    {
        if (servers.ResolveProject(repository) is not { } project)
        {
            throw new RepositoryRequestException(HttpStatusCode.Forbidden, rateLimited: false);
        }

        string apiPath = $"{project.Server.AbsolutePath}api/v4/projects/{Uri.EscapeDataString(project.Path)}/{path}";
        var url = new Uri(client.BaseAddress ?? project.Server, apiPath);
        using var request = new HttpRequestMessage(method, url) { Content = content };
        request.Headers.Add("PRIVATE-TOKEN", token);
        if (method == HttpMethod.Get)
        {
            request.Headers.CacheControl = new CacheControlHeaderValue { NoCache = true };
        }
        var response = await client.SendAsync(request, cancellationToken);
        if (response.IsSuccessStatusCode)
        {
            return response;
        }

        var status = response.StatusCode;
        bool rateLimited = status == HttpStatusCode.TooManyRequests
            || (status == HttpStatusCode.Forbidden && response.Headers.RetryAfter is not null);
        response.Dispose();
        throw new RepositoryRequestException(status, rateLimited);
    }

    private sealed class GitLabIssue
    {
        public required int Iid { get; init; }
        public required string Title { get; init; }
        public required string State { get; init; }
        public string? Description { get; init; }
        public string[] Labels { get; init; } = [];
        public GitLabAssignee[] Assignees { get; init; } = [];
    }

    private sealed record GitLabAssignee(long Id, string Username);
    private sealed record GitLabLabel(string Name, bool Archived);
    private sealed record GitLabUser(long Id, string Username, string State)
    {
        public bool IsActive => State == "active";
    }

    private sealed record GitLabIssueUpdate(
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Title,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Description,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull), JsonPropertyName("state_event")] string? StateEvent,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Labels,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull), JsonPropertyName("assignee_ids")] long[]? AssigneeIds);
}
