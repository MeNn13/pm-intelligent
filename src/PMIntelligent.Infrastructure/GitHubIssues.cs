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
    public async Task<RepositoryIssuePage> ListAsync(GitHubRepositoryValueObject repository, string token, string state, int page,
        CancellationToken cancellationToken)
    {
        using var response = await SendAsync(repository, token,
            $"issues?state={state}&per_page=30&page={page}", cancellationToken);
        var issues = await response.Content.ReadFromJsonAsync<GitHubIssue[]>(cancellationToken)
            ?? throw new JsonException();
        bool hasNextPage = response.Headers.TryGetValues("Link", out var links)
            && links.SelectMany(link => link.Split(','))
                .Any(link => link.TrimEnd().EndsWith("; rel=\"next\"", StringComparison.Ordinal));
        return new RepositoryIssuePage(issues.Where(issue => !issue.IsPullRequest)
            .Select(issue => new RepositoryIssueSummary(issue.Number, issue.Title)).ToArray(), hasNextPage);
    }

    public async Task<RepositoryIssue?> GetAsync(GitHubRepositoryValueObject repository, string token, int number,
        CancellationToken cancellationToken)
    {
        using var response = await SendAsync(repository, token, $"issues/{number}", cancellationToken);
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

    private async Task<HttpResponseMessage> SendAsync(GitHubRepositoryValueObject repository, string token, string path,
        CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, $"repos/{repository.Owner}/{repository.Name}/{path}");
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
        throw new GitHubRequestException(status, rateLimited);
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
