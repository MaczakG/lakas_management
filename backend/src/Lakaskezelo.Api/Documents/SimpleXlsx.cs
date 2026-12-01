using System.IO.Compression;
using System.Security;
using System.Text;

namespace Lakaskezelo.Api.Documents;

// Egyetlen munkalapos, egyszerű Excel-fájl (xlsx) külső könyvtár nélkül: szöveg és szám cellák, félkövér, ezres
// tagolású szám és százalék stílus, oszlopszélességek. A kimutatások letöltéséhez elég; képlet, egyesítés nincs.
public sealed class SimpleXlsx
{
    public enum Style { Normal = 0, Bold = 1, Number = 2, BoldNumber = 3, Percent = 4, Title = 5, Muted = 6 }

    public readonly record struct Cell(object? Value, Style Style = Style.Normal);

    private readonly List<Cell[]> rows = [];
    private readonly string sheetName;
    private readonly double[] widths;

    public SimpleXlsx(string sheetName, params double[] columnWidths)
    {
        this.sheetName = sheetName;
        widths = columnWidths;
    }

    public void Row(params Cell[] cells) => rows.Add(cells);
    public void Empty() => rows.Add([]);

    public byte[] ToBytes()
    {
        using var ms = new MemoryStream();
        using (var zip = new ZipArchive(ms, ZipArchiveMode.Create, true))
        {
            void Add(string path, string content)
            {
                using var w = new StreamWriter(zip.CreateEntry(path, CompressionLevel.Optimal).Open(), new UTF8Encoding(false));
                w.Write(content);
            }
            Add("[Content_Types].xml", """<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>""");
            Add("_rels/.rels", """<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>""");
            Add("xl/workbook.xml", $"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="{Esc(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>""");
            Add("xl/_rels/workbook.xml.rels", """<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>""");
            // Stílusok sorrendje = Style enum: normál, félkövér, szám, félkövér szám, százalék, cím, halvány.
            Add("xl/styles.xml", """<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF6B7280"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" applyNumberFormat="1" applyFont="1"/><xf numFmtId="9" applyNumberFormat="1"/><xf fontId="2" applyFont="1"/><xf fontId="3" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>""");

            var sb = new StringBuilder("""<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">""");
            if (widths.Length > 0)
            {
                sb.Append("<cols>");
                for (var i = 0; i < widths.Length; i++) sb.Append($"""<col min="{i + 1}" max="{i + 1}" width="{widths[i].ToString(System.Globalization.CultureInfo.InvariantCulture)}" customWidth="1"/>""");
                sb.Append("</cols>");
            }
            sb.Append("<sheetData>");
            for (var r = 0; r < rows.Count; r++)
            {
                sb.Append($"""<row r="{r + 1}">""");
                for (var c = 0; c < rows[r].Length; c++)
                {
                    var cell = rows[r][c];
                    if (cell.Value is null) continue;
                    var reference = $"{ColumnName(c)}{r + 1}";
                    var s = (int)cell.Style;
                    sb.Append(cell.Value switch
                    {
                        decimal d => $"""<c r="{reference}" s="{s}"><v>{d.ToString(System.Globalization.CultureInfo.InvariantCulture)}</v></c>""",
                        int n => $"""<c r="{reference}" s="{s}"><v>{n}</v></c>""",
                        _ => $"""<c r="{reference}" s="{s}" t="inlineStr"><is><t xml:space="preserve">{Esc(cell.Value.ToString())}</t></is></c>""",
                    });
                }
                sb.Append("</row>");
            }
            sb.Append("</sheetData></worksheet>");
            Add("xl/worksheets/sheet1.xml", sb.ToString());
        }
        return ms.ToArray();
    }

    private static string ColumnName(int index)
    {
        var name = "";
        for (index++; index > 0; index = (index - 1) / 26) name = (char)('A' + (index - 1) % 26) + name;
        return name;
    }

    private static string Esc(string? s) => SecurityElement.Escape(s ?? "");
}
