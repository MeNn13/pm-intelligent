using PMIntelligent.Domain;

namespace PMIntelligent.Infrastructure;

public sealed class GitLabServers
{
    private readonly Uri[] _servers;

    public GitLabServers(IEnumerable<string> allowedBaseUrls)
    {
        var servers = new List<Uri> { new("https://gitlab.com/") };
        foreach (string value in allowedBaseUrls)
        {
            if (!Uri.TryCreate(value, UriKind.Absolute, out var uri)
                || uri.Scheme != Uri.UriSchemeHttps || uri.UserInfo.Length != 0 || uri.Query.Length != 0 || uri.Fragment.Length != 0)
            {
                throw new ArgumentException("GitLab:AllowedBaseUrls must contain HTTPS base URLs.", nameof(allowedBaseUrls));
            }
            servers.Add(new Uri(uri.AbsoluteUri.TrimEnd('/') + "/"));
        }
        _servers = servers.OrderByDescending(server => server.AbsolutePath.Length).ToArray();
    }

    public bool Allows(RepositoryValueObject repository) => ResolveProject(repository) is not null;

    internal GitLabProject? ResolveProject(RepositoryValueObject repository)
    {
        string url = repository.Url;
        var server = _servers.FirstOrDefault(candidate => url.StartsWith(candidate.AbsoluteUri, StringComparison.Ordinal));
        if (server is null)
        {
            return null;
        }

        string path = url[server.AbsoluteUri.Length..];
        return path.Contains('/') && path.All(character => char.IsAsciiLetterOrDigit(character) || character is '/' or '-' or '_' or '.')
            ? new GitLabProject(server, path)
            : null;
    }
}

internal sealed record GitLabProject(Uri Server, string Path);
