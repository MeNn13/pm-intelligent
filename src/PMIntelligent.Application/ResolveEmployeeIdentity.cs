using Ardalis.Specification;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public sealed class ResolveEmployeeIdentity(IRepositoryBase<EmployeeEntity> employees)
{
    public async Task<Guid> ExecuteAsync(string issuer, string subject, CancellationToken cancellationToken)
    {
        var specification = new EmployeeByIdentity(issuer, subject);
        var existing = await employees.SingleOrDefaultAsync(specification, cancellationToken);
        if (existing is not null)
        {
            return existing.Id;
        }

        try
        {
            return (await employees.AddAsync(new EmployeeEntity(issuer, subject), cancellationToken)).Id;
        }
        catch (EmployeeIdentityConflictException)
        {
            return (await employees.SingleOrDefaultAsync(specification, cancellationToken))!.Id;
        }
    }
}

public sealed class EmployeeIdentityConflictException(Exception innerException)
    : Exception("The employee identity was registered concurrently.", innerException);
