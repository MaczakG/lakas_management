using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;

namespace Lakaskezelo.Api.Auth;

// „Belépés Google-lel”: a böngészőben a Google Identity Services adja az ID tokent (JWT); itt a Google nyilvános
// kulcsaival ellenőrizzük (aláírás, kibocsátó, közönség = a mi kliensazonosítónk, lejárat), és csak megerősített
// e-mail-címet fogadunk el. Kliensazonosító nélkül (Google__ClientId üres) a Google-belépés ki van kapcsolva.
public sealed class GoogleIdTokenValidator(IConfiguration configuration, ILogger<GoogleIdTokenValidator> logger)
{
    public sealed record GoogleUser(string Email, string FullName);

    private static readonly string[] Issuers = ["https://accounts.google.com", "accounts.google.com"];

    // A Google kulcsai cserélődnek: a ConfigurationManager gyorsítótárazza és időnként frissíti őket.
    private readonly ConfigurationManager<OpenIdConnectConfiguration> oidc = new(
        "https://accounts.google.com/.well-known/openid-configuration",
        new OpenIdConnectConfigurationRetriever(),
        new HttpDocumentRetriever { RequireHttps = true });

    public string? ClientId => configuration["Google:ClientId"] is { Length: > 0 } id ? id.Trim() : null;

    public async Task<GoogleUser?> ValidateAsync(string? credential, CancellationToken ct)
    {
        if (ClientId is not { } clientId || string.IsNullOrWhiteSpace(credential)) return null;
        // Formailag hibás token: a Google kulcsainak lekérése nélkül elutasítjuk.
        if (!new JsonWebTokenHandler().CanReadToken(credential)) return null;
        try
        {
            var config = await oidc.GetConfigurationAsync(ct);
            var result = await new JsonWebTokenHandler().ValidateTokenAsync(credential, new TokenValidationParameters
            {
                ValidIssuers = Issuers,
                ValidAudience = clientId,
                IssuerSigningKeys = config.SigningKeys,
                ValidateLifetime = true,
                ClockSkew = TimeSpan.FromMinutes(2),
            });
            if (!result.IsValid)
            {
                logger.LogWarning(result.Exception, "Google ID token rejected");
                return null;
            }
            var claims = result.Claims;
            var email = claims.TryGetValue("email", out var e) ? e?.ToString()?.Trim().ToLowerInvariant() : null;
            var verified = claims.TryGetValue("email_verified", out var v)
                && (v is bool b ? b : string.Equals(v?.ToString(), "true", StringComparison.OrdinalIgnoreCase));
            if (string.IsNullOrEmpty(email) || !verified) return null;
            var name = claims.TryGetValue("name", out var n) ? n?.ToString()?.Trim() ?? "" : "";
            return new GoogleUser(email, name);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Google ID token could not be validated");
            return null;
        }
    }
}
