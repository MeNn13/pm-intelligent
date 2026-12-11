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

    public async Task<RepositoryIssue> EditAsync(RepositoryValueObject repository, string token, int number,
        string? title, string? description, CancellationToken cancellationToken)
    {
        var fields = new Dictionary<string, string>(StringComparer.Ordinal);
        if (title is not null)
        {
            fields.Add("title", title);
        }
        if (description is not null)
        {
            fields.Add("body", description);
        }

        using var response = await SendAsync(HttpMethod.Patch, repository, token, $"issues/{number}", cancellationToken,
            JsonContent.Create(fields));
        return await ReadIssueAsync(response, repository, cancellationToken) ?? throw new JsonException();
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
            $"{repository.Url}/issues/{issue.Number}");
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

        [JsonPropertyName("pull_request")]
        public JsonElement PullRequest { get; init; }

        public bool IsPullRequest => PullRequest.ValueKind == JsonValueKind.Object;
    }
}
