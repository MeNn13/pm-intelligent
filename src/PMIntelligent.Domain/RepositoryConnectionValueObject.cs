namespace PMIntelligent.Domain;

public sealed record RepositoryConnectionValueObject
{
    private RepositoryConnectionValueObject(string repositoryUrl, string protectedToken)
    {
        RepositoryUrl = repositoryUrl;
        ProtectedToken = protectedToken;
    }

    public RepositoryConnectionValueObject(RepositoryValueObject repository, string protectedToken)
        : this(repository.Url, protectedToken)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(protectedToken);
    }

    public string RepositoryUrl { get; }
    public string ProtectedToken { get; }
    public RepositoryValueObject Repository => RepositoryValueObject.FromCanonicalUrl(RepositoryUrl);

    public override string ToString() => RepositoryUrl;
}
