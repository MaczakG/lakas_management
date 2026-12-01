namespace Lakaskezelo.Domain.Entities;

// Ingatlannapló kézi bejegyzése (F-21): fontos esemény az ingatlan életében (pl. szerződésmódosítás, javítás, festés).
// A napló a kézi bejegyzések mellett automatikus eseményeket is mutat (be-/kiköltözés, bérleti díj változás,
// jegyzőkönyv, rögzített költség), ezeket nem tárolja külön (ld. PropertyLogController).
public class PropertyLogEntry : ICompanyOwned
{
    public static readonly string[] Categories = ["Szerződésmódosítás", "Bérleti díj változás", "Javítás, karbantartás", "Átadás-átvétel", "Egyéb"];

    public Guid Id { get; set; }
    public Guid CompanyId { get; set; }
    public Guid PropertyId { get; set; }
    public Property? Property { get; set; }
    public DateOnly Date { get; set; }
    public string Category { get; set; } = "Egyéb";
    public string Title { get; set; } = string.Empty;
    public string? Note { get; set; }
    public DateTime CreatedAt { get; set; }
    public Guid? CreatedByUserId { get; set; }
}
