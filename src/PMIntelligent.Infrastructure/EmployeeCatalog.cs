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
}

public sealed record ProductSummary(Guid Id, string Name);
