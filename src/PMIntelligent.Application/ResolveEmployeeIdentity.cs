using Ardalis.Specification;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public sealed class ResolveEmployeeIdentity(IRepositoryBase<EmployeeEntity> employees)
{
    public async Task<Guid> ExecuteAsync(string issuer, string subject, CancellationToken cancellationToken)
        => await ExecuteAsync(issuer, subject, null, null, cancellationToken);

    public async Task<Guid> ExecuteAsync(string issuer, string subject, string? username, string? name,
        CancellationToken cancellationToken)
    {
        var specification = new EmployeeByIdentity(issuer, subject);
        var existing = await employees.SingleOrDefaultAsync(specification, cancellationToken);
        if (existing is null)
        {
            var employee = new EmployeeEntity(issuer, subject);
            employee.UpdateProfile(username, name);
            try
            {
                return (await employees.AddAsync(employee, cancellationToken)).Id;
            }
            catch (EmployeeIdentityConflictException)
            {
                existing = (await employees.SingleOrDefaultAsync(specification, cancellationToken))!;
            }
        }

        existing.UpdateProfile(username, name);
        _ = await employees.SaveChangesAsync(cancellationToken);
        return existing.Id;
    }
}

public sealed class EmployeeIdentityConflictException(Exception innerException)
    : Exception("The employee identity was registered concurrently.", innerException);
