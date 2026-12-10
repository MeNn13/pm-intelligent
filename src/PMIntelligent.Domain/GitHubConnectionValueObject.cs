using System.Text.RegularExpressions;

namespace PMIntelligent.Domain;

public sealed record GitHubConnectionValueObject
{
    private GitHubConnectionValueObject(string owner, string repositoryName, string protectedToken)
    {
        Owner = owner;
        RepositoryName = repositoryName;
        ProtectedToken = protectedToken;
    }

    public GitHubConnectionValueObject(GitHubRepositoryValueObject repository, string protectedToken)
        : this(repository.Owner, repository.Name, protectedToken)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(protectedToken);
    }

    public string Owner { get; }
    public string RepositoryName { get; }
    public string ProtectedToken { get; }
    public GitHubRepositoryValueObject Repository => new(Owner, RepositoryName);

    public override string ToString() => Repository.Url;
}

public sealed partial record GitHubRepositoryValueObject
{
    internal GitHubRepositoryValueObject(string owner, string name)
    {
        Owner = owner;
        Name = name;
    }

    public string Owner { get; }
    public string Name { get; }
    public string Url => $"https://github.com/{Owner}/{Name}";

    public static GitHubRepositoryValueObject? Parse(string? url)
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
