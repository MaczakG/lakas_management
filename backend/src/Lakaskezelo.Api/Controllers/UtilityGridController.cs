using Lakaskezelo.Api.Billing;
using Lakaskezelo.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Lakaskezelo.Api.Controllers;

// Rezsi oldal (utility-entry.html): havi rács ingatlanonként egy évre. Cellánként a hónap rezsijének állapota:
//  - next:   a következő bizonylat rezsi-hónapja; az állapota (State) Ok / Pending / Missing (ld. UtilityPeriods),
//  - future: ennél későbbi hónap (még nem kell),
//  - recorded / pending / empty: korábbi hónap rögzített összeggel / kitöltendő tétellel / tétel nélkül,
//  - vacant: abban a hónapban nem lakott ott bérlő.
// Az Amount a hónap tételeinek összege (a tovább számlázandókkal együtt). Fent: hány ingatlan rezsije van kész a
// következő bizonylatokhoz.
[Authorize]
[ApiController]
[Route("api/utility-grid")]
public class UtilityGridController(LakaskezeloDbContext db) : ControllerBase
{
    public record Cell(int Month, string Kind, string? State, decimal Amount, int Count, int Pending);
    public record Row(Guid PropertyId, string Name, string? TenantNames, int NextYear, int NextMonth, DateTime NextBillingAt, List<Cell> Months, decimal Total);
    public record GridDto(int Year, List<int> Years, List<Row> Rows, int ReadyCount, int ReadyTotal, int? ReadyMonth);

    [HttpGet]
    public async Task<ActionResult<GridDto>> Get([FromQuery] int? year, CancellationToken ct)
    {
        var now = BudapestClock.Now;
        var today = DateOnly.FromDateTime(now);
        var y = year is >= 2000 and <= 2100 ? year.Value : now.Year;

        var properties = await db.Properties.Where(p => p.IsActive).OrderBy(p => p.Name).ToListAsync(ct);
        // Mint az ingatlan rezsijének megnyitásakor: az aktuális és a következő év rezsije elkészül a rezsitételekből.
        foreach (var p in properties) await UtilityPeriods.PrepareAheadAndSaveAsync(db, p, now, ct);

        var ids = properties.Select(p => p.Id).ToList();
        var tenants = await db.Tenants.Where(t => t.PropertyId != null && ids.Contains(t.PropertyId!.Value))
            .Select(t => new { t.Name, PropertyId = t.PropertyId!.Value, t.MoveInDate, t.MoveOutDate }).ToListAsync(ct);
        var entries = await db.UtilityCostEntries.Where(u => ids.Contains(u.PropertyId) && u.Year == y)
            .GroupBy(u => new { u.PropertyId, u.Month })
            .Select(g => new { g.Key.PropertyId, g.Key.Month, Sum = g.Sum(u => u.Amount), Count = g.Count(), Pending = g.Count(u => u.Amount == 0) })
            .ToListAsync(ct);
        var byKey = entries.ToDictionary(e => (e.PropertyId, e.Month));

        var lags = await UtilityPeriods.LagByPropertyAsync(db, ct);
        var next = properties.ToDictionary(p => p.Id, p => BillingCalendar.NextBilling(now, p.BillingDayOfMonth, p.BillingHour, p.BillingMinute));
        var utility = properties.ToDictionary(p => p.Id, p => UtilityPeriods.UtilityPeriodOf(next[p.Id].Period, lags.GetValueOrDefault(p.Id)));
        var states = await UtilityPeriods.StatesAsync(db, [.. properties.Select(p => (p.Id, utility[p.Id].Year, utility[p.Id].Month))], ct);

        var rows = new List<Row>();
        foreach (var p in properties)
        {
            var (uy, um) = utility[p.Id];
            var nextKey = uy * 12 + um;
            var current = tenants.Where(t => t.PropertyId == p.Id && (t.MoveOutDate == null || t.MoveOutDate >= today)).Select(t => t.Name).ToList();
            var cells = Enumerable.Range(1, 12).Select(m =>
            {
                var first = new DateOnly(y, m, 1);
                var last = first.AddMonths(1).AddDays(-1);
                byKey.TryGetValue((p.Id, m), out var e);
                var sum = e?.Sum ?? 0;
                var count = e?.Count ?? 0;
                var pending = e?.Pending ?? 0;
                var key = y * 12 + m;
                var occupied = tenants.Any(t => t.PropertyId == p.Id && (t.MoveInDate == null || t.MoveInDate <= last) && (t.MoveOutDate == null || t.MoveOutDate >= first));
                if (key == nextKey) return new Cell(m, "next", states[(p.Id, uy, um)], sum, count, pending);
                if (key > nextKey) return new Cell(m, "future", null, sum, count, pending);
                if (sum != 0) return new Cell(m, "recorded", null, sum, count, pending);
                if (pending > 0) return new Cell(m, "pending", null, sum, count, pending);
                return new Cell(m, occupied ? "empty" : "vacant", null, sum, count, pending);
            }).ToList();
            rows.Add(new Row(p.Id, p.Name, current.Count > 0 ? string.Join(", ", current) : null, uy, um, next[p.Id].At,
                cells, cells.Where(c => c.Kind != "future").Sum(c => c.Amount)));
        }

        // „Decemberi bizonylatokhoz: 2 / 3 kész”: a legtöbb ingatlannál következő bizonylat-hónapra, azoknál az
        // ingatlanoknál, ahol most bérlő lakik (a ReadyMonth a bizonylat hónapja).
        var withTenant = rows.Where(r => r.TenantNames is not null).ToList();
        var readyGroup = withTenant.GroupBy(r => next[r.PropertyId].Period).OrderByDescending(g => g.Count()).ThenBy(g => g.Key).FirstOrDefault();
        var readyRows = readyGroup?.ToList() ?? [];
        var ready = readyRows.Count(r => states[(r.PropertyId, r.NextYear, r.NextMonth)] == UtilityPeriods.Ok);

        var years = new List<int> { now.Year - 1, now.Year, now.Year + 1, y }.Distinct().OrderByDescending(v => v).ToList();
        return Ok(new GridDto(y, years, rows, ready, readyRows.Count, readyGroup?.Key.Month));
    }
}
