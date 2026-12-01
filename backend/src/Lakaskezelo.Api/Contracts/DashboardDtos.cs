namespace Lakaskezelo.Api.Contracts;

// Vezérlőpult (GET /api/dashboard) — ld. DashboardController.
public record StatusSummary(int Count, decimal Amount);
public record MonthAmount(int Month, decimal Amount, decimal PreviousAmount, int Count);
public record PropertyAmount(Guid PropertyId, string Name, decimal Amount, int Count);
public record UtilityMonth(int Month, List<decimal> Values);

// Teendő (a mai állapot, nem évhez kötött). Kind: utilityMissing / utilityPending (a következő bizonylat rezsije),
// overdue (lejárt, rendezetlen bizonylat), failed / unsent (sikertelen / még ki nem küldött bizonylat), leaseExpired /
// leaseEnding (lejárt / a Beállításokban megadott napon belül lejáró szerződés). Severity: urgent / warning / info.
// Az ingatlan- és bérlőnév, az összeg, a dátum stb. a fajtától függ; a szöveget a felület állítja össze.
public record DashboardTodo(string Kind, string Severity,
    Guid? PropertyId = null, string? PropertyName = null, Guid? TenantId = null, string? TenantName = null,
    decimal? Amount = null, int? Count = null, DateOnly? Date = null, int? Year = null, int? Month = null,
    string? Reference = null, List<string>? Names = null);

// Közelgő határidő. Kind: billing (bizonylatok kiállítása; Names: az ingatlanok), paymentDue (fizetési határidő;
// Count/Amount: a rendezetlen bizonylatok), leaseEnd (szerződés lejár), moveIn / moveOut (be- / kiköltözés).
public record DashboardDeadline(DateOnly Date, string Kind, List<string> Names,
    Guid? PropertyId = null, Guid? TenantId = null, string? TenantName = null, int Count = 0, decimal Amount = 0);

public record DashboardDto(
    int Year, List<int> Years,
    decimal InvoicedTotal, int InvoiceCount,
    StatusSummary Sent, StatusSummary Generated, StatusSummary Failed,
    List<MonthAmount> Monthly, List<PropertyAmount> ByProperty,
    decimal UtilityTotal, List<string> UtilityCategories, List<UtilityMonth> UtilityMonthly,
    int ActiveProperties, int RentedProperties,
    List<DashboardTodo> Todos, List<DashboardDeadline> Deadlines,
    // Az évben rögzített befizetések (a befizetés napja szerint), a rögzített (összeggel bíró) rezsitételek száma, és a
    // kintlévőség: a tartozó bérlők egyenlegének összege (teljes időszak) és a tartozó bérlők száma.
    decimal PaidInYear, int UtilityEntryCount, decimal OutstandingTotal, int OutstandingTenants,
    // Ingatlanválasztó: az összes ingatlan (aktívak elöl), a kiválasztott (null = mind), és egy ingatlannál a mai bérlő.
    List<DashboardProperty> Properties, Guid? PropertyId = null, string? CurrentTenantName = null,
    // Egyenleg (teljes időszak, nem az évre szűrve): várt = a kiállított bizonylatok (a még ki nem számlázott rezsi nem),
    // kifizetett = befizetések; az egyenleg a kettő különbsége. Ugyanaz a számítás, mint a bérlők egyenlegénél.
    decimal BalanceExpected = 0, decimal BalancePaid = 0, List<PropertyBalance>? BalanceByProperty = null,
    // Adózási kimutatás (ld. Billing.TaxEstimate); cégnél null, mert csak magánszemély bérbeadóra értelmezett.
    Lakaskezelo.Api.Billing.TaxEstimate.Result? Tax = null);

public record PropertyBalance(Guid PropertyId, string Name, decimal Expected, decimal Paid);

public record DashboardProperty(Guid Id, string Name, bool IsActive);
