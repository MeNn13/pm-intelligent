using Microsoft.AspNetCore.DataProtection;
using PMIntelligent.Application;

namespace PMIntelligent.API;

internal sealed class ConnectionTokens(IDataProtectionProvider provider) : IConnectionTokens
{
    public string Protect(Guid productId, string token) => Protector(productId).Protect(token);
    public string Unprotect(Guid productId, string protectedToken) => Protector(productId).Unprotect(protectedToken);

    private IDataProtector Protector(Guid productId) =>
        provider.CreateProtector("GitHub repository token", productId.ToString());
}
