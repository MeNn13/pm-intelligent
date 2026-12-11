using System.Security.Cryptography;
using Ardalis.Specification;
using FluentResults;
using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public sealed record IssueFieldEdit<T>(T Original, T Value)
{
    public IssueFieldEdit<T>? IfChanged(Func<T, T, bool> equal) => equal(Original, Value) ? null : this;
    public bool ConflictsWith(T current, Func<T, T, bool> equal) => !equal(Original, current);
}

public sealed record IssueEdits(IssueFieldEdit<string>? Title, IssueFieldEdit<string>? Description,
    IssueFieldEdit<bool>? IsOpen, IssueFieldEdit<IReadOnlyList<string>>? Labels, IssueFieldEdit<IReadOnlyList<string>>? Assignees)
{
    public static bool SameSelection(IReadOnlyList<string> left, IReadOnlyList<string> right) =>
        left.ToHashSet(StringComparer.OrdinalIgnoreCase).SetEquals(right);
}

public sealed class RepositoryIssueConflict(RepositoryIssue current, bool titleChanged, bool descriptionChanged,
    bool stateChanged, bool labelsChanged, bool assigneesChanged) : Error("Issue edit conflict")
{
    public RepositoryIssue Current { get; } = current;
    public bool TitleChanged { get; } = titleChanged;
    public bool DescriptionChanged { get; } = descriptionChanged;
    public bool StateChanged { get; } = stateChanged;
    public bool LabelsChanged { get; } = labelsChanged;
    public bool AssigneesChanged { get; } = assigneesChanged;
    public bool HasConflicts => TitleChanged || DescriptionChanged || StateChanged || LabelsChanged || AssigneesChanged;
}

public sealed class IssueEditUnconfirmed(RepositoryIssue current) : Error("GitHub did not apply every issue edit")
{
    public RepositoryIssue Current { get; } = current;
}

public interface IIssueEditTransaction
{
    Task<T> ExecuteAsync<T>(RepositoryValueObject repository, int number, Func<Task<T>> edit,
        CancellationToken cancellationToken);
}

public sealed class ProductIssues(IReadRepositoryBase<ProductAggregate> products, RepositoryTracking tracking,
    IConnectionTokens tokens, IIssueEditTransaction issueEdits)
{
    public Task<Result<RepositoryIssuePage>> ListAsync(Guid productId, Guid employeeId, string state, int page,
        CancellationToken cancellationToken) =>
        WithConnectionAsync(productId, employeeId, (repository, token) =>
            tracking.ListAsync(repository, token, state, page, cancellationToken), cancellationToken);

    public Task<Result<RepositoryIssue>> GetAsync(Guid productId, Guid employeeId, int number,
        CancellationToken cancellationToken) =>
        WithConnectionAsync(productId, employeeId, (repository, token) =>
            GetIssueAsync(repository, token, number, cancellationToken), cancellationToken);

    public Task<Result<RepositoryIssueOptions>> GetEditOptionsAsync(Guid productId, Guid employeeId,
        CancellationToken cancellationToken) =>
        WithConnectionAsync(productId, employeeId, (repository, token) =>
            repository.Provider == RepositoryProvider.GitHub
                ? tracking.GetGitHubEditOptionsAsync(repository, token, cancellationToken)
                : Task.FromResult(Result.Fail<RepositoryIssueOptions>(new CatalogFailure(CatalogFailureKind.IssueEditingUnavailable))),
            cancellationToken, ProductRole.Editor);

    public async Task<Result<RepositoryIssue>> EditAsync(Guid productId, Guid employeeId, int number,
        IssueEdits edits, CancellationToken cancellationToken)
    {
        var connection = await GetConnectionAsync(productId, employeeId, ProductRole.Editor, cancellationToken);
        if (connection.IsFailed)
        {
            return Result.Fail<RepositoryIssue>(connection.Errors);
        }

        var repository = connection.Value.Repository;
        if (repository.Provider != RepositoryProvider.GitHub)
        {
            return Result.Fail<RepositoryIssue>(new CatalogFailure(CatalogFailureKind.IssueEditingUnavailable));
        }

        // Check the caller and load the token again after waiting for another edit.
        return await issueEdits.ExecuteAsync(repository, number, () =>
            WithConnectionAsync(productId, employeeId, (currentRepository, token) =>
                EditGitHubAsync(currentRepository, token, number, edits, cancellationToken),
                cancellationToken, ProductRole.Editor), cancellationToken);
    }

    private async Task<Result<RepositoryIssue>> EditGitHubAsync(RepositoryValueObject repository, string token, int number,
        IssueEdits edits, CancellationToken cancellationToken)
    {
        var changes = new IssueEdits(edits.Title?.IfChanged(string.Equals), edits.Description?.IfChanged(string.Equals),
            edits.IsOpen?.IfChanged(EqualState), edits.Labels?.IfChanged(IssueEdits.SameSelection),
            edits.Assignees?.IfChanged(IssueEdits.SameSelection));
        if (changes is { Labels: not null } or { Assignees: not null })
        {
            var available = await tracking.AreGitHubEditSelectionsAvailableAsync(repository, token, changes, cancellationToken);
            if (available.IsFailed)
            {
                return Result.Fail<RepositoryIssue>(available.Errors);
            }
            if (!available.Value)
            {
                return Result.Fail<RepositoryIssue>(new CatalogFailure(CatalogFailureKind.TrackerIssueEditRejected));
            }
        }

        var result = await GetIssueAsync(repository, token, number, cancellationToken);
        if (result.IsFailed || changes is { Title: null, Description: null, IsOpen: null, Labels: null, Assignees: null })
        {
            return result;
        }

        var current = result.Value;
        var conflict = new RepositoryIssueConflict(current,
            titleChanged: changes.Title?.ConflictsWith(current.Title, string.Equals) == true,
            descriptionChanged: changes.Description?.ConflictsWith(current.Description ?? "", string.Equals) == true,
            stateChanged: changes.IsOpen?.ConflictsWith(current.IsOpen, EqualState) == true,
            labelsChanged: changes.Labels?.ConflictsWith(current.Labels ?? [], IssueEdits.SameSelection) == true,
            assigneesChanged: changes.Assignees?.ConflictsWith(current.Assignees ?? [], IssueEdits.SameSelection) == true);
        if (conflict.HasConflicts)
        {
            return Result.Fail<RepositoryIssue>(conflict);
        }

        var saved = await tracking.EditGitHubAsync(repository, token, number, changes, cancellationToken);
        return saved.IsSuccess && !ConfirmsEdit(changes, saved.Value)
            ? Result.Fail<RepositoryIssue>(new IssueEditUnconfirmed(saved.Value))
            : saved;
    }

    // GitHub may silently ignore label or assignee updates when the connection lacks permission.
    private static bool ConfirmsEdit(IssueEdits changes, RepositoryIssue updated) =>
        (changes.IsOpen is not { } state || state.Value == updated.IsOpen)
        && (changes.Labels is not { } labels || IssueEdits.SameSelection(labels.Value, updated.Labels ?? []))
        && (changes.Assignees is not { } assignees || IssueEdits.SameSelection(assignees.Value, updated.Assignees ?? []));

    private static bool EqualState(bool left, bool right) => left == right;

    private async Task<Result<RepositoryIssue>> GetIssueAsync(RepositoryValueObject repository, string token, int number,
        CancellationToken cancellationToken)
    {
        var issue = await tracking.GetAsync(repository, token, number, cancellationToken);
        return issue.Bind(value => value is not null
            ? Result.Ok(value)
            : Result.Fail<RepositoryIssue>(new CatalogFailure(CatalogFailureKind.NotFound)));
    }

    private async Task<Result<T>> WithConnectionAsync<T>(Guid productId, Guid employeeId,
        Func<RepositoryValueObject, string, Task<Result<T>>> action, CancellationToken cancellationToken,
        ProductRole minimumRole = ProductRole.Reader)
    {
        var result = await GetConnectionAsync(productId, employeeId, minimumRole, cancellationToken);
        if (result.IsFailed)
        {
            return Result.Fail<T>(result.Errors);
        }

        var connection = result.Value;
        string token;
        try
        {
            token = tokens.Unprotect(productId, connection.ProtectedToken);
        }
        catch (CryptographicException)
        {
            return Result.Fail<T>(new CatalogFailure(CatalogFailureKind.ConnectionUnavailable));
        }
        return await action(connection.Repository, token);
    }

    private async Task<Result<RepositoryConnectionValueObject>> GetConnectionAsync(Guid productId, Guid employeeId,
        ProductRole minimumRole, CancellationToken cancellationToken)
    {
        var product = await products.SingleOrDefaultAsync(new ProductForEmployee(productId, employeeId), cancellationToken);
        return product switch
        {
            null => Result.Fail<RepositoryConnectionValueObject>(new CatalogFailure(CatalogFailureKind.NotFound)),
            _ when !product.Allows(employeeId, minimumRole) =>
                Result.Fail<RepositoryConnectionValueObject>(new CatalogFailure(CatalogFailureKind.Forbidden)),
            { Connection: { } connection } => Result.Ok(connection),
            _ => Result.Fail<RepositoryConnectionValueObject>(new CatalogFailure(CatalogFailureKind.ConnectionMissing))
        };
    }
}
