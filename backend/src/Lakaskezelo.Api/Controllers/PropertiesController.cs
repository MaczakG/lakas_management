using Lakaskezelo.Api.Auth;
using Lakaskezelo.Api.Billing;
using Lakaskezelo.Api.Contracts;
using Lakaskezelo.Data;
using Lakaskezelo.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Lakaskezelo.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/properties")]
public class PropertiesController(LakaskezeloDbContext db, Lakaskezelo.Api.Documents.DocumentStorage documents) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<List<PropertyListItemDto>>> List(CancellationToken ct)
    {
        var now = Billing.BudapestClock.Now;

        var properties = await db.Properties
            .Include(p => p.PropertyOwners).ThenInclude(po => po.Owner)
            .Include(p => p.Tenants)
            .OrderBy(p => p.Name)
            .ToListAsync(ct);

        // A rezsi-jelzés ingatlanonként a következő kiküldés időszakát nézi (nem az aktuális hónapot): pl. ha a
        // következő számla dec. 5-én megy ki, akkor a decemberi rezsinek kell meglennie — akár már november végén.
        var next = properties.ToDictionary(p => p.Id,
            p => BillingCalendar.NextBilling(now, p.BillingDayOfMonth, p.BillingHour, p.BillingMinute));
        // Egy hónap csúszással fizető bérlőnél a következő bizonylat az előző hónap rezsijét viszi: a jelzés arra szól.
        var lags = await UtilityPeriods.LagByPropertyAsync(db, ct);
        var utility = properties.ToDictionary(p => p.Id, p => UtilityPeriods.UtilityPeriodOf(next[p.Id].Period, lags.GetValueOrDefault(p.Id)));
        var states = await UtilityPeriods.StatesAsync(db,
            [.. properties.Select(p => (p.Id, utility[p.Id].Year, utility[p.Id].Month))], ct);
        string StateOf(Property p) => states[(p.Id, utility[p.Id].Year, utility[p.Id].Month)];

        var balances = await TenantBalances.ByTenantAsync(db, null, ct);
        var today = DateOnly.FromDateTime(now);
        Tenant? CurrentTenant(Property p) => p.Tenants.Where(t => t.MoveOutDate == null || t.MoveOutDate >= today)
            .OrderByDescending(t => t.MoveInDate).FirstOrDefault();

        return Ok(properties.Select(p => new PropertyListItemDto(
            p.Id, p.Name, p.RentAmount,
            p.Tenants.FirstOrDefault(t => t.MoveOutDate == null)?.RentCurrency ?? Domain.Enums.RentCurrency.HUF,
            p.IsActive,
            string.Join(", ", p.PropertyOwners.Select(po => po.Owner!.Name)),
            string.Join(", ", p.Tenants.Where(t => t.MoveOutDate == null).Select(t => t.Name)),
            StateOf(p) == UtilityPeriods.Ok,
            p.BillingDayOfMonth, p.BillingHour, p.BillingMinute,
            next[p.Id].At, next[p.Id].Period.Year, next[p.Id].Period.Month, StateOf(p), utility[p.Id].Year, utility[p.Id].Month,
            p.City, p.PostalCode, p.Street, p.PropertyType, p.FloorArea,
            p.Tenants.Sum(t => balances.GetValueOrDefault(t.Id)), CurrentTenant(p)?.Id)));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PropertyDetailDto>> Get(Guid id, CancellationToken ct)
    {
        var property = await db.Properties
            .Include(p => p.PropertyOwners).ThenInclude(po => po.Owner)
            .Include(p => p.Tenants)
            .FirstOrDefaultAsync(p => p.Id == id, ct);
        if (property is null) return NotFound();
        var next = BillingCalendar.NextBilling(BudapestClock.Now, property.BillingDayOfMonth, property.BillingHour, property.BillingMinute);
        var utility = UtilityPeriods.UtilityPeriodOf(next.Period, (await UtilityPeriods.LagByPropertyAsync(db, ct)).GetValueOrDefault(property.Id));
        var key = (property.Id, utility.Year, utility.Month);
        var states = await UtilityPeriods.StatesAsync(db, [key], ct);
        return Ok(ToDetailDto(property, states[key], utility));
    }

    // F-69: a bizonylat-előtag egyedi a cégen belül (a bizonylatszámok ne ütközzenek). 409 + a foglaló ingatlan neve.
    private async Task<ActionResult?> PrefixConflictAsync(Guid? selfId, string? prefix, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(prefix)) return null;
        var p = prefix.Trim().ToUpperInvariant();
        var other = await db.Properties.Where(x => x.Id != selfId && x.InvoicePrefix != null && x.InvoicePrefix.ToUpper() == p)
            .Select(x => x.Name).FirstOrDefaultAsync(ct);
        return other is null ? null : Conflict(new { code = "prefixTaken", message = $"A(z) „{p}” bizonylat-előtag már a(z) {other} ingatlané. Adj meg másik előtagot." });
    }

    [HttpPost]
    public async Task<ActionResult<PropertyDetailDto>> Create(UpsertPropertyRequest request, CancellationToken ct)
    {
        if (ValidateShares(request.Owners) is { } shareError) return BadRequest(new { message = shareError });
        if (ValidateSheet(request.Sheet) is { } sheetError) return BadRequest(new { message = sheetError });
        if (!await OwnersExistAsync(request.Owners, ct)) return BadRequest(new { message = "A megadott tulajdonos nem található." });
        if (await PrefixConflictAsync(null, request.InvoicePrefix, ct) is { } taken) return taken;

        var property = new Property { Id = Guid.NewGuid(), CreatedAt = DateTime.UtcNow };
        Apply(property, request);
        SyncOwners(property, request.Owners);
        db.Properties.Add(property);
        await db.SaveChangesAsync(ct);
        return await Get(property.Id, ct);
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<PropertyDetailDto>> Update(Guid id, UpsertPropertyRequest request, CancellationToken ct)
    {
        if (ValidateShares(request.Owners) is { } shareError) return BadRequest(new { message = shareError });
        if (ValidateSheet(request.Sheet) is { } sheetError) return BadRequest(new { message = sheetError });
        if (!await OwnersExistAsync(request.Owners, ct)) return BadRequest(new { message = "A megadott tulajdonos nem található." });

        var property = await db.Properties.Include(p => p.PropertyOwners).FirstOrDefaultAsync(p => p.Id == id, ct);
        if (property is null) return NotFound();
        if (await PrefixConflictAsync(id, request.InvoicePrefix, ct) is { } taken) return taken;

        Apply(property, request);
        SyncOwners(property, request.Owners);
        await db.SaveChangesAsync(ct);
        return await Get(id, ct);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var property = await db.Properties.FindAsync([id], ct);
        if (property is null) return NotFound();
        // A csak ehhez kapcsolódó dokumentumok vele együtt törlődnek (a tárhelyről is).
        await documents.DeleteExclusiveAsync(d => d.PropertyId == id && d.TenantId == null && d.OwnerId == null, ct);
        db.Properties.Remove(property);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    // ---------- Rezsitételek ----------

    [HttpGet("{id:guid}/utility-costs")]
    public async Task<ActionResult<List<UtilityCostEntryDto>>> ListUtilityCosts(Guid id, CancellationToken ct)
    {
        // A lekérdezés előtt az aktuális és a következő év rezsije elkészül a rezsitételekből (ld.
        // UtilityPeriods.PrepareAheadAsync), hogy a táblázat mindig ki legyen töltve.
        var property = await db.Properties.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (property is { IsActive: true }) await UtilityPeriods.PrepareAheadAndSaveAsync(db, property, BudapestClock.Now, ct);
        var entries = await db.UtilityCostEntries.Where(u => u.PropertyId == id)
            .Include(u => u.Invoice).Include(u => u.Attachments)
            .OrderByDescending(u => u.Year).ThenByDescending(u => u.Month).ThenBy(u => u.CreatedAt).ThenBy(u => u.Label)
            .ToListAsync(ct);
        return Ok(entries.Select(ToDto));
    }

    [HttpPost("{id:guid}/utility-costs")]
    public async Task<ActionResult<UtilityCostEntryDto>> AddUtilityCost(Guid id, UpsertUtilityCostEntryRequest request, CancellationToken ct)
    {
        if (!await db.Properties.AnyAsync(p => p.Id == id, ct)) return NotFound();
        if (request.Month is < 1 or > 12) return BadRequest(new { message = "Érvénytelen hónap." });
        // Utólag legfeljebb 36 hónapra visszamenőleg lehet tételt felvenni (az aktuális hónappal együtt): a már
        // bizonylatolt hónapra felvett tétel nem zárolt, és a következő bizonylatra kerül, a hónapjával jelölve.
        var now = Billing.BudapestClock.Now;
        var (fromYear, fromMonth) = Billing.InvoiceGenerationService.BillingWindowStart(now.Year, now.Month);
        if (request.Year * 12 + request.Month < fromYear * 12 + fromMonth)
        {
            return BadRequest(new { message = $"Legfeljebb {Billing.InvoiceGenerationService.LateUtilityMonths} hónapra visszamenőleg lehet rezsitételt felvenni ({fromYear}. {fromMonth:D2}. hónaptól)." });
        }

        if (CleanNote(request.Note) is { Length: > 500 }) return BadRequest(new { message = NoteTooLong });

        var entry = new UtilityCostEntry
        {
            Id = Guid.NewGuid(),
            PropertyId = id,
            Year = request.Year,
            Month = request.Month,
            Label = request.Label.Trim(),
            Amount = request.Amount,
            Note = CleanNote(request.Note),
            ForwardBilled = request.ForwardBilled,
            CreatedByUserId = User.GetUserId(),
            CreatedAt = DateTime.UtcNow,
        };
        db.UtilityCostEntries.Add(entry);
        await db.SaveChangesAsync(ct);
        return Ok(ToDto(entry));
    }

    private static string LockedMessage(UtilityCostEntry entry) => entry.Invoice is { } invoice
        ? $"Ez a tétel már a(z) {invoice.Number} bizonylaton szerepel, ezért nem módosítható. Ha javítani kell, sztornózd a bizonylatot, utána a tétel szerkeszthető."
        : "Ez a tétel egy korábban lezárt időszakhoz tartozik, ezért nem módosítható.";

    // Meglévő tétel javítása (megnevezés, összeg) — csak ha még nincs aktív bizonylaton.
    [HttpPut("{id:guid}/utility-costs/{entryId:guid}")]
    public async Task<ActionResult<UtilityCostEntryDto>> UpdateUtilityCost(Guid id, Guid entryId, UpdateUtilityCostEntryRequest request, CancellationToken ct)
    {
        var entry = await db.UtilityCostEntries.Include(u => u.Invoice).Include(u => u.Attachments).FirstOrDefaultAsync(u => u.Id == entryId && u.PropertyId == id, ct);
        if (entry is null) return NotFound();
        if (IsLocked(entry)) return Conflict(new { message = LockedMessage(entry) });
        var label = (request.Label ?? "").Trim();
        if (label.Length is 0 or > 200) return BadRequest(new { message = "Add meg a tétel megnevezését." });
        if (request.Amount < 0) return BadRequest(new { message = "Az összeg nem lehet negatív." });
        if (CleanNote(request.Note) is { Length: > 500 }) return BadRequest(new { message = NoteTooLong });
        entry.Label = label;
        entry.Amount = request.Amount;
        entry.Note = CleanNote(request.Note);
        if (request.ForwardBilled is { } forwardBilled) entry.ForwardBilled = forwardBilled;
        await db.SaveChangesAsync(ct);
        return Ok(ToDto(entry));
    }

    [HttpDelete("{id:guid}/utility-costs/{entryId:guid}")]
    public async Task<IActionResult> DeleteUtilityCost(Guid id, Guid entryId, CancellationToken ct)
    {
        var entry = await db.UtilityCostEntries.Include(u => u.Invoice).FirstOrDefaultAsync(u => u.Id == entryId && u.PropertyId == id, ct);
        if (entry is null) return NotFound();
        if (IsLocked(entry)) return Conflict(new { message = LockedMessage(entry) });

        // A tétel csatolmányai vele együtt törlődnek (a tárhelyről is).
        await documents.DeleteExclusiveAsync(d => d.UtilityCostEntryId == entryId, ct);
        db.UtilityCostEntries.Remove(entry);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    // A rezsi ablak megnyitásakor: a hónap rezsijének előkészítése az ingatlan rezsitételeiből, de csak akkor, ha az
    // biztonságos (ld. UtilityPeriods.ShouldAutoPrepare); különben nem történik semmi. Ugyanez magától lefut a
    // rezsi-határnapon és a bizonylat kiállításakor is.
    [HttpPost("{id:guid}/utility-costs/prepare")]
    public async Task<ActionResult<PrepareUtilityPeriodResponse>> PrepareUtilityPeriod(Guid id, PrepareUtilityPeriodRequest request, CancellationToken ct)
    {
        var property = await db.Properties.Where(p => p.Id == id).Select(p => new { p.BillingDayOfMonth, p.BillingHour, p.BillingMinute }).SingleOrDefaultAsync(ct);
        if (property is null) return NotFound();
        if (request.Month is < 1 or > 12 || request.Year is < 2000 or > 2100) return BadRequest(new { message = "Érvénytelen időszak." });
        var now = BudapestClock.Now;
        var (fromYear, fromMonth) = InvoiceGenerationService.BillingWindowStart(now.Year, now.Month);
        var next = BillingCalendar.NextBilling(now, property.BillingDayOfMonth, property.BillingHour, property.BillingMinute).Period;
        var first = new DateOnly(request.Year, request.Month, 1);
        var last = first.AddMonths(1).AddDays(-1);
        var carrier = first.AddMonths((await UtilityPeriods.LagByPropertyAsync(db, ct)).GetValueOrDefault(id));
        var safe = UtilityPeriods.ShouldAutoPrepare(
            hasEntries: await db.UtilityCostEntries.AnyAsync(u => u.PropertyId == id && u.Year == request.Year && u.Month == request.Month, ct),
            // az a bizonylat számít, amelyik ennek a hónapnak a rezsijét viszi (egy hónap csúszásnál a következő hónapé)
            hasActiveInvoice: await db.Invoices.AnyAsync(i => i.PropertyId == id && i.PeriodYear == carrier.Year && i.PeriodMonth == carrier.Month
                && i.Status != Domain.Enums.InvoiceStatus.Failed && i.CancelledAt == null && i.CancelsInvoiceId == null, ct),
            tenantInMonth: await db.Tenants.AnyAsync(t => t.PropertyId == id
                && (t.MoveInDate == null || t.MoveInDate <= last) && (t.MoveOutDate == null || t.MoveOutDate >= first), ct),
            period: request.Year * 12 + request.Month,
            nextBillingPeriod: next.Year * 12 + next.Month,
            windowStart: fromYear * 12 + fromMonth);
        if (!safe) return Ok(new PrepareUtilityPeriodResponse(0));
        var prepared = await UtilityPeriods.PrepareAsync(db, id, request.Year, request.Month, ct);
        db.AuditEnabled = false; // automatikus előkészítés (a rezsi ablak megnyitásakor), nem a felhasználó művelete
        await db.SaveChangesAsync(ct);
        return Ok(new PrepareUtilityPeriodResponse(prepared));
    }

    // ---------- Rezsitételek (havonta ismétlődő rezsi) ----------

    [HttpGet("{id:guid}/utility-items")]
    public async Task<ActionResult<List<UtilityItemDto>>> ListUtilityItems(Guid id, CancellationToken ct)
    {
        if (!await db.Properties.AnyAsync(p => p.Id == id, ct)) return NotFound();
        var items = await db.UtilityItems.Where(i => i.PropertyId == id).OrderBy(i => i.SortOrder).ThenBy(i => i.CreatedAt).ToListAsync(ct);
        return Ok(items.Select(ToDto));
    }

    [HttpPost("{id:guid}/utility-items")]
    public async Task<ActionResult<UtilityItemDto>> AddUtilityItem(Guid id, UpsertUtilityItemRequest request, CancellationToken ct)
    {
        if (!await db.Properties.AnyAsync(p => p.Id == id, ct)) return NotFound();
        if (ValidateItem(request) is { } error) return BadRequest(new { message = error });
        if (await db.UtilityItems.CountAsync(i => i.PropertyId == id, ct) >= MaxUtilityItems)
        {
            return BadRequest(new { message = $"Egy ingatlanhoz legfeljebb {MaxUtilityItems} rezsitétel tartozhat." });
        }
        var item = new UtilityItem
        {
            Id = Guid.NewGuid(),
            PropertyId = id,
            SortOrder = (await db.UtilityItems.Where(i => i.PropertyId == id).MaxAsync(i => (int?)i.SortOrder, ct) ?? -1) + 1,
            CreatedAt = DateTime.UtcNow,
        };
        Apply(item, request);
        db.UtilityItems.Add(item);
        // Az új tétel a már előre kitöltött hónapokba is bekerül.
        var property = await db.Properties.SingleAsync(p => p.Id == id, ct);
        await UtilityPeriods.AddItemEntriesAsync(db, property, item, BudapestClock.Now, ct);
        await db.SaveChangesAsync(ct);
        return Ok(ToDto(item));
    }

    // A módosítás a később előkészített hónapokra hat, és az előre kitöltött hónapok érintetlen tételeire is (a
    // következő bizonylat hónapjától; ld. UtilityPeriods.IsUntouched). A kézzel átírt, kitöltött vagy már bizonylatra
    // került havi tételek változatlanok maradnak.
    [HttpPut("{id:guid}/utility-items/{itemId:guid}")]
    public async Task<ActionResult<UtilityItemDto>> UpdateUtilityItem(Guid id, Guid itemId, UpsertUtilityItemRequest request, CancellationToken ct)
    {
        var item = await db.UtilityItems.FirstOrDefaultAsync(i => i.Id == itemId && i.PropertyId == id, ct);
        if (item is null) return NotFound();
        if (ValidateItem(request) is { } error) return BadRequest(new { message = error });
        var (oldLabel, oldAmount, oldForwardBilled) = (item.Label, UtilityPeriods.ExpectedAmount(item.IsFixed, item.Amount), item.ForwardBilled);
        Apply(item, request);
        var property = await db.Properties.SingleAsync(p => p.Id == id, ct);
        await UtilityPeriods.ApplyItemChangeAsync(db, property, item, oldLabel, oldAmount, oldForwardBilled, BudapestClock.Now, ct);
        // F-61: visszamenőleges hatály — a már kiszámlázott hónapok különbözete bérlőnként egy egyenleg-korrekció.
        if (item.IsFixed && request.EffectiveYear is int fy && request.EffectiveMonth is int fm)
        {
            var newAmount = item.Amount ?? 0;
            foreach (var g in (await RetroEntriesAsync(id, item.Id, fy, fm, ct)).GroupBy(u => u.Invoice!.TenantId!.Value))
            {
                var diff = g.Sum(u => newAmount - u.Amount - u.RetroAdjustment);
                foreach (var u in g) u.RetroAdjustment = newAmount - u.Amount;
                if (diff == 0) continue;
                var (first, last) = (g.First(), g.Last());
                db.TenantPayments.Add(new TenantPayment
                {
                    Id = Guid.NewGuid(),
                    TenantId = g.Key,
                    Date = DateOnly.FromDateTime(BudapestClock.Now),
                    Amount = -diff,
                    Note = $"{item.Label} {first.Year}.{first.Month:00}–{last.Year}.{last.Month:00}: új összeg {MoneyFormat.Huf(newAmount)}/hó",
                    IsAdjustment = true,
                    CreatedAt = DateTime.UtcNow,
                    CreatedByUserId = User.GetUserId(),
                });
            }
        }
        await db.SaveChangesAsync(ct);
        return Ok(ToDto(item));
    }

    // F-61: mit érintene a fix tétel új összege a megadott hónaptól (a már kiszámlázott hónapok különbözete).
    [HttpGet("{id:guid}/utility-items/{itemId:guid}/retro")]
    public async Task<ActionResult<RetroPreviewDto>> RetroPreview(Guid id, Guid itemId, int fromYear, int fromMonth, decimal amount, CancellationToken ct)
    {
        if (!await db.UtilityItems.AnyAsync(i => i.Id == itemId && i.PropertyId == id, ct)) return NotFound();
        var entries = await RetroEntriesAsync(id, itemId, fromYear, fromMonth, ct);
        return Ok(new RetroPreviewDto(
            [.. entries.Select(u => new RetroMonthDto(u.Year, u.Month, u.Amount + u.RetroAdjustment, u.Invoice!.Number, u.Invoice.Tenant?.Name))],
            entries.Sum(u => amount - u.Amount - u.RetroAdjustment)));
    }

    // A tétel érvényes (nem sztornózott, bérlőhöz kiállított) bizonylatra került havi sorai a megadott hónaptól; a
    // továbbszámlázott (bérlőre nem terhelt) sorok kimaradnak.
    private Task<List<UtilityCostEntry>> RetroEntriesAsync(Guid propertyId, Guid itemId, int fromYear, int fromMonth, CancellationToken ct) =>
        db.UtilityCostEntries.Include(u => u.Invoice).ThenInclude(i => i!.Tenant)
            .Where(u => u.PropertyId == propertyId && u.UtilityItemId == itemId && u.InvoiceId != null && !u.ForwardBilled
                && u.Year * 12 + u.Month >= fromYear * 12 + fromMonth
                && u.Invoice!.TenantId != null && u.Invoice.Status != Lakaskezelo.Domain.Enums.InvoiceStatus.Failed && u.Invoice.CancelledAt == null)
            .OrderBy(u => u.Year).ThenBy(u => u.Month).ToListAsync(ct);

    // Törléskor az előre kitöltött hónapok érintetlen tételei is törlődnek (a következő bizonylat hónapjától); a
    // többi, már elkészült havi tétel megmarad (egyedi tételként él tovább).
    [HttpDelete("{id:guid}/utility-items/{itemId:guid}")]
    public async Task<IActionResult> DeleteUtilityItem(Guid id, Guid itemId, CancellationToken ct)
    {
        var item = await db.UtilityItems.FirstOrDefaultAsync(i => i.Id == itemId && i.PropertyId == id, ct);
        if (item is null) return NotFound();
        var property = await db.Properties.SingleAsync(p => p.Id == id, ct);
        await UtilityPeriods.RemoveItemEntriesAsync(db, property, item, BudapestClock.Now, ct);
        db.UtilityItems.Remove(item);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private const int MaxUtilityItems = 30;

    private static string? ValidateItem(UpsertUtilityItemRequest request)
    {
        if ((request.Label ?? "").Trim().Length is 0 or > 200) return "Add meg a tétel megnevezését (legfeljebb 200 karakter).";
        if (request.IsFixed && request.Amount is not > 0) return "Fix tételnél add meg az összeget.";
        if (request.Amount is > 99_999_999) return "Az összeg túl nagy.";
        return null;
    }

    private static void Apply(UtilityItem item, UpsertUtilityItemRequest request)
    {
        item.Label = request.Label.Trim();
        item.IsFixed = request.IsFixed;
        // Nem fix tételnek nincs összege: havonta kell kitölteni.
        item.Amount = request.IsFixed ? request.Amount : null;
        item.ForwardBilled = request.ForwardBilled;
    }

    private static UtilityItemDto ToDto(UtilityItem item) => new(item.Id, item.Label, item.IsFixed, item.Amount, item.ForwardBilled);

    // Egy rezsitétel akkor zárolt, ha egy aktív (nem sztornózott) bizonylaton szerepel — sztornózáskor a kapcsolat
    // megszűnik. A bevezetés előtti, bizonylat nélkül lezárt korábbi időszakok tételei (ExcludedFromBilling) is zároltak.
    private static bool IsLocked(UtilityCostEntry entry) => entry.InvoiceId is not null || entry.ExcludedFromBilling;

    // ---------- Számlák ----------

    [HttpGet("{id:guid}/invoices")]
    public async Task<ActionResult<List<InvoiceDto>>> ListInvoices(Guid id, CancellationToken ct)
    {
        var invoices = await db.Invoices.Include(i => i.Lines).Include(i => i.Property).Include(i => i.Tenant)
            .Where(i => i.PropertyId == id)
            .OrderByDescending(i => i.PeriodYear).ThenByDescending(i => i.PeriodMonth)
            .ToListAsync(ct);
        return Ok(invoices.Select(InvoicesController.ToDto));
    }

    private static void Apply(Property property, UpsertPropertyRequest request)
    {
        property.Name = request.Name.Trim();
        property.RentAmount = request.RentAmount;
        property.InvoicePrefix = string.IsNullOrWhiteSpace(request.InvoicePrefix) ? null : request.InvoicePrefix.Trim().ToUpperInvariant();
        property.BillingDayOfMonth = Math.Clamp(request.BillingDayOfMonth, 1, 28);
        property.BillingHour = Math.Clamp(request.BillingHour, 0, 23);
        property.BillingMinute = Math.Clamp(request.BillingMinute, 0, 59);
        property.IsActive = request.IsActive;

        if (request.Sheet is { } s)
        {
            property.PropertyType = Clean(s.PropertyType);
            property.PostalCode = Clean(s.PostalCode);
            property.City = Clean(s.City);
            property.Street = Clean(s.Street);
            property.FloorDoor = Clean(s.FloorDoor);
            property.Hrsz = Clean(s.Hrsz);
            property.FloorArea = s.FloorArea;
            property.Rooms = s.Rooms;
            property.BuildYear = s.BuildYear;
            property.ElectricityMeter = Clean(s.ElectricityMeter);
            property.GasMeter = Clean(s.GasMeter);
            property.WaterMeter = Clean(s.WaterMeter);
            // A gyakoriság változásakor a számlálás elölről indul (a következő ellenőrzéskor megy az első levél).
            if (property.ElectricityReadingDays != s.ElectricityReadingDays) (property.ElectricityReadingDays, property.ElectricityReadingSentOn) = (s.ElectricityReadingDays, null);
            if (property.GasReadingDays != s.GasReadingDays) (property.GasReadingDays, property.GasReadingSentOn) = (s.GasReadingDays, null);
            if (property.WaterReadingDays != s.WaterReadingDays) (property.WaterReadingDays, property.WaterReadingSentOn) = (s.WaterReadingDays, null);
            property.Deposit = s.Deposit;
            property.Notes = Clean(s.Notes);
            property.RentVat = Clean(s.RentVat);
            property.UtilityVat = Clean(s.UtilityVat);
        }
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string? ValidateSheet(PropertySheetDto? s)
    {
        if (s is null) return null;
        if (s.FloorArea is < 0 or > 100_000) return "Az alapterület 0 és 100 000 m² között lehet.";
        if (s.Rooms is < 0 or > 100) return "A szobák száma 0 és 100 között lehet.";
        if (s.BuildYear is { } y && (y < 1500 || y > DateTime.UtcNow.Year + 5)) return "Érvénytelen építési év.";
        if (s.Deposit is < 0) return "A kaució nem lehet negatív.";
        if ((s.Notes?.Length ?? 0) > 4000) return "A megjegyzés legfeljebb 4000 karakter lehet.";
        if (new[] { s.ElectricityReadingDays, s.GasReadingDays, s.WaterReadingDays }.Any(d => d is not null and not (30 or 60 or 90)))
            return "A leolvasási emlékeztető gyakorisága 30, 60 vagy 90 nap lehet.";
        if ((!string.IsNullOrWhiteSpace(s.RentVat) && !Lakaskezelo.Domain.VatCodes.IsValid(s.RentVat.Trim()))
            || (!string.IsNullOrWhiteSpace(s.UtilityVat) && !Lakaskezelo.Domain.VatCodes.IsValid(s.UtilityVat.Trim())))
            return "Érvénytelen áfakulcs.";
        return null;
    }

    // Csak a ténylegesen eltávolított/hozzáadott (PropertyId, OwnerId) párokat érinti — nem az
    // egészet törli és hozza létre újra. Utóbbi egy megmaradó tulajdonos esetén ugyanazt a párt
    // törölné és szúrná be egy tranzakción belül, ami az egyedi indexbe (PropertyOwnerConfiguration)
    // ütközik, és a teljes mentést meghiúsítja.
    //
    // Az új sorokat db.PropertyOwners.Add(...)-dal vesszük fel, NEM property.PropertyOwners.Add(...)-
    // dal: utóbbi csak a navigációs listát bővítené, és mivel az Id-t előre, kézzel adjuk meg (nem
    // DB-generált), az EF change tracker snapshot-alapú felismerése ilyenkor tévesen Modified-nek
    // (UPDATE) jelölte az új entitást Added (INSERT) helyett — ez okozta, hogy egy tulajdonos
    // hozzáadása "0 sort érintett" hibával elszállt. A db.PropertyOwners.Add(...) explicit Added
    // állapotba teszi, és az EF a property.PropertyOwners listát is automatikusan frissíti a
    // kapcsolat alapján (kézzel odaadva duplikációt okozna a következő lekérdezésnél).
    private void SyncOwners(Property property, List<PropertyOwnerInput> requestedOwners)
    {
        var requested = requestedOwners
            .GroupBy(o => o.OwnerId)
            .ToDictionary(g => g.Key, g => NormalizeShare(g.First().Share));
        var currentOwnerIds = property.PropertyOwners.Select(po => po.OwnerId).ToHashSet();
        var toRemove = property.PropertyOwners.Where(po => !requested.ContainsKey(po.OwnerId)).ToList();

        foreach (var po in toRemove) property.PropertyOwners.Remove(po);
        foreach (var po in property.PropertyOwners) po.Share = requested[po.OwnerId];
        foreach (var (ownerId, share) in requested.Where(r => !currentOwnerIds.Contains(r.Key)))
        {
            db.PropertyOwners.Add(new PropertyOwner { Id = Guid.NewGuid(), PropertyId = property.Id, OwnerId = ownerId, Share = share });
        }
    }

    // Csak a saját cég tulajdonosai választhatók (a szűrő miatt a másik cégé "nem létezik").
    private async Task<bool> OwnersExistAsync(List<PropertyOwnerInput> owners, CancellationToken ct)
    {
        var ids = owners.Select(o => o.OwnerId).Distinct().ToList();
        return ids.Count == 0 || await db.Owners.CountAsync(o => ids.Contains(o.Id), ct) == ids.Count;
    }

    private static string? NormalizeShare(string? share) =>
        string.IsNullOrWhiteSpace(share) ? null : share.Replace(" ", "");

    // A hányad "számláló/nevező" alakú tört. Vagy minden tulajdonosnál meg kell adni (és akkor az
    // összegüknek pontosan 1-nek kell lennie), vagy egyiknél sem (a számla ilyenkor 1/n-t ír) —
    // vegyesen a hiányzók 1/n-je ellentmondásos arányt adna a számlán.
    private static string? ValidateShares(List<PropertyOwnerInput> owners)
    {
        var withShare = owners.Count(o => NormalizeShare(o.Share) is not null);
        if (withShare == 0) return null;
        if (withShare != owners.Count)
        {
            return "A tulajdoni hányadot vagy minden tulajdonosnál add meg, vagy egyiknél se.";
        }

        long sumNumerator = 0, sumDenominator = 1;
        foreach (var owner in owners)
        {
            var share = NormalizeShare(owner.Share)!;

            var parts = share.Split('/');
            if (parts.Length != 2 || !long.TryParse(parts[0], out var n) || !long.TryParse(parts[1], out var d) || n <= 0 || d <= 0 || n > d)
            {
                return $"Érvénytelen tulajdoni hányad: „{owner.Share}”. Tört alakban add meg, pl. 1/2.";
            }
            sumNumerator = sumNumerator * d + n * sumDenominator;
            sumDenominator *= d;
        }
        return sumNumerator != sumDenominator
            ? "A tulajdoni hányadok összege nem 1 (pl. 1/2 + 1/2, vagy 1/2 + 1/4 + 1/4)."
            : null;
    }

    private static PropertyDetailDto ToDetailDto(Property property, string utilityState, (int Year, int Month)? utility = null)
    {
        var next = BillingCalendar.NextBilling(BudapestClock.Now, property.BillingDayOfMonth, property.BillingHour, property.BillingMinute);
        return new(
        property.Id, property.Name, property.RentAmount, property.InvoicePrefix,
        property.BillingDayOfMonth, property.BillingHour, property.BillingMinute, property.IsActive,
        [.. property.PropertyOwners.Select(po => new PropertyOwnerDto(po.OwnerId, po.Owner!.Name, po.Share))],
        [.. property.Tenants.Select(t => new TenantDto(t.Id, t.Name, t.Email, t.Phone, t.Address, t.TaxId, t.PropertyId, property.Name, t.MoveInDate, t.MoveOutDate, t.Notes, t.RentCurrency, t.RentPaymentTiming, t.TenantPaysSzja, 0, t.InvoiceAttachments, t.LeaseEndDate, t.UtilityBillingTiming))],
        new PropertySheetDto(property.PropertyType, property.PostalCode, property.City, property.Street, property.FloorDoor, property.Hrsz,
            property.FloorArea, property.Rooms, property.BuildYear, property.ElectricityMeter, property.GasMeter, property.WaterMeter,
            property.Deposit, property.Notes, property.RentVat, property.UtilityVat,
            property.ElectricityReadingDays, property.GasReadingDays, property.WaterReadingDays),
        next.At, next.Period.Year, next.Period.Month, utilityState, utility?.Year ?? next.Period.Year, utility?.Month ?? next.Period.Month);
    }

    private const string NoteTooLong = "A megjegyzés legfeljebb 500 karakter lehet.";
    private static string? CleanNote(string? note) => string.IsNullOrWhiteSpace(note) ? null : note.Trim();

    private static UtilityCostEntryDto ToDto(UtilityCostEntry entry) => new(entry.Id, entry.Year, entry.Month, entry.Label, entry.Amount, entry.CreatedAt,
        IsLocked(entry), entry.InvoiceId, entry.Invoice?.Number, entry.Note,
        [.. entry.Attachments.OrderBy(d => d.UploadedAt).Select(d => new UtilityAttachmentDto(d.Id, d.Name, d.FileName, d.ContentType, d.SizeBytes))],
        entry.ForwardBilled, entry.Amount == 0, entry.UtilityItemId is not null);
}
