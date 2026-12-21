using Lakaskezelo.Api.Auth;
using Lakaskezelo.Api.Controllers;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Lakaskezelo.Tests;

// Regisztráció: kötelező telefonszám formája; Google-belépés kliensazonosító nélkül ki van kapcsolva.
public class RegistrationRulesTests
{
    [Theory]
    [InlineData("+36 30 123 4567")]
    [InlineData("06-30/123-4567")]
    [InlineData("(06 1) 234 5678")]
    public void Phone_accepts_common_hungarian_formats(string phone) => Assert.Null(AuthController.PhoneError(phone));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("12345")]
    [InlineData("+36 30 abc 4567")]
    public void Phone_rejects_missing_short_or_letters(string? phone) => Assert.NotNull(AuthController.PhoneError(phone));

    private static GoogleIdTokenValidator Validator(string? clientId) => new(
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Google:ClientId"] = clientId }).Build(),
        NullLogger<GoogleIdTokenValidator>.Instance);

    [Fact]
    public async Task Google_is_disabled_without_client_id()
    {
        var v = Validator(null);
        Assert.Null(v.ClientId);
        Assert.Null(await v.ValidateAsync("eyJhbGciOiJSUzI1NiJ9.e30.sig", CancellationToken.None));
    }

    [Fact]
    public async Task Google_rejects_a_malformed_credential_without_network()
    {
        var v = Validator("test-client.apps.googleusercontent.com");
        Assert.Null(await v.ValidateAsync("not-a-jwt", CancellationToken.None));
        Assert.Null(await v.ValidateAsync("", CancellationToken.None));
    }
}
