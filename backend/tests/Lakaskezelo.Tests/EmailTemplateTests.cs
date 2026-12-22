using Lakaskezelo.Api.Notifications;

namespace Lakaskezelo.Tests;

public class EmailTemplateTests
{
    [Fact]
    public void Render_UsesAppBrandAndEncodesHeading()
    {
        var html = EmailTemplate.Render("Előnézet", "Teszt <2026>", "<p>Szöveg</p>", ("Megnyitás", "https://example.test/x"));
        Assert.Contains("#1D3FA6", html);                // kobalt akcentus (felső csík, gomb)
        Assert.Contains("Poppins", html);
        Assert.Contains("Teszt &lt;2026&gt;", html); // a cím HTML-kódolva
        Assert.Contains("<p>Szöveg</p>", html);          // a törzs nyers HTML
        Assert.Contains("href=\"https://example.test/x\"", html);
        Assert.Contains("border-radius:4px", html);

        // Mintakép a dizájnhoz: EMAIL_PREVIEW_DIR megadásakor a levél HTML-je oda is kikerül.
        if (Environment.GetEnvironmentVariable("EMAIL_PREVIEW_DIR") is { Length: > 0 } dir)
            File.WriteAllText(Path.Combine(dir, "email-preview.html"), html);
    }

    [Fact]
    public void Render_WithoutCta_HasNoButton()
    {
        var html = EmailTemplate.Render("x", "Cím", "<p>Törzs</p>");
        Assert.DoesNotContain("<a href=", html);
    }
}

public class PdfBrandTests
{
    [Fact]
    public void PoppinsFonts_AreEmbedded()
    {
        var names = typeof(Lakaskezelo.Api.Documents.PdfBrand).Assembly.GetManifestResourceNames();
        foreach (var weight in new[] { "Regular", "Medium", "SemiBold", "Bold" })
            Assert.Contains(names, n => n.EndsWith($"Poppins-{weight}.ttf", StringComparison.Ordinal));
        Lakaskezelo.Api.Documents.PdfBrand.EnsureFonts(); // többszöri hívás sem dob
        Lakaskezelo.Api.Documents.PdfBrand.EnsureFonts();
    }
}
