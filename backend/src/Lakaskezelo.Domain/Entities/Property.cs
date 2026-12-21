namespace Lakaskezelo.Domain.Entities;

// Ingatlan
public class Property : ICompanyOwned
{
    public Guid Id { get; set; }
    public Guid CompanyId { get; set; }
    public string Name { get; set; } = string.Empty; // cím / megnevezés
    public decimal RentAmount { get; set; }

    // A számla sorszámának előtagja — a végleges szám "{Előtag}-{hónap}-{év}" alakban épül fel
    // (ld. InvoiceGenerationService), pl. "A22-8-2026".
    public string? InvoicePrefix { get; set; }

    // Havonta ismétlődő számlázási időpont ehhez az ingatlanhoz (helyi idő, Europe/Budapest)
    public int BillingDayOfMonth { get; set; } = 5;
    public int BillingHour { get; set; } = 8;
    public int BillingMinute { get; set; }

    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; }

    // ---------- Adatlap (property-detail.html) — mind opcionális ----------
    public string? PropertyType { get; set; } // Lakás, Családi ház, Iroda, Üzlethelyiség, Garázs, Egyéb
    public string? PostalCode { get; set; }
    public string? City { get; set; }
    public string? Street { get; set; }       // utca, házszám
    public string? FloorDoor { get; set; }    // pl. "4. em. 22."
    public string? Hrsz { get; set; }         // helyrajzi szám
    public decimal? FloorArea { get; set; }   // m²
    public decimal? Rooms { get; set; }       // fél szoba: 0,5
    public int? BuildYear { get; set; }
    public string? ElectricityMeter { get; set; } // mérőóra-gyári számok
    public string? GasMeter { get; set; }
    public string? WaterMeter { get; set; }
    // F-62: mérőóra-leolvasási emlékeztető a bérlőnek, mérőnként (napokban: 30/60/90; null = nincs), és mikor ment ki
    // utoljára (ld. MeterReadingReminderService).
    public int? ElectricityReadingDays { get; set; }
    public int? GasReadingDays { get; set; }
    public int? WaterReadingDays { get; set; }
    public DateOnly? ElectricityReadingSentOn { get; set; }
    public DateOnly? GasReadingSentOn { get; set; }
    public DateOnly? WaterReadingSentOn { get; set; }
    public decimal? Deposit { get; set; }     // kaució, Ft
    public string? Notes { get; set; }

    // Áfa a számlázóval kiállított számlán (ld. VatCodes); null: a cég alapértelmezése (AppSettings.Default*Vat).
    public string? RentVat { get; set; }
    public string? UtilityVat { get; set; }

    // Beköltözési tudnivalók (az adatlap „Beköltözés” füle, sorai: MoveInItem): egy gombbal kiküldhetők a bérlőnek.
    // Ha a MoveInInfoSendable hamis, a tudnivalók csak belső feljegyzések.
    public bool MoveInInfoSendable { get; set; } = true;
    // Az átadás-átvételi jegyzőkönyv leltára (bútorok, eszközök: megnevezés, darab, állapot) JSON-ban, a legutóbbi
    // jegyzőkönyvből: a következő (pl. kiköltözési) jegyzőkönyv ebből indul (ld. MoveInInfoController.Protocol).
    public string? HandoverInventory { get; set; }

    public List<PropertyOwner> PropertyOwners { get; set; } = [];
    public List<Tenant> Tenants { get; set; } = [];
    public List<UtilityCostEntry> UtilityCostEntries { get; set; } = [];
    public List<Invoice> Invoices { get; set; } = [];
}
