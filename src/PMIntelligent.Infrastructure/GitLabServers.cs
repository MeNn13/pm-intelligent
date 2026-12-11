namespace PMIntelligent.Infrastructure;

public sealed class GitLabServers
{
    private readonly HashSet<string> _origins = new(StringComparer.Ordinal) { "https://gitlab.com" };

    public GitLabServers(IEnumerable<string> allowedOrigins)
    {
        foreach (string value in allowedOrigins)
        {
            if (!Uri.TryCreate(value, UriKind.Absolute, out var uri)
                || uri.Scheme != Uri.UriSchemeHttps || uri.UserInfo.Length != 0 || uri.PathAndQuery != "/" || uri.Fragment.Length != 0)
            {
                throw new ArgumentException("GitLab:AllowedOrigins must contain HTTPS origins.", nameof(allowedOrigins));
            }
            _ = _origins.Add(uri.GetLeftPart(UriPartial.Authority));
        }
    }

    public bool Allows(string origin) => _origins.Contains(origin);
}
