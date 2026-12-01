using System.IO.Compression;
using Lakaskezelo.Api.Billing;
using Lakaskezelo.Api.Documents;

namespace Lakaskezelo.Tests;

public class TaxReportTests
{
    [Theory]
    [InlineData("1/2", 0.5)]
    [InlineData(" 1 / 4 ", 0.25)]
    [InlineData("1/1", 1)]
    [InlineData("0,5", 0.5)]
    public void ParseShare_reads_fractions(string share, double expected) =>
        Assert.Equal((decimal)expected, TaxReport.ParseShare(share));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("3/2")]
    [InlineData("1/0")]
    [InlineData("fél")]
    public void ParseShare_rejects_invalid(string? share) => Assert.Null(TaxReport.ParseShare(share));

    [Theory]
    [InlineData("Biztosítási díj", false, true)]
    [InlineData("Amortizáció", false, true)]
    [InlineData("Javítás", false, false)]
    [InlineData("Javítás", true, true)]
    public void Expense_repair_counts_only_with_invoice(string category, bool invoiceBacked, bool deductible) =>
        Assert.Equal(deductible, new Lakaskezelo.Domain.Entities.Expense { Category = category, InvoiceBacked = invoiceBacked }.Deductible);

    [Fact]
    public void SimpleXlsx_writes_a_valid_package()
    {
        var x = new SimpleXlsx("Lap", 20, 10);
        x.Row(new SimpleXlsx.Cell("Árvíztűrő <&>", SimpleXlsx.Style.Bold), new SimpleXlsx.Cell(1234.5m, SimpleXlsx.Style.Number));
        using var zip = new ZipArchive(new MemoryStream(x.ToBytes()));
        Assert.NotNull(zip.GetEntry("[Content_Types].xml"));
        using var sheet = new StreamReader(zip.GetEntry("xl/worksheets/sheet1.xml")!.Open());
        var xml = sheet.ReadToEnd();
        Assert.Contains("Árvíztűrő &lt;&amp;&gt;", xml);
        Assert.Contains("<v>1234.5</v>", xml);
        System.Xml.Linq.XDocument.Parse(xml);
    }
}
