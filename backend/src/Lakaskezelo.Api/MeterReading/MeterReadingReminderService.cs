using System.Net;
using Lakaskezelo.Api.Billing;
using Lakaskezelo.Api.Notifications;
using Lakaskezelo.Data;
using Lakaskezelo.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Lakaskezelo.Api.MeterReading;

// F-62: mérőóra-leolvasási emlékeztető. Naponta egyszer (helyi idő 10:00-kor) ingatlanonként megnézi, melyik
// mérőóránál (villany, gáz, víz) telt le a beállított gyakoriság (30/60/90 nap) az utolsó emlékeztető óta, és ezekről
// egy levelet küld az ingatlan jelenlegi bérlőjének: olvassa le az órát, és válaszoljon a levélre az állással (a
// válasz a cég kiállítói címére megy, ld. EmailSenderRouter). Az első levél a gyakoriság beállítása utáni első
// ellenőrzéskor megy ki. E-mail-cím nélküli bérlőnél nem megy levél (és a számlálás sem indul újra).
public class MeterReadingReminderService(IServiceScopeFactory scopeFactory, IConfiguration configuration, ILogger<MeterReadingReminderService> logger) : BackgroundService
{
    private int CheckHour => configuration.GetValue("MeterReading:CheckHour", 10);
    private static readonly TimeSpan PollInterval = TimeSpan.FromMinutes(30);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(PollInterval);
        do
        {
            try
            {
                if (BudapestClock.Now.Hour == CheckHour) await RunOnceAsync(stoppingToken);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "MeterReadingReminderService tick failed");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    public async Task RunOnceAsync(CancellationToken ct)
    {
        List<Guid> companyIds;
        using (var listScope = scopeFactory.CreateScope())
        {
            companyIds = await listScope.ServiceProvider.GetRequiredService<LakaskezeloDbContext>().Companies.Select(c => c.Id).ToListAsync(ct);
        }
        foreach (var companyId in companyIds)
        {
            try
            {
                await RunForCompanyAsync(companyId, ct);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Meter reading reminder failed for company {CompanyId}", companyId);
            }
        }
    }

    private async Task RunForCompanyAsync(Guid companyId, CancellationToken ct)
    {
        using var scope = scopeFactory.CreateScope();
        scope.ServiceProvider.GetRequiredService<ICompanyContext>().Set(companyId);
        var db = scope.ServiceProvider.GetRequiredService<LakaskezeloDbContext>();
        db.AuditEnabled = false; // automatikus kiküldés, nem a felhasználó művelete
        if (await scope.ServiceProvider.GetRequiredService<Subscriptions.SubscriptionAccess>().IsLockedAsync(companyId, ct)) return;
        var emailSender = scope.ServiceProvider.GetRequiredService<IEmailSender>();

        var today = DateOnly.FromDateTime(BudapestClock.Now);
        var properties = await db.Properties.Include(p => p.Tenants)
            .Where(p => p.IsActive && (p.ElectricityReadingDays != null || p.GasReadingDays != null || p.WaterReadingDays != null))
            .ToListAsync(ct);
        if (properties.Count == 0 || !await emailSender.IsConfiguredAsync(ct)) return;

        foreach (var property in properties)
        {
            var due = Meters.Where(m => m.IsDue(property, today)).ToList();
            if (due.Count == 0) continue;
            var tenants = property.Tenants
                .Where(t => !string.IsNullOrWhiteSpace(t.Email) && (t.MoveInDate is null || t.MoveInDate <= today) && (t.MoveOutDate is null || t.MoveOutDate >= today))
                .ToList();
            if (tenants.Count == 0) continue;

            var sentAny = false;
            foreach (var tenant in tenants)
            {
                var (subject, html, text) = Content(tenant.Name, property.Name, [.. due.Select(m => (m.Name, m.Serial(property)))]);
                if (await emailSender.SendAsync(tenant.Email!.Trim(), subject, html, text, null, ct)) sentAny = true;
                else logger.LogWarning("Meter reading reminder failed for property {PropertyId}: {Error}", property.Id, emailSender.LastError);
            }
            if (!sentAny) continue;
            foreach (var m in due) m.MarkSent(property, today);
            await db.SaveChangesAsync(ct);
        }
    }

    // Az esedékes mérőórák neve (tesztekhez is).
    public static List<string> DueMeterNames(Property p, DateOnly today) => [.. Meters.Where(m => m.IsDue(p, today)).Select(m => m.Name)];

    private sealed record Meter(string Name, Func<Property, int?> Days, Func<Property, DateOnly?> SentOn, Func<Property, string?> Serial, Action<Property, DateOnly> MarkSent)
    {
        public bool IsDue(Property p, DateOnly today) => Days(p) is int d && (SentOn(p) is not { } last || last.AddDays(d) <= today);
    }

    private static readonly Meter[] Meters =
    [
        new("Villanyóra", p => p.ElectricityReadingDays, p => p.ElectricityReadingSentOn, p => p.ElectricityMeter, (p, d) => p.ElectricityReadingSentOn = d),
        new("Gázóra", p => p.GasReadingDays, p => p.GasReadingSentOn, p => p.GasMeter, (p, d) => p.GasReadingSentOn = d),
        new("Vízóra", p => p.WaterReadingDays, p => p.WaterReadingSentOn, p => p.WaterMeter, (p, d) => p.WaterReadingSentOn = d),
    ];

    public static (string Subject, string Html, string Text) Content(string tenantName, string propertyName, IReadOnlyList<(string Name, string? Serial)> meters)
    {
        var subject = $"Mérőóra-leolvasás – {propertyName.Trim()}";
        var greeting = $"Kedves {tenantName.Trim()}!";
        var intro = $"Kérjük, olvasd le az alábbi mérőóra állását, és válaszolj erre a levélre a leolvasott értékkel (fotót is csatolhatsz).\nIngatlan: {propertyName.Trim()}";
        const string closing = "Köszönjük!";
        static string Enc(string s) => WebUtility.HtmlEncode(s).Replace("\n", "<br>");
        static string P(string s) => $"""<p style="margin:0 0 12px;">{Enc(s)}</p>""";
        const string cell = "padding:8px 10px;border-bottom:1px solid #E4E4E7;vertical-align:top;text-align:left;";
        var rows = string.Concat(meters.Select(m =>
            $"""<tr><td style="{cell}font-weight:600;width:38%;">{Enc(m.Name)}</td><td style="{cell}">{Enc(string.IsNullOrWhiteSpace(m.Serial) ? "" : $"gyári szám: {m.Serial.Trim()}")}</td></tr>"""));
        var table = $"""<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0 0 16px;font-size:14px;">{rows}</table>""";
        var html = EmailTemplate.Render(preheader: subject, heading: "Mérőóra-leolvasás", bodyHtml: P(greeting) + P(intro) + table + P(closing));
        var lines = meters.Select(m => string.IsNullOrWhiteSpace(m.Serial) ? m.Name : $"{m.Name} (gyári szám: {m.Serial.Trim()})");
        return (subject, html, $"{greeting}\n\n{intro}\n\n{string.Join("\n", lines)}\n\n{closing}");
    }
}
