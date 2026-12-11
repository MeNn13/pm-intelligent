namespace PMIntelligent.Infrastructure;

internal static class IssuePagination
{
    public static bool HasNextLink(HttpResponseMessage response) =>
        response.Headers.TryGetValues("Link", out var links)
        && links.SelectMany(link => link.Split(','))
            .Any(link => link.TrimEnd().EndsWith("; rel=\"next\"", StringComparison.Ordinal));
}
