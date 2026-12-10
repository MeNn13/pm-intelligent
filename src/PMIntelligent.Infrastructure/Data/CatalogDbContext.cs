using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.EntityFrameworkCore.Metadata.Conventions;
using Npgsql;
using PMIntelligent.Application;
using PMIntelligent.Domain;
using PMIntelligent.Infrastructure.Configurations;

namespace PMIntelligent.Infrastructure.Data;

internal sealed class CatalogDbContext(DbContextOptions<CatalogDbContext> options) : DbContext(options)
{
    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        configurationBuilder.Conventions.Remove(typeof(ForeignKeyIndexConvention));
    }

    protected override void OnModelCreating(ModelBuilder model)
    {
        _ = model.ApplyConfiguration(new EmployeeConfiguration());
        _ = model.ApplyConfiguration(new ProductConfiguration());
    }

    public override async Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess,
        CancellationToken cancellationToken = default)
    {
        try
        {
            return await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
        }
        catch (DbUpdateException error) when (error.Entries is [var entry] && entry.Entity is EmployeeEntity
            && entry.State == EntityState.Added && error.InnerException is PostgresException
            {
                SqlState: PostgresErrorCodes.UniqueViolation,
                ConstraintName: EmployeeConfiguration.IdentityConstraint
            })
        {
            entry.State = EntityState.Detached;
            throw new EmployeeIdentityConflictException(error);
        }
    }
}

internal sealed class CatalogDbContextFactory : IDesignTimeDbContextFactory<CatalogDbContext>
{
    public CatalogDbContext CreateDbContext(string[] args) =>
        new(new DbContextOptionsBuilder<CatalogDbContext>().UseNpgsql().Options);
}
