using System.Net;
using Lakaskezelo.Api.Billing;
using Lakaskezelo.Api.Notifications;
using Lakaskezelo.Api.Settings;
using Lakaskezelo.Data;
using Lakaskezelo.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Lakaskezelo.Api.Controllers;

// Kintlévőség részletezése (Vezérlőpult, F-46): a tartozó bérlők egyenlege és rendezetlen bizonylataik; és a fizetési
// felszólítás (F-44): e-mail a bérlőnek a lejárt bizonylatairól.
[Authorize]
[ApiController]
[Route("api/outstanding")]
public class OutstandingController(LakaskezeloDbContext db, IEmailSender emailSender, AppSettingsService settingsService,
    ILogger<OutstandingController> logger) : ControllerBase
{
    public record OpenInvoiceDto(Guid Id, string Number, int Year, int Month, DateOnly DueDate, decimal Open, bool Overdue);
    public record OutstandingTenantDto(Guid TenantId, string TenantName, string? Email, Guid? PropertyId, string? PropertyName,
        decimal Balance, decimal OverdueAmount, List<OpenInvoiceDto> Invoices, DateTime? ReminderSentAt);

    [HttpGet]
    public async Task<ActionResult<List<OutstandingTenantDto>>> List([FromQuery] Guid? propertyId, CancellationToken ct)
    {
        var today = DateOnly.FromDateTime(BudapestClock.Now);
        var balances = await TenantBalances.ByTenantAsync(db, null, ct);
        var tenants = await db.Tenants.Where(t => propertyId == null || t.PropertyId == propertyId)
            .Select(t => new { t.Id, t.Name, t.Email, t.PropertyId, PropertyName = t.Property != null ? t.Property.Name : null, t.PaymentReminderSentAt })
            .ToListAsync(ct);
        var ids = tenants.Where(t => balances.GetValueOrDefault(t.Id) > 0).Select(t => t.Id).ToList();
        var open = await OpenInvoicesAsync(ids, today, ct);
        return Ok(tenants.Where(t => ids.Contains(t.Id))
            .Select(t =>
            {
                var list = open.Where(i => i.TenantId == t.Id).Select(i => i.Dto).ToList();
                var balance = balances[t.Id];
                return new OutstandingTenantDto(t.Id, t.Name, t.Email, t.PropertyId, t.PropertyName, balance,
                    Math.Min(balance, list.Where(i => i.Overdue).Sum(i => i.Open)), list, t.PaymentReminderSentAt);
            })
            .OrderByDescending(t => t.OverdueAmount).ThenByDescending(t => t.Balance)
            .ToList());
    }

    // Fizetési felszólítás: a bérlő lejárt, rendezetlen bizonylatai (szám, időszak, határidő, hátralék), az összesen
    // (legfeljebb a bérlő egyenlege) és a bankszámlaszám.
    [HttpPost("{tenantId:guid}/reminder")]
    public async Task<ActionResult<OutstandingTenantDto>> SendReminder(Guid tenantId, CancellationToken ct)
    {
        var tenant = await db.Tenants.Include(t => t.Property).FirstOrDefaultAsync(t => t.Id == tenantId, ct);
        if (tenant is null) return NotFound();
        if (string.IsNullOrWhiteSpace(tenant.Email)) return BadRequest(new { message = "A bérlőnek nincs megadva e-mail-címe." });
        var today = DateOnly.FromDateTime(BudapestClock.Now);
        var balance = (await TenantBalances.ByTenantAsync(db, tenantId, ct)).GetValueOrDefault(tenantId);
        var overdue = (await OpenInvoicesAsync([tenantId], today, ct)).Select(i => i.Dto).Where(i => i.Overdue).ToList();
        if (balance <= 0 || overdue.Count == 0) return BadRequest(new { message = "A bérlőnek nincs lejárt tartozása." });
        if (!await emailSender.IsConfiguredAsync(ct)) return BadRequest(new { message = "Az e-mail küldés nincs beállítva." });

        var settings = await settingsService.GetAsync(ct);
        var total = Math.Min(balance, overdue.Sum(i => i.Open));
        var subject = $"Fizetési emlékeztető – {tenant.Property?.Name ?? tenant.Name}";
        var (html, plain) = ReminderBody(tenant.Name, tenant.Property?.Name, overdue, total, settings.IssuerBankAccount, settings.IssuerName);
        var htmlBody = EmailTemplate.Render(preheader: subject, heading: "Fizetési emlékeztető", bodyHtml: html);
        if (!await emailSender.SendAsync(tenant.Email.Trim(), EmailTemplate.UniqueSubject(subject), htmlBody, plain, null, ct))
        {
            logger.LogWarning("Payment reminder e-mail failed for tenant {TenantId}: {Error}", tenant.Id, emailSender.LastError);
            return StatusCode(StatusCodes.Status502BadGateway, new { message = "Az e-mailt nem sikerült elküldeni. Próbáld újra később." });
        }
        tenant.PaymentReminderSentAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return Ok(new OutstandingTenantDto(tenant.Id, tenant.Name, tenant.Email, tenant.PropertyId, tenant.Property?.Name, balance, total,
            overdue, tenant.PaymentReminderSentAt));
    }

    private async Task<List<(Guid TenantId, OpenInvoiceDto Dto)>> OpenInvoicesAsync(List<Guid> tenantIds, DateOnly today, CancellationToken ct) =>
        (await db.Invoices
            .Where(i => i.TenantId != null && tenantIds.Contains(i.TenantId.Value) && i.Status != InvoiceStatus.Failed && i.CancelledAt == null
                && i.CancelsInvoiceId == null && i.PaidAt == null && i.AmountTotal > i.PaidAmount)
            .OrderBy(i => i.DueDate).ThenBy(i => i.PeriodYear).ThenBy(i => i.PeriodMonth)
            .Select(i => new { TenantId = i.TenantId!.Value, i.Id, i.Number, i.PeriodYear, i.PeriodMonth, i.DueDate, Open = i.AmountTotal - i.PaidAmount })
            .ToListAsync(ct))
        .Select(i => (i.TenantId, new OpenInvoiceDto(i.Id, i.Number, i.PeriodYear, i.PeriodMonth, i.DueDate, i.Open, i.DueDate < today)))
        .ToList();

    private static readonly string[] HuMonths = ["január", "február", "március", "április", "május", "június", "július", "augusztus", "szeptember", "október", "november", "december"];

    public static (string Html, string Plain) ReminderBody(string tenantName, string? propertyName, IReadOnlyList<OpenInvoiceDto> overdue,
        decimal total, string? bankAccount, string? issuer)
    {
        var greeting = $"Kedves {tenantName.Trim()}!";
        var intro = "Szeretnénk emlékeztetni, hogy az alábbi bizonylat(ok) fizetési határideje lejárt, és nyilvántartásunk szerint még nincs (teljesen) kiegyenlítve"
            + (string.IsNullOrWhiteSpace(propertyName) ? "." : $" ({propertyName.Trim()}).");
        var pay = $"Kérjük, a hátralékot ({MoneyFormat.Huf(total)}) mielőbb szíveskedj átutalni"
            + (string.IsNullOrWhiteSpace(bankAccount) ? "." : $" a {bankAccount.Trim()} számú bankszámlára, a közleményben a bizonylat számával.");
        var closing = "Ha közben már rendezted, tekintsd ezt a levelet tárgytalannak. Kérdés esetén válaszolj erre a levélre."
            + (string.IsNullOrWhiteSpace(issuer) ? "" : $"\n\nÜdvözlettel:\n{issuer.Trim()}");

        static string Enc(string s) => WebUtility.HtmlEncode(s).Replace("\n", "<br>");
        static string P(string s) => $"""<p style="margin:0 0 12px;">{Enc(s)}</p>""";
        const string cell = "padding:8px 10px;border-bottom:1px solid #E4E4E7;text-align:left;";
        const string head = "padding:8px 10px;border-bottom:1px solid #D4D4D8;text-align:left;font-size:12px;color:#6B7280;";
        var rows = string.Concat(overdue.Select(i =>
            $"""<tr><td style="{cell}font-weight:600;">{Enc(i.Number)}</td><td style="{cell}">{i.Year}. {HuMonths[i.Month - 1]}</td><td style="{cell}">{i.DueDate:yyyy.MM.dd.}</td><td style="{cell}text-align:right;">{Enc(MoneyFormat.Huf(i.Open))}</td></tr>"""));
        var table = $"""<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0 0 16px;font-size:14px;"><tr><td style="{head}">Bizonylat</td><td style="{head}">Időszak</td><td style="{head}">Határidő</td><td style="{head}text-align:right;">Hátralék</td></tr>{rows}<tr><td colspan="3" style="{cell}font-weight:700;">Összesen</td><td style="{cell}text-align:right;font-weight:700;">{Enc(MoneyFormat.Huf(total))}</td></tr></table>""";
        var html = P(greeting) + P(intro) + table + P(pay) + P(closing);
        var lines = overdue.Select(i => $"{i.Number} ({i.Year}. {HuMonths[i.Month - 1]}), határidő {i.DueDate:yyyy.MM.dd.}: {MoneyFormat.Huf(i.Open)}");
        var plain = $"{greeting}\n\n{intro}\n\n{string.Join("\n", lines)}\nÖsszesen: {MoneyFormat.Huf(total)}\n\n{pay}\n\n{closing}";
        return (html, plain);
    }
}
