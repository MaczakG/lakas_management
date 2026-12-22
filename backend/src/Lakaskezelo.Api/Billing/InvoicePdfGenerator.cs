using System.Text.RegularExpressions;
using Lakaskezelo.Api.Documents;
using Lakaskezelo.Domain.Entities;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace Lakaskezelo.Api.Billing;

// A „Számviteli bizonylat” PDF-je. Az adattartalom a felhasználó eredeti sablonjáé (kiállító, bérbe vevő, a gazdasági
// esemény megnevezése, tételek, árfolyam-megjegyzés, a bérleti díj jogosultjai, kelt, aláírás); az elrendezés
// áttekinthetőbb: fejléc a bizonylat adataival, a két fél egymás mellett, a tételek táblázata jobbra zárt
// összegekkel és kiemelt végösszeggel. Ha a sablon később finomodik, ez az egyetlen fájl, amit módosítani kell — a
// hívó oldal (InvoiceGenerationService, InvoicePdfStore) csak a visszaadott byte[]-tel dolgozik.
public static class InvoicePdfGenerator
{
    private static readonly string[] MonthNames =
        ["január", "február", "március", "április", "május", "június",
         "július", "augusztus", "szeptember", "október", "november", "december"];

    // Színek a közös PDF-arculatból (Documents/PdfBrand): sötét szöveg, halványkék-szürke felület, kobaltkék kiemelés
    // (felső csík, végösszeg), sztornónál piros.
    private const string Ink = PdfBrand.Ink;
    private const string Muted = PdfBrand.Muted;
    private const string Line = PdfBrand.Line;
    private const string Surface = PdfBrand.Surface;
    private const string Accent = PdfBrand.Accent;
    private const string Danger = PdfBrand.Danger;

    // A tételeket külön paraméterként kapja, nem az invoice.Lines navigációból olvassa — az
    // InvoiceGenerationService szándékosan nem tölti fel azt a listát (ld. ottani megjegyzés).
    // Sztornó bizonylatnál (invoice.IsStorno) a cancelsNumber az eredeti (sztornózott) bizonylat száma; a sorok
    // ilyenkor az eredeti sorok negatív összegekkel.
    // F-41: az előző egyenleg egy sorban (számlázó megjegyzéséhez); 0 / null esetén nincs.
    public static string? PreviousBalanceNote(decimal? previous, decimal total) => previous is { } p && p != 0
        ? (p > 0 ? $"Előző egyenleg (hátralék): {MoneyFormat.Huf(p)}" : $"Előző egyenleg (túlfizetés): {MoneyFormat.Huf(-p)}")
          + $"; fizetendő összesen: {MoneyFormat.Huf(Math.Max(0, total + p))} (tájékoztató)"
        : null;

    public static byte[] Generate(Invoice invoice, Property property, Tenant? tenant, AppSettings settings, List<InvoiceLine> lines, string? cancelsNumber = null)
    {
        var periodLabel = $"{invoice.PeriodYear}. {MonthNames[invoice.PeriodMonth - 1]}";
        var issuerCity = ExtractCity(settings.IssuerAddress);
        var issuedLabel = $"{invoice.IssuedAt:yyyy.MM.dd.}";
        var accent = invoice.IsStorno ? Danger : Accent;
        // A bérlő által levont SZJA nem tétel: a bizonylat a teljes összegről szól, a levonás és az átutalandó összeg
        // csak tájékoztatásul áll a végösszeg alatt.
        var szja = lines.Where(l => l.Label == InvoiceGenerationService.SzjaLabel).Sum(l => l.Amount);
        lines = [.. lines.Where(l => l.Label != InvoiceGenerationService.SzjaLabel)];
        // A bérleti díj sora(i) a fő táblázatban, a rezsitételek a „Rezsitételek” mellékletben. Egyetlen rezsitételnél
        // nincs külön táblázat.
        var rentLines = lines.Where(l => l.Label.StartsWith(InvoiceLine.RentLabel, StringComparison.Ordinal)).ToList();
        var otherLines = lines.Where(l => !rentLines.Contains(l)).ToList();
        var splitUtility = rentLines.Count > 0 && otherLines.Count > 1;
        var mainLines = splitUtility ? rentLines : lines;
        var utilityLines = splitUtility ? otherLines : [];
        static string OrDash(string? value) => string.IsNullOrWhiteSpace(value) ? "—" : value.Trim();

        PdfBrand.EnsureFonts();
        var document = QuestPDF.Fluent.Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.MarginHorizontal(42);
                page.MarginTop(32);
                page.MarginBottom(26);
                page.DefaultTextStyle(x => x.FontSize(10).FontFamily(PdfBrand.Font).FontColor(Ink).LineHeight(1.3f));

                // Kis, nagybetűs címke (mezőnév, táblázatfej).
                static void Label(IContainer c, string text) => c.Text(text.ToUpperInvariant()).FontSize(7.5f).SemiBold().FontColor(Muted).LetterSpacing(0.06f);

                page.Content().Column(col =>
                {
                    col.Spacing(14);

                    // ---------- fejléc: a bizonylat neve és azonosító adatai ----------
                    col.Item().Column(head =>
                    {
                        head.Item().Height(3).Background(accent);
                        head.Item().PaddingTop(14).Row(row =>
                        {
                            row.ConstantItem(34).PaddingTop(2).Element(c => PdfBrand.Logo(c, 24));
                            row.RelativeItem().Column(c =>
                            {
                                // Sztornónál a „SZTORNÓ” külön, kiemelt sorban áll a név fölött (egy sorban nem férne ki).
                                if (invoice.IsStorno) c.Item().PaddingBottom(1).Text("SZTORNÓ").FontSize(11).SemiBold().FontColor(Danger).LetterSpacing(0.08f);
                                c.Item().Text("SZÁMVITELI BIZONYLAT").FontSize(19).SemiBold().LetterSpacing(-0.01f);
                                c.Item().PaddingTop(3).Text(periodLabel).FontSize(11).FontColor(Muted);
                            });
                            row.ConstantItem(236).Table(meta =>
                            {
                                meta.ColumnsDefinition(columns =>
                                {
                                    columns.RelativeColumn();
                                    columns.ConstantColumn(118);
                                });
                                void Meta(string label, string value, bool strong = false)
                                {
                                    meta.Cell().PaddingVertical(2).AlignRight().AlignMiddle().Element(c => Label(c, label));
                                    var text = meta.Cell().PaddingVertical(2).PaddingLeft(10).AlignRight().Text(value);
                                    if (strong) text.FontSize(12).SemiBold();
                                }
                                Meta("Bizonylat száma", invoice.Number, strong: true);
                                if (invoice.IsStorno) Meta("Sztornózott bizonylat", OrDash(cancelsNumber));
                                Meta("Időszak", periodLabel);
                                Meta("Kelt", issuedLabel);
                            });
                        });
                    });

                    // ---------- a két fél ----------
                    col.Item().Row(row =>
                    {
                        row.Spacing(14);
                        void Party(string title, string? name, string? address, string extraLabel, string? extraValue) =>
                            row.RelativeItem().Background(Surface).CornerRadius(PdfBrand.Radius).PaddingVertical(11).PaddingHorizontal(14).Column(c =>
                            {
                                c.Item().Element(x => Label(x, title));
                                c.Item().PaddingTop(5).Text(OrDash(name)).FontSize(12).SemiBold();
                                c.Item().PaddingTop(2).Text(OrDash(address));
                                c.Item().PaddingTop(6).Element(x => Label(x, extraLabel));
                                c.Item().PaddingTop(1).Text(OrDash(extraValue));
                            });
                        Party("Bizonylat kiállító", settings.IssuerName, settings.IssuerAddress, "Bankszámlaszám", settings.IssuerBankAccount);
                        Party("Bérbe vevő", tenant?.Name, tenant?.Address, "Adószám", tenant?.TaxId);
                    });

                    // ---------- a gazdasági esemény ----------
                    col.Item().Column(c =>
                    {
                        c.Item().Element(x => Label(x, "Gazdasági esemény megnevezése"));
                        c.Item().PaddingTop(3).Text(invoice.IsStorno
                            ? $"{property.Name} bérleti díja — a(z) {cancelsNumber} számú bizonylat sztornója"
                            : $"{property.Name} bérleti díja").FontSize(11);
                    });

                    // ---------- tételek ----------
                    col.Item().Column(items =>
                    {
                        items.Item().Table(table =>
                        {
                            table.ColumnsDefinition(columns =>
                            {
                                columns.RelativeColumn();
                                columns.ConstantColumn(130);
                            });

                            table.Header(header =>
                            {
                                header.Cell().BorderBottom(1).BorderColor(Ink).PaddingBottom(5).Element(c => Label(c, "Megnevezés"));
                                header.Cell().BorderBottom(1).BorderColor(Ink).PaddingBottom(5).AlignRight().Element(c => Label(c, "Összeg"));
                            });

                            // A rezsitételek külön táblázatba kerülnek (alább); itt csak az összegük egy sorban.
                            foreach (var line in mainLines)
                            {
                                table.Cell().BorderBottom(0.5f).BorderColor(Line).PaddingVertical(4.5f).PaddingRight(12).Text(line.Label);
                                table.Cell().BorderBottom(0.5f).BorderColor(Line).PaddingVertical(4.5f).AlignRight().Text(MoneyFormat.Huf(line.Amount));
                            }
                            if (utilityLines.Count > 0)
                            {
                                table.Cell().BorderBottom(0.5f).BorderColor(Line).PaddingVertical(4.5f).PaddingRight(12)
                                    .Text($"Rezsi összesen ({utilityLines.Count} tétel, részletezés a mellékletben)");
                                table.Cell().BorderBottom(0.5f).BorderColor(Line).PaddingVertical(4.5f).AlignRight().Text(MoneyFormat.Huf(utilityLines.Sum(l => l.Amount)));
                            }
                        });

                        // A végösszeg kiemelve, a táblázat alatt jobbra (egyetlen tételnél is, hogy egy pillantással látsszon).
                        items.Item().ShowEntire().PaddingTop(8).AlignRight().Width(250).Background(invoice.IsStorno ? "#FBEAEA" : PdfBrand.AccentSoft)
                            .CornerRadius(PdfBrand.Radius).PaddingVertical(9).PaddingHorizontal(14).Row(total =>
                            {
                                total.RelativeItem().AlignMiddle().Text("Összesen").FontSize(11).SemiBold();
                                total.AutoItem().AlignMiddle().Text(MoneyFormat.Huf(lines.Sum(l => l.Amount))).FontSize(15).SemiBold().FontColor(accent);
                            });

                        // F-41: az előző egyenleg tájékoztatásul (a bizonylat összegének nem része), és a fizetendő összesen.
                        if (invoice.PreviousBalance is { } prev && prev != 0 && !invoice.IsStorno)
                        {
                            var toPay = lines.Sum(l => l.Amount) + szja + prev;
                            items.Item().ShowEntire().PaddingTop(8).AlignRight().Width(300).PaddingHorizontal(14).Column(c =>
                            {
                                c.Item().Row(r =>
                                {
                                    r.RelativeItem().Text(prev > 0 ? "Előző egyenleg (hátralék)" : "Előző egyenleg (túlfizetés)").FontSize(9.5f);
                                    r.AutoItem().PaddingLeft(10).Text(prev > 0 ? MoneyFormat.Huf(prev) : $"− {MoneyFormat.Huf(-prev)}").FontSize(9.5f);
                                });
                                c.Item().PaddingTop(3).BorderTop(0.5f).BorderColor(Line).PaddingTop(4).Row(r =>
                                {
                                    r.RelativeItem().Text("Fizetendő összesen").FontSize(11).SemiBold();
                                    r.AutoItem().PaddingLeft(10).Text(MoneyFormat.Huf(Math.Max(0, toPay))).FontSize(11).SemiBold();
                                });
                                c.Item().PaddingTop(3).Text(prev > 0
                                        ? "Az előző egyenleg a korábbi, még rendezetlen bizonylatokból adódik; tájékoztató, a bizonylat összegének nem része."
                                        : "A korábbi túlfizetés beszámítva; tájékoztató, a bizonylat összegének nem része.")
                                    .FontSize(8).FontColor(Muted);
                            });
                        }

                        if (szja != 0)
                        {
                            items.Item().ShowEntire().PaddingTop(6).AlignRight().Width(300).PaddingHorizontal(14).Column(c =>
                            {
                                c.Item().Row(r =>
                                {
                                    r.RelativeItem().Text("A bérlő által levont és befizetett SZJA").FontSize(9).FontColor(Muted);
                                    r.AutoItem().PaddingLeft(10).Text(MoneyFormat.Huf(szja)).FontSize(9).FontColor(Muted);
                                });
                                c.Item().PaddingTop(3).Row(r =>
                                {
                                    r.RelativeItem().Text("Átutalandó tárgyhóra vonatkozóan").FontSize(10.5f).SemiBold();
                                    r.AutoItem().PaddingLeft(10).Text(MoneyFormat.Huf(lines.Sum(l => l.Amount) + szja)).FontSize(10.5f).SemiBold();
                                });
                            });
                        }

                        if (!string.IsNullOrWhiteSpace(invoice.RentConversionNote))
                        {
                            items.Item().PaddingTop(6).Text(invoice.RentConversionNote).FontSize(8.5f).FontColor(Muted);
                        }
                    });

                    // ---------- melléklet: részletezés (F-28, F-50) ----------
                    // Lakbér / Rezsi tételenként (víz, gáz, közös költség…) a rezsi részösszegével / Összesen.
                    if (utilityLines.Count > 0)
                    {
                        col.Item().Column(c =>
                        {
                            c.Item().Element(x => Label(x, "Melléklet: részletezés"));
                            c.Item().PaddingTop(4).Table(table =>
                            {
                                table.ColumnsDefinition(columns =>
                                {
                                    columns.RelativeColumn();
                                    columns.ConstantColumn(130);
                                });
                                table.Header(header =>
                                {
                                    header.Cell().BorderBottom(1).BorderColor(Ink).PaddingBottom(5).Element(x => Label(x, "Tétel"));
                                    header.Cell().BorderBottom(1).BorderColor(Ink).PaddingBottom(5).AlignRight().Element(x => Label(x, "Összeg"));
                                });
                                void Row(string label, decimal amount, bool bold = false, bool indent = false, bool rule = true)
                                {
                                    var left = table.Cell().BorderBottom(rule ? 0.5f : 0).BorderColor(Line).PaddingVertical(4).PaddingLeft(indent ? 12 : 0).PaddingRight(12).Text(label).FontSize(9.5f);
                                    var right = table.Cell().BorderBottom(rule ? 0.5f : 0).BorderColor(Line).PaddingVertical(4).AlignRight().Text(MoneyFormat.Huf(amount)).FontSize(9.5f);
                                    if (bold) { left.SemiBold(); right.SemiBold(); }
                                }
                                foreach (var line in mainLines) Row(line.Label, line.Amount, bold: true);
                                table.Cell().ColumnSpan(2).PaddingTop(7).PaddingBottom(2).Text("Rezsi").FontSize(9.5f).SemiBold();
                                foreach (var line in utilityLines) Row(line.Label, line.Amount, indent: true);
                                Row("Rezsi összesen", utilityLines.Sum(l => l.Amount), bold: true);
                                table.Cell().BorderTop(1).BorderColor(Ink).PaddingTop(6).Text("Összesen").FontSize(10.5f).SemiBold();
                                table.Cell().BorderTop(1).BorderColor(Ink).PaddingTop(6).AlignRight().Text(MoneyFormat.Huf(lines.Sum(l => l.Amount))).FontSize(10.5f).SemiBold();
                            });
                        });
                    }

                    // ---------- a bérleti díj jogosultjai ----------
                    if (property.PropertyOwners.Count > 0)
                    {
                        var owners = property.PropertyOwners;
                        // A tulajdonosnál megadott hányad; ha nincs megadva, egyenlő arányt feltételezünk.
                        string ShareOf(PropertyOwner po) => string.IsNullOrWhiteSpace(po.Share) ? $"1/{owners.Count}" : po.Share;
                        var shareLabel = string.Join("-", owners.Select(ShareOf));

                        col.Item().Column(section =>
                        {
                            section.Item().Text($"Bérleti díj jogosultjai {shareLabel} arányban").FontSize(11).SemiBold();
                            section.Item().PaddingTop(5).Table(table =>
                            {
                                table.ColumnsDefinition(columns =>
                                {
                                    columns.RelativeColumn(3);
                                    columns.RelativeColumn(4);
                                    columns.RelativeColumn(2.2f);
                                    columns.RelativeColumn(1.8f);
                                });

                                table.Header(header =>
                                {
                                    IContainer Head(IContainer c) => c.BorderBottom(0.75f).BorderColor(Ink).PaddingBottom(4);
                                    header.Cell().Element(Head).PaddingRight(8).Element(c => Label(c, "Név"));
                                    header.Cell().Element(Head).PaddingRight(12).Element(c => Label(c, "Lakcím"));
                                    header.Cell().Element(Head).PaddingRight(8).Element(c => Label(c, "Adóazonosító jele"));
                                    header.Cell().Element(Head).AlignRight().Element(c => Label(c, "Tulajdoni hányad"));
                                });

                                // Kisebb betűméret és cellánkénti jobb oldali térköz, hogy a hosszabb
                                // lakcím ne folyjon bele a szomszédos adóazonosító oszlopba.
                                foreach (var po in owners)
                                {
                                    IContainer Cell(IContainer c) => c.BorderBottom(0.5f).BorderColor(Line).PaddingVertical(4);
                                    table.Cell().Element(Cell).PaddingRight(8).Text(po.Owner!.Name).FontSize(9.5f);
                                    table.Cell().Element(Cell).PaddingRight(12).Text(OrDash(po.Owner!.Address)).FontSize(9.5f);
                                    table.Cell().Element(Cell).PaddingRight(8).Text(OrDash(po.Owner!.TaxId)).FontSize(9.5f);
                                    table.Cell().Element(Cell).AlignRight().Text(ShareOf(po)).FontSize(9.5f);
                                }
                            });
                        });
                    }

                    // ---------- kelt és aláírás ----------
                    col.Item().ShowEntire().PaddingTop(6).Row(row =>
                    {
                        row.RelativeItem().AlignBottom().Text($"Kelt: {(issuerCity is not null ? issuerCity + ", " : "")}{issuedLabel}");
                        row.ConstantItem(210).Column(c =>
                        {
                            c.Item().Height(26);
                            c.Item().BorderBottom(0.75f).BorderColor(Ink);
                            c.Item().PaddingTop(5).AlignCenter().Text(settings.IssuerName ?? "");
                        });
                    });
                });

                // Lábléc: a bizonylat száma és az oldalszám (több oldalas bizonylatnál is azonosítható minden lap).
                page.Footer().PaddingTop(8).Row(row =>
                {
                    row.RelativeItem().Text(invoice.Number).FontSize(8).FontColor(Muted);
                    row.RelativeItem().AlignRight().Text(text =>
                    {
                        text.DefaultTextStyle(x => x.FontSize(8).FontColor(Muted));
                        text.CurrentPageNumber();
                        text.Span(" / ");
                        text.TotalPages();
                        text.Span(". oldal");
                    });
                });
            });
        });

        return document.GeneratePdf();
    }

    // Egy szabadszöveges cím első ("irányítószám Város") tagjából próbálja kiolvasni a várost —
    // pl. "2083 Solymár, Budai Nagy Antal u. 14/b 2a" -> "Solymár". Ha nem illeszkedik a mintára,
    // a teljes első tagot adja vissza inkább, mint hogy semmit ne írjon ki.
    internal static string? ExtractCity(string? address)
    {
        if (string.IsNullOrWhiteSpace(address)) return null;
        var firstSegment = address.Split(',')[0].Trim();
        var match = Regex.Match(firstSegment, @"^\d+\s+(.+)$");
        return match.Success ? match.Groups[1].Value.Trim() : firstSegment;
    }
}
