namespace PMIntelligent.Domain;

public sealed class Product
{
    private readonly List<ProductMembership> _memberships = [];

    private Product(Guid id, string name)
    {
        Id = id;
        Name = name;
    }

    public Guid Id { get; }
    public string Name { get; }
    public IReadOnlyCollection<ProductMembership> Memberships => _memberships.AsReadOnly();
    public GitHubConnection? Connection { get; private set; }

    public static string? NormalizeName(string? name)
    {
        string? normalized = name?.Trim();
        return normalized is { Length: > 0 and <= 120 } && !normalized.Contains('\0') ? normalized : null;
    }

    public static Product Create(Guid id, string name, Guid administratorId, GitHubConnection connection)
    {
        ArgumentNullException.ThrowIfNull(connection);
        if (id == Guid.Empty || administratorId == Guid.Empty)
        {
            throw new ArgumentException("A product and its first administrator must have identities.");
        }

        var product = new Product(id, NormalizeName(name) ?? throw new ArgumentException("Invalid product name.", nameof(name)))
        {
            Connection = connection
        };
        product._memberships.Add(new ProductMembership(administratorId, ProductRole.Admin));
        return product;
    }
}

public sealed class ProductMembership
{
    internal ProductMembership(Guid employeeId, ProductRole role)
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

public sealed record ProductSummary(Guid Id, string Name);
