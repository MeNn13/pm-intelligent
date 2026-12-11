using Ardalis.Specification;
using FastEndpoints;
using FluentValidation;
using PMIntelligent.API.Contracts;
using PMIntelligent.Application;
using PMIntelligent.Domain;
using PMIntelligent.Infrastructure;

namespace PMIntelligent.API.Endpoints;

internal sealed class ListProductsEndpoint : EndpointWithoutRequest<IResult>
{
    public override void Configure() => Get("/api/products");

    public override async Task HandleAsync(CancellationToken cancellationToken)
    {
        var products = Resolve<IReadRepositoryBase<ProductAggregate>>();
        var catalog = await products.ListAsync(new ProductCatalogForEmployee(ProductHttp.EmployeeId(User)), cancellationToken);
        _ = await Send.ResultAsync(Results.Ok(catalog.Select(product => new CatalogProduct
        {
            Id = product.Id.ToString(),
            Name = product.Name
        })));
    }
}

internal sealed class GetProductEndpoint : EndpointWithoutRequest<IResult>
{
    public override void Configure() => Get("/api/products/{id:guid}");

    public override async Task HandleAsync(CancellationToken cancellationToken)
    {
        var products = Resolve<IReadRepositoryBase<ProductAggregate>>();
        var employeeId = ProductHttp.EmployeeId(User);
        var product = await products.SingleOrDefaultAsync(
            new ProductForEmployee(Route<Guid>("id"), employeeId), cancellationToken);
        _ = await Send.ResultAsync(product is null ? Results.NotFound() : Results.Ok(ProductHttp.MapProduct(product, employeeId)));
    }
}

internal sealed class CreateProductInput
{
    [FromBody]
    public CreateProductRequest? Body { get; set; }
}

internal sealed class CreateProductValidator : Validator<CreateProductInput>
{
    public CreateProductValidator(GitLabServers gitlab)
    {
        _ = RuleFor(input => input.Body).NotNull().WithErrorCode(nameof(ProductErrorCode.InvalidRequest)).DependentRules(() =>
        {
            _ = RuleFor(input => input.Body!.Name).Must(name => ProductAggregate.NormalizeName(name) is not null)
                .WithErrorCode(nameof(ProductErrorCode.InvalidProductName));
            _ = RuleFor(input => input.Body!.RepositoryUrl)
                .Must(url => RepositoryValueObject.Parse(url) is { } repository
                    && (repository.Provider == RepositoryProvider.GitHub || gitlab.Allows(repository)))
                .WithErrorCode(nameof(ProductErrorCode.InvalidRepositoryUrl));
            _ = RuleFor(input => input.Body!.Token)
                .Must(ProductHttp.IsValidConnectionToken)
                .WithErrorCode(nameof(ProductErrorCode.InvalidToken));
        });
    }
}

internal sealed class ReplaceConnectionTokenInput
{
    [FromBody]
    public ReplaceConnectionTokenRequest? Body { get; set; }
}

internal sealed class ReplaceConnectionTokenValidator : Validator<ReplaceConnectionTokenInput>
{
    public ReplaceConnectionTokenValidator()
    {
        _ = RuleFor(input => input.Body).NotNull().WithErrorCode(nameof(ProductErrorCode.InvalidRequest)).DependentRules(() =>
        {
            _ = RuleFor(input => input.Body!.Token)
                .Must(token => token is { Length: <= 512 } && ProductHttp.IsValidConnectionToken(token))
                .WithErrorCode(nameof(ProductErrorCode.InvalidToken));
        });
    }
}

internal sealed class ReplaceConnectionTokenEndpoint : Endpoint<ReplaceConnectionTokenInput, IResult>
{
    public override void Configure() => Put("/api/products/{id:guid}/connection");

    public override async Task HandleAsync(ReplaceConnectionTokenInput input, CancellationToken cancellationToken)
    {
        var result = await Resolve<ReplaceConnectionToken>().ExecuteAsync(Route<Guid>("id"), ProductHttp.EmployeeId(User),
            input.Body!.Token.Trim(), cancellationToken);
        _ = await Send.ResultAsync(result.IsFailed
            ? ProductHttp.Error(result.Errors[0], invalidConnectionStatus: 422)
            : Results.NoContent());
    }
}

internal sealed class CreateProductEndpoint : Endpoint<CreateProductInput, IResult>
{
    public override void Configure() => Post("/api/products");

    public override async Task HandleAsync(CreateProductInput input, CancellationToken cancellationToken)
    {
        var connectProduct = Resolve<ConnectProduct>();
        var employeeId = ProductHttp.EmployeeId(User);
        var body = input.Body!;
        var repository = RepositoryValueObject.Parse(body.RepositoryUrl)!;
        var result = await connectProduct.ExecuteAsync(employeeId, body.Name, repository,
            body.Token.Trim(), cancellationToken);
        _ = await Send.ResultAsync(result.IsFailed
            ? ProductHttp.Error(result.Errors[0], invalidConnectionStatus: 422)
            : Results.Created($"/api/products/{result.Value.Id}", ProductHttp.MapProduct(result.Value, employeeId)));
    }
}
