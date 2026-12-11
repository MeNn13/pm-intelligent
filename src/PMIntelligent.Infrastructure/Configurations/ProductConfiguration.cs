using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PMIntelligent.Domain;

namespace PMIntelligent.Infrastructure.Configurations;

internal sealed class ProductConfiguration : IEntityTypeConfiguration<ProductAggregate>
{
    public void Configure(EntityTypeBuilder<ProductAggregate> product)
    {
        _ = product.ToTable("products");
        _ = product.HasKey(entry => entry.Id).HasName("products_pkey");
        _ = product.Property(entry => entry.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()");
        _ = product.Property(entry => entry.Name).HasColumnName("name").IsRequired();
        _ = product.OwnsMany(entry => entry.Memberships, ConfigureMemberships);
        _ = product.Navigation(entry => entry.Memberships).UsePropertyAccessMode(PropertyAccessMode.Field);
        _ = product.OwnsOne(entry => entry.Connection, ConfigureConnection);
    }

    private static void ConfigureMemberships(OwnedNavigationBuilder<ProductAggregate, ProductMembershipEntity> membership)
    {
        _ = membership.ToTable("product_memberships", table => table.HasCheckConstraint(
            "product_memberships_role_check", "role IN ('reader', 'editor', 'admin')"));
        _ = membership.WithOwner().HasForeignKey("ProductId")
            .HasConstraintName("product_memberships_product_id_fkey");
        _ = membership.Property<Guid>("ProductId").HasColumnName("product_id");
        _ = membership.Property(entry => entry.EmployeeId).HasColumnName("employee_id");
        _ = membership.Property(entry => entry.Role).HasColumnName("role")
            .HasConversion(role => role.ToString().ToLowerInvariant(), value => Enum.Parse<ProductRole>(value, true));
        _ = membership.HasKey(nameof(ProductMembershipEntity.EmployeeId), "ProductId").HasName("product_memberships_pkey");
        _ = membership.HasOne<EmployeeEntity>().WithMany().HasForeignKey(entry => entry.EmployeeId)
            .HasConstraintName("product_memberships_employee_id_fkey").OnDelete(DeleteBehavior.NoAction);
    }

    private static void ConfigureConnection(OwnedNavigationBuilder<ProductAggregate, GitHubConnectionValueObject> connection)
    {
        _ = connection.ToTable("github_connections");
        _ = connection.WithOwner().HasForeignKey("ProductId").HasConstraintName("github_connections_product_id_fkey");
        _ = connection.Property<Guid>("ProductId").HasColumnName("product_id");
        _ = connection.HasKey("ProductId").HasName("github_connections_pkey");
        _ = connection.Property(entry => entry.Owner).HasColumnName("owner").IsRequired();
        _ = connection.Property(entry => entry.RepositoryName).HasColumnName("repository").IsRequired();
        _ = connection.Property(entry => entry.ProtectedToken).HasColumnName("protected_token").IsRequired();
        _ = connection.Ignore(entry => entry.Repository);
    }
}
