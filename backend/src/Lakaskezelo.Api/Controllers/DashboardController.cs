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
public class DashboardController(LakaskezeloDbContext db, ICompanyContext companyContext) : ControllerBase
{
    private const int UtilityCategoryLimit = 5;
    private const string OtherCategory = "Egyéb";
    private const int UpcomingDays = 31;
    // A szerződés lejárata messzebbről is látszik a határidők között (a teendők közé a Beállításokban megadott
    // értesítési napon belül kerül).
    private const int LeaseHorizonDays = 90;
    // A hiányzó rezsi ennyi nappal a bizonylat előtt már sürgős.
    private const int UrgentUtilityDays = 7;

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

        // A sztornózott számla és a sztornója együtt nulla — egyik sem számít bele az összesítőkbe.
        var invoices = await db.Invoices.Where(i => (i.PeriodYear == y || i.PeriodYear == y - 1) && i.CancelledAt == null && i.CancelsInvoiceId == null
                && (propertyId == null || i.PropertyId == propertyId))
            .Select(i => new { i.PeriodYear, i.PeriodMonth, i.Status, i.AmountTotal, i.PropertyId, PropertyName = i.Property!.Name })
            .ToListAsync(ct);
        var current = invoices.Where(i => i.PeriodYear == y).ToList();
        var previous = invoices.Where(i => i.PeriodYear == y - 1 && i.Status != InvoiceStatus.Failed).ToList();
        var counted = current.Where(i => i.Status != InvoiceStatus.Failed).ToList();

        StatusSummary Status(InvoiceStatus s) => new(
            current.Count(i => i.Status == s), current.Where(i => i.Status == s).Sum(i => i.AmountTotal));

        var monthly = Enumerable.Range(1, 12).Select(m => new MonthAmount(m,
            counted.Where(i => i.PeriodMonth == m).Sum(i => i.AmountTotal),
            previous.Where(i => i.PeriodMonth == m).Sum(i => i.AmountTotal),
            counted.Count(i => i.PeriodMonth == m))).ToList();

        var byProperty = counted.GroupBy(i => new { i.PropertyId, i.PropertyName })
            .Select(g => new PropertyAmount(g.Key.PropertyId, g.Key.PropertyName, g.Sum(i => i.AmountTotal), g.Count()))
            .OrderByDescending(p => p.Amount).ThenBy(p => p.Name)
            .ToList();

        // Rezsi: a tételek megnevezése szabad szöveg, ezért kis-nagybetűtől függetlenül csoportosítjuk; a legnagyobb
        // öt kategória külön sávot kap, a többi „Egyéb”-be kerül (több szín már nem különböztethető meg biztosan).
        // A jövőbeli hónapok előre kitöltött rezsije még nem tényadat: a kimutatás és az adóbecslés csak az aktuális
        // hónapig számol.
        var lastMonth = y < now.Year ? 12 : y == now.Year ? now.Month : 0;
        var utilityRows = await db.UtilityCostEntries.Where(u => u.Year == y && u.Month <= lastMonth && (propertyId == null || u.PropertyId == propertyId))
            .Select(u => new { u.Month, u.Label, u.Amount, u.ForwardBilled })
            .ToListAsync(ct);
        var normalized = utilityRows.Select(u => new { u.Month, Label = NormalizeLabel(u.Label), u.Amount }).ToList();
        var ranked = normalized.GroupBy(u => u.Label.ToLowerInvariant())
            .Select(g => new { Key = g.Key, Name = g.GroupBy(x => x.Label).OrderByDescending(n => n.Count()).First().Key, Total = g.Sum(x => x.Amount) })
            .OrderByDescending(g => g.Total).ThenBy(g => g.Name)
            .ToList();
        var topKeys = ranked.Count > UtilityCategoryLimit + 1
            ? ranked.Take(UtilityCategoryLimit).ToList()
            : ranked;
        var categoryOf = topKeys.ToDictionary(k => k.Key, k => k.Name);
        var categories = topKeys.Select(k => k.Name).ToList();
        // Ha maga az „Egyéb” is a legnagyobbak közt van, a kimaradó tételek abba olvadnak (nem lesz két „Egyéb”).
        var otherName = categoryOf.GetValueOrDefault(OtherCategory.ToLowerInvariant()) ?? OtherCategory;
        if (ranked.Count > topKeys.Count && !categories.Contains(otherName)) categories.Add(otherName);
        string CategoryOf(string label) => categoryOf.GetValueOrDefault(label.ToLowerInvariant()) ?? otherName;
        var utilityMonthly = Enumerable.Range(1, 12).Select(m => new UtilityMonth(m,
            categories.Select(c => normalized.Where(u => u.Month == m && CategoryOf(u.Label) == c).Sum(u => u.Amount)).ToList()))
            .ToList();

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
            .Where(p => p.Date >= yearStart && p.Date <= yearEnd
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
            .Select(p => new { p.Amount, PropertyId = p.InvoiceId != null ? (Guid?)p.Invoice!.PropertyId : p.Tenant!.PropertyId })
            .ToListAsync(ct);
        var paidBy = payments.Where(p => p.PropertyId != null).GroupBy(p => p.PropertyId!.Value).ToDictionary(g => g.Key, g => g.Sum(p => p.Amount));
        var balanceByProperty = allProperties
            .Where(p => propertyId == null || p.Id == propertyId)
            .Select(p => new PropertyBalance(p.Id, p.Name, expectedBy.GetValueOrDefault(p.Id), paidBy.GetValueOrDefault(p.Id)))
            .Where(b => propertyId != null || b.Expected != 0 || b.Paid != 0 || activeIds.Contains(b.PropertyId))
            .ToList();
        var balanceExpected = balanceByProperty.Sum(b => b.Expected);
        var balancePaid = balanceByProperty.Sum(b => b.Paid) + (propertyId == null ? payments.Where(p => p.PropertyId == null).Sum(p => p.Amount) : 0);

        var years = await db.Invoices.Where(i => i.CancelledAt == null && i.CancelsInvoiceId == null).Select(i => i.PeriodYear).Distinct().ToListAsync(ct);
        years.Add(now.Year);
        years.Add(y);

        // Adózási kimutatás (csak magánszemély bérbeadónak): bevétel a kiállított bizonylatokból (a bérlő által levont
        // SZJA sora nélkül), költség a nem „tovább számlázandó” rezsitételekből.
        TaxEstimate.Result? tax = null;
        var isBusiness = await db.Companies.Where(c => c.Id == companyContext.CompanyId).Select(c => c.IsBusiness).SingleOrDefaultAsync(ct);
        if (!isBusiness)
        {
            var withheld = (await db.InvoiceLines
                    .Where(l => l.Label == InvoiceGenerationService.SzjaLabel && l.Invoice!.PeriodYear == y && l.Invoice.Status != InvoiceStatus.Failed
                        && l.Invoice.CancelledAt == null && l.Invoice.CancelsInvoiceId == null
                        && (propertyId == null || l.Invoice.PropertyId == propertyId))
                    .GroupBy(l => l.Invoice!.PeriodMonth).Select(g => new { g.Key, Sum = g.Sum(l => l.Amount) }).ToListAsync(ct))
                .ToDictionary(g => g.Key, g => -g.Sum);
            tax = TaxEstimate.Calculate(
                counted.GroupBy(i => i.PeriodMonth).ToDictionary(g => g.Key, g => g.Sum(i => i.AmountTotal) + withheld.GetValueOrDefault(g.Key)),
                utilityRows.Where(u => !u.ForwardBilled && u.Amount != 0).GroupBy(u => u.Month).ToDictionary(g => g.Key, g => g.Sum(u => u.Amount)),
                withheld);
        }

        return Ok(new DashboardDto(
            y,
            years.Distinct().OrderByDescending(v => v).ToList(),
            counted.Sum(i => i.AmountTotal),
            counted.Count,
            Status(InvoiceStatus.Sent), Status(InvoiceStatus.Generated), Status(InvoiceStatus.Failed),
            monthly,
            byProperty,
            normalized.Sum(u => u.Amount),
            categories,
            utilityMonthly,
            properties.Count,
            rented,
            todos,
            [.. deadlines.OrderBy(e => e.Date).ThenBy(e => e.Kind).ThenBy(e => e.TenantName)],
            paidInYear, normalized.Count(u => u.Amount != 0), outstandingTotal, owing.Count,
            allProperties,
            propertyId,
            propertyId is null ? null : living.OrderByDescending(t => t.MoveInDate).FirstOrDefault()?.Name,
            balanceExpected, balancePaid, balanceByProperty, tax));
    }

    private static string NormalizeLabel(string label)
    {
        var trimmed = (label ?? "").Trim();
        return trimmed.Length == 0 ? OtherCategory : trimmed;
    }
}
