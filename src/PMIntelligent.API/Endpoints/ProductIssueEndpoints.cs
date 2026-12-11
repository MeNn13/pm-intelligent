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
        var issues = Resolve<ProductIssues>();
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
        var issues = Resolve<ProductIssues>();
        var result = await issues.GetAsync(Route<Guid>("id"), ProductHttp.EmployeeId(User),
            Route<int>("number"), cancellationToken);
        _ = await Send.ResultAsync(ProductIssueHttp.Detail(result));
    }
}

internal sealed class EditProductIssueInput
{
    [FromBody]
    public EditIssueRequest? Body { get; set; }
}

internal sealed class EditProductIssueValidator : Validator<EditProductIssueInput>
{
    public EditProductIssueValidator()
    {
        _ = RuleFor(input => input.Body).NotNull().WithErrorCode(nameof(ProductErrorCode.InvalidRequest)).DependentRules(() =>
        {
            _ = RuleFor(input => input.Body!.Title)
                .Must(title => title is null || (title.Original is not null && !string.IsNullOrWhiteSpace(title.Value)))
                .WithErrorCode(nameof(ProductErrorCode.InvalidRequest));
            _ = RuleFor(input => input.Body!.Description)
                .Must(description => description is null or { Original: not null, Value: not null })
                .WithErrorCode(nameof(ProductErrorCode.InvalidRequest));
        });
    }
}

internal sealed class EditProductIssueEndpoint : Endpoint<EditProductIssueInput, IResult>
{
    public override void Configure() => Patch("/api/products/{id:guid}/issues/{number:int:min(1)}");

    public override async Task HandleAsync(EditProductIssueInput input, CancellationToken cancellationToken)
    {
        var result = await Resolve<ProductIssues>().EditAsync(Route<Guid>("id"), ProductHttp.EmployeeId(User),
            Route<int>("number"), MapChange(input.Body!.Title), MapChange(input.Body.Description), cancellationToken);
        _ = await Send.ResultAsync(ProductIssueHttp.Detail(result));
    }

    private static IssueTextEdit? MapChange(IssueTextChange? change) =>
        change is null ? null : new IssueTextEdit(change.Original, change.Value);
}

internal static class ProductIssueHttp
{
    public static IResult Detail(FluentResults.Result<RepositoryIssue> result) =>
        result.IsSuccess ? Results.Ok(MapIssue(result.Value)) : result.Errors[0] switch
        {
            IssueTextConflict conflict => Results.Conflict(new IssueEditConflict
            {
                Code = IssueEditConflictCode.IssueEditConflict,
                Current = MapIssue(conflict.Current),
                TitleChanged = conflict.TitleChanged,
                DescriptionChanged = conflict.DescriptionChanged
            }),
            CatalogFailure { Kind: CatalogFailureKind.IssueEditingUnavailable } =>
                EditRejected(IssueEditErrorCode.IssueEditingUnavailable),
            CatalogFailure { Kind: CatalogFailureKind.TrackerIssueEditRejected } =>
                EditRejected(IssueEditErrorCode.GithubIssueEditRejected),
            var failure => ProductHttp.Error(failure)
        };

    private static IResult EditRejected(IssueEditErrorCode code) =>
        Results.UnprocessableEntity(new IssueEditError { Code = code });

    private static IssueDetail MapIssue(RepositoryIssue issue) => new()
    {
        Number = issue.Number,
        Title = issue.Title,
        Description = issue.Description,
        State = issue.IsOpen ? IssueState.Open : IssueState.Closed,
        Url = issue.Url
    };
}
