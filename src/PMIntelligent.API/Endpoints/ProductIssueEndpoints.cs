using FastEndpoints;
using FluentValidation;
using PMIntelligent.API.Contracts;
using PMIntelligent.Application;

namespace PMIntelligent.API.Endpoints;

internal sealed class ListIssuesInput
{
    public string? State { get; set; }
    public int? Page { get; set; }
}

internal sealed class ListIssuesValidator : Validator<ListIssuesInput>
{
    public ListIssuesValidator()
    {
        _ = RuleFor(input => input.State).Must(state => state is null or "open" or "closed")
            .WithErrorCode(nameof(ProductErrorCode.InvalidIssuePage));
        _ = RuleFor(input => input.Page).GreaterThanOrEqualTo(1)
            .WithErrorCode(nameof(ProductErrorCode.InvalidIssuePage));
    }
}

internal sealed class ListProductIssuesEndpoint : Endpoint<ListIssuesInput, IResult>
{
    public override void Configure() => Get("/api/products/{id:guid}/issues");

    public override async Task HandleAsync(ListIssuesInput input, CancellationToken cancellationToken)
    {
        var issues = Resolve<ReadProductIssues>();
        var result = await issues.ListAsync(Route<Guid>("id"), ProductHttp.EmployeeId(User),
            input.State ?? "open", input.Page ?? 1, cancellationToken);
        _ = await Send.ResultAsync(result.IsFailed ? ProductHttp.Error(result.Errors[0]) : Results.Ok(new IssuePage
        {
            Issues = result.Value.Issues.Select(issue => new IssueSummary { Number = issue.Number, Title = issue.Title }).ToArray(),
            HasNextPage = result.Value.HasNextPage
        }));
    }
}

internal sealed class GetProductIssueEndpoint : EndpointWithoutRequest<IResult>
{
    public override void Configure() => Get("/api/products/{id:guid}/issues/{number:int:min(1)}");

    public override async Task HandleAsync(CancellationToken cancellationToken)
    {
        var issues = Resolve<ReadProductIssues>();
        var result = await issues.GetAsync(Route<Guid>("id"), ProductHttp.EmployeeId(User),
            Route<int>("number"), cancellationToken);
        _ = await Send.ResultAsync(result.IsFailed ? ProductHttp.Error(result.Errors[0]) : Results.Ok(new IssueDetail
        {
            Number = result.Value.Number,
            Title = result.Value.Title,
            Description = result.Value.Description,
            State = result.Value.IsOpen ? IssueState.Open : IssueState.Closed,
            Url = result.Value.Url
        }));
    }
}
