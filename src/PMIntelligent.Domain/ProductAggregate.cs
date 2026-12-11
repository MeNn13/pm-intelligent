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
    public RepositoryConnectionValueObject? Connection { get; private set; }

    public ProductRole? RoleFor(Guid employeeId) => FindMembership(employeeId)?.Role;

    public bool Allows(Guid employeeId, ProductRole minimumRole) => RoleFor(employeeId) >= minimumRole;

    public void ReplaceConnectionToken(string protectedToken)
    {
        var connection = Connection ?? throw new InvalidOperationException("The product has no repository connection.");
        Connection = new RepositoryConnectionValueObject(connection.Repository, protectedToken);
    }

    public bool TryChangeMembership(Guid employeeId, ProductRole? role)
    {
        var membership = FindMembership(employeeId);
        if (membership?.Role == ProductRole.Admin && role != ProductRole.Admin
            && !_memberships.Any(other => other != membership && other.Role == ProductRole.Admin))
        {
            return false;
        }

        if (role is null)
        {
            if (membership is not null)
            {
                _ = _memberships.Remove(membership);
            }
        }
        else if (membership is null)
        {
            _memberships.Add(new ProductMembershipEntity(employeeId, role.Value));
        }
        else
        {
            membership.SetRole(role.Value);
        }
        return true;
    }

    private ProductMembershipEntity? FindMembership(Guid employeeId) =>
        _memberships.Find(member => member.EmployeeId == employeeId);

    public static string? NormalizeName(string? name)
    {
        string? normalized = name?.Trim();
        return normalized is { Length: > 0 and <= 120 } && !normalized.Contains('\0') ? normalized : null;
    }

    public static ProductAggregate Create(Guid id, string name, Guid administratorId, RepositoryConnectionValueObject connection)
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
    public ProductRole Role { get; private set; }

    internal void SetRole(ProductRole role) => Role = role;
}

public enum ProductRole
{
    Reader,
    Editor,
    Admin
}
