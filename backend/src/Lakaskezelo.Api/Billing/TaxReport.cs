using Lakaskezelo.Data;
using Lakaskezelo.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Lakaskezelo.Api.Billing;

// Adó és éves kimutatás (tax-report.html): becsült SZJA egy tulajdonosra (a tulajdoni hányadával arányosan) vagy —
// tulajdonos nélkül — az összes ingatlanra, egy évre. A számítás a TaxEstimate-é; itt csak az adatok gyűjtése:
//  - Bevétel: az érvényes (nem sikertelen, nem sztornózott, nem sztornó) bizonylatok összege a bizonylat időszakának
//    hónapjában, a bérlő által levont SZJA-val együtt (a bizonylat végösszege abból már levonta).
//  - Költség: a nem „tovább számlázandó”, összeggel rendelkező rezsitételek (a folyó évben csak az aktuális hónapig: az
//    előre kitöltött jövőbeli hónapok még nem tényadatok), és az egyéb levonható költségek (Expense; a javítás csak
//    számlával igazolva).
//  - Hányad: a PropertyOwner.Share tört (pl. „1/2”); üresen egyenlő arány (1/n) — ugyanígy, mint a bizonylaton.
public static class TaxReport
{
    public record PropertyRow(Guid PropertyId, string Name, string ShareLabel, decimal Share, decimal Income, decimal Costs, decimal Withheld);

    // UtilityCosts / OtherCosts: a tételes költség két része (rezsi, egyéb levonható költség), a hányaddal arányosan.
    public record Report(int Year, Guid? OwnerId, string? OwnerName, TaxEstimate.Result Tax, List<PropertyRow> Properties,
        decimal UtilityCosts = 0, decimal OtherCosts = 0);

    public static async Task<Report> BuildAsync(LakaskezeloDbContext db, int year, Guid? ownerId, CancellationToken ct)
    {
        var now = BudapestClock.Now;
        var lastMonth = year < now.Year ? 12 : year == now.Year ? now.Month : 0;

        // Az ingatlanok és a hányad: egy tulajdonosnál az ő ingatlanai, különben mind (teljes hányaddal).
        var links = await db.PropertyOwners.Select(po => new { po.PropertyId, po.OwnerId, po.Share }).ToListAsync(ct);
        var properties = await db.Properties.Select(p => new { p.Id, p.Name }).ToDictionaryAsync(p => p.Id, p => p.Name, ct);
        string? ownerName = null;
        Dictionary<Guid, (string Label, decimal Value)> shares;
        if (ownerId is { } oid)
        {
            ownerName = await db.Owners.Where(o => o.Id == oid).Select(o => o.Name).SingleOrDefaultAsync(ct);
            shares = links.Where(l => l.OwnerId == oid).ToDictionary(l => l.PropertyId, l =>
            {
                var count = links.Count(x => x.PropertyId == l.PropertyId);
                return ParseShare(l.Share) is { } s ? (l.Share!.Trim(), s) : ($"1/{count}", 1m / count);
            });
        }
        else
        {
            shares = properties.Keys.ToDictionary(id => id, _ => ("1/1", 1m));
        }
        var ids = shares.Keys.ToList();

        var invoices = await db.Invoices
            .Where(i => ids.Contains(i.PropertyId) && i.PeriodYear == year && i.Status != InvoiceStatus.Failed
                && i.CancelledAt == null && i.CancelsInvoiceId == null)
            .GroupBy(i => new { i.PropertyId, i.PeriodMonth })
            .Select(g => new { g.Key.PropertyId, Month = g.Key.PeriodMonth, Sum = g.Sum(i => i.AmountTotal) })
            .ToListAsync(ct);
        var withheld = await db.InvoiceLines
            .Where(l => l.Label == InvoiceGenerationService.SzjaLabel && ids.Contains(l.Invoice!.PropertyId) && l.Invoice.PeriodYear == year
                && l.Invoice.Status != InvoiceStatus.Failed && l.Invoice.CancelledAt == null && l.Invoice.CancelsInvoiceId == null)
            .GroupBy(l => new { l.Invoice!.PropertyId, l.Invoice.PeriodMonth })
            .Select(g => new { g.Key.PropertyId, Month = g.Key.PeriodMonth, Sum = -g.Sum(l => l.Amount) })
            .ToListAsync(ct);
        var costs = await db.UtilityCostEntries
            .Where(u => ids.Contains(u.PropertyId) && u.Year == year && u.Month <= lastMonth && !u.ForwardBilled && u.Amount != 0)
            .GroupBy(u => new { u.PropertyId, u.Month })
            .Select(g => new { g.Key.PropertyId, g.Key.Month, Sum = g.Sum(u => u.Amount) })
            .ToListAsync(ct);

        var expenses = (await db.Expenses
                .Where(e => ids.Contains(e.PropertyId) && e.Date.Year == year)
                .Select(e => new { e.PropertyId, e.Date, e.Amount, e.Category, e.InvoiceBacked })
                .ToListAsync(ct))
            .Where(e => e.Category != Domain.Entities.Expense.Repair || e.InvoiceBacked)
            .GroupBy(e => new { e.PropertyId, e.Date.Month })
            .Select(g => (g.Key.PropertyId, g.Key.Month, Sum: g.Sum(e => e.Amount)))
            .ToList();

        decimal Scaled(Guid propertyId, decimal amount) => Math.Round(amount * shares[propertyId].Value, 2, MidpointRounding.AwayFromZero);
        Dictionary<int, decimal> ByMonth(IEnumerable<(Guid PropertyId, int Month, decimal Sum)> rows) =>
            rows.GroupBy(r => r.Month).ToDictionary(g => g.Key, g => g.Sum(r => Scaled(r.PropertyId, r.Sum)));

        var withheldRows = withheld.Select(w => (w.PropertyId, w.Month, w.Sum)).ToList();
        // A bevétel a bizonylat végösszege + a bérlő által levont SZJA.
        var incomeRows = invoices.Select(i => (i.PropertyId, i.Month, i.Sum))
            .Concat(withheldRows).ToList();
        var utilityCostRows = costs.Select(c => (c.PropertyId, c.Month, c.Sum)).ToList();
        var costRows = utilityCostRows.Concat(expenses).ToList();

        var tax = TaxEstimate.Calculate(ByMonth(incomeRows), ByMonth(costRows), ByMonth(withheldRows));

        var rows = ids
            .Select(id => new PropertyRow(id, properties.GetValueOrDefault(id) ?? "", shares[id].Label, shares[id].Value,
                incomeRows.Where(r => r.PropertyId == id).Sum(r => Scaled(id, r.Sum)),
                costRows.Where(r => r.PropertyId == id).Sum(r => Scaled(id, r.Sum)),
                withheldRows.Where(r => r.PropertyId == id).Sum(r => Scaled(id, r.Sum))))
            // Tulajdonos nélkül az üres (az évben se bevétel, se költség) ingatlanok kimaradnak.
            .Where(r => ownerId != null || r.Income != 0 || r.Costs != 0)
            .OrderBy(r => r.Name)
            .ToList();
        return new Report(year, ownerId, ownerName, tax, rows,
            utilityCostRows.Sum(r => Scaled(r.PropertyId, r.Sum)), expenses.Sum(r => Scaled(r.PropertyId, r.Sum)));
    }

    // „1/2”, „1 / 3”, „0,5” → 0,5; értelmetlen vagy üres → null.
    public static decimal? ParseShare(string? share)
    {
        if (string.IsNullOrWhiteSpace(share)) return null;
        var parts = share.Replace(" ", "").Split('/');
        static decimal? Num(string s) => decimal.TryParse(s.Replace(',', '.'), System.Globalization.NumberStyles.Number,
            System.Globalization.CultureInfo.InvariantCulture, out var v) ? v : null;
        if (parts.Length == 2 && Num(parts[0]) is { } a && Num(parts[1]) is { } b && b > 0 && a >= 0 && a <= b) return a / b;
        if (parts.Length == 1 && Num(parts[0]) is { } d && d is > 0 and <= 1) return d;
        return null;
    }
}
