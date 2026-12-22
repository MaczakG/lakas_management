using Lakaskezelo.Api.Billing;
using Lakaskezelo.Domain.Entities;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace Lakaskezelo.Api.Documents;

// Átadás-átvételi jegyzőkönyv PDF: az ingatlan és a két fél adatai, a beköltözési tudnivalók bepipált sorai
// ellenőrzőlistaként (üres négyzet a papíron való kipipáláshoz), hely az észrevételeknek, kelt és két aláírás. A
// bizonylat PDF-jével (InvoicePdfGenerator) azonos megjelenés.
public static class HandoverProtocolPdf
{
    private const string Ink = PdfBrand.Ink;
    private const string Muted = PdfBrand.Muted;
    private const string Line = PdfBrand.Line;
    private const string Surface = PdfBrand.Surface;
    private const string Accent = PdfBrand.Accent;

    // F-23: be- vagy kiköltözés, mérőóra-állások, leltár, kulcsok, észrevételek (mind elhagyható).
    public record Details(bool MoveOut, IReadOnlyList<Contracts.HandoverMeterReading> Meters, IReadOnlyList<Contracts.HandoverInventoryRow> Inventory,
        string? Keys, string? Notes);

    public static byte[] Generate(Property property, Tenant tenant, AppSettings settings, IReadOnlyList<MoveInItem> checklist, DateOnly date,
        Details? details = null)
    {
        details ??= new Details(false, [], [], null, null);
        var moveOut = details.MoveOut;
        static string OrDash(string? value) => string.IsNullOrWhiteSpace(value) ? "—" : value.Trim();
        var dateLabel = $"{date:yyyy.MM.dd.}";
        var street = string.Join(" ", new[] { property.Street, property.FloorDoor }.Where(x => !string.IsNullOrWhiteSpace(x)));
        var town = string.Join(" ", new[] { property.PostalCode, property.City }.Where(x => !string.IsNullOrWhiteSpace(x)));
        var address = string.Join(", ", new[] { town, street }.Where(x => x.Length > 0));
        var city = property.City ?? InvoicePdfGenerator.ExtractCity(settings.IssuerAddress);

        PdfBrand.EnsureFonts();
        return QuestPDF.Fluent.Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.MarginHorizontal(42);
                page.MarginTop(32);
                page.MarginBottom(26);
                page.DefaultTextStyle(x => x.FontSize(10).FontFamily(PdfBrand.Font).FontColor(Ink).LineHeight(1.3f));

                static void Label(IContainer c, string text) => c.Text(text.ToUpperInvariant()).FontSize(7.5f).SemiBold().FontColor(Muted).LetterSpacing(0.06f);

                page.Content().Column(col =>
                {
                    col.Spacing(14);

                    col.Item().Column(head =>
                    {
                        head.Item().Height(3).Background(Accent);
                        head.Item().PaddingTop(14).Row(row =>
                        {
                            row.ConstantItem(34).PaddingTop(2).Element(c => PdfBrand.Logo(c, 24));
                            row.RelativeItem().Column(c =>
                            {
                                c.Item().Text("ÁTADÁS-ÁTVÉTELI JEGYZŐKÖNYV").FontSize(19).SemiBold().LetterSpacing(-0.01f);
                                c.Item().PaddingTop(2).Text(moveOut ? "KIKÖLTÖZÉS (az ingatlan visszaadása)" : "BEKÖLTÖZÉS (az ingatlan átadása)").FontSize(8.5f).SemiBold().FontColor(Muted).LetterSpacing(0.06f);
                                c.Item().PaddingTop(3).Text(property.Name).FontSize(11).FontColor(Muted);
                            });
                            row.ConstantItem(160).AlignRight().Column(c =>
                            {
                                c.Item().AlignRight().Element(x => Label(x, moveOut ? "Visszaadás napja" : "Átadás napja"));
                                c.Item().AlignRight().Text(dateLabel).FontSize(12).SemiBold();
                            });
                        });
                    });

                    col.Item().Row(row =>
                    {
                        row.Spacing(14);
                        void Party(string title, string? name, string? addr) =>
                            row.RelativeItem().Background(Surface).CornerRadius(PdfBrand.Radius).PaddingVertical(11).PaddingHorizontal(14).Column(c =>
                            {
                                c.Item().Element(x => Label(x, title));
                                c.Item().PaddingTop(5).Text(OrDash(name)).FontSize(12).SemiBold();
                                c.Item().PaddingTop(2).Text(OrDash(addr));
                            });
                        if (moveOut)
                        {
                            Party("Átadó (bérlő)", tenant.Name, tenant.Address);
                            Party("Átvevő", settings.IssuerName, settings.IssuerAddress);
                        }
                        else
                        {
                            Party("Átadó", settings.IssuerName, settings.IssuerAddress);
                            Party("Átvevő (bérlő)", tenant.Name, tenant.Address);
                        }
                    });

                    col.Item().Column(c =>
                    {
                        c.Item().Element(x => Label(x, "Az ingatlan"));
                        c.Item().PaddingTop(3).Text(string.IsNullOrEmpty(address) ? property.Name : $"{property.Name} — {address}").FontSize(11);
                    });

                    void Table(string title, string[] heads, float[] widths, IEnumerable<string?[]> rows)
                    {
                        col.Item().Column(section =>
                        {
                            section.Item().Text(title).FontSize(11).SemiBold();
                            section.Item().PaddingTop(5).Table(table =>
                            {
                                table.ColumnsDefinition(columns => { foreach (var w in widths) columns.RelativeColumn(w); });
                                table.Header(header =>
                                {
                                    IContainer Head(IContainer c) => c.BorderBottom(1).BorderColor(Ink).PaddingBottom(5);
                                    foreach (var h in heads) header.Cell().Element(Head).PaddingRight(10).Element(c => Label(c, h));
                                });
                                foreach (var r in rows)
                                    for (var i = 0; i < r.Length; i++)
                                    {
                                        var text = table.Cell().BorderBottom(0.5f).BorderColor(Line).PaddingVertical(6).PaddingRight(10).Text(r[i] ?? "");
                                        if (i == 0) text.SemiBold();
                                    }
                            });
                        });
                    }

                    if (details.Meters.Count > 0)
                        Table("Mérőóra-állások", ["Mérőóra", "Gyári szám", "Állás"], [2.2f, 2f, 1.6f],
                            details.Meters.Select(m => new[] { m.Name, m.Serial, m.Reading is null ? null : $"{m.Reading} {m.Unit}".Trim() }));
                    if (details.Inventory.Count > 0)
                        Table("Leltár (bútorok, eszközök)", ["Megnevezés", "Darab", "Állapot, megjegyzés"], [2.4f, 0.8f, 3f],
                            details.Inventory.Select(r => new[] { r.Name, r.Quantity, r.Condition }));
                    if (details.Keys is not null)
                        col.Item().Column(c =>
                        {
                            c.Item().Text("Kulcsok, belépők").FontSize(11).SemiBold();
                            c.Item().PaddingTop(4).Text(details.Keys);
                        });

                    if (checklist.Count > 0) col.Item().Column(section =>
                    {
                        section.Item().Text("Ellenőrzőlista").FontSize(11).SemiBold();
                        section.Item().PaddingTop(5).Table(table =>
                        {
                            table.ColumnsDefinition(columns =>
                            {
                                columns.ConstantColumn(26);
                                columns.RelativeColumn(2);
                                columns.RelativeColumn(3);
                            });
                            table.Header(header =>
                            {
                                IContainer Head(IContainer c) => c.BorderBottom(1).BorderColor(Ink).PaddingBottom(5);
                                header.Cell().Element(Head);
                                header.Cell().Element(Head).PaddingRight(12).Element(c => Label(c, "Megnevezés"));
                                header.Cell().Element(Head).Element(c => Label(c, "Megjegyzés"));
                            });
                            foreach (var item in checklist)
                            {
                                IContainer Cell(IContainer c) => c.BorderBottom(0.5f).BorderColor(Line).PaddingVertical(6);
                                table.Cell().Element(Cell).AlignTop().PaddingTop(1).Width(11).Height(11).Border(0.75f).BorderColor(Ink);
                                table.Cell().Element(Cell).PaddingRight(12).Text(item.Label).SemiBold();
                                table.Cell().Element(Cell).Text(item.Note ?? "");
                            }
                        });
                    });

                    col.Item().ShowEntire().Column(c =>
                    {
                        c.Item().Element(x => Label(x, "Egyéb észrevételek"));
                        if (details.Notes is not null) c.Item().PaddingTop(4).Text(details.Notes);
                        for (var i = 0; i < (details.Notes is null ? 4 : 2); i++) c.Item().Height(22).BorderBottom(0.5f).BorderColor(Line);
                    });

                    col.Item().ShowEntire().PaddingTop(10).Column(c =>
                    {
                        c.Item().Text($"Kelt: {(city is not null ? city + ", " : "")}{dateLabel}");
                        c.Item().PaddingTop(30).Row(row =>
                        {
                            row.Spacing(40);
                            void Signature(string role, string? name) => row.RelativeItem().Column(s =>
                            {
                                s.Item().BorderBottom(0.75f).BorderColor(Ink);
                                s.Item().PaddingTop(5).AlignCenter().Text(OrDash(name));
                                s.Item().AlignCenter().Text(role).FontSize(8.5f).FontColor(Muted);
                            });
                            if (moveOut)
                            {
                                Signature("átadó (bérlő)", tenant.Name);
                                Signature("átvevő", settings.IssuerName);
                            }
                            else
                            {
                                Signature("átadó", settings.IssuerName);
                                Signature("átvevő (bérlő)", tenant.Name);
                            }
                        });
                    });
                });

                page.Footer().PaddingTop(8).Row(row =>
                {
                    row.RelativeItem().Text($"Átadás-átvételi jegyzőkönyv ({(moveOut ? "kiköltözés" : "beköltözés")}) — {property.Name}").FontSize(8).FontColor(Muted);
                    row.AutoItem().AlignRight().Text(text =>
                    {
                        text.DefaultTextStyle(x => x.FontSize(8).FontColor(Muted));
                        text.CurrentPageNumber();
                        text.Span(" / ");
                        text.TotalPages();
                        text.Span(". oldal");
                    });
                });
            });
        }).GeneratePdf();
    }
}
