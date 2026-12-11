using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using PMIntelligent.Application;
using PMIntelligent.Domain;

namespace PMIntelligent.Infrastructure;

public sealed class GitLabIssues(HttpClient client, GitLabServers servers) : IGitLabIssues
{
    public async Task<RepositoryIssuePage> ListAsync(RepositoryValueObject repository, string token, string state, int page,
        CancellationToken cancellationToken)
    {
        string gitlabState = state == "open" ? "opened" : state;
        using var response = await SendAsync(repository, token,
            $"issues?state={gitlabState}&per_page=30&page={page}", cancellationToken);
        var issues = await response.Content.ReadFromJsonAsync<GitLabIssue[]>(cancellationToken) ?? throw new JsonException();
        bool hasNextPage = (response.Headers.TryGetValues("X-Next-Page", out var pages)
                && pages.Any(value => int.TryParse(value, out int next) && next > page))
            || IssuePagination.HasNextLink(response);
        return new RepositoryIssuePage(issues.Select(issue => new RepositoryIssueSummary(issue.Iid, issue.Title)).ToArray(),
            hasNextPage);
    }

    public async Task<RepositoryIssue?> GetAsync(RepositoryValueObject repository, string token, int number,
        CancellationToken cancellationToken)
    {
        using var response = await SendAsync(repository, token, $"issues/{number}", cancellationToken);
        var issue = await response.Content.ReadFromJsonAsync<GitLabIssue>(cancellationToken) ?? throw new JsonException();
        return new RepositoryIssue(issue.Iid, issue.Title, issue.Description, issue.State switch
        {
            "opened" => true,
            "closed" => false,
            _ => throw new JsonException()
        }, $"{repository.Url}/-/issues/{issue.Iid}");
    }

    private async Task<HttpResponseMessage> SendAsync(RepositoryValueObject repository, string token, string path,
        CancellationToken cancellationToken)
    {
        if (servers.ResolveProject(repository) is not { } project)
        {
            throw new RepositoryRequestException(HttpStatusCode.Forbidden, rateLimited: false);
        }

        string apiPath = $"{project.Server.AbsolutePath}api/v4/projects/{Uri.EscapeDataString(project.Path)}/{path}";
        var url = new Uri(client.BaseAddress ?? project.Server, apiPath);
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.Add("PRIVATE-TOKEN", token);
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
    }
}
