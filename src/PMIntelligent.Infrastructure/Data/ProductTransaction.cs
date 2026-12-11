using System.Data;
using Microsoft.EntityFrameworkCore;
using PMIntelligent.Application;

namespace PMIntelligent.Infrastructure.Data;

internal sealed class ProductTransaction(CatalogDbContext database) : IProductTransaction
{
    public async Task<T> ExecuteAsync<T>(Guid productId, Func<Task<T>> change, CancellationToken cancellationToken)
    {
        await using var transaction = await database.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, cancellationToken);
        // Serialize access changes and issue edits within the product before checking memberships.
        _ = await database.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT id FROM products WHERE id = {productId} FOR UPDATE", cancellationToken);
        var result = await change();
        await transaction.CommitAsync(cancellationToken);
        return result;
    }
}
