using Lakaskezelo.Api.Billing;
using Lakaskezelo.Data;
using Lakaskezelo.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Lakaskezelo.Api.Controllers;

// Befizetések (payments.html és az ingatlan adatlapjának Befizetések füle): egy évre ingatlanonként és havonta a
// bizonylat fizetettsége, a várt / befizetett összeg és a hátralék, valamint az év befizetései.
//
// A bizonylat befizetett összege a hozzá kötött befizetések (Invoice.PaidAmount) + a bérlő bizonylathoz nem kötött
// befizetéseiből rá jutó rész: ezeket a bérlő legrégebbi rendezetlen bizonylataira osztjuk (határidő szerint) — így
// az is „kifizetett”, akinek a befizetését nem a bizonylathoz rögzítették. Állapot: paid (kifizetve), partial
// (részben, még nem járt le), overdue (lejárt, nincs teljesen kifizetve), open (nyitott, még nem járt le), none
// (nincs bizonylat), vacant (nem lakott ott bérlő).
[Authorize]
[ApiController]
[Route("api/payments-overview")]
public class PaymentsOverviewController(LakaskezeloDbContext db) : ControllerBase
{
    public record Cell(int Month, string Status, Guid? InvoiceId, string? Number, decimal Total, decimal Paid, DateOnly? DueDate,
        int OverdueDays, Guid? TenantId, string? TenantName);
    public record Row(Guid PropertyId, string Name, string? TenantNames, List<Cell> Months, decimal Expected, decimal Paid, decimal Arrears);
    public record PaymentItem(Guid Id, DateOnly Date, decimal Amount, string? Note, Guid TenantId, string TenantName,
        Guid? PropertyId, string? PropertyName, Guid? InvoiceId, string? InvoiceNumber);
    public record OverviewDto(int Year, List<int> Years, Guid? PropertyId, List<Row> Rows, decimal Expected, decimal Paid, decimal Arrears,
        List<PaymentItem> Payments);

    [HttpGet]
    public async Task<ActionResult<OverviewDto>> Get([FromQuery] int? year, [FromQuery] Guid? propertyId, CancellationToken ct)
    {
        var now = BudapestClock.Now;
        var today = DateOnly.FromDateTime(now);
        var y = year is >= 2000 and <= 2100 ? year.Value : now.Year;
        if (propertyId is { } pid && !await db.Properties.AnyAsync(p => p.Id == pid, ct)) return NotFound(new { message = "Az ingatlan nem található." });

        var properties = await db.Properties
            .Where(p => propertyId == null ? p.IsActive : p.Id == propertyId)
            .OrderBy(p => p.Name).Select(p => new { p.Id, p.Name }).ToListAsync(ct);
        var ids = properties.Select(p => p.Id).ToList();
        var tenants = await db.Tenants.Where(t => t.PropertyId != null && ids.Contains(t.PropertyId!.Value))
            .Select(t => new { t.Id, t.Name, PropertyId = t.PropertyId!.Value, t.MoveInDate, t.MoveOutDate }).ToListAsync(ct);

        // A bérlők összes érvényes bizonylata (az elosztáshoz az évesnél régebbiek is kellenek).
        var invoices = await db.Invoices
            .Where(i => i.TenantId != null && i.Status != InvoiceStatus.Failed && i.CancelledAt == null && i.CancelsInvoiceId == null)
            .Select(i => new { i.Id, i.Number, i.PropertyId, TenantId = i.TenantId!.Value, TenantName = i.Tenant!.Name, i.PeriodYear, i.PeriodMonth,
                i.AmountTotal, i.PaidAmount, i.DueDate })
            .ToListAsync(ct);
        var unlinked = (await db.TenantPayments.Where(p => p.InvoiceId == null)
                .GroupBy(p => p.TenantId).Select(g => new { g.Key, Sum = g.Sum(p => p.Amount) }).ToListAsync(ct))
            .ToDictionary(g => g.Key, g => g.Sum);
        var paidOf = invoices.ToDictionary(i => i.Id, i => i.PaidAmount);
        foreach (var g in invoices.GroupBy(i => i.TenantId))
        {
            var rest = unlinked.GetValueOrDefault(g.Key);
            foreach (var i in g.Where(i => i.AmountTotal > i.PaidAmount).OrderBy(i => i.DueDate).ThenBy(i => i.PeriodYear).ThenBy(i => i.PeriodMonth))
            {
                if (rest <= 0) break;
                var take = Math.Min(rest, i.AmountTotal - i.PaidAmount);
                paidOf[i.Id] += take;
                rest -= take;
            }
        }

        var byKey = invoices.Where(i => i.PeriodYear == y && ids.Contains(i.PropertyId))
            .GroupBy(i => (i.PropertyId, i.PeriodMonth)).ToDictionary(g => g.Key, g => g.First());

        var rows = new List<Row>();
        foreach (var p in properties)
        {
            var cells = Enumerable.Range(1, 12).Select(m =>
            {
                if (byKey.TryGetValue((p.Id, m), out var i))
                {
                    var paid = Math.Min(paidOf[i.Id], Math.Max(i.AmountTotal, 0));
                    var status = paid >= i.AmountTotal ? "paid" : i.DueDate < today ? "overdue" : paid > 0 ? "partial" : "open";
                    var days = status == "overdue" ? today.DayNumber - i.DueDate.DayNumber : 0;
                    return new Cell(m, status, i.Id, i.Number, i.AmountTotal, paid, i.DueDate, days, i.TenantId, i.TenantName);
                }
                var first = new DateOnly(y, m, 1);
                var last = first.AddMonths(1).AddDays(-1);
                var occupied = tenants.Any(t => t.PropertyId == p.Id && (t.MoveInDate == null || t.MoveInDate <= last) && (t.MoveOutDate == null || t.MoveOutDate >= first));
                return new Cell(m, occupied ? "none" : "vacant", null, null, 0, 0, null, 0, null, null);
            }).ToList();
            var current = tenants.Where(t => t.PropertyId == p.Id && (t.MoveOutDate == null || t.MoveOutDate >= today)).Select(t => t.Name).ToList();
            rows.Add(new Row(p.Id, p.Name, current.Count > 0 ? string.Join(", ", current) : null, cells,
                cells.Sum(c => c.Total), cells.Sum(c => c.Paid), cells.Where(c => c.Status == "overdue").Sum(c => c.Total - c.Paid)));
        }

        // Az év befizetései (a befizetés napja szerint); ingatlannál a bizonylat, ennek híján a bérlő ingatlana szerint.
        var yearStart = new DateOnly(y, 1, 1);
        var yearEnd = new DateOnly(y, 12, 31);
        var payments = await db.TenantPayments
            .Where(p => !p.IsAdjustment && p.Date >= yearStart && p.Date <= yearEnd)
            .Select(p => new
            {
                p.Id, p.Date, p.Amount, p.Note, p.TenantId, TenantName = p.Tenant!.Name, p.CreatedAt,
                PropertyId = p.InvoiceId != null ? (Guid?)p.Invoice!.PropertyId : p.Tenant.PropertyId,
                PropertyName = p.InvoiceId != null ? p.Invoice!.Property!.Name : p.Tenant.Property != null ? p.Tenant.Property.Name : null,
                p.InvoiceId, InvoiceNumber = p.InvoiceId != null ? p.Invoice!.Number : null,
            })
            .ToListAsync(ct);
        var list = payments
            .Where(p => propertyId == null ? p.PropertyId == null || ids.Contains(p.PropertyId.Value) : p.PropertyId == propertyId)
            .OrderByDescending(p => p.Date).ThenByDescending(p => p.CreatedAt)
            .Select(p => new PaymentItem(p.Id, p.Date, p.Amount, p.Note, p.TenantId, p.TenantName, p.PropertyId, p.PropertyName, p.InvoiceId, p.InvoiceNumber))
            .ToList();

        var years = invoices.Select(i => i.PeriodYear).Append(now.Year).Append(y).Distinct().OrderByDescending(v => v).ToList();
        return Ok(new OverviewDto(y, years, propertyId, rows, rows.Sum(r => r.Expected), rows.Sum(r => r.Paid), rows.Sum(r => r.Arrears), list));
    }
}
