using Npgsql;

namespace PMIntelligent.Infrastructure;

public sealed class EmployeeCatalog(NpgsqlDataSource database)
{
    public async Task<Guid> ResolveEmployeeAsync(string issuer, string subject, CancellationToken cancellationToken)
    {
        await using var command = database.CreateCommand("""
            INSERT INTO employees (issuer, subject) VALUES ($1, $2)
            ON CONFLICT (issuer, subject) DO UPDATE SET subject = EXCLUDED.subject
            RETURNING id
            """);
        _ = command.Parameters.AddWithValue(issuer);
        _ = command.Parameters.AddWithValue(subject);
        return (Guid)(await command.ExecuteScalarAsync(cancellationToken))!;
    }

    public async Task<List<ProductSummary>> ListProductsAsync(Guid employeeId, CancellationToken cancellationToken)
    {
        await using var query = database.CreateCommand("""
            SELECT p.id, p.name FROM products p
            JOIN product_memberships m ON m.product_id = p.id
            WHERE m.employee_id = $1 ORDER BY p.name, p.id
            """);
        _ = query.Parameters.AddWithValue(employeeId);
        await using var reader = await query.ExecuteReaderAsync(cancellationToken);
        var products = new List<ProductSummary>();
        while (await reader.ReadAsync(cancellationToken))
        {
            products.Add(new ProductSummary(reader.GetGuid(0), reader.GetString(1)));
        }
        return products;
    }

    public async Task CreateProductAsync(Guid employeeId, Guid productId, string name, GitHubConnection connection,
        CancellationToken cancellationToken)
    {
        await using var command = database.CreateCommand("""
            WITH product AS (
                INSERT INTO products (id, name) VALUES ($1, $2) RETURNING id
            ), membership AS (
                INSERT INTO product_memberships (product_id, employee_id, role)
                SELECT id, $3, 'admin' FROM product
            )
            INSERT INTO github_connections (product_id, owner, repository, protected_token)
            SELECT id, $4, $5, $6 FROM product
            """);
        _ = command.Parameters.AddWithValue(productId);
        _ = command.Parameters.AddWithValue(name);
        _ = command.Parameters.AddWithValue(employeeId);
        _ = command.Parameters.AddWithValue(connection.Owner);
        _ = command.Parameters.AddWithValue(connection.Repository);
        _ = command.Parameters.AddWithValue(connection.ProtectedToken);
        _ = await command.ExecuteNonQueryAsync(cancellationToken);
    }

    public async Task<ConnectedProduct?> FindProductAsync(Guid employeeId, Guid productId,
        CancellationToken cancellationToken)
    {
        await using var query = database.CreateCommand("""
            SELECT p.name, c.owner, c.repository, c.protected_token
            FROM product_memberships m
            JOIN products p ON p.id = m.product_id
            LEFT JOIN github_connections c ON c.product_id = p.id
            WHERE m.employee_id = $1 AND p.id = $2
            """);
        _ = query.Parameters.AddWithValue(employeeId);
        _ = query.Parameters.AddWithValue(productId);
        await using var reader = await query.ExecuteReaderAsync(cancellationToken);
        if (!await reader.ReadAsync(cancellationToken))
        {
            return null;
        }

        var connection = reader.IsDBNull(1) ? null : new GitHubConnection(
            reader.GetString(1), reader.GetString(2), reader.GetString(3));
        return new ConnectedProduct(reader.GetString(0), connection);
    }
}

public sealed record ProductSummary(Guid Id, string Name);
public sealed record ConnectedProduct(string Name, GitHubConnection? Connection);
public sealed record GitHubConnection(string Owner, string Repository, string ProtectedToken);
