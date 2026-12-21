namespace Lakaskezelo.Domain.Entities;

// Egyenlegkövetés: a bérlő befizetése (vagy egyenleg-korrekció, ha negatív). A bérlő egyenlege = a neki kiállított
// bizonylatok (a sztornók negatívak) összege − a befizetések összege.
public class TenantPayment : ICompanyOwned
{
    public Guid Id { get; set; }
    public Guid CompanyId { get; set; }
    public Guid TenantId { get; set; }
    public Tenant? Tenant { get; set; }
    public DateOnly Date { get; set; }
    public decimal Amount { get; set; }
    public string? Note { get; set; }
    // Ha egy bizonylat fizetettre állításából jött: a bizonylat (törléskor a bizonylat fizetett jelölése is megszűnik).
    public Guid? InvoiceId { get; set; }
    public Invoice? Invoice { get; set; }
    // F-61: egyenleg-korrekció (nem valódi befizetés), pl. a fix rezsitétel visszamenőleges módosításának különbözete:
    // pozitív összeg = jóváírás (a tartozás csökken), negatív = pótlólagos terhelés. Az egyenlegbe számít, a
    // „Befizetve” összesítőkbe és a befizetések listájába nem.
    public bool IsAdjustment { get; set; }
    public DateTime CreatedAt { get; set; }
    public Guid? CreatedByUserId { get; set; }
}
