using Microsoft.EntityFrameworkCore;
using PMIntelligent.Application;
using PMIntelligent.Domain;

namespace PMIntelligent.Infrastructure.Data;

internal sealed class IssueEditTransaction(CatalogDbContext database) : IIssueEditTransaction
{
    public async Task<T> ExecuteAsync<T>(RepositoryValueObject repository, int number, Func<Task<T>> edit,
        CancellationToken cancellationToken)
    {
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        // Products can share a GitHub repository, whose path is case-insensitive.
        string repositoryKey = $"pm-intelligent:issue:{repository.Url.ToLowerInvariant()}";
        _ = await database.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT pg_advisory_xact_lock(hashtext({repositoryKey}), {number})", cancellationToken);
        var result = await edit();
        await transaction.CommitAsync(cancellationToken);
        return result;
    }
}
