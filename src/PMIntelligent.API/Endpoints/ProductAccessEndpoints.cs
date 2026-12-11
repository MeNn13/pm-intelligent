using FastEndpoints;
using FluentValidation;
using PMIntelligent.API.Contracts;
using PMIntelligent.Application;
using PMIntelligent.Domain;
using ProductMembership = PMIntelligent.API.Contracts.ProductMembership;

namespace PMIntelligent.API.Endpoints;

internal sealed class ListProductMembershipsEndpoint : EndpointWithoutRequest<IResult>
{
    public override void Configure() => Get("/api/products/{id:guid}/access");

    public override async Task HandleAsync(CancellationToken cancellationToken)
    {
        var access = Resolve<ManageProductAccess>();
        var result = await access.ListAsync(Route<Guid>("id"), ProductHttp.EmployeeId(User), cancellationToken);
        _ = await Send.ResultAsync(result.IsFailed
            ? ProductHttp.Error(result.Errors[0])
            : Results.Ok(result.Value.Select(member => new ProductMembership
            {
                Employee = ProductAccessHttp.MapEmployee(member.Employee),
                Role = ProductHttp.MapRole(member.Role)
            })));
    }
}

internal sealed class FindProductEmployeesInput
{
    public string? Q { get; set; }
}

internal sealed class FindProductEmployeesValidator : Validator<FindProductEmployeesInput>
{
    public FindProductEmployeesValidator()
    {
        _ = RuleFor(input => input.Q).Must(query => query is { Length: <= 120 }
            && !string.IsNullOrWhiteSpace(query) && !query.Contains('\0'))
            .WithErrorCode(nameof(ProductErrorCode.InvalidRequest));
    }
}

internal sealed class FindProductEmployeesEndpoint : Endpoint<FindProductEmployeesInput, IResult>
{
    public override void Configure() => Get("/api/products/{id:guid}/access/employees");

    public override async Task HandleAsync(FindProductEmployeesInput input, CancellationToken cancellationToken)
    {
        var access = Resolve<ManageProductAccess>();
        var result = await access.FindEmployeesAsync(Route<Guid>("id"), ProductHttp.EmployeeId(User),
            input.Q!.Trim(), cancellationToken);
        _ = await Send.ResultAsync(result.IsFailed
            ? ProductHttp.Error(result.Errors[0])
            : Results.Ok(result.Value.Select(ProductAccessHttp.MapEmployee)));
    }
}

internal sealed class SetProductRoleInput
{
    [FromBody]
    public SetProductRoleRequest? Body { get; set; }
}

internal sealed class SetProductRoleValidator : Validator<SetProductRoleInput>
{
    public SetProductRoleValidator()
    {
        _ = RuleFor(input => input.Body).NotNull().WithErrorCode(nameof(ProductErrorCode.InvalidRequest)).DependentRules(() =>
        {
            _ = RuleFor(input => input.Body!.Role).IsInEnum().WithErrorCode(nameof(ProductErrorCode.InvalidRequest));
        });
    }
}

internal sealed class SetProductRoleEndpoint : Endpoint<SetProductRoleInput, IResult>
{
    public override void Configure() => Put("/api/products/{id:guid}/access/{employeeId:guid}");

    public override async Task HandleAsync(SetProductRoleInput input, CancellationToken cancellationToken)
    {
        var role = input.Body!.Role switch
        {
            Contracts.ProductRole.Admin => Domain.ProductRole.Admin,
            Contracts.ProductRole.Editor => Domain.ProductRole.Editor,
            Contracts.ProductRole.Reader => Domain.ProductRole.Reader,
            _ => throw new InvalidOperationException("The product role was not validated.")
        };
        var result = await Resolve<ManageProductAccess>().ChangeMembershipAsync(Route<Guid>("id"), ProductHttp.EmployeeId(User),
            Route<Guid>("employeeId"), role, cancellationToken);
        _ = await Send.ResultAsync(result.IsFailed ? ProductHttp.Error(result.Errors[0]) : Results.NoContent());
    }
}

internal sealed class RevokeProductAccessEndpoint : EndpointWithoutRequest<IResult>
{
    public override void Configure() => Delete("/api/products/{id:guid}/access/{employeeId:guid}");

    public override async Task HandleAsync(CancellationToken cancellationToken)
    {
        var result = await Resolve<ManageProductAccess>().ChangeMembershipAsync(Route<Guid>("id"), ProductHttp.EmployeeId(User),
            Route<Guid>("employeeId"), null, cancellationToken);
        _ = await Send.ResultAsync(result.IsFailed ? ProductHttp.Error(result.Errors[0]) : Results.NoContent());
    }
}

internal static class ProductAccessHttp
{
    public static ProductEmployee MapEmployee(EmployeeEntity employee) => new()
    {
        Id = employee.Id.ToString(),
        Name = employee.Name,
        Username = employee.Username
    };
}
