using Lakaskezelo.Api.Controllers;

namespace Lakaskezelo.Tests;

public class Batch3Tests
{
    [Fact]
    public void RentChange_reads_audit_json()
    {
        Assert.Equal("330 000 Ft → 350 000 Ft", PropertyLogController.RentChange("""[{"f":"Name","o":"a","n":"b"},{"f":"RentAmount","o":"330000.00","n":"350000"}]""")?.Replace(' ', ' '));
        Assert.Null(PropertyLogController.RentChange("""[{"f":"Name","o":"a","n":"b"}]"""));
        Assert.Null(PropertyLogController.RentChange("nem json"));
    }

    [Fact]
    public void ReminderBody_lists_overdue_invoices_and_bank_account()
    {
        var (html, plain) = OutstandingController.ReminderBody("Teszt <Elek>", "Minta u. 1.",
            [new OutstandingController.OpenInvoiceDto(Guid.NewGuid(), "A-1", 2026, 11, new DateOnly(2026, 11, 10), 1000m, true)],
            1000m, "11111111-22222222", "Kiállító");
        Assert.Contains("Teszt &lt;Elek&gt;", html);
        Assert.Contains("A-1", plain);
        Assert.Contains("11111111-22222222", plain);
        Assert.Contains("2026. november", plain);
    }
}
