using System.Globalization;
using System.Text.Json;
using Lakaskezelo.Api.Auth;
using Lakaskezelo.Api.Billing;
using Lakaskezelo.Data;
using Lakaskezelo.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Lakaskezelo.Api.Controllers;

// Ingatlannapló (F-21): az ingatlan fontos dátumai időrendben, a legfrissebb elöl. Automatikus események (be- és
// kiköltözés, lejárt szerződés, bérleti díj változás a naplóból, átadás-átvételi jegyzőkönyv, rögzített költség,
// fizetési felszólítás) és kézi bejegyzések (PropertyLogEntry; csak ezek törölhetők).
[Authorize]
[ApiController]
[Route("api/properties/{id:guid}/log")]
public class PropertyLogController(LakaskezeloDbContext db) : ControllerBase
{
    public record LogEventDto(Guid? Id, DateOnly Date, string Category, string Title, string? Note, bool Manual, string? Link);
    public record LogResponse(List<LogEventDto> Events, string[] Categories);
    public record CreateLogEntryRequest(DateOnly Date, string Category, string Title, string? Note);

    [HttpGet]
    public async Task<ActionResult<LogResponse>> Get(Guid id, CancellationToken ct)
    {
        if (!await db.Properties.AnyAsync(p => p.Id == id, ct)) return NotFound();
        var today = DateOnly.FromDateTime(BudapestClock.Now);
        var events = new List<LogEventDto>();

        foreach (var e in await db.PropertyLogEntries.Where(e => e.PropertyId == id).ToListAsync(ct))
            events.Add(new LogEventDto(e.Id, e.Date, e.Category, e.Title, e.Note, true, null));

        var tenants = await db.Tenants.Where(t => t.PropertyId == id)
            .Select(t => new { t.Id, t.Name, t.MoveInDate, t.MoveOutDate, t.LeaseEndDate, t.PaymentReminderSentAt }).ToListAsync(ct);
        foreach (var t in tenants)
        {
            var link = $"tenant-detail.html?id={t.Id}";
            if (t.MoveInDate is { } inDate && inDate <= today) events.Add(new LogEventDto(null, inDate, "Bérlő", $"Beköltözés: {t.Name}", null, false, link));
            if (t.MoveOutDate is { } outDate && outDate <= today) events.Add(new LogEventDto(null, outDate, "Bérlő", $"Kiköltözés: {t.Name}", null, false, link));
            if (t.LeaseEndDate is { } end && end < today && (t.MoveOutDate is null || t.MoveOutDate > end))
                events.Add(new LogEventDto(null, end, "Szerződés", $"Lejárt a szerződés: {t.Name}", null, false, link));
            if (t.PaymentReminderSentAt is { } sent)
                events.Add(new LogEventDto(null, Local(sent), "Fizetés", $"Fizetési felszólítás: {t.Name}", null, false, link + "#balance"));
        }

        // Bérleti díj változás: a felhasználói napló (AuditEntries) „RentAmount” változásai.
        var audits = await db.AuditEntries
            .Where(a => a.EntityType == nameof(Property) && a.EntityId == id && a.Action == AuditActions.Updated && a.Changes != null && a.Changes.Contains("RentAmount"))
            .Select(a => new { a.At, a.Changes, a.UserName }).ToListAsync(ct);
        foreach (var a in audits)
            if (RentChange(a.Changes!) is { } change)
                events.Add(new LogEventDto(null, Local(a.At), "Bérleti díj változás", $"Bérleti díj: {change}", a.UserName is null ? null : $"Módosította: {a.UserName}", false, null));

        var expenses = await db.Expenses.Where(e => e.PropertyId == id).Select(e => new { e.Date, e.Category, e.Amount, e.Note }).ToListAsync(ct);
        foreach (var e in expenses)
            events.Add(new LogEventDto(null, e.Date, e.Category == Expense.Repair ? "Javítás, karbantartás" : "Költség", $"{e.Category}: {MoneyFormat.Huf(e.Amount)}", e.Note, false, "tax-report.html"));

        var protocols = await db.Documents.Where(d => d.PropertyId == id && d.DocumentType != null && d.DocumentType.Name == "Jegyzőkönyv")
            .Select(d => new { d.Id, d.Name, d.UploadedAt }).ToListAsync(ct);
        foreach (var d in protocols)
            events.Add(new LogEventDto(null, Local(d.UploadedAt), "Átadás-átvétel", d.Name, null, false, $"document-detail.html?id={d.Id}"));

        return Ok(new LogResponse([.. events.OrderByDescending(e => e.Date).ThenByDescending(e => e.Manual)], PropertyLogEntry.Categories));
    }

    [HttpPost]
    public async Task<ActionResult<LogEventDto>> Create(Guid id, CreateLogEntryRequest request, CancellationToken ct)
    {
        var property = await db.Properties.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (property is null) return NotFound();
        var title = request.Title?.Trim() ?? "";
        if (title.Length is 0 or > 200) return BadRequest(new { message = "Add meg az esemény megnevezését (legfeljebb 200 karakter)." });
        if (!PropertyLogEntry.Categories.Contains(request.Category)) return BadRequest(new { message = "Ismeretlen kategória." });
        var note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        if (note is { Length: > 1000 }) return BadRequest(new { message = "A megjegyzés legfeljebb 1000 karakter lehet." });
        var entry = new PropertyLogEntry
        {
            Id = Guid.NewGuid(), PropertyId = id, Date = request.Date, Category = request.Category, Title = title, Note = note,
            CreatedAt = DateTime.UtcNow, CreatedByUserId = User.GetUserId(),
        };
        db.PropertyLogEntries.Add(entry);
        await db.SaveChangesAsync(ct);
        return Ok(new LogEventDto(entry.Id, entry.Date, entry.Category, entry.Title, entry.Note, true, null));
    }

    [HttpDelete("{entryId:guid}")]
    public async Task<IActionResult> Delete(Guid id, Guid entryId, CancellationToken ct)
    {
        var entry = await db.PropertyLogEntries.FirstOrDefaultAsync(e => e.Id == entryId && e.PropertyId == id, ct);
        if (entry is null) return NotFound();
        db.PropertyLogEntries.Remove(entry);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static DateOnly Local(DateTime utc) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), BudapestClock.Zone));

    // [{"f":"RentAmount","o":"330000","n":"350000"}] → „330 000 Ft → 350 000 Ft”.
    public static string? RentChange(string changesJson)
    {
        try
        {
            using var doc = JsonDocument.Parse(changesJson);
            foreach (var c in doc.RootElement.EnumerateArray())
            {
                if (!c.TryGetProperty("f", out var f) || f.GetString() != "RentAmount") continue;
                static string Fmt(JsonElement e, string key) => e.TryGetProperty(key, out var v) && v.ValueKind != JsonValueKind.Null
                    ? (decimal.TryParse(v.ToString(), NumberStyles.Number, CultureInfo.InvariantCulture, out var d) ? MoneyFormat.Huf(d) : v.ToString())
                    : "–";
                return $"{Fmt(c, "o")} → {Fmt(c, "n")}";
            }
        }
        catch (JsonException) { }
        return null;
    }
}
