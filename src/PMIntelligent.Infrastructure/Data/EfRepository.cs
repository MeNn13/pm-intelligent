using Ardalis.Specification.EntityFrameworkCore;

namespace PMIntelligent.Infrastructure.Data;

internal sealed class EfRepository<TEntity>(CatalogDbContext database) : RepositoryBase<TEntity>(database)
    where TEntity : class;
