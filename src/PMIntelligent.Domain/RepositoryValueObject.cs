using System.Text.RegularExpressions;

namespace PMIntelligent.Domain;

public sealed partial record RepositoryValueObject
{
    private RepositoryValueObject(string origin, string path)
    {
        Origin = origin;
        Path = path;
    }

    public string Origin { get; }
    public string Path { get; }
    public string Url => $"{Origin}/{Path}";
    public RepositoryProvider Provider => Origin == "https://github.com"
        ? RepositoryProvider.GitHub : RepositoryProvider.GitLab;

    internal static RepositoryValueObject FromCanonicalUrl(string url)
    {
        int separator = url.IndexOf('/', "https://".Length);
        return new(url[..separator], url[(separator + 1)..]);
    }

    public static RepositoryValueObject? Parse(string? url)
    {
        string? value = url?.Trim();
        if (value is not { Length: > 0 and <= 512 })
        {
            return null;
        }

        var github = GitHubUrl().Match(value);
        if (github.Success)
        {
            string name = RemoveGitSuffix(github.Groups[2].Value);
            return IsProjectSegment(name) ? new("https://github.com", $"{github.Groups[1].Value}/{name}") : null;
        }

        var gitlab = GitLabUrl().Match(value);
        if (!gitlab.Success || !Uri.TryCreate(gitlab.Groups[1].Value, UriKind.Absolute, out var server)
            || server.Host.Equals("github.com", StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        string path = RemoveGitSuffix(gitlab.Groups[2].Value);
        return path.Split('/').All(IsProjectSegment) ? new(server.GetLeftPart(UriPartial.Authority), path) : null;
    }

    private static string RemoveGitSuffix(string value) =>
        value.EndsWith(".git", StringComparison.OrdinalIgnoreCase) ? value[..^4] : value;

    private static bool IsProjectSegment(string value) => value is not ("" or "." or "..");

    [GeneratedRegex(@"\Ahttps://github\.com/([a-z0-9][a-z0-9-]{0,38})/([a-z0-9._-]{1,104})/?\z",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex GitHubUrl();

    [GeneratedRegex(@"\A(https://[^/?#\\@%\s]+)/([a-z0-9._-]+(?:/[a-z0-9._-]+)+)/?\z",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex GitLabUrl();
}

public enum RepositoryProvider
{
    GitHub,
    GitLab
}
