using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using PMIntelligent.API.Contracts;

namespace PMIntelligent.API;

internal sealed partial record GitHubRepository(string Owner, string Name)
{
    public string Url => $"https://github.com/{Owner}/{Name}";

    public static GitHubRepository? Parse(string? url)
    {
        var match = RepositoryUrl().Match(url?.Trim() ?? "");
        if (!match.Success)
        {
            return null;
        }

        string repository = match.Groups[2].Value;
        if (repository.EndsWith(".git", StringComparison.OrdinalIgnoreCase))
        {
            repository = repository[..^4];
        }
        return repository is "" or "." or ".." ? null : new(match.Groups[1].Value, repository);
    }

    [GeneratedRegex(@"\Ahttps://github\.com/([a-z0-9][a-z0-9-]{0,38})/([a-z0-9._-]{1,104})/?\z",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex RepositoryUrl();
}

internal sealed class GitHubIssues(HttpClient client)
{
    public async Task<IssuePage> ListAsync(GitHubRepository repository, string token, string state, int page,
        CancellationToken cancellationToken)
    {
        using var response = await SendAsync(repository, token,
            $"issues?state={state}&per_page=30&page={page}", cancellationToken);
        var issues = await response.Content.ReadFromJsonAsync<GitHubIssue[]>(cancellationToken)
            ?? throw new JsonException();
        bool hasNextPage = response.Headers.TryGetValues("Link", out var links)
            && links.SelectMany(link => link.Split(','))
                .Any(link => link.TrimEnd().EndsWith("; rel=\"next\"", StringComparison.Ordinal));
        return new IssuePage
        {
            Issues = issues.Where(issue => !issue.IsPullRequest)
                .Select(issue => new IssueSummary { Number = issue.Number, Title = issue.Title }).ToArray(),
            HasNextPage = hasNextPage
        };
    }

    public async Task<IssueDetail?> GetAsync(GitHubRepository repository, string token, int number,
        CancellationToken cancellationToken)
    {
        using var response = await SendAsync(repository, token, $"issues/{number}", cancellationToken);
        var issue = await response.Content.ReadFromJsonAsync<GitHubIssue>(cancellationToken)
            ?? throw new JsonException();
        return issue.IsPullRequest ? null : new IssueDetail
        {
            Number = issue.Number,
            Title = issue.Title,
            Description = issue.Body,
            State = issue.State switch
            {
                "open" => IssueState.Open,
                "closed" => IssueState.Closed,
                _ => throw new JsonException()
            },
            Url = $"{repository.Url}/issues/{issue.Number}"
        };
    }

    private async Task<HttpResponseMessage> SendAsync(GitHubRepository repository, string token, string path,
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

internal sealed class GitHubRequestException(HttpStatusCode status, bool rateLimited) : Exception
{
    public HttpStatusCode Status { get; } = status;
    public bool RateLimited { get; } = rateLimited;
}
