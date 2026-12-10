using PMIntelligent.Domain;

namespace PMIntelligent.Application;

public sealed class ConnectProduct(IProductRepository products, IGitHubIssues github, IConnectionTokens tokens)
{
    public async Task<Product> ExecuteAsync(Guid employeeId, string name, GitHubRepository repository, string token,
        CancellationToken cancellationToken)
    {
        _ = await github.ListAsync(repository, token, "open", 1, cancellationToken);

        var productId = Guid.NewGuid();
        var connection = new GitHubConnection(repository, tokens.Protect(productId, token));
        var product = Product.Create(productId, name, employeeId, connection);
        return await products.AddAsync(product, cancellationToken);
    }
}
