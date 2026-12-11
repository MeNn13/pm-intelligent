using PMIntelligent.Application;

namespace PMIntelligent.Infrastructure;

internal static class IssueSelections
{
    public static async Task<bool> AdditionsAvailableAsync(IssueFieldEdit<IReadOnlyList<string>>? edit,
        StringComparer comparer, Func<Task<IReadOnlyList<string>>> readOptions)
    {
        if (edit is null)
        {
            return true;
        }

        string[] additions = edit.Value.Except(edit.Original, comparer).ToArray();
        return additions.Length == 0 || !additions.Except(await readOptions(), comparer).Any();
    }
}
