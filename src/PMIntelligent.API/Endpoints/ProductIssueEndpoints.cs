using FastEndpoints;
using FluentValidation;
using PMIntelligent.API.Contracts;
using PMIntelligent.Application;
using PMIntelligent.Domain;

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

internal sealed class GetProductIssueEditOptionsEndpoint : EndpointWithoutRequest<IResult>
{
    public override void Configure() => Get("/api/products/{id:guid}/issues/edit-options");

    public override async Task HandleAsync(CancellationToken cancellationToken)
    {
        var result = await Resolve<ProductIssues>().GetEditOptionsAsync(Route<Guid>("id"), ProductHttp.EmployeeId(User),
            cancellationToken);
        _ = await Send.ResultAsync(result.IsSuccess ? Results.Ok(new IssueEditOptions
        {
            Labels = result.Value.Labels.ToArray(),
            Assignees = result.Value.Assignees.ToArray()
        }) : ProductIssueHttp.Error(result.Errors[0]));
    }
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
            _ = RuleFor(input => input.Body!.State)
                .Must(state => state is null || (state.Original is "open" or "closed" && state.Value is "open" or "closed"))
                .WithErrorCode(nameof(ProductErrorCode.InvalidRequest));
            _ = RuleFor(input => input.Body!.Labels).Must(labels => ValidSelection(labels, StringComparer.Ordinal))
                .WithErrorCode(nameof(ProductErrorCode.InvalidRequest));
            _ = RuleFor(input => input.Body!.Assignees).Must(assignees => ValidSelection(assignees, StringComparer.OrdinalIgnoreCase))
                .WithErrorCode(nameof(ProductErrorCode.InvalidRequest));
        });
    }

    private static bool ValidSelection(IssueSelectionChange? selection, StringComparer comparer) =>
        selection is null || (ValidValues(selection.Original, comparer) && ValidValues(selection.Value, comparer));

    private static bool ValidValues(ICollection<string>? values, StringComparer comparer) =>
        values is not null && values.All(value => !string.IsNullOrWhiteSpace(value))
        && values.Distinct(comparer).Count() == values.Count;
}

internal sealed class EditProductIssueEndpoint : Endpoint<EditProductIssueInput, IResult>
{
    public override void Configure() => Patch("/api/products/{id:guid}/issues/{number:int:min(1)}");

    public override async Task HandleAsync(EditProductIssueInput input, CancellationToken cancellationToken)
    {
        var body = input.Body!;
        var edits = new IssueEdits(MapChange(body.Title), MapChange(body.Description),
            body.State is { } state ? new(state.Original == "open", state.Value == "open") : null,
            MapSelection(body.Labels), MapSelection(body.Assignees));
        var result = await Resolve<ProductIssues>().EditAsync(Route<Guid>("id"), ProductHttp.EmployeeId(User),
            Route<int>("number"), edits, cancellationToken);
        _ = await Send.ResultAsync(ProductIssueHttp.Detail(result));
    }

    private static IssueFieldEdit<string>? MapChange(IssueTextChange? change) =>
        change is null ? null : new(change.Original, change.Value);

    private static IssueFieldEdit<IReadOnlyList<string>>? MapSelection(IssueSelectionChange? change) =>
        change is null ? null : new(change.Original.ToArray(), change.Value.ToArray());
}

internal static class ProductIssueHttp
{
    public static IResult Detail(FluentResults.Result<RepositoryIssue> result) =>
        result.IsSuccess ? Results.Ok(MapIssue(result.Value)) : Error(result.Errors[0]);

    public static IResult Error(FluentResults.IError error) =>
        error switch
        {
            RepositoryIssueConflict conflict => Results.Conflict(new IssueEditConflict
            {
                Code = IssueEditConflictCode.IssueEditConflict,
                Current = MapIssue(conflict.Current),
                TitleChanged = conflict.TitleChanged,
                DescriptionChanged = conflict.DescriptionChanged,
                StateChanged = conflict.StateChanged,
                LabelsChanged = conflict.LabelsChanged,
                AssigneesChanged = conflict.AssigneesChanged
            }),
            CatalogFailure { Kind: CatalogFailureKind.InvalidIssueEdit } =>
                Results.BadRequest(new ProductError { Code = ProductErrorCode.InvalidRequest }),
            CatalogFailure { Kind: CatalogFailureKind.TrackerIssueEditRejected } failure =>
                EditRejected(failure.Provider),
            CatalogFailure { Kind: CatalogFailureKind.TrackerIssueDescriptionQuickAction } failure =>
                EditRejected(failure.Provider, descriptionContainsQuickActions: true),
            IssueEditUnconfirmed unconfirmed =>
                EditRejected(unconfirmed.Provider, MapIssue(unconfirmed.Current)),
            var failure => ProductHttp.Error(failure)
        };

    private static IResult EditRejected(RepositoryProvider? provider, IssueDetail? current = null,
        bool? descriptionContainsQuickActions = null) =>
        Results.UnprocessableEntity(new IssueEditError
        {
            Code = IssueEditErrorCode.GithubIssueEditRejected,
            Provider = provider == RepositoryProvider.GitLab ? IssueEditErrorProvider.Gitlab : null,
            DescriptionContainsQuickActions = descriptionContainsQuickActions,
            Current = current
        });

    private static IssueDetail MapIssue(RepositoryIssue issue) => new()
    {
        Number = issue.Number,
        Title = issue.Title,
        Description = issue.Description,
        State = issue.IsOpen ? IssueState.Open : IssueState.Closed,
        Url = issue.Url,
        Labels = issue.Labels?.ToArray(),
        Assignees = issue.Assignees?.ToArray()
    };
}
