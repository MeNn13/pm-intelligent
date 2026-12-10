namespace PMIntelligent.Domain;

public sealed class ProductAggregate
{
    private readonly List<ProductMembershipEntity> _memberships = [];

    private ProductAggregate(Guid id, string name)
    {
        Id = id;
        Name = name;
    }

    public Guid Id { get; }
    public string Name { get; }
    public IReadOnlyCollection<ProductMembershipEntity> Memberships => _memberships.AsReadOnly();
    public GitHubConnectionValueObject? Connection { get; private set; }

    public static string? NormalizeName(string? name)
    {
        string? normalized = name?.Trim();
        return normalized is { Length: > 0 and <= 120 } && !normalized.Contains('\0') ? normalized : null;
    }

    public static ProductAggregate Create(Guid id, string name, Guid administratorId, GitHubConnectionValueObject connection)
    {
        ArgumentNullException.ThrowIfNull(connection);
        if (id == Guid.Empty || administratorId == Guid.Empty)
        {
            throw new ArgumentException("A product and its first administrator must have identities.");
        }

        var product = new ProductAggregate(id, NormalizeName(name) ?? throw new ArgumentException("Invalid product name.", nameof(name)))
        {
            Connection = connection
        };
        product._memberships.Add(new ProductMembershipEntity(administratorId, ProductRole.Admin));
        return product;
    }
}

public sealed class ProductMembershipEntity
{
    internal ProductMembershipEntity(Guid employeeId, ProductRole role)
    {
        EmployeeId = employeeId;
        Role = role;
    }

    public Guid EmployeeId { get; }
    public ProductRole Role { get; }
}

public enum ProductRole
{
    Reader,
    Editor,
    Admin
}
