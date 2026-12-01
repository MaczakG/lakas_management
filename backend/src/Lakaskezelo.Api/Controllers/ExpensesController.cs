using Lakaskezelo.Api.Auth;
using Lakaskezelo.Data;
using Lakaskezelo.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Lakaskezelo.Api.Controllers;

// Egyéb levonható költségek (az adókimutatás tételes elszámolásához): biztosítási díj, szerződéssel kapcsolatos díj,
// amortizáció, javítás (csak számlával igazolva számít), egyéb. Ld. Domain.Entities.Expense és Billing.TaxReport.
[Authorize]
[ApiController]
[Route("api/expenses")]
public class ExpensesController(LakaskezeloDbContext db) : ControllerBase
{
    public record ExpenseDto(Guid Id, Guid PropertyId, string PropertyName, DateOnly Date, string Category, decimal Amount, string? Note,
        bool InvoiceBacked, bool Deductible);
    public record CreateExpenseRequest(Guid PropertyId, DateOnly Date, string Category, decimal Amount, string? Note, bool InvoiceBacked);

    // year: az év költségei; ownerId: csak a tulajdonos ingatlanaié; propertyId: egy ingatlané.
    [HttpGet]
    public async Task<ActionResult<List<ExpenseDto>>> List([FromQuery] int? year, [FromQuery] Guid? ownerId, [FromQuery] Guid? propertyId, CancellationToken ct)
    {
        var y = year is >= 2000 and <= 2100 ? year.Value : Billing.BudapestClock.Now.Year;
        var owned = ownerId is { } oid ? await db.PropertyOwners.Where(po => po.OwnerId == oid).Select(po => po.PropertyId).ToListAsync(ct) : null;
        var list = await db.Expenses
            .Where(e => e.Date.Year == y && (propertyId == null || e.PropertyId == propertyId) && (owned == null || owned.Contains(e.PropertyId)))
            .OrderByDescending(e => e.Date).ThenByDescending(e => e.CreatedAt)
            .Select(e => new { e.Id, e.PropertyId, PropertyName = e.Property!.Name, e.Date, e.Category, e.Amount, e.Note, e.InvoiceBacked })
            .ToListAsync(ct);
        return Ok(list.Select(e => new ExpenseDto(e.Id, e.PropertyId, e.PropertyName, e.Date, e.Category, e.Amount, e.Note, e.InvoiceBacked,
            e.Category != Expense.Repair || e.InvoiceBacked)));
    }

    [HttpPost]
    public async Task<ActionResult<ExpenseDto>> Create(CreateExpenseRequest request, CancellationToken ct)
    {
        var property = await db.Properties.Where(p => p.Id == request.PropertyId).Select(p => new { p.Name }).SingleOrDefaultAsync(ct);
        if (property is null) return BadRequest(new { message = "Válassz ingatlant." });
        if (!Expense.Categories.Contains(request.Category)) return BadRequest(new { message = "Érvénytelen kategória." });
        if (request.Amount <= 0) return BadRequest(new { message = "Adj meg nullánál nagyobb összeget." });
        var note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        if (note is { Length: > 500 }) return BadRequest(new { message = "A megjegyzés legfeljebb 500 karakter lehet." });
        var expense = new Expense
        {
            Id = Guid.NewGuid(),
            PropertyId = request.PropertyId,
            Date = request.Date,
            Category = request.Category,
            Amount = request.Amount,
            Note = note,
            InvoiceBacked = request.InvoiceBacked,
            CreatedAt = DateTime.UtcNow,
            CreatedByUserId = User.GetUserId(),
        };
        db.Expenses.Add(expense);
        await db.SaveChangesAsync(ct);
        return Ok(new ExpenseDto(expense.Id, expense.PropertyId, property.Name, expense.Date, expense.Category, expense.Amount, expense.Note,
            expense.InvoiceBacked, expense.Deductible));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var expense = await db.Expenses.FirstOrDefaultAsync(e => e.Id == id, ct);
        if (expense is null) return NotFound();
        db.Expenses.Remove(expense);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }
}
