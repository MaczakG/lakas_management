using Lakaskezelo.Api.Billing;
using Lakaskezelo.Api.Contracts;
using Lakaskezelo.Data;
using Lakaskezelo.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Lakaskezelo.Api.Controllers;

// Vezérlőpult (dashboard.html): a teendők és a közelgő határidők (a mai állapot), egy év összesítői (bizonylatok,
// befizetések, rezsi) és a kintlévőség.
// A sikertelen (Failed) számlák nem számítanak bele a kiszámlázott összegbe, mert nem mentek ki —
// ugyanúgy, mint a számla csomagoknál; az állapot-bontásban külön látszanak.
[Authorize]
[ApiController]
[Route("api/dashboard")]
public class DashboardController(LakaskezeloDbContext db) : ControllerBase
{
    private const int UpcomingDays = 31;
    // A szerződés lejárata messzebbről is látszik a határidők között (a teendők közé a Beállításokban megadott
    // értesítési napon belül kerül).
    private const int LeaseHorizonDays = 90;
    // A hiányzó rezsi ennyi nappal a bizonylat előtt már sürgős.
    private const int UrgentUtilityDays = 7;

    // A fejléc csengője (nav.js): a mai teendők az összes ingatlanra — ugyanaz a lista, mint a Vezérlőpulton.
    [HttpGet("todos")]
    public async Task<ActionResult<List<DashboardTodo>>> Todos(CancellationToken ct)
    {
        var result = await Get(null, null, ct);
        return Ok((result.Result as OkObjectResult)?.Value is DashboardDto dto ? dto.Todos : []);
    }

    [HttpGet]
    public async Task<ActionResult<DashboardDto>> Get([FromQuery] int? year, [FromQuery] Guid? propertyId, CancellationToken ct)
    {
        // Ingatlanválasztó: propertyId nélkül az összes ingatlan, különben minden szám csak arra az egyre vonatkozik.
        var allProperties = await db.Properties.OrderByDescending(p => p.IsActive).ThenBy(p => p.Name)
            .Select(p => new DashboardProperty(p.Id, p.Name, p.IsActive)).ToListAsync(ct);
        if (propertyId is not null && allProperties.All(p => p.Id != propertyId)) return NotFound(new { message = "Az ingatlan nem található." });

        var now = BudapestClock.Now;
        var today = DateOnly.FromDateTime(now);
        var y = year is >= 2000 and <= 2100 ? year.Value : now.Year;

        // Az év kiállított bizonylatai: a sikertelen nem ment ki, a sztornózott és a sztornója együtt nulla — ezek
        // nem számítanak bele.
        var counted = await db.Invoices.Where(i => i.PeriodYear == y && i.Status != InvoiceStatus.Failed && i.CancelledAt == null
                && i.CancelsInvoiceId == null && (propertyId == null || i.PropertyId == propertyId))
            .Select(i => i.AmountTotal).ToListAsync(ct);
        // A bizonylatok sorai: lakbér (a „Bérleti díj” sorok) és rezsi (a többi, az SZJA-levonás sora nélkül).
        var lineSums = await db.InvoiceLines
            .Where(l => l.Invoice!.PeriodYear == y && l.Invoice.Status != InvoiceStatus.Failed && l.Invoice.CancelledAt == null
                && l.Invoice.CancelsInvoiceId == null && (propertyId == null || l.Invoice.PropertyId == propertyId)
                && l.Label != InvoiceGenerationService.SzjaLabel)
            .GroupBy(l => l.Label.StartsWith(Domain.Entities.InvoiceLine.RentLabel))
            .Select(g => new { Rent = g.Key, Sum = g.Sum(l => l.Amount) })
            .ToListAsync(ct);

        // Rezsi az évben: a jövőbeli hónapok előre kitöltött rezsije még nem tényadat, ezért csak az aktuális hónapig.
        var lastMonth = y < now.Year ? 12 : y == now.Year ? now.Month : 0;
        var utilityAmounts = await db.UtilityCostEntries.Where(u => u.Year == y && u.Month <= lastMonth && u.Amount != 0
                && (propertyId == null || u.PropertyId == propertyId))
            .Select(u => u.Amount).ToListAsync(ct);

        // Kihasználtság: aktív ingatlan, amin ma lakó bérlő van.
        var properties = await db.Properties.Where(p => p.IsActive && (propertyId == null || p.Id == propertyId))
            .Select(p => new { p.Id, p.Name, p.BillingDayOfMonth, p.BillingHour, p.BillingMinute })
            .ToListAsync(ct);
        var tenants = await db.Tenants.Where(t => t.PropertyId != null && (propertyId == null || t.PropertyId == propertyId))
            .Select(t => new { t.Id, t.Name, t.PropertyId, t.MoveInDate, t.MoveOutDate, t.LeaseEndDate, PropertyName = t.Property!.Name, PropertyActive = t.Property.IsActive })
            .ToListAsync(ct);
        var activeIds = properties.Select(p => p.Id).ToHashSet();
        var living = tenants
            .Where(t => activeIds.Contains(t.PropertyId!.Value)
                && (t.MoveInDate is null || t.MoveInDate <= today)
                && (t.MoveOutDate is null || t.MoveOutDate >= today))
            .ToList();
        var rented = living.Select(t => t.PropertyId!.Value).Distinct().Count();

        // Közelgő határidők: bizonylatok kiállítása (ingatlanonként, a következő kiküldés napja), fizetési határidők,
        // be- és kiköltözések (31 napon belül), és a szerződések lejárata (90 napon belül).
        var horizon = today.AddDays(UpcomingDays);
        var deadlines = new List<DashboardDeadline>();
        var nextBilling = properties.ToDictionary(p => p.Id, p => BillingCalendar.NextBilling(now, p.BillingDayOfMonth, p.BillingHour, p.BillingMinute));
        foreach (var g in properties.Select(p => (Date: DateOnly.FromDateTime(nextBilling[p.Id].At), p.Name, p.Id))
                     .Where(x => x.Date <= horizon).GroupBy(x => x.Date))
        {
            var list = g.OrderBy(x => x.Name).ToList();
            deadlines.Add(new DashboardDeadline(g.Key, "billing", [.. list.Select(x => x.Name)], list.Count == 1 ? list[0].Id : null, Count: list.Count));
        }
        foreach (var t in tenants.Where(t => t.PropertyActive))
        {
            if (t.MoveInDate is { } inDate && inDate >= today && inDate <= horizon)
                deadlines.Add(new DashboardDeadline(inDate, "moveIn", [t.PropertyName], t.PropertyId, t.Id, t.Name));
            if (t.MoveOutDate is { } outDate && outDate >= today && outDate <= horizon)
                deadlines.Add(new DashboardDeadline(outDate, "moveOut", [t.PropertyName], t.PropertyId, t.Id, t.Name));
            if (t.LeaseEndDate is { } leaseEnd && t.MoveOutDate is null && leaseEnd >= today && leaseEnd <= today.AddDays(LeaseHorizonDays))
                deadlines.Add(new DashboardDeadline(leaseEnd, "leaseEnd", [t.PropertyName], t.PropertyId, t.Id, t.Name));
        }

        // Rendezetlen bizonylatok (a bérlőhöz kötött, érvényes bizonylatok közül, amelyeken még van fizetendő).
        var open = await db.Invoices
            .Where(i => i.TenantId != null && i.Status != InvoiceStatus.Failed && i.CancelledAt == null && i.CancelsInvoiceId == null
                && i.PaidAt == null && i.AmountTotal > i.PaidAmount && (propertyId == null || i.PropertyId == propertyId))
            .Select(i => new { i.TenantId, i.Number, i.DueDate, Open = i.AmountTotal - i.PaidAmount })
            .ToListAsync(ct);
        foreach (var g in open.Where(i => i.DueDate >= today && i.DueDate <= horizon).GroupBy(i => i.DueDate))
            deadlines.Add(new DashboardDeadline(g.Key, "paymentDue", [], Count: g.Count(), Amount: g.Sum(i => i.Open)));

        // Teendők (a mai állapot).
        var todos = new List<DashboardTodo>();

        // A következő bizonylat rezsije: hiányzik (nincs rezsitétel és rögzített tétel sem) vagy kitöltendő tétel van.
        var lags = await UtilityPeriods.LagByPropertyAsync(db, ct);
        var utilityPeriod = properties.ToDictionary(p => p.Id, p => UtilityPeriods.UtilityPeriodOf(nextBilling[p.Id].Period, lags.GetValueOrDefault(p.Id)));
        var utilityStates = await UtilityPeriods.StatesAsync(db,
            [.. properties.Select(p => (p.Id, utilityPeriod[p.Id].Year, utilityPeriod[p.Id].Month))], ct);
        foreach (var p in properties.OrderBy(p => nextBilling[p.Id].At).ThenBy(p => p.Name))
        {
            var (uy, um) = utilityPeriod[p.Id];
            var state = utilityStates[(p.Id, uy, um)];
            var billingDate = DateOnly.FromDateTime(nextBilling[p.Id].At);
            // Csak a közeli (31 napon belüli) bizonylat rezsije teendő.
            if (state == UtilityPeriods.Ok || billingDate > horizon) continue;
            var urgent = state == UtilityPeriods.Missing && billingDate <= today.AddDays(UrgentUtilityDays);
            todos.Add(new DashboardTodo(state == UtilityPeriods.Missing ? "utilityMissing" : "utilityPending", urgent ? "urgent" : "warning",
                p.Id, p.Name, Date: billingDate, Year: uy, Month: um));
        }

        // Lejárt fizetés: a tartozó bérlő (pozitív egyenleg) lejárt, rendezetlen bizonylatai. Az összeg legfeljebb az
        // egyenleg (a bizonylathoz nem kötött befizetés is csökkenti a tartozást).
        var balances = await TenantBalances.ByTenantAsync(db, null, ct);
        var tenantInfo = await db.Tenants.Where(t => propertyId == null || t.PropertyId == propertyId)
            .Select(t => new { t.Id, t.Name, t.PropertyId, PropertyName = t.Property != null ? t.Property.Name : null })
            .ToDictionaryAsync(t => t.Id, ct);
        var owing = balances.Where(b => b.Value > 0 && tenantInfo.ContainsKey(b.Key)).ToList();
        foreach (var g in open.Where(i => i.DueDate < today && balances.GetValueOrDefault(i.TenantId!.Value) > 0).GroupBy(i => i.TenantId!.Value)
                     .OrderBy(g => g.Min(i => i.DueDate)))
        {
            if (!tenantInfo.TryGetValue(g.Key, out var t)) continue;
            var oldest = g.OrderBy(i => i.DueDate).First();
            todos.Add(new DashboardTodo("overdue", "urgent", t.PropertyId, t.PropertyName, t.Id, t.Name,
                Math.Min(balances[g.Key], g.Sum(i => i.Open)), g.Count(), oldest.DueDate, Reference: oldest.Number));
        }

        // Sikertelen és még ki nem küldött bizonylatok (a sztornózott és a sztornó nem).
        var pending = await db.Invoices
            .Where(i => i.Status != InvoiceStatus.Sent && i.CancelledAt == null && i.CancelsInvoiceId == null
                && (propertyId == null || i.PropertyId == propertyId))
            .Select(i => new { i.Status, i.PeriodYear, i.PeriodMonth, PropertyName = i.Property!.Name })
            .ToListAsync(ct);
        foreach (var (status, kind, severity) in new[] { (InvoiceStatus.Failed, "failed", "urgent"), (InvoiceStatus.Generated, "unsent", "warning") })
        {
            var list = pending.Where(i => i.Status == status).ToList();
            if (list.Count == 0) continue;
            var latest = list.OrderByDescending(i => i.PeriodYear * 12 + i.PeriodMonth).First();
            todos.Add(new DashboardTodo(kind, severity, Count: list.Count, Year: latest.PeriodYear, Month: latest.PeriodMonth,
                Names: [.. list.Select(i => i.PropertyName).Distinct().Order()]));
        }

        // Szerződés: lejárt (és a bérlő még ott lakik, kiköltözés nincs megadva) vagy a Beállításokban megadott napon
        // belül lejár.
        var noticeDays = await db.AppSettings.Select(s => (int?)s.LeaseExpiryNoticeDays).FirstOrDefaultAsync(ct) ?? 30;
        foreach (var t in tenants.Where(t => t.PropertyActive && t.MoveOutDate == null && t.LeaseEndDate is not null
                     && t.LeaseEndDate <= today.AddDays(noticeDays)).OrderBy(t => t.LeaseEndDate))
        {
            var expired = t.LeaseEndDate < today;
            todos.Add(new DashboardTodo(expired ? "leaseExpired" : "leaseEnding", expired ? "urgent" : "info",
                t.PropertyId, t.PropertyName, t.Id, t.Name, Date: t.LeaseEndDate));
        }
        var severityOrder = new Dictionary<string, int> { ["urgent"] = 0, ["warning"] = 1, ["info"] = 2 };
        todos = [.. todos.Select((t, i) => (t, i)).OrderBy(x => severityOrder[x.t.Severity]).ThenBy(x => x.i).Select(x => x.t)];

        // Kintlévőség: a tartozó bérlők egyenlege (ingatlan szerint szűrve a bérlő ingatlanára).
        var outstandingTotal = owing.Sum(b => b.Value);

        // Az évben rögzített befizetések (a befizetés napja szerint); a bizonylathoz kötött a bizonylat ingatlanához,
        // a többi a bérlő ingatlanához tartozik.
        var yearStart = new DateOnly(y, 1, 1);
        var yearEnd = new DateOnly(y, 12, 31);
        var paidInYear = await db.TenantPayments
            .Where(p => !p.IsAdjustment && p.Date >= yearStart && p.Date <= yearEnd
                && (propertyId == null || (p.InvoiceId != null ? p.Invoice!.PropertyId == propertyId : p.Tenant!.PropertyId == propertyId)))
            .SumAsync(p => p.Amount, ct);

        // Egyenleg ingatlanonként, a teljes időszakra (a tartozás nem évhez kötött). A bizonylat és a hozzá kötött befizetés
        // a bizonylat ingatlanához, a bizonylathoz nem kötött befizetés a bérlő ingatlanához tartozik; az ingatlan nélküli
        // bérlő ilyen befizetése csak az összesítettben szerepel.
        var expectedBy = (await db.Invoices.Where(i => i.TenantId != null && i.Status != InvoiceStatus.Failed)
                .GroupBy(i => i.PropertyId).Select(g => new { g.Key, Sum = g.Sum(i => i.AmountTotal) }).ToListAsync(ct))
            .ToDictionary(g => g.Key, g => g.Sum);
        // Az utólagos rezsitétel (már kiszámlázott hónaphoz utólag felvett, még bizonylatra váró) is várt bevétel.
        foreach (var o in await TenantBalances.LateUtilitiesAsync(db, null, ct))
            expectedBy[o.Entry.PropertyId] = expectedBy.GetValueOrDefault(o.Entry.PropertyId) + o.Entry.Amount;
        var payments = await db.TenantPayments
            .Select(p => new { p.Amount, p.IsAdjustment, PropertyId = p.InvoiceId != null ? (Guid?)p.Invoice!.PropertyId : p.Tenant!.PropertyId })
            .ToListAsync(ct);
        // Az egyenleg-korrekció (F-61) a várt összeget módosítja, nem befizetés.
        foreach (var a in payments.Where(p => p.IsAdjustment && p.PropertyId != null))
            expectedBy[a.PropertyId!.Value] = expectedBy.GetValueOrDefault(a.PropertyId!.Value) - a.Amount;
        var paidBy = payments.Where(p => p.PropertyId != null && !p.IsAdjustment).GroupBy(p => p.PropertyId!.Value).ToDictionary(g => g.Key, g => g.Sum(p => p.Amount));
        var balanceByProperty = allProperties
            .Where(p => propertyId == null || p.Id == propertyId)
            .Select(p => new PropertyBalance(p.Id, p.Name, expectedBy.GetValueOrDefault(p.Id), paidBy.GetValueOrDefault(p.Id)))
            .Where(b => propertyId != null || b.Expected != 0 || b.Paid != 0 || activeIds.Contains(b.PropertyId))
            .ToList();
        var years = await db.Invoices.Where(i => i.CancelledAt == null && i.CancelsInvoiceId == null).Select(i => i.PeriodYear).Distinct().ToListAsync(ct);
        years.Add(now.Year);
        years.Add(y);

        return Ok(new DashboardDto(
            y,
            years.Distinct().OrderByDescending(v => v).ToList(),
            counted.Sum(),
            counted.Count,
            lineSums.Where(x => x.Rent).Sum(x => x.Sum),
            lineSums.Where(x => !x.Rent).Sum(x => x.Sum),
            utilityAmounts.Sum(),
            properties.Count,
            rented,
            todos,
            [.. deadlines.OrderBy(e => e.Date).ThenBy(e => e.Kind).ThenBy(e => e.TenantName)],
            paidInYear, utilityAmounts.Count, outstandingTotal, owing.Count,
            allProperties,
            propertyId,
            propertyId is null ? null : living.OrderByDescending(t => t.MoveInDate).FirstOrDefault()?.Name,
            balanceByProperty));
    }
}
