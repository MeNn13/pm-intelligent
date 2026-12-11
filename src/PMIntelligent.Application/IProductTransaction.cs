namespace PMIntelligent.Application;

public interface IProductTransaction
{
    Task<T> ExecuteAsync<T>(Guid productId, Func<Task<T>> change, CancellationToken cancellationToken);
}
