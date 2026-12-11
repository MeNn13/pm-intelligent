using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using PMIntelligent.Domain;

namespace PMIntelligent.Infrastructure.Configurations;

internal sealed class EmployeeConfiguration : IEntityTypeConfiguration<EmployeeEntity>
{
    public const string IdentityConstraint = "employees_issuer_subject_key";

    public void Configure(EntityTypeBuilder<EmployeeEntity> employee)
    {
        _ = employee.ToTable("employees");
        _ = employee.HasKey(entry => entry.Id).HasName("employees_pkey");
        _ = employee.Property(entry => entry.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()");
        _ = employee.Property(entry => entry.Issuer).HasColumnName("issuer").IsRequired();
        _ = employee.Property(entry => entry.Subject).HasColumnName("subject").IsRequired();
        _ = employee.Property(entry => entry.Username).HasColumnName("username");
        _ = employee.Property(entry => entry.Name).HasColumnName("name");
        _ = employee.HasAlternateKey(entry => new { entry.Issuer, entry.Subject }).HasName(IdentityConstraint);
    }
}
