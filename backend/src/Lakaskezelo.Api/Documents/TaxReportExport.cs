using Lakaskezelo.Api.Billing;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using X = Lakaskezelo.Api.Documents.SimpleXlsx;

namespace Lakaskezelo.Api.Documents;

// Az adó és éves kimutatás letöltése Excelben és PDF-ben: ugyanaz, mint az oldalon (a két számítás és az
// ingatlanonkénti bontás), a tájékoztató megjegyzéssel.
public static class TaxReportExport
{
    public const string Note = "Tájékoztató jellegű becslés, nem adótanácsadás és nem adóbevallás. Költségként minden rögzített, nem továbbszámlázott rezsitétel és a rögzített egyéb költség (biztosítás, szerződéses díj, amortizáció, számlával igazolt javítás) számít; a továbbszámlázott tétel nem vonható le.";

    public static string Subject(TaxReport.Report r) => r.OwnerName is null
        ? "Minden ingatlan (teljes összeggel)"
        : $"{r.OwnerName} (a tulajdoni hányaddal arányosan)";

    public static string FileName(TaxReport.Report r, string extension)
    {
        var who = r.OwnerName is null ? "osszes" : Slug(r.OwnerName);
        return $"ado-kimutatas-{r.Year}-{who}.{extension}";
    }

    private static string Slug(string s)
    {
        var normalized = s.Normalize(System.Text.NormalizationForm.FormD);
        var chars = normalized.Where(c => System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c) != System.Globalization.UnicodeCategory.NonSpacingMark)
            .Select(c => char.IsLetterOrDigit(c) ? char.ToLowerInvariant(c) : '-');
        return string.Join("-", new string([.. chars]).Split('-', StringSplitOptions.RemoveEmptyEntries));
    }

    public static byte[] Xlsx(TaxReport.Report r)
    {
        var t = r.Tax;
        var x = new SimpleXlsx("Kimutatás", 34, 14, 18, 18, 22);
        x.Row(new X.Cell($"Adó és éves kimutatás – {r.Year} (tájékoztató)", X.Style.Title));
        x.Row(new X.Cell(Subject(r)));
        x.Row(new X.Cell($"Becsült SZJA (15%), a kiállított bizonylatok és a rögzített rezsi alapján. Készült: {BudapestClock.Now:yyyy.MM.dd.}", X.Style.Muted));
        x.Empty();
        x.Row(new X.Cell(""), new X.Cell(null), new X.Cell("10% költséghányaddal", X.Style.Bold), new X.Cell("Tételes költségelszámolással", X.Style.Bold));
        x.Row(new X.Cell("Bevétel"), new X.Cell(null), new X.Cell(t.Income, X.Style.Number), new X.Cell(t.Income, X.Style.Number));
        if (t.Withheld > 0) x.Row(new X.Cell("  ebből a bérlő által levont SZJA", X.Style.Muted), new X.Cell(null), new X.Cell(t.Withheld, X.Style.Number), new X.Cell(t.Withheld, X.Style.Number));
        x.Row(new X.Cell("Költség"), new X.Cell(null), new X.Cell(-(t.Income - t.FlatProfit), X.Style.Number), new X.Cell(-t.Costs, X.Style.Number));
        x.Row(new X.Cell("  ebből rezsi", X.Style.Muted), new X.Cell(null), new X.Cell(null), new X.Cell(-r.UtilityCosts, X.Style.Number));
        x.Row(new X.Cell("  ebből egyéb költség", X.Style.Muted), new X.Cell(null), new X.Cell(null), new X.Cell(-r.OtherCosts, X.Style.Number));
        x.Row(new X.Cell("Jövedelem", X.Style.Bold), new X.Cell(null), new X.Cell(t.FlatProfit, X.Style.BoldNumber), new X.Cell(t.ItemizedProfit, X.Style.BoldNumber));
        x.Row(new X.Cell("Becsült SZJA (15%)", X.Style.Bold), new X.Cell(null), new X.Cell(t.FlatTax, X.Style.BoldNumber), new X.Cell(t.ItemizedTax, X.Style.BoldNumber));
        x.Empty();
        x.Row(new X.Cell("Ingatlanonként", X.Style.Bold));
        x.Row(new X.Cell("Ingatlan", X.Style.Bold), new X.Cell("Hányad", X.Style.Bold), new X.Cell("Bevétel része", X.Style.Bold),
            new X.Cell("Költség része", X.Style.Bold), new X.Cell("Bérlő által levont SZJA", X.Style.Bold));
        foreach (var p in r.Properties)
            x.Row(new X.Cell(p.Name), new X.Cell(p.Share, X.Style.Percent), new X.Cell(p.Income, X.Style.Number),
                new X.Cell(p.Costs, X.Style.Number), new X.Cell(p.Withheld, X.Style.Number));
        x.Row(new X.Cell("Összesen", X.Style.Bold), new X.Cell(null), new X.Cell(r.Properties.Sum(p => p.Income), X.Style.BoldNumber),
            new X.Cell(r.Properties.Sum(p => p.Costs), X.Style.BoldNumber), new X.Cell(r.Properties.Sum(p => p.Withheld), X.Style.BoldNumber));
        x.Empty();
        x.Row(new X.Cell(Note, X.Style.Muted));
        return x.ToBytes();
    }

    private const string Ink = PdfBrand.Ink;
    private const string Muted = PdfBrand.Muted;
    private const string Line = PdfBrand.Line;
    private const string Surface = PdfBrand.Surface;
    private const string Accent = PdfBrand.Accent;
    private const string Good = "#067647";

    public static byte[] Pdf(TaxReport.Report r)
    {
        var t = r.Tax;
        var diff = Math.Abs(t.FlatTax - t.ItemizedTax);
        static string Ft(decimal v) => v < 0 ? $"− {MoneyFormat.Huf(-v)}" : MoneyFormat.Huf(v);

        PdfBrand.EnsureFonts();
        return QuestPDF.Fluent.Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.MarginHorizontal(42);
                page.MarginVertical(32);
                page.DefaultTextStyle(s => s.FontSize(10).FontFamily(PdfBrand.Font).FontColor(Ink).LineHeight(1.3f));

                page.Content().Column(col =>
                {
                    col.Spacing(14);
                    col.Item().Column(head =>
                    {
                        head.Item().Height(3).Background(Accent);
                        head.Item().PaddingTop(14).Row(t =>
                        {
                            t.ConstantItem(32).PaddingTop(1).Element(c => PdfBrand.Logo(c, 22));
                            t.RelativeItem().Text($"ADÓ ÉS ÉVES KIMUTATÁS – {r.Year}").FontSize(18).SemiBold();
                        });
                        head.Item().PaddingTop(2).Text("TÁJÉKOZTATÓ JELLEGŰ, NEM ADÓBEVALLÁS").FontSize(8).SemiBold().FontColor(Muted).LetterSpacing(0.06f);
                        head.Item().PaddingTop(3).Text(Subject(r)).FontSize(11);
                        head.Item().PaddingTop(2).Text($"Becsült SZJA (15%), a kiállított bizonylatok és a rögzített rezsi alapján. Készült: {BudapestClock.Now:yyyy.MM.dd.}")
                            .FontSize(9).FontColor(Muted);
                    });

                    col.Item().Row(row =>
                    {
                        row.Spacing(14);
                        void Tile(string title, decimal tax, bool better, (string, string)[] lines) =>
                            row.RelativeItem().Border(1).BorderColor(better ? Good : Line).CornerRadius(PdfBrand.Radius).Padding(12).Column(c =>
                            {
                                // A cím és alatta (a kedvezőbbnél) a különbség, külön sorban, hogy szűk helyen se érjenek össze.
                                c.Item().Text(title).FontSize(9).FontColor(Muted);
                                if (better) c.Item().PaddingTop(2).Text($"Kedvezőbb: {MoneyFormat.Huf(diff)}-tal kevesebb").FontSize(8).FontColor(Good).SemiBold();
                                c.Item().PaddingTop(4).Text(MoneyFormat.Huf(tax)).FontSize(17).SemiBold();
                                c.Item().PaddingTop(6).LineHorizontal(0.5f).LineColor(Line);
                                for (var i = 0; i < lines.Length; i++)
                                {
                                    var (k, v) = lines[i];
                                    var last = i == lines.Length - 1;
                                    c.Item().PaddingTop(4).Row(l =>
                                    {
                                        var key = l.RelativeItem().Text(k).FontSize(9);
                                        var val = l.AutoItem().Text(v).FontSize(9);
                                        if (last) { key.SemiBold(); val.SemiBold(); }
                                    });
                                }
                            });
                        (string, string)[] income = t.Withheld > 0
                            ? [("Bevétel", Ft(t.Income)), ("   ebből a bérlő által levont SZJA", MoneyFormat.Huf(t.Withheld))]
                            : [("Bevétel", Ft(t.Income))];
                        Tile("10% költséghányaddal", t.FlatTax, diff > 0 && t.FlatTax < t.ItemizedTax,
                            [.. income, ("Költséghányad (10%)", Ft(-(t.Income - t.FlatProfit))), ("Jövedelem", Ft(t.FlatProfit))]);
                        Tile("Tételes költségelszámolással", t.ItemizedTax, diff > 0 && t.ItemizedTax < t.FlatTax,
                            [.. income, ("Rezsi költségek", Ft(-r.UtilityCosts)), ("Egyéb költségek", Ft(-r.OtherCosts)), ("Jövedelem", Ft(t.ItemizedProfit))]);
                    });

                    if (t.Withheld > 0)
                        col.Item().Text($"Ebből {MoneyFormat.Huf(t.Withheld)} SZJA-t a bérlő von le a bérleti díjból, és ő fizet be.").FontSize(9);

                    col.Item().Column(c =>
                    {
                        c.Item().Text("Ingatlanonként").FontSize(11).SemiBold();
                        c.Item().Text(r.OwnerName is null ? "Teljes összeggel" : "A tulajdoni hányaddal arányosan").FontSize(9).FontColor(Muted);
                        c.Item().PaddingTop(6).Table(table =>
                        {
                            table.ColumnsDefinition(cd =>
                            {
                                cd.RelativeColumn(3);
                                cd.RelativeColumn(1);
                                cd.RelativeColumn(1.6f);
                                cd.RelativeColumn(1.6f);
                                cd.RelativeColumn(1.8f);
                            });
                            static IContainer Head(IContainer x) => x.Background(Surface).PaddingVertical(5).PaddingHorizontal(6);
                            static IContainer Cell(IContainer x) => x.BorderBottom(0.5f).BorderColor(Line).PaddingVertical(5).PaddingHorizontal(6);
                            table.Header(h =>
                            {
                                h.Cell().Element(Head).Text("Ingatlan").FontSize(8.5f).FontColor(Muted);
                                h.Cell().Element(Head).AlignRight().Text("Hányad").FontSize(8.5f).FontColor(Muted);
                                h.Cell().Element(Head).AlignRight().Text("Bevétel része").FontSize(8.5f).FontColor(Muted);
                                h.Cell().Element(Head).AlignRight().Text("Költség része").FontSize(8.5f).FontColor(Muted);
                                h.Cell().Element(Head).AlignRight().Text("Bérlő által levont SZJA").FontSize(8.5f).FontColor(Muted);
                            });
                            foreach (var p in r.Properties)
                            {
                                table.Cell().Element(Cell).Text(p.Name).FontSize(9).SemiBold();
                                table.Cell().Element(Cell).AlignRight().Text($"{Math.Round(p.Share * 100, 1)}%").FontSize(9);
                                table.Cell().Element(Cell).AlignRight().Text(MoneyFormat.Huf(p.Income)).FontSize(9);
                                table.Cell().Element(Cell).AlignRight().Text(MoneyFormat.Huf(p.Costs)).FontSize(9);
                                table.Cell().Element(Cell).AlignRight().Text(MoneyFormat.Huf(p.Withheld)).FontSize(9);
                            }
                            table.Cell().Element(Cell).Text("Összesen").FontSize(9).SemiBold();
                            table.Cell().Element(Cell);
                            table.Cell().Element(Cell).AlignRight().Text(MoneyFormat.Huf(r.Properties.Sum(p => p.Income))).FontSize(9).SemiBold();
                            table.Cell().Element(Cell).AlignRight().Text(MoneyFormat.Huf(r.Properties.Sum(p => p.Costs))).FontSize(9).SemiBold();
                            table.Cell().Element(Cell).AlignRight().Text(MoneyFormat.Huf(r.Properties.Sum(p => p.Withheld))).FontSize(9).SemiBold();
                        });
                    });

                    col.Item().Background(Surface).CornerRadius(PdfBrand.Radius).Padding(10).Text(Note).FontSize(8.5f).FontColor(Muted);
                });
            });
        }).GeneratePdf();
    }
}
