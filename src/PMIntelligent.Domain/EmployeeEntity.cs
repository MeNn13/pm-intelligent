namespace PMIntelligent.Domain;

public sealed class EmployeeEntity
{
    public EmployeeEntity(string issuer, string subject)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(issuer);
        ArgumentException.ThrowIfNullOrWhiteSpace(subject);
        Id = Guid.NewGuid();
        Issuer = issuer;
        Subject = subject;
    }

    public Guid Id { get; private set; }
    public string Issuer { get; }
    public string Subject { get; }
    public string? Username { get; private set; }
    public string? Name { get; private set; }

    public void UpdateProfile(string? username, string? name)
    {
        Username = username ?? Username;
        Name = name ?? Name;
    }
}
