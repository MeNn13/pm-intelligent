using System.Data;
using Ardalis.Specification;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using PMIntelligent.Infrastructure.Data.Migrations;
using PMIntelligent.Application;

namespace PMIntelligent.Infrastructure.Data;

public static class CatalogPersistence
{
    public static void AddCatalogPersistence(this IServiceCollection services, Func<string> connectionString)
    {
        _ = services.AddDbContext<CatalogDbContext>(options => options.UseNpgsql(connectionString()));
        _ = services.AddScoped(typeof(IRepositoryBase<>), typeof(EfRepository<>));
        _ = services.AddScoped(typeof(IReadRepositoryBase<>), typeof(EfRepository<>));
        _ = services.AddScoped<IProductAccessTransaction, ProductAccessTransaction>();
        _ = services.AddScoped<IIssueEditTransaction, IssueEditTransaction>();
    }

    public static async Task MigrateCatalogAsync(this IServiceProvider services, CancellationToken cancellationToken = default)
    {
        await using var scope = services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<CatalogDbContext>();
        if (await database.Database.CanConnectAsync(cancellationToken))
        {
            await AdoptExistingCatalogAsync(database, cancellationToken);
        }
        await database.Database.MigrateAsync(cancellationToken);
    }

    private static async Task AdoptExistingCatalogAsync(CatalogDbContext database, CancellationToken cancellationToken)
    {
        var history = database.GetService<IHistoryRepository>();
        if ((await history.GetAppliedMigrationsAsync(cancellationToken)).Count > 0)
        {
            return;
        }

        await database.Database.OpenConnectionAsync(cancellationToken);
        try
        {
            var schema = await database.Database.GetDbConnection().GetSchemaAsync("Tables", cancellationToken);
            var tables = schema.Rows.Cast<DataRow>()
                .Where(row => row.Field<string>("table_schema") == "public")
                .Select(row => row.Field<string>("table_name"))
                .ToHashSet(StringComparer.Ordinal);
            string[] catalogTables = ["employees", "products", "product_memberships"];
            if (!catalogTables.Any(tables.Contains) && !tables.Contains("github_connections"))
            {
                return;
            }
            if (!catalogTables.All(tables.Contains))
            {
                throw new InvalidOperationException("The existing catalog schema is incomplete.");
            }

            _ = await history.CreateIfNotExistsAsync(cancellationToken);
            await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
            await using var migrationLock = await history.AcquireDatabaseLockAsync(cancellationToken);
            if ((await history.GetAppliedMigrationsAsync(cancellationToken)).Count == 0)
            {
                // Existing installations already have the tables created before EF migration tracking.
                await RecordMigrationAsync(nameof(InitialCatalog));
                if (tables.Contains("github_connections"))
                {
                    await RecordMigrationAsync(nameof(GitHubConnections));
                }
            }
            await transaction.CommitAsync(cancellationToken);
        }
        finally
        {
            await database.Database.CloseConnectionAsync();
        }

        async Task RecordMigrationAsync(string name)
        {
            var migrations = database.GetService<IMigrationsAssembly>();
            string id = migrations.GetMigrationId(name);
            string command = history.GetInsertScript(new HistoryRow(id, ProductInfo.GetVersion()));
            _ = await database.Database.ExecuteSqlRawAsync(command, cancellationToken);
        }
    }
}
