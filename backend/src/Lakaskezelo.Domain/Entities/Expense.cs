namespace Lakaskezelo.Domain.Entities;

// Egyéb (nem rezsi) költség az ingatlanhoz, az adókimutatás tételes elszámolásához: biztosítási díj, szerződéssel
// kapcsolatos díj, amortizáció, javítás, egyéb. A javítás csak számlával igazolva (InvoiceBacked) számít költségnek.
public class Expense : ICompanyOwned
{
    public const string Repair = "Javítás";
    public static readonly string[] Categories = ["Biztosítási díj", "Szerződéssel kapcsolatos díj", "Amortizáció", Repair, "Egyéb"];

    public Guid Id { get; set; }
    public Guid CompanyId { get; set; }
    public Guid PropertyId { get; set; }
    public Property? Property { get; set; }
    public DateOnly Date { get; set; }
    public string Category { get; set; } = "Egyéb";
    public decimal Amount { get; set; }
    public string? Note { get; set; }
    public bool InvoiceBacked { get; set; }
    public DateTime CreatedAt { get; set; }
    public Guid? CreatedByUserId { get; set; }

    // Beleszámít-e a tételes költségelszámolásba.
    public bool Deductible => Category != Repair || InvoiceBacked;
}
