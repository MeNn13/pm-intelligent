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
}
