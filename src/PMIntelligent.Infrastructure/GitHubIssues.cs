using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using PMIntelligent.Application;
using PMIntelligent.Domain;

namespace PMIntelligent.Infrastructure;

public sealed class GitHubIssues(HttpClient client) : IGitHubIssues
{
    public async Task<RepositoryIssuePage> ListAsync(RepositoryValueObject repository, string token, string state, int page,
        CancellationToken cancellationToken)
    {
        using var response = await SendAsync(HttpMethod.Get, repository, token,
            $"issues?state={state}&per_page=30&page={page}", cancellationToken);
        var issues = await response.Content.ReadFromJsonAsync<GitHubIssue[]>(cancellationToken)
            ?? throw new JsonException();
        return new RepositoryIssuePage(issues.Where(issue => !issue.IsPullRequest)
            .Select(issue => new RepositoryIssueSummary(issue.Number, issue.Title)).ToArray(),
            IssuePagination.HasNextLink(response));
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
        var assignees = ReadAssigneesAsync(repository, token, cancellationToken);
        _ = await Task.WhenAll(labels, assignees);
        return new RepositoryIssueOptions(await labels, await assignees);
    }

    public async Task<RepositoryIssue> EditAsync(RepositoryValueObject repository, string token, int number,
        IssueEdits changes, CancellationToken cancellationToken)
    {
        await ValidateAdditionsAsync(changes.Labels, () => ReadLabelsAsync(repository, token, cancellationToken));
        await ValidateAdditionsAsync(changes.Assignees, () => ReadAssigneesAsync(repository, token, cancellationToken));

        var fields = new Dictionary<string, object>(StringComparer.Ordinal);
        AddField(fields, "title", changes.Title?.Value);
        AddField(fields, "body", changes.Description?.Value);
        AddField(fields, "state", changes.IsOpen?.Value switch { true => "open", false => "closed", null => null });
        AddField(fields, "labels", changes.Labels?.Value);
        AddField(fields, "assignees", changes.Assignees?.Value);

        using var response = await SendAsync(HttpMethod.Patch, repository, token, $"issues/{number}", cancellationToken,
            JsonContent.Create(fields));
        var updated = await ReadIssueAsync(response, repository, cancellationToken) ?? throw new JsonException();
        // GitHub may silently ignore label or assignee updates when the connection lacks permission.
        bool rejected = (changes.IsOpen is { } state && state.Value != updated.IsOpen)
            || (changes.Labels is { } labels && !IssueEdits.SameSelection(labels.Value, updated.Labels ?? []))
            || (changes.Assignees is { } assignees && !IssueEdits.SameSelection(assignees.Value, updated.Assignees ?? []));
        return rejected ? throw new RepositoryRequestException(HttpStatusCode.UnprocessableEntity, false) : updated;
    }

    private static void AddField(Dictionary<string, object> fields, string name, object? value)
    {
        if (value is not null)
        {
            fields.Add(name, value);
        }
    }

    private static async Task ValidateAdditionsAsync(IssueFieldEdit<IReadOnlyList<string>>? edit,
        Func<Task<IReadOnlyList<string>>> readOptions)
    {
        if (edit is null)
        {
            return;
        }

        string[] additions = edit.Value.Except(edit.Original, StringComparer.OrdinalIgnoreCase).ToArray();
        if (additions.Length > 0 && additions.Except(await readOptions(), StringComparer.OrdinalIgnoreCase).Any())
        {
            throw new RepositoryRequestException(HttpStatusCode.UnprocessableEntity, false);
        }
    }

    private Task<IReadOnlyList<string>> ReadLabelsAsync(RepositoryValueObject repository, string token,
        CancellationToken cancellationToken) =>
        ListOptionsAsync<GitHubLabel>(repository, token, "labels",
            labels => labels.Where(label => label.ArchivedAt is null).Select(label => label.Name), cancellationToken);

    private Task<IReadOnlyList<string>> ReadAssigneesAsync(RepositoryValueObject repository, string token,
        CancellationToken cancellationToken) =>
        ListOptionsAsync<GitHubAssignee>(repository, token, "assignees",
            assignees => assignees.Select(assignee => assignee.Login), cancellationToken);

    private async Task<IReadOnlyList<string>> ListOptionsAsync<T>(RepositoryValueObject repository, string token,
        string path, Func<T[], IEnumerable<string>> selectOptions, CancellationToken cancellationToken)
    {
        var options = new List<string>();
        for (int page = 1; ; page++)
        {
            using var response = await SendAsync(HttpMethod.Get, repository, token,
                $"{path}?per_page=100&page={page}", cancellationToken);
            var items = await response.Content.ReadFromJsonAsync<T[]>(cancellationToken) ?? throw new JsonException();
            options.AddRange(selectOptions(items));
            if (!IssuePagination.HasNextLink(response))
            {
                return options;
            }
        }
    }

    private static async Task<RepositoryIssue?> ReadIssueAsync(HttpResponseMessage response, RepositoryValueObject repository,
        CancellationToken cancellationToken)
    {
        var issue = await response.Content.ReadFromJsonAsync<GitHubIssue>(cancellationToken)
            ?? throw new JsonException();
        return issue.IsPullRequest ? null : new RepositoryIssue(
            issue.Number, issue.Title, issue.Body, issue.State switch
            {
                "open" => true,
                "closed" => false,
                _ => throw new JsonException()
            },
            $"{repository.Url}/issues/{issue.Number}",
            issue.Labels.Select(label => label.Name).ToArray(),
            issue.Assignees.Select(assignee => assignee.Login).ToArray());
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, RepositoryValueObject repository, string token,
        string path, CancellationToken cancellationToken, HttpContent? content = null)
    {
        using var request = new HttpRequestMessage(method, $"repos/{repository.Path}/{path}") { Content = content };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var response = await client.SendAsync(request, cancellationToken);
        if (response.IsSuccessStatusCode)
        {
            return response;
        }

        var status = response.StatusCode;
        bool rateLimited = status == HttpStatusCode.TooManyRequests
            || response.Headers.RetryAfter is not null
            || (response.Headers.TryGetValues("X-RateLimit-Remaining", out var values) && values.Contains("0"));
        response.Dispose();
        throw new RepositoryRequestException(status, rateLimited);
    }

    private sealed class GitHubIssue
    {
        public required int Number { get; init; }
        public required string Title { get; init; }
        public required string State { get; init; }
        public string? Body { get; init; }
        public GitHubLabel[] Labels { get; init; } = [];
        public GitHubAssignee[] Assignees { get; init; } = [];

        [JsonPropertyName("pull_request")]
        public JsonElement PullRequest { get; init; }

        public bool IsPullRequest => PullRequest.ValueKind == JsonValueKind.Object;
    }

    private sealed record GitHubLabel(string Name, [property: JsonPropertyName("archived_at")] string? ArchivedAt);
    private sealed record GitHubAssignee(string Login);
}
