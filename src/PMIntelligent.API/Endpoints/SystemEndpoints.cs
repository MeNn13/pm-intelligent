using FastEndpoints;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using PMIntelligent.API.Contracts;

namespace PMIntelligent.API.Endpoints;

internal sealed class HealthEndpoint : EndpointWithoutRequest<HealthResponse>
{
    public override void Configure()
    {
        Get("/health");
        AllowAnonymous();
    }

    public override Task HandleAsync(CancellationToken cancellationToken) =>
        Send.OkAsync(new HealthResponse { Status = "ok" }, cancellationToken);
}

internal sealed class LoginEndpoint : EndpointWithoutRequest<IResult>
{
    public override void Configure()
    {
        Get("/auth/login");
        AllowAnonymous();
    }

    public override Task HandleAsync(CancellationToken cancellationToken) => Send.ResultAsync(
        Results.Challenge(new AuthenticationProperties { RedirectUri = "/" }, [OpenIdConnectDefaults.AuthenticationScheme]));
}
