using Lakaskezelo.Domain.Enums;

namespace Lakaskezelo.Api.Contracts;

public record PropertyListItemDto(
    Guid Id, string Name, decimal RentAmount, RentCurrency RentCurrency, bool IsActive,
    string OwnerNames, string TenantNames,
    bool UtilityComplete, int BillingDayOfMonth, int BillingHour, int BillingMinute,
    DateTime NextBillingAt, // budapesti helyi idő, munkanapra tolva (ld. Billing.BillingCalendar)
    // A következő kiküldés időszaka — a UtilityComplete erre az időszakra vonatkozik (ennek a rezsije kerül a számlára).
    int NextPeriodYear, int NextPeriodMonth,
    // Részletesebben: Ok / Pending (kitöltendő tétel van) / Missing (ld. Billing.UtilityPeriods).
    string UtilityState = "Ok",
    // A következő bizonylat rezsi-hónapja: alapból a bizonylat időszaka, egy hónap csúszással fizető bérlőnél az előző
    // hónap. A UtilityState erre a hónapra vonatkozik.
    int UtilityPeriodYear = 0, int UtilityPeriodMonth = 0,
    // Az ingatlanlistához (F-55): cím, típus, alapterület, a bérlők egyenlege (pozitív: tartozás) és a jelenlegi
    // bérlő azonosítója.
    string? City = null, string? PostalCode = null, string? Street = null, string? PropertyType = null, decimal? FloorArea = null,
    decimal Balance = 0, Guid? TenantId = null);

public record PropertyDetailDto(
    Guid Id, string Name, decimal RentAmount, string? InvoicePrefix,
    int BillingDayOfMonth, int BillingHour, int BillingMinute, bool IsActive,
    List<PropertyOwnerDto> Owners, List<TenantDto> Tenants,
    PropertySheetDto Sheet, DateTime NextBillingAt, int NextPeriodYear, int NextPeriodMonth, string UtilityState = "Ok",
    int UtilityPeriodYear = 0, int UtilityPeriodMonth = 0);

// Az ingatlan adatlapja (property-detail.html) — mind opcionális.
public record PropertySheetDto(
    string? PropertyType, string? PostalCode, string? City, string? Street, string? FloorDoor, string? Hrsz,
    decimal? FloorArea, decimal? Rooms, int? BuildYear,
    string? ElectricityMeter, string? GasMeter, string? WaterMeter,
    decimal? Deposit, string? Notes,
    // Áfa a számlázóval kiállított számlán (cégnél); null: a cég alapértelmezése.
    string? RentVat = null, string? UtilityVat = null,
    // F-62: mérőóra-leolvasási emlékeztető gyakorisága napokban (30/60/90; null = nincs).
    int? ElectricityReadingDays = null, int? GasReadingDays = null, int? WaterReadingDays = null);

public record PropertyOwnerDto(Guid OwnerId, string OwnerName, string? Share);

public record PropertyOwnerInput(Guid OwnerId, string? Share);

public record UpsertPropertyRequest(
    string Name, decimal RentAmount, string? InvoicePrefix,
    int BillingDayOfMonth, int BillingHour, int BillingMinute, bool IsActive,
    List<PropertyOwnerInput> Owners,
    PropertySheetDto? Sheet = null); // null: az adatlap változatlan marad (pl. az "Új ingatlan" dialógus)

public record UtilityCostEntryDto(Guid Id, int Year, int Month, string Label, decimal Amount, DateTime CreatedAt, bool IsLocked,
    Guid? InvoiceId = null, string? InvoiceNumber = null, string? Note = null, List<UtilityAttachmentDto>? Attachments = null,
    // ForwardBilled: „tovább számlázandó” (a bérleti díj tartalmazza, nem kerül a bérlő bizonylatára).
    // IsPending: kitöltendő (még nincs összege). FromItem: rezsitételből készült (nem egyedi).
    bool ForwardBilled = false, bool IsPending = false, bool FromItem = false);

// A rezsitételhez csatolt dokumentum (pl. a szolgáltatói számla).
public record UtilityAttachmentDto(Guid Id, string Name, string FileName, string ContentType, long SizeBytes);
public record UpsertUtilityCostEntryRequest(int Year, int Month, string Label, decimal Amount, string? Note = null, bool ForwardBilled = false);
// ForwardBilled null: változatlan marad (régebbi kliensekhez).
public record UpdateUtilityCostEntryRequest(string Label, decimal Amount, string? Note = null, bool? ForwardBilled = null);

// Rezsitétel: az ingatlan havonta ismétlődő rezsije (ld. UtilityItem).
public record UtilityItemDto(Guid Id, string Label, bool IsFixed, decimal? Amount, bool ForwardBilled);
// EffectiveYear/EffectiveMonth (F-61): fix tétel módosításakor a hatály kezdete. Ha korábbi a következő ki nem
// számlázott hónapnál, a már kiszámlázott hónapok különbözete egyenleg-korrekcióként kerül a bérlő egyenlegébe.
public record UpsertUtilityItemRequest(string Label, bool IsFixed, decimal? Amount, bool ForwardBilled, int? EffectiveYear = null, int? EffectiveMonth = null);

public record RetroMonthDto(int Year, int Month, decimal Billed, string? InvoiceNumber, string? TenantName);
public record RetroPreviewDto(List<RetroMonthDto> Months, decimal Difference);

// A rezsi ablak megnyitásakor küldi a felület — csak akkor készít elő, ha az biztonságos (ld.
// UtilityPeriods.ShouldAutoPrepare), különben nem csinál semmit (hibát sem ad).
public record PrepareUtilityPeriodRequest(int Year, int Month);
public record PrepareUtilityPeriodResponse(int Created);

// Beköltözési tudnivalók (az ingatlan adatlapjának „Beköltözés” füle): sorok megnevezéssel és megjegyzéssel; az InEmail
// sorok mennek ki e-mailben, az InChecklist sorok kerülnek az átadás-átvételi jegyzőkönyvre.
public record MoveInInfoDto(List<MoveInItemDto> Items, bool Sendable, bool EmailConfigured, List<MoveInRecipientDto> Recipients,
    // F-23: a jegyzőkönyvhöz: az ingatlan összes bérlője (kiköltözéshez a volt bérlő is) és a legutóbbi leltár.
    List<MoveInRecipientDto>? ProtocolTenants = null, List<HandoverInventoryRow>? Inventory = null);
public record MoveInItemDto(string Label, string? Note, bool InChecklist, bool InEmail = true);

// Akinek kiküldhető: az ingatlan jelenlegi vagy még be nem költözött bérlője.
public record MoveInRecipientDto(Guid TenantId, string Name, string? Email, DateOnly? MoveInDate, DateTime? SentAt);

public record UpdateMoveInInfoRequest(List<MoveInItemDto>? Items, bool Sendable);

// Kiküldés e-mailben, illetve az átadás-átvételi jegyzőkönyv elkészítése a megadott bérlőnek.
public record SendMoveInInfoRequest(Guid TenantId);

// Átadás-átvételi jegyzőkönyv (F-23): beköltözés vagy kiköltözés, dátum, mérőóra-állások, leltár (bútorok, eszközök),
// kulcsok, észrevételek; a bepipált beköltözési tudnivalók ellenőrzőlistaként.
public record HandoverProtocolRequest(Guid TenantId, string? Kind = null, DateOnly? Date = null, List<HandoverMeterReading>? Meters = null,
    List<HandoverInventoryRow>? Inventory = null, string? Keys = null, string? Notes = null);
public record HandoverMeterReading(string Name, string? Serial, string? Reading, string? Unit);
public record HandoverInventoryRow(string Name, string? Quantity, string? Condition);

// Az elkészült jegyzőkönyv a dokumentumok közé kerül; a felület az adatlapjára visz.
public record HandoverProtocolResponse(Guid DocumentId);
