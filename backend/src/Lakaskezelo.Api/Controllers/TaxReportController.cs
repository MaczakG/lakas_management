using Lakaskezelo.Api.Billing;
using Lakaskezelo.Api.Documents;
using Lakaskezelo.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Lakaskezelo.Api.Controllers;

// Adó és éves kimutatás (tax-report.html): becsült SZJA tulajdonosonként (vagy az összes ingatlanra), egy évre — ld.
// Billing.TaxReport. Letölthető Excelben és PDF-ben is. Csak magánszemély bérbeadóra értelmezett: cégnél üres.
[Authorize]
[ApiController]
[Route("api/tax-report")]
public class TaxReportController(LakaskezeloDbContext db, ICompanyContext companyContext) : ControllerBase
{
    public record OwnerOption(Guid Id, string Name);

    public record TaxReportDto(int Year, List<int> Years, List<OwnerOption> Owners, Guid? OwnerId, bool IsBusiness,
        TaxEstimate.Result? Tax, List<TaxReport.PropertyRow> Properties, decimal UtilityCosts = 0, decimal OtherCosts = 0,
        List<string>? ExpenseCategories = null);

    [HttpGet]
    public async Task<ActionResult<TaxReportDto>> Get([FromQuery] int? year, [FromQuery] Guid? ownerId, CancellationToken ct)
    {
        var (y, error) = await ValidateAsync(year, ownerId, ct);
        if (error is not null) return error;
        var owners = await db.Owners.OrderBy(o => o.Name).Select(o => new OwnerOption(o.Id, o.Name)).ToListAsync(ct);
        var years = await db.Invoices.Where(i => i.CancelledAt == null && i.CancelsInvoiceId == null).Select(i => i.PeriodYear).Distinct().ToListAsync(ct);
        years.Add(BudapestClock.Now.Year);
        years.Add(y);
        var isBusiness = await IsBusinessAsync(ct);
        var report = isBusiness ? null : await TaxReport.BuildAsync(db, y, ownerId, ct);
        return Ok(new TaxReportDto(y, [.. years.Distinct().OrderByDescending(v => v)], owners, ownerId, isBusiness,
            report?.Tax, report?.Properties ?? [], report?.UtilityCosts ?? 0, report?.OtherCosts ?? 0, [.. Domain.Entities.Expense.Categories]));
    }

    [HttpGet("xlsx")]
    public async Task<IActionResult> Xlsx([FromQuery] int? year, [FromQuery] Guid? ownerId, CancellationToken ct)
    {
        var (y, error) = await ValidateAsync(year, ownerId, ct);
        if (error is not null) return error;
        if (await IsBusinessAsync(ct)) return BadRequest(new { message = "Az adókimutatás csak magánszemély bérbeadónál érhető el." });
        var report = await TaxReport.BuildAsync(db, y, ownerId, ct);
        return File(TaxReportExport.Xlsx(report), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", TaxReportExport.FileName(report, "xlsx"));
    }

    [HttpGet("pdf")]
    public async Task<IActionResult> Pdf([FromQuery] int? year, [FromQuery] Guid? ownerId, CancellationToken ct)
    {
        var (y, error) = await ValidateAsync(year, ownerId, ct);
        if (error is not null) return error;
        if (await IsBusinessAsync(ct)) return BadRequest(new { message = "Az adókimutatás csak magánszemély bérbeadónál érhető el." });
        var report = await TaxReport.BuildAsync(db, y, ownerId, ct);
        return File(TaxReportExport.Pdf(report), "application/pdf", TaxReportExport.FileName(report, "pdf"));
    }

    private async Task<(int Year, ActionResult? Error)> ValidateAsync(int? year, Guid? ownerId, CancellationToken ct)
    {
        var y = year is >= 2000 and <= 2100 ? year.Value : BudapestClock.Now.Year;
        if (ownerId is { } id && !await db.Owners.AnyAsync(o => o.Id == id, ct))
            return (y, NotFound(new { message = "A tulajdonos nem található." }));
        return (y, null);
    }

    private Task<bool> IsBusinessAsync(CancellationToken ct) =>
        db.Companies.Where(c => c.Id == companyContext.CompanyId).Select(c => c.IsBusiness).SingleOrDefaultAsync(ct);
}
