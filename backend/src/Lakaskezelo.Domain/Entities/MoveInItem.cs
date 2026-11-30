namespace Lakaskezelo.Domain.Entities;

// Beköltözési tudnivaló (az ingatlan adatlap „Beköltözés” fülének egy sora): megnevezés és megjegyzés, pl.
// „Kapukód” – „1234”. Két külön jelölés: az InEmail sorok mennek ki e-mailben a bérlőnek, az InChecklist sorok kerülnek
// az átadás-átvételi jegyzőkönyv ellenőrzőlistájára (egy sor lehet mindkettőben).
public class MoveInItem : ICompanyOwned
{
    public Guid Id { get; set; }
    public Guid CompanyId { get; set; }
    public Guid PropertyId { get; set; }
    public Property? Property { get; set; }
    public string Label { get; set; } = string.Empty;
    public string? Note { get; set; }
    public bool InEmail { get; set; } = true;
    public bool InChecklist { get; set; }
    public int SortOrder { get; set; }
}
