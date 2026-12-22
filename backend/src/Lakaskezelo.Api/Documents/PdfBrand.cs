using QuestPDF.Drawing;
using QuestPDF.Fluent;
using QuestPDF.Infrastructure;

namespace Lakaskezelo.Api.Documents;

// A rendszer PDF-jeinek (bizonylat, adókimutatás, átadás-átvételi jegyzőkönyv) közös arculata, a felülettel egyezően:
// Poppins betű (beágyazva, OFL licenc: Fonts/OFL-Poppins.txt), kobaltkék kiemelés, halványkék-szürke dobozok 4 px-es
// sarokkal, a házas logó a fejlécben.
public static class PdfBrand
{
    public const string Font = "Poppins";
    public const string Accent = "#1D3FA6";
    public const string AccentSoft = "#E8ECF7";
    public const string Ink = "#18181B";
    public const string Muted = "#6B7385";
    public const string Line = "#E4E7EF";
    public const string Surface = "#F3F5FA";
    public const string Danger = "#B91C1C";
    public const float Radius = 4;

    private const string LogoSvg = """
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><circle cx="128" cy="128" r="128" fill="#1D3FA6"/>
        <g transform="translate(60 60) scale(0.53)"><path fill="#ffffff" d="M219.31,108.68l-80-80a16,16,0,0,0-22.62,0l-80,80A15.87,15.87,0,0,0,32,120v96a8,8,0,0,0,8,8h64a8,8,0,0,0,8-8V160h32v56a8,8,0,0,0,8,8h64a8,8,0,0,0,8-8V120A15.87,15.87,0,0,0,219.31,108.68ZM208,208H160V152a8,8,0,0,0-8-8H104a8,8,0,0,0-8,8v56H48V120l80-80,80,80Z"/></g></svg>
        """;

    private static int fontsRegistered;

    // A Poppins betűk egyszeri regisztrálása (a dokumentum-generálás előtt hívandó; többszöri hívás nem árt).
    public static void EnsureFonts()
    {
        if (Interlocked.Exchange(ref fontsRegistered, 1) == 1) return;
        var assembly = typeof(PdfBrand).Assembly;
        foreach (var name in assembly.GetManifestResourceNames().Where(n => n.EndsWith(".ttf", StringComparison.OrdinalIgnoreCase)))
        {
            using var stream = assembly.GetManifestResourceStream(name);
            if (stream is not null) FontManager.RegisterFont(stream);
        }
    }

    // Kis kerek logó (a felület márkajele).
    public static void Logo(IContainer container, float size = 22) => container.Width(size).Height(size).Svg(LogoSvg);
}
