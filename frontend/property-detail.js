// Ingatlan adatlap (property-detail.html?id=...). A panelek értékei helyben szerkeszthetők: a módosított
// tábla jobb felső sarkában megjelenő Mentés gombra (vagy Enterre) a teljes ingatlan PUT-tal mentődik — a szerver
// a frissített adatlapot adja vissza, abból frissül a fejléc és a számolt értékek (pl. a munkanapra tolt
// következő kiállítás). A mezőket mentés után nem rajzoljuk újra, hogy a fókusz ne ugorjon el.
requireAuth();

const propertyId = new URLSearchParams(location.search).get('id');
if (!propertyId) location.replace('properties.html');

const PROPERTY_TYPES = ['Lakás', 'Családi ház', 'Iroda', 'Üzlethelyiség', 'Garázs', 'Egyéb'];
const INVOICE_STATUS = { Sent: 'Kiküldve', Generated: 'Nem küldött', Failed: 'Sikertelen' };
const ICON = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><use href="assets/icons/icons.svg#${id}"/></svg>`;

let property = null;
let invoices = [];
let utilityEntries = [];
let allOwners = [];
let paymentsData = null; // GET /api/payments-overview?propertyId=… (lejárt bizonylatok, befizetések)

// ---------- helyben szerkeszthető mezők ----------

// Egy mező leírása: hol van az értéke (path), milyen vezérlő, és hogyan alakul át mentéshez.
// path: 'name' | 'sheet.city' | 'billingTime' (különleges: óra+perc egy mezőben)
const FIELDS = {
  basic: [
    { path: 'name', label: 'Megnevezés', required: true, placeholder: 'pl. Tata, Kocsi u. 17. A22', wrap: true },
    { path: 'sheet.propertyType', label: 'Típus', type: 'select', options: PROPERTY_TYPES },
    { path: 'sheet.postalCode', label: 'Irányítószám', placeholder: 'pl. 2890' },
    { path: 'sheet.city', label: 'Település', placeholder: 'pl. Tata' },
    { path: 'sheet.street', label: 'Utca, házszám', placeholder: 'pl. Kocsi utca 17–19.', wrap: true },
    { path: 'sheet.floorDoor', label: 'Emelet, ajtó', placeholder: 'pl. 4. em. 22.' },
    { path: 'sheet.hrsz', label: 'Helyrajzi szám', placeholder: 'pl. 1234/5/A/22' },
  ],
  billing: [
    { path: 'rentAmount', label: 'Bérleti díj', type: 'number', group: true, required: true, suffix: () => rentCurrencyLabel() },
    { path: 'sheet.deposit', label: 'Kaució', type: 'number', group: true, suffix: () => 'Ft' },
    { path: 'invoicePrefix', label: 'Bizonylat előtag', placeholder: 'pl. A22', upper: true },
    { path: 'billingDayOfMonth', label: 'Kiállítás napja', type: 'number', integer: true, min: 1, max: 28, required: true, placeholder: '1–28' },
    { path: 'billingTime', label: 'Kiküldés ideje', type: 'time', required: true, placeholder: 'óó:pp' },
  ],
  tech: [
    { path: 'sheet.floorArea', label: 'Alapterület', type: 'number', suffix: () => 'm²' },
    { path: 'sheet.rooms', label: 'Szobák', type: 'number', step: '0.5', placeholder: 'pl. 2,5' },
    { path: 'sheet.buildYear', label: 'Építés éve', type: 'number', integer: true },
    { path: 'sheet.electricityMeter', label: 'Villanyóra száma' },
    readingField('sheet.electricityReadingDays'),
    { path: 'sheet.gasMeter', label: 'Gázóra száma' },
    readingField('sheet.gasReadingDays'),
    { path: 'sheet.waterMeter', label: 'Vízóra száma' },
    readingField('sheet.waterReadingDays'),
  ],
  notes: [
    { path: 'sheet.notes', label: 'Megjegyzés', type: 'textarea', wide: true, placeholder: 'Bármi, amit az ingatlanról tudni kell (kulcsok, szerződés, felújítás…)' },
  ],
};

// F-62: mérőóra-leolvasási emlékeztető e-mail a bérlőnek (a bérlő válaszában küldi az óraállást).
function readingField(path) {
  return { path, label: 'Leolvasás e-mailben', type: 'select', numeric: true, emptyLabel: () => 'Nincs',
    options: [30, 60, 90].map((d) => ({ value: String(d), label: `${d} naponta` })) };
}

function getValue(path) {
  if (path === 'billingTime') {
    return `${String(property.billingHour).padStart(2, '0')}:${String(property.billingMinute).padStart(2, '0')}`;
  }
  return path.split('.').reduce((obj, key) => obj?.[key], property);
}

function setValue(target, path, value) {
  if (path === 'billingTime') {
    const [h, m] = String(value).split(':').map(Number);
    target.billingHour = h;
    target.billingMinute = m;
    return;
  }
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((obj, key) => obj[key], target)[last] = value;
}

function renderField(field) {
  const value = getValue(field.path);
  const id = `f-${field.path.replace(/\./g, '-')}`;
  let control;
  if (field.type === 'select') {
    const opts = (typeof field.options === 'function' ? field.options() : field.options).map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
    control = `<select class="iinput" id="${id}"><option value="">${escapeHtml(field.emptyLabel ? field.emptyLabel() : 'Nincs megadva')}</option>${opts
      .map((o) => `<option value="${escapeHtml(o.value)}"${o.value === String(value ?? '') ? ' selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}</select>`;
  } else if (field.wrap) {
    // Egysoros érték, ami keskeny oszlopban több sorba törik (nem vágódik le).
    control = `<textarea class="iinput iinput-auto iinput-oneline" id="${id}" rows="1" placeholder="${escapeHtml(field.placeholder || (field.required ? '' : '–'))}" autocomplete="off">${escapeHtml(value ?? '')}</textarea>`;
  } else if (field.type === 'textarea') {
    control = `<textarea class="iinput" id="${id}" placeholder="${escapeHtml(field.placeholder || '')}">${escapeHtml(value ?? '')}</textarea>`;
  } else {
    // Számnál és időpontnál is sima szövegmező: a böngésző saját number/time vezérlője (léptető nyilak,
    // AM/PM a nem magyar nyelvű böngészőben) nem illik a helyben szerkesztett értékek közé.
    const mode = field.type === 'number' ? ' inputmode="decimal"' : (field.type === 'time' ? ' inputmode="numeric"' : '');
    const shown = field.type === 'number' && value != null
      ? (field.group ? formatNumber(value, value % 1 ? 2 : 0) : String(value).replace('.', ','))
      : (value ?? '');
    const type = 'text';
    control = `<input class="iinput" id="${id}" type="${type}"${mode} value="${escapeHtml(shown)}" placeholder="${escapeHtml(field.placeholder || (field.required ? '' : '–'))}" autocomplete="off">`;
  }
  const suffix = field.suffix ? `<span class="suffix" data-suffix="${field.path}">${escapeHtml(field.suffix())}</span>` : '';
  return `<div class="prop${field.wide ? ' wide' : ''}">
    <dt><label for="${id}">${escapeHtml(field.label)}</label></dt>
    <dd><div class="ifield"><div class="ictl">${control}</div>${suffix}<span class="istate" data-state="${field.path}"></span></div></dd>
  </div>`;
}

// A beírt szöveg → mentendő érték. Hibánál { error } jön vissza.
function parseInput(field, raw) {
  const text = raw.trim();
  if (!text) {
    if (field.required) return { error: 'Kötelező mező.' };
    return { value: null };
  }
  if (field.numeric) return { value: Number(text) };
  if (field.type === 'number') {
    const n = Number(text.replace(/[\s\u00A0]/g, '').replace(',', '.'));
    if (!Number.isFinite(n)) return { error: 'Számot adj meg.' };
    if (field.integer && !Number.isInteger(n)) return { error: 'Egész számot adj meg.' };
    if (field.min != null && n < field.min) return { error: `Legalább ${field.min}.` };
    if (field.max != null && n > field.max) return { error: `Legfeljebb ${field.max}.` };
    return { value: n };
  }
  if (field.type === 'time') {
    const m = /^(\d{1,2})[:.](\d{2})$/.exec(text);
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return { error: 'Óra:perc alakban, pl. 08:00.' };
    return { value: `${m[1].padStart(2, '0')}:${m[2]}` };
  }
  const value = field.wrap ? text.replace(/\s*\n\s*/g, ' ') : text;
  return { value: field.upper ? value.toUpperCase() : value };
}

// A mezők nem mentődnek maguktól: a módosított tábla jobb felső sarkában megjelenő Mentés gomb menti a tábla
// összes módosított mezőjét egyszerre, a Mégse visszaírja őket (ld. change-guard.js).
const sheet = ChangeGuard.sheet({
  getValue: (field) => getValue(field.path),
  parse: parseInput,
  format: (field, value) => {
    if (value == null) return '';
    if (field.type === 'number') return field.group ? formatNumber(value, value % 1 ? 2 : 0) : String(value).replace('.', ',');
    return String(value);
  },
  save: async (changes) => {
    const draft = structuredClone(property);
    changes.forEach(({ field, value }) => setValue(draft, field.path, value));
    const error = await save(draft);
    if (error) showError(error);
    return error;
  },
});

// A teljes ingatlan mentése (a szerver PUT-ot vár minden mezővel). Hibánál a hibaüzenetet adja vissza.
async function save(draft) {
  const payload = {
    name: draft.name,
    rentAmount: draft.rentAmount,
    invoicePrefix: draft.invoicePrefix,
    billingDayOfMonth: draft.billingDayOfMonth,
    billingHour: draft.billingHour,
    billingMinute: draft.billingMinute,
    isActive: draft.isActive,
    owners: draft.owners.map((o) => ({ ownerId: o.ownerId, share: o.share })),
    sheet: draft.sheet,
  };
  const res = await apiFetch(`/api/properties/${propertyId}`, { method: 'PUT', body: JSON.stringify(payload) });
  const data = await readJson(res);
  if (!res.ok) {
    // F-69: foglalt bizonylat-előtag — felugró ablakban szól.
    if (data?.code === 'prefixTaken') await uiAlert(data.message, { title: 'Foglalt bizonylat-előtag' });
    return errorMessage(res, data, 'Nem sikerült menteni.');
  }
  property = data;
  hideError();
  renderHeader();
  renderComputed();
  return null;
}

function showError(message) {
  const el = document.getElementById('load-error');
  el.textContent = message;
  el.classList.add('show');
}
function hideError() { document.getElementById('load-error').classList.remove('show'); }

// ---------- megjelenítés ----------

function currentTenant() {
  const today = new Date().toISOString().slice(0, 10);
  return property.tenants.find((t) => !t.moveOutDate || t.moveOutDate >= today) || null;
}

function rentCurrencyLabel() {
  const c = currentTenant()?.rentCurrency || 'HUF';
  return c === 'HUF' ? 'Ft' : c;
}

function addressLine() {
  const s = property.sheet;
  return [[s.postalCode, s.city].filter(Boolean).join(' '), s.street, s.floorDoor].filter(Boolean).join(', ');
}

function renderHeader() {
  document.title = `${property.name} | Lakáskezelő`;
  document.getElementById('p-name').textContent = property.name;
  document.getElementById('crumb-name').textContent = property.name;
  const t = currentTenant();
  document.getElementById('p-status').innerHTML = !property.isActive
    ? '<span class="status-tag inactive">Inaktív</span>'
    : t ? '<span class="status-tag ok">Kiadva</span>' : '<span class="status-tag inactive">Üres</span>';
  const s = property.sheet;
  const facts = [
    addressLine(),
    s.propertyType?.toLowerCase(),
    s.floorArea != null ? `${formatNumber(s.floorArea, s.floorArea % 1 ? 1 : 0)} m²` : null,
    t ? `Bérlő: ${t.name}` : null,
    property.owners.length ? `Tulajdonos${property.owners.length > 1 ? 'ok' : ''}: ${property.owners.map((o) => o.ownerName).join(', ')}` : null,
  ].filter(Boolean);
  document.getElementById('p-sub').textContent = facts.join(' · ') || 'Töltsd ki az adatlapot: cím, típus, alapterület…';
  document.getElementById('toggle-active-btn').textContent = property.isActive ? 'Inaktiválás' : 'Aktiválás';
  document.getElementById('utility-link').dataset.propertyId = propertyId;
}

// A több sorba törő mezők a tartalmukhoz nőnek (beíráskor, mentés / Mégse után és átméretezéskor).
const autosize = (el) => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; };
function bindAutosize() {
  document.querySelectorAll('textarea.iinput-auto').forEach((el) => {
    autosize(el);
    el.addEventListener('input', () => autosize(el));
    el.closest('.panel')?.addEventListener('click', () => setTimeout(() => autosize(el), 0));
  });
}
window.addEventListener('resize', () => document.querySelectorAll('textarea.iinput-auto').forEach(autosize));

// A nem szerkeszthető, számolt értékek: következő kiállítás, deviza-utótag, összegzés.
function renderComputed() {
  const next = String(property.nextBillingAt);
  const [date, time] = next.split('T');
  const [y, m, d] = date.split('-');
  const shifted = Number(d) !== property.billingDayOfMonth;
  const full = document.getElementById('full-address');
  if (full) full.innerHTML = addressLine() ? escapeHtml(addressLine()) : '<span class="dim">Töltsd ki az irányítószámot, a települést és az utcát.</span>';
  const nextEl = document.getElementById('next-billing');
  if (nextEl) {
    nextEl.innerHTML = property.isActive
      ? `${y}.${m}.${d}. ${time.slice(0, 5)}${shifted ? ' <span class="dim">(munkanapra tolva)</span>' : ''}`
      : '<span class="dim">Inaktív, nem állít ki bizonylatot</span>';
  }
  document.querySelectorAll('[data-suffix]').forEach((el) => {
    const field = Object.values(FIELDS).flat().find((f) => f.path === el.dataset.suffix);
    el.textContent = field.suffix();
  });
  renderOverview();
}

// Cégnél, összekötött számlázóval az ingatlan áfája is beállítható (üresen a cég alapértelmezése).
let company = null;
const VAT_LABELS = { TAM: 'Tárgyi adómentes (TAM)', AAM: 'Alanyi adómentes (AAM)', 27: '27%', 18: '18%', 5: '5%', 0: '0%' };
const VAT_OPTIONS = ['TAM', 'AAM', '27', '18', '5', '0'].map((c) => ({ value: c, label: VAT_LABELS[c] }));
const VAT_FIELDS = [
  { path: 'sheet.rentVat', label: 'Bérleti díj áfája', type: 'select', options: VAT_OPTIONS, emptyLabel: () => `Alapértelmezés: ${VAT_LABELS[company?.defaultRentVat] || 'TAM'}` },
  { path: 'sheet.utilityVat', label: 'Rezsi áfája', type: 'select', options: VAT_OPTIONS, emptyLabel: () => `Alapértelmezés: ${VAT_LABELS[company?.defaultUtilityVat] || 'TAM'}` },
];

function renderPanels() {
  FIELDS.billing = FIELDS.billing.filter((f) => !VAT_FIELDS.includes(f));
  if (company?.invoiceProvider) FIELDS.billing.push(...VAT_FIELDS);
  document.getElementById('props-basic').innerHTML = '<div class="prop"><dt>Teljes cím</dt><dd id="full-address" class="full-address"></dd></div>'
    + FIELDS.basic.map(renderField).join('');
  document.getElementById('props-billing').innerHTML = FIELDS.billing.map(renderField).join('')
    + '<div class="prop"><dt>Következő kiállítás</dt><dd id="next-billing"></dd></div>';
  document.getElementById('props-tech').innerHTML = FIELDS.tech.map(renderField).join('');
  document.getElementById('props-notes').innerHTML = FIELDS.notes.map(renderField).join('');
  sheet.bind(Object.values(FIELDS).flat());
  bindAutosize();
  renderOwners();
  renderTenant();
}

function ownerShare(o, owners) {
  const parse = (v) => {
    const m = /^\s*(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)\s*$/.exec(v || '');
    if (m) return Number(m[1].replace(',', '.')) / Number(m[2].replace(',', '.'));
    const n = Number(String(v || '').replace(',', '.'));
    return v && Number.isFinite(n) && n > 0 && n <= 1 ? n : null;
  };
  return parse(o.share) ?? 1 / owners.length;
}

function renderOwners() {
  const owners = property.owners;
  document.getElementById('count-owners').textContent = owners.length || '';
  const body = document.getElementById('owners-body');
  if (!owners.length) {
    body.innerHTML = '<div class="panel-empty">Nincs tulajdonos megadva. A Szerkesztés gombbal adhatsz hozzá.</div>';
    return;
  }
  const year = new Date().getFullYear();
  const income = yearIncome(year);
  const taxIds = new Map(allOwners.map((o) => [o.id, o.taxId]));
  body.innerHTML = `<table>
    <thead><tr><th>Tulajdonos</th><th class="num">Tulajdoni hányad</th><th>Adószám</th><th class="num">Bevétel része ${year}</th></tr></thead>
    <tbody>${owners.map((o) => {
      const share = ownerShare(o, owners);
      return `<tr>
        <td class="cell-main"><a class="link" href="owner-detail.html?id=${encodeURIComponent(o.ownerId)}">${escapeHtml(o.ownerName)}</a></td>
        <td class="num">${(share * 100).toLocaleString('hu-HU', { maximumFractionDigits: 1 })}%${o.share ? ` <span class="dim">(${escapeHtml(o.share)})</span>` : ''}</td>
        <td>${escapeHtml(taxIds.get(o.ownerId) || '–')}</td>
        <td class="num">${formatCurrency(Math.round(income * share))}</td>
      </tr>`;
    }).join('')}</tbody></table>`;
}

function initials(name) {
  return name.split(/\s+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}

function renderTenant() {
  const t = currentTenant();
  const card = document.getElementById('tenant-card');
  const others = property.tenants.filter((x) => x !== t).sort((a, b) => (b.moveInDate || '').localeCompare(a.moveInDate || ''));
  const prev = others.length ? `<div class="pd-prev"><h3>Korábbi bérlők</h3>${others.map((x) => `<div class="pd-prev-row"><a class="link" href="tenant-detail.html?id=${encodeURIComponent(x.id)}">${escapeHtml(x.name)}</a><span class="dim">${formatDate(x.moveInDate)} – ${formatDate(x.moveOutDate)}</span></div>`).join('')}</div>` : '';
  if (!t) {
    card.innerHTML = `<div class="pd-card-head"><h2>Bérlő</h2></div><div class="panel-empty">Nincs jelenlegi bérlő. A Bérlők oldalon rendelhetsz hozzá.</div>${prev}`;
    return;
  }
  const row = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  card.innerHTML = `
    <div class="pd-tenant-head">
      <span class="pd-avatar">${escapeHtml(initials(t.name))}</span>
      <div><b>${escapeHtml(t.name)}</b><small>jelenlegi bérlő</small></div>
      <a class="btn btn-secondary btn-sm" href="tenant-detail.html?id=${encodeURIComponent(t.id)}">Adatlap</a>
    </div>
    <dl class="pd-dl">
      ${row('E-mail', t.email ? splitEmails(t.email).map((a) => `<a class="link" href="mailto:${escapeHtml(a)}">${escapeHtml(a)}</a>`).join('<br>') : '<span class="dim">–</span>')}
      ${row('Telefon', t.phone ? escapeHtml(t.phone) : '<span class="dim">–</span>')}
      ${row('Beköltözés', t.moveInDate ? formatDate(t.moveInDate) : '<span class="dim">–</span>')}
      ${row('Szerződés lejárata', t.leaseEndDate ? `${formatDate(t.leaseEndDate)} ${leaseEndTag(t.leaseEndDate, company?.leaseExpiryNoticeDays)}` : '<span class="dim">nincs megadva</span>')}
      ${row('Díj devizája', t.rentCurrency === 'HUF' ? 'Forint' : `${escapeHtml(t.rentCurrency)} <span class="dim">(MNB-árfolyamon átszámítva)</span>`)}
    </dl>${prev}`;
}

// ---------- Áttekintés ----------

const activeInvoices = () => invoices.filter((i) => i.status !== 'Failed' && !i.cancelledAt && !i.cancelsInvoiceId);
function yearIncome(year) {
  return activeInvoices().filter((i) => i.periodYear === year).reduce((sum, i) => sum + Number(i.amountTotal), 0);
}
const today = () => new Date().toISOString().slice(0, 10);
const daysSince = (iso) => Math.round((new Date(today()) - new Date(iso)) / 86400000);
const monthLower = (m) => MONTH_NAMES[m - 1].toLowerCase();
// A lejárt, rendezetlen bizonylatok a Befizetések számításából (a bizonylathoz nem kötött befizetéseket is beszámítja).
function overdueCells() {
  return (paymentsData?.rows[0]?.months || []).filter((c) => c.status === 'overdue');
}
function nextUtility() {
  const y = property.utilityPeriodYear || property.nextPeriodYear;
  const m = property.utilityPeriodMonth || property.nextPeriodMonth;
  const entries = utilityEntries.filter((u) => u.year === y && u.month === m);
  const state = entries.length ? (entries.some((u) => u.isPending) ? 'Pending' : 'Ok') : property.utilityState;
  return { y, m, entries, state };
}

function renderOverview() {
  if (!property) return;
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const t = currentTenant();
  const issued = activeInvoices().filter((i) => i.periodYear === year);
  const costs = utilityEntries.filter((u) => u.year === year && u.month <= month && Number(u.amount) !== 0);
  const bal = Number(t?.balance) || 0;
  const overdue = overdueCells();
  const kpi = (label, value, sub, cls = '') => `<div class="pd-kpi${cls}"><span>${label}</span><b>${value}</b><small>${sub}</small></div>`;
  document.getElementById('pd-kpis').innerHTML = [
    kpi('Havi bérleti díj', escapeHtml(formatMoney(property.rentAmount, t?.rentCurrency)), `díj alapja: ${escapeHtml(rentCurrencyLabel())}`),
    kpi('Egyenleg', formatCurrency(Math.abs(bal)), !t ? 'nincs jelenlegi bérlő' : bal > 0 ? `tartozás${overdue.length ? ` · ${overdue.length} lejárt bizonylat` : ''}` : bal < 0 ? 'túlfizetés' : 'rendezett', bal > 0 ? ' is-due' : ''),
    kpi(`Bevétel ${year}-ban`, formatCurrency(issued.reduce((s, i) => s + Number(i.amountTotal), 0)), `${issued.length} kiállított bizonylat`),
    kpi(`Rezsi ${year}-ban`, formatCurrency(costs.reduce((s, u) => s + Number(u.amount), 0)), costs.length ? `${costs.length} tétel, ${monthLower(month)}ig` : 'még nincs rögzített rezsi'),
  ].join('');

  // Következő bizonylat (tervezet).
  const nu = nextUtility();
  const billed = nu.entries.filter((u) => !u.forwardBilled).reduce((s, u) => s + Number(u.amount), 0);
  const [date, time] = String(property.nextBillingAt).split('T');
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const huf = !t || t.rentCurrency === 'HUF';
  document.getElementById('pd-next').innerHTML = !property.isActive ? row('Állapot', '<span class="dim">Inaktív, nem állít ki bizonylatot</span>') : [
    row('Időszak', `${property.nextPeriodYear}. ${monthLower(property.nextPeriodMonth)}`),
    row('Kiállítás', `${formatDate(date)} ${time.slice(0, 5)}, automatikusan`),
    row('Bérlő', t ? escapeHtml(t.name) : '<span class="dim">nincs jelenlegi bérlő</span>'),
    row('Bérleti díj', escapeHtml(formatMoney(property.rentAmount, t?.rentCurrency))),
    row(`Rezsi (${monthLower(nu.m)})`, `${formatCurrency(billed)} ${utilityStateTag(nu.state)}`),
    row('Várható végösszeg', huf ? `<b>${formatCurrency(Number(property.rentAmount) + billed)}</b>` : '<span class="dim">a bérleti díj a kiállításkori árfolyamon számolódik</span>'),
  ].join('');

  // Legutóbbi események: lejárt bizonylatok, kiállított bizonylatok, befizetések.
  const events = [
    ...overdue.map((c) => ({ date: c.dueDate, cls: 'bad', title: `Lejárt: ${c.number}`, sub: `Határidő ${formatDate(c.dueDate)} · ${daysSince(c.dueDate)} napja`, amount: c.total - c.paid, top: true })),
    ...activeInvoices().slice(0, 8).map((i) => ({ date: String(i.issuedAt).slice(0, 10), cls: '', title: `Bizonylat kiállítva: ${i.number}`, sub: `${i.periodYear}. ${monthLower(i.periodMonth)}`, amount: Number(i.amountTotal) })),
    ...(paymentsData?.payments || []).slice(0, 8).map((p) => ({ date: p.date, cls: 'good', title: 'Befizetés érkezett', sub: `${formatDate(p.date)}${p.invoiceNumber ? ` · ${p.invoiceNumber}` : ''}`, amount: Number(p.amount) })),
  ].sort((a, b) => (b.top || 0) - (a.top || 0) || b.date.localeCompare(a.date)).slice(0, 6);
  document.getElementById('pd-events').innerHTML = events.length ? `<div class="pd-events">${events.map((e) => `
      <div class="pd-event"><span class="pd-dot ${e.cls}"></span><div><b>${escapeHtml(e.title)}</b><small>${escapeHtml(e.sub)}</small></div><span class="num">${formatCurrency(e.amount)}</span></div>`).join('')}</div>`
    : '<div class="panel-empty">Még nincs esemény.</div>';

  renderAlert();
}

// Figyelmeztetés a fejléc alatt: hiányzó / kitöltendő rezsi a közeli bizonylathoz, lejárt bizonylat.
// Figyelmeztetések a fülek fölött: soronként egy teendő (rezsi a következő bizonylathoz, lejárt bizonylatok), mellette
// a megoldás gombja — egyszerű, semleges sávban (színes pont jelzi a súlyt).
function renderAlert() {
  const rows = [];
  const nu = nextUtility();
  const [date] = String(property.nextBillingAt).split('T');
  const soon = (new Date(date) - new Date(today())) / 86400000 <= 31;
  if (property.isActive && currentTenant() && soon && nu.state !== 'Ok') {
    rows.push({ tone: nu.state === 'Missing' ? 'bad' : 'warn', label: 'Rezsi',
      text: `A ${monthLower(property.nextPeriodMonth)}i bizonylat ${formatDate(date)} készül; a ${monthLower(nu.m)}i rezsi ${nu.state === 'Missing' ? 'még nincs rögzítve' : 'még nincs teljesen kitöltve'}.`,
      action: '<button class="btn btn-secondary btn-sm" type="button" data-goto="utility">Rezsi rögzítése</button>' });
  }
  const overdue = overdueCells();
  if (overdue.length) {
    const sum = overdue.reduce((s, c) => s + c.total - c.paid, 0);
    rows.push({ tone: 'bad', label: 'Hátralék',
      text: overdue.length === 1
        ? `A(z) ${overdue[0].number} bizonylat ${daysSince(overdue[0].dueDate)} napja lejárt, nyitott: ${formatCurrency(sum)}.`
        : `${overdue.length} lejárt bizonylat, összesen ${formatCurrency(sum)}.`,
      action: '<button class="btn btn-secondary btn-sm" type="button" data-goto="payments">Befizetések</button>' });
  }
  const el = document.getElementById('pd-alert');
  el.hidden = !rows.length;
  el.innerHTML = rows.map((r) => `<div class="pd-alert-row">
      <span class="pd-alert-label"><span class="pd-dot ${r.tone}" aria-hidden="true"></span>${escapeHtml(r.label)}</span>
      <span class="pd-alert-text">${escapeHtml(r.text)}</span>
      ${r.action}
    </div>`).join('');
}

function renderInvoices() {
  document.getElementById('count-invoices').textContent = invoices.length || '';
  const body = document.getElementById('invoices-body');
  if (!invoices.length) {
    body.innerHTML = '<div class="panel-empty">Ehhez az ingatlanhoz még nincs bizonylat.</div>';
    return;
  }
  body.innerHTML = `<table>
    <thead><tr><th>Sorszám</th><th>Időszak</th><th>Bérlő</th><th>Kiállítva</th><th class="num">Összeg</th><th>Állapot</th><th></th></tr></thead>
    <tbody>${invoices.map((i) => `
      <tr${(i.cancelledAt || i.cancelsInvoiceId) ? ' class="is-archived"' : ''}>
        <td><a class="mono link" href="${invoiceDetailUrl(i, `property:${propertyId}`)}">${escapeHtml(i.number)}</a></td>
        <td>${i.periodYear}. ${MONTH_NAMES[i.periodMonth - 1].toLowerCase()}</td>
        <td>${escapeHtml(i.tenantName || '–')}</td>
        <td>${formatDate(i.issuedAt)}</td>
        <td class="num">${formatCurrency(i.amountTotal)}</td>
        <td>${invoiceStatusTag(i, INVOICE_STATUS)}</td>
        <td class="num">${invoiceActionButtons(i, `property:${propertyId}`)}</td>
      </tr>`).join('')}</tbody></table>`;
}

// ---------- Pénzügyek fül, Rezsi: havi csempék (a Befizetések mintájára), alatta a kiválasztott hónap tételei ----------
let utilityYear = new Date().getFullYear();
let utilityMonth = null;
let utilityGridRow = null;   // a /api/utility-grid sora ehhez az ingatlanhoz (a hónapok állapota)
let utilityGridYear = null;

const UTIL_SHORT = ['jan', 'feb', 'már', 'ápr', 'máj', 'jún', 'júl', 'aug', 'szep', 'okt', 'nov', 'dec'];
const kiloFt = (n) => { const k = Number(n) / 1000; return `${k < 10 && k !== Math.round(k) ? k.toLocaleString('hu-HU', { maximumFractionDigits: 1 }) : Math.round(k)}e`; };

async function loadUtilityGrid() {
  if (utilityGridYear === utilityYear && utilityGridRow) return;
  const res = await apiFetch(`/api/utility-grid?year=${utilityYear}`);
  const grid = res.ok ? await res.json() : null;
  utilityGridRow = grid?.rows.find((r) => r.propertyId === propertyId) || null;
  utilityGridYear = utilityYear;
}

// Csempe-állapot: a Rezsi rács színei (zöld: rögzítve, sárga: kitöltendő, piros: hiányzik a következő bizonylathoz,
// szürke: nem volt bérlő; a jövőbeli hónap üres).
function utilityTile(m, list) {
  const c = utilityGridRow?.months.find((x) => x.month === m);
  const total = list.reduce((s, u) => s + Number(u.amount), 0);
  const pending = list.some((u) => u.isPending);
  let cls = 'none'; let label = 'Nincs'; let value = list.length ? kiloFt(total) : '–';
  if (c?.kind === 'next') {
    cls = c.state === 'Missing' ? 'overdue' : c.state === 'Pending' ? 'partial' : 'paid';
    label = c.state === 'Missing' ? 'Hiányzik' : c.state === 'Pending' ? 'Kitöltendő' : 'Kész';
  } else if (c?.kind === 'vacant') { cls = 'vacant'; label = 'Nem volt bérlő'; }
  else if (c?.kind === 'future' && !list.length) { cls = 'none'; label = 'Később'; value = ''; }
  else if (pending) { cls = 'partial'; label = 'Kitöltendő'; }
  else if (list.length) { cls = 'paid'; label = 'Rögzítve'; }
  return `<button type="button" class="pv-tile ${cls}${m === utilityMonth ? ' selected' : ''}" data-util-month="${m}">
      <span class="pv-tile-m">${UTIL_SHORT[m - 1]}</span><b>${value || '&nbsp;'}</b><span class="pv-tile-s">${label}</span></button>`;
}

async function renderUtility() {
  const months = new Set(utilityEntries.map((u) => `${u.year}-${u.month}`));
  const years = [...new Set([new Date().getFullYear(), new Date().getFullYear() + 1, ...utilityEntries.map((u) => u.year)])].sort((a, b) => b - a);
  const sel = document.getElementById('pd-utility-year');
  sel.innerHTML = years.map((y) => `<option value="${y}"${y === utilityYear ? ' selected' : ''}>${y}</option>`).join('');
  if (utilityMonth == null) {
    // Alapból a következő bizonylat rezsi-hónapja, ha ebben az évben van; különben a legutóbbi hónap tételekkel.
    const nu = nextUtility();
    utilityMonth = nu.y === utilityYear ? nu.m : ([...months].map((k) => k.split('-').map(Number)).filter(([y]) => y === utilityYear).map(([, m]) => m).sort((a, b) => b - a)[0] || new Date().getMonth() + 1);
  }
  await loadUtilityGrid();
  const byMonth = (m) => utilityEntries.filter((u) => u.year === utilityYear && u.month === m);
  const yearTotal = utilityEntries.filter((u) => u.year === utilityYear).reduce((sum, u) => sum + Number(u.amount), 0);
  document.getElementById('pd-chart-title').textContent = `Havi rezsi, ${utilityYear}`;
  document.getElementById('pd-chart-total').textContent = `Összesen ${formatCurrency(yearTotal)} · kattints egy hónapra`;
  document.getElementById('pd-utility-tiles').innerHTML = MONTH_NAMES.map((_, i) => utilityTile(i + 1, byMonth(i + 1))).join('');

  const list = utilityEntries.filter((u) => u.year === utilityYear && u.month === utilityMonth);
  const billed = list.filter((u) => !u.forwardBilled).reduce((s, u) => s + Number(u.amount), 0);
  const total = list.reduce((s, u) => s + Number(u.amount), 0);
  document.getElementById('pd-month-title').textContent = `${MONTH_NAMES[utilityMonth - 1]} ${utilityYear}, rezsitételek`;
  document.getElementById('pd-month-sub').innerHTML = list.length ? `${list.length} tétel · ${utilityPeriodTag(list)}` : 'Még nincs rögzített tétel.';
  const body = document.getElementById('utility-body');
  body.innerHTML = list.length ? `<table>
    <thead><tr><th>Tétel</th><th>Megjegyzés</th><th class="num">Összeg</th><th>Bérlőre terhelve</th><th>Számla</th></tr></thead>
    <tbody>${list.map((u) => `<tr class="clickable" onclick="openUtility(${u.year}, ${u.month})">
        <td class="cell-main">${escapeHtml(u.label)}</td>
        <td>${escapeHtml(u.note || '–')}</td>
        <td class="num">${u.isPending ? '<span class="status-tag warn">Kitöltendő</span>' : formatCurrency(u.amount)}</td>
        <td>${u.forwardBilled ? '<span class="status-tag inactive">Nem, tovább számlázandó</span>' : '<span class="status-tag paid">Igen</span>'}</td>
        <td>${(u.attachments || []).length ? u.attachments.map((a) => `<a class="link" href="document-detail.html?id=${encodeURIComponent(a.id)}" onclick="event.stopPropagation()">${escapeHtml(a.fileName)}</a>`).join('<br>') : '<span class="dim">–</span>'}</td>
      </tr>`).join('')}
      <tr class="pd-total-row"><td class="cell-main">Összesen</td><td></td><td class="num cell-main">${formatCurrency(total)}</td><td colspan="2" class="dim">ebből a bérlőre terhelve: ${formatCurrency(billed)}</td></tr>
    </tbody></table>` : '<div class="panel-empty">Ebben a hónapban még nincs rezsitétel. A „Tétel hozzáadása” gombbal rögzíthetsz.</div>';
}
document.getElementById('pd-utility-year').addEventListener('change', (e) => { utilityYear = Number(e.target.value); utilityMonth = null; renderUtility(); });
document.getElementById('pd-utility-tiles').addEventListener('click', (e) => {
  const m = e.target.closest('[data-util-month]')?.dataset.utilMonth;
  if (m) { utilityMonth = Number(m); renderUtility(); }
});

function renderTenantsTab() {
  const tenants = [...property.tenants].sort((a, b) => (b.moveInDate || '').localeCompare(a.moveInDate || ''));
  document.getElementById('count-tenants').textContent = tenants.length || '';
  const body = document.getElementById('tenants-body');
  if (!tenants.length) {
    body.innerHTML = '<div class="panel-empty">Ehhez az ingatlanhoz még nincs bérlő rendelve. A Bérlők oldalon rendelhetsz hozzá.</div>';
    return;
  }
  const current = currentTenant();
  body.innerHTML = `<table>
    <thead><tr><th>Név</th><th>E-mail</th><th>Telefon</th><th>Beköltözés</th><th>Kiköltözés</th><th>Deviza</th><th>Állapot</th></tr></thead>
    <tbody>${tenants.map((t) => `
      <tr>
        <td class="cell-main"><a class="link" href="tenant-detail.html?id=${encodeURIComponent(t.id)}">${escapeHtml(t.name)}</a></td>
        <td>${escapeHtml(t.email || '–')}</td>
        <td>${escapeHtml(t.phone || '–')}</td>
        <td>${formatDate(t.moveInDate)}</td>
        <td>${formatDate(t.moveOutDate)}</td>
        <td>${t.rentCurrency === 'HUF' ? 'Ft' : escapeHtml(t.rentCurrency)}</td>
        <td>${current && t.id === current.id ? '<span class="status-tag ok">Jelenlegi</span>' : '<span class="status-tag inactive">Korábbi</span>'}</td>
      </tr>`).join('')}</tbody></table>`;
}

window.openUtility = (year, month) => {
  window.openUtilityModal(propertyId, property.name, year, month, { onSaved: loadUtility, onClose: loadUtility });
};

// ---------- Rezsitételek fül (havonta ismétlődő rezsi) ----------

let utilityItems = [];
let editingItemId = null;
const FORWARD_HINT = {
  true: 'A bérleti díj már tartalmazza: nem kerül külön a bérlő bizonylatára, csak a tulajdonosi elszámolásban szerepel.',
  false: 'Külön sorként rákerül a bérlő bizonylatára a bérleti díj mellé.',
};

function renderUtilityItems() {
  document.getElementById('count-utilityitems').textContent = utilityItems.length || '';
  const body = document.getElementById('utilityitems-body');
  if (!utilityItems.length) {
    body.innerHTML = '<div class="panel-empty">Még nincs rezsitétel. Az „Új rezsitétel” gombbal veheted fel a havonta ismétlődő rezsit.</div>';
    return;
  }
  body.innerHTML = `<table>
    <thead><tr><th>Megnevezés</th><th class="num">Összeg</th><th>Fix</th><th>Tovább számlázandó</th><th></th></tr></thead>
    <tbody>${utilityItems.map((i) => `
      <tr>
        <td class="cell-main">${escapeHtml(i.label)}</td>
        <td class="num">${i.isFixed ? formatCurrency(i.amount) : '<span class="dim">havonta kitöltendő</span>'}</td>
        <td>${i.isFixed ? '<span class="status-tag ok">Fix</span>' : '<span class="status-tag warn">Nem fix</span>'}</td>
        <td title="${escapeHtml(FORWARD_HINT[i.forwardBilled])}">${i.forwardBilled ? '<span class="status-tag inactive">Igen</span>' : 'Nem'}</td>
        <td class="num row-actions"><button class="btn btn-ghost btn-sm" type="button" onclick="editUtilityItem('${i.id}')">Szerkesztés</button>
          <button class="btn btn-danger btn-sm" type="button" onclick="deleteUtilityItem('${i.id}')">Törlés</button></td>
      </tr>`).join('')}</tbody></table>`;
}

async function loadUtilityItems() {
  const res = await apiFetch(`/api/properties/${propertyId}/utility-items`);
  utilityItems = res.ok ? await res.json() : [];
  renderUtilityItems();
}

// A rezsitételek változása után a következő bizonylat rezsi-állapota is változhat (Összegzés tábla).
async function refreshUtilityState() {
  const res = await apiFetch(`/api/properties/${propertyId}`);
  if (!res.ok) return;
  property.utilityState = (await res.json()).utilityState;
  renderOverview();
}

function syncItemForm() {
  const fixed = document.getElementById('ui-item-fixed').checked;
  // Az összeg mező a helyén marad (a pipák ne ugráljanak): nem fix tételnél nem tölthető ki.
  const amount = document.getElementById('ui-item-amount');
  amount.disabled = !fixed;
  amount.placeholder = fixed ? '' : 'havonta kell kitölteni';
  if (!fixed) amount.value = '';
  document.getElementById('ui-item-fixed-hint').textContent = fixed
    ? 'Minden hónapban ezzel az összeggel kerül a hónap rezsijébe.'
    : 'Az összeget havonta kell kitölteni. Amíg nincs kitöltve, a tétel nem kerül bizonylatra.';
  document.getElementById('ui-item-forward-hint').textContent = FORWARD_HINT[document.getElementById('ui-item-forward').checked];
  // F-61: fix tétel szerkesztésekor a hatály visszamenőleg is megadható.
  const editingFixed = !!editingItemId && fixed && utilityItems.find((i) => i.id === editingItemId)?.isFixed;
  document.getElementById('ui-item-effective-field').hidden = !editingFixed;
  if (!editingFixed) document.getElementById('ui-item-effective').value = '';
  updateRetroPreview();
}

function fillEffectiveOptions() {
  const now = new Date();
  const opts = ['<option value="">A következő ki nem számlázott hónaptól</option>'];
  for (let k = 0; k < 12; k++) {
    const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
    opts.push(`<option value="${d.getFullYear()}-${d.getMonth() + 1}">${d.getFullYear()}. ${String(d.getMonth() + 1).padStart(2, '0')}. hónaptól (visszamenőleg)</option>`);
  }
  document.getElementById('ui-item-effective').innerHTML = opts.join('');
}

let retroSeq = 0;
async function updateRetroPreview() {
  const el = document.getElementById('ui-item-retro');
  const value = document.getElementById('ui-item-effective').value;
  const amount = Number(document.getElementById('ui-item-amount').value);
  const seq = ++retroSeq;
  if (!value || document.getElementById('ui-item-effective-field').hidden) {
    el.textContent = 'A már bizonylatra került hónapok nem változnak.';
    return;
  }
  if (!(amount > 0)) { el.textContent = ''; return; }
  const [y, m] = value.split('-');
  const res = await apiFetch(`/api/properties/${propertyId}/utility-items/${editingItemId}/retro?fromYear=${y}&fromMonth=${m}&amount=${amount}`);
  if (seq !== retroSeq) return;
  const data = res.ok ? await readJson(res) : null;
  if (!data) { el.textContent = ''; return; }
  if (!data.months.length) { el.textContent = 'Ettől a hónaptól még nincs kiszámlázott hónap, korrekció nem keletkezik.'; return; }
  const months = data.months.map((x) => `${x.year}.${String(x.month).padStart(2, '0')}`).join(', ');
  const diff = Number(data.difference);
  el.textContent = diff === 0
    ? `Kiszámlázott hónapok: ${months}. Az összeg nem tér el, korrekció nem keletkezik.`
    : `Kiszámlázott hónapok: ${months}. A különbözet (${diff > 0 ? 'pótlólagos terhelés' : 'jóváírás'}: ${formatCurrency(Math.abs(diff))}) egy összegben egyenleg-korrekcióként kerül a bérlő egyenlegébe; új bizonylat nem készül.`;
}

function openItemDialog(item = null) {
  editingItemId = item?.id || null;
  document.getElementById('ui-item-title').textContent = item ? 'Rezsitétel szerkesztése' : 'Új rezsitétel';
  document.getElementById('ui-item-label').value = item?.label || '';
  document.getElementById('ui-item-fixed').checked = item ? item.isFixed : true;
  document.getElementById('ui-item-amount').value = item?.amount ?? '';
  document.getElementById('ui-item-forward').checked = item?.forwardBilled || false;
  document.getElementById('ui-item-error').classList.remove('show');
  fillEffectiveOptions();
  syncItemForm();
  document.getElementById('ui-item-overlay').classList.add('open');
  setTimeout(() => document.getElementById('ui-item-label').focus(), 50);
}
const closeItemDialog = () => document.getElementById('ui-item-overlay').classList.remove('open');

window.editUtilityItem = (id) => openItemDialog(utilityItems.find((i) => i.id === id));
window.deleteUtilityItem = async (id) => {
  const item = utilityItems.find((i) => i.id === id);
  if (!item) return;
  const ok = await uiConfirm(`Törlöd a(z) „${item.label}” rezsitételt? A már elkészült havi tételek megmaradnak, de a következő hónapokba már nem kerül be.`,
    { title: 'Rezsitétel törlése', confirmText: 'Törlés', danger: true });
  if (!ok) return;
  const res = await apiFetch(`/api/properties/${propertyId}/utility-items/${id}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 204) { await uiAlert(errorMessage(res, await readJson(res), 'Nem sikerült törölni.'), { title: 'Törlés sikertelen' }); return; }
  await loadUtilityItems();
  refreshUtilityState();
};

document.getElementById('add-utility-item').addEventListener('click', () => openItemDialog());
document.querySelectorAll('[data-close-item]').forEach((b) => b.addEventListener('click', closeItemDialog));
document.getElementById('ui-item-overlay').addEventListener('mousedown', (e) => { if (e.target.id === 'ui-item-overlay') closeItemDialog(); });
document.getElementById('ui-item-fixed').addEventListener('change', syncItemForm);
document.getElementById('ui-item-forward').addEventListener('change', syncItemForm);
document.getElementById('ui-item-effective').addEventListener('change', updateRetroPreview);
document.getElementById('ui-item-amount').addEventListener('input', () => { clearTimeout(window.retroTimer); window.retroTimer = setTimeout(updateRetroPreview, 300); });
document.getElementById('ui-item-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errorEl = document.getElementById('ui-item-error');
  const fail = (message) => { errorEl.textContent = message; errorEl.classList.add('show'); };
  const isFixed = document.getElementById('ui-item-fixed').checked;
  const amount = Number(document.getElementById('ui-item-amount').value);
  const payload = {
    label: document.getElementById('ui-item-label').value.trim(),
    isFixed,
    amount: isFixed ? amount : null,
    forwardBilled: document.getElementById('ui-item-forward').checked,
  };
  const effective = document.getElementById('ui-item-effective-field').hidden ? '' : document.getElementById('ui-item-effective').value;
  if (effective) [payload.effectiveYear, payload.effectiveMonth] = effective.split('-').map(Number);
  if (!payload.label) { fail('Add meg a tétel megnevezését.'); return; }
  if (isFixed && !(amount > 0)) { fail('Fix tételnél add meg az összeget.'); return; }
  const save = document.getElementById('ui-item-save');
  save.disabled = true;
  try {
    const res = await apiFetch(`/api/properties/${propertyId}/utility-items${editingItemId ? `/${editingItemId}` : ''}`,
      { method: editingItemId ? 'PUT' : 'POST', body: JSON.stringify(payload) });
    if (!res.ok) { fail(errorMessage(res, await readJson(res), 'Nem sikerült menteni.')); return; }
    closeItemDialog();
    await loadUtilityItems();
    refreshUtilityState();
  } finally {
    save.disabled = false;
  }
});

// ---------- Beköltözés fül ----------

// Sorok (megnevezés, megjegyzés) az ingatlanhoz (kapukód, wifi, mérőórák…): az „E-mail” oszlopban bepipáltak egy gombbal
// kiküldhetők a bérlőnek, a „Jegyzőkönyv” oszlopban bepipáltakból átadás-átvételi jegyzőkönyv (PDF) készül.
// A táblázat és a „kiküldhető” pipa a fülsáv jobb oldalán megjelenő Mentés gombbal mentődik; a kiküldés és a
// jegyzőkönyv mindig a mentett sorokat viszi, ezért mentetlen módosítással nem indítható.
let moveIn = null;          // a szerver utolsó válasza
const mi = (id) => document.getElementById(id);

function moveInState(text, kind) {
  const el = mi('mi-state');
  el.textContent = text || '';
  el.className = `movein-state${kind ? ` is-${kind}` : ''}`;
}

function moveInRecipient() {
  return moveIn?.recipients.find((r) => r.tenantId === mi('mi-recipient').value) || moveIn?.recipients[0] || null;
}

// A szerverrel azonos tisztítás: levágott szövegek, üres megjegyzés = null, a teljesen üres sor kimarad.
function cleanMoveInItems(items) {
  return items
    .map((i) => ({ label: (i.label || '').trim(), note: (i.note || '').replace(/\r\n?/g, '\n').trim() || null, inChecklist: !!i.inChecklist, inEmail: i.inEmail !== false }))
    .filter((i) => i.label || i.note);
}

function readMoveInRows() {
  return [...mi('mi-rows').querySelectorAll('tr[data-row]')].map((tr) => ({
    label: tr.querySelector('.mi-label').value,
    note: tr.querySelector('.mi-note').value,
    inChecklist: tr.querySelector('.mi-check').checked,
    inEmail: tr.querySelector('.mi-email').checked,
  }));
}

function moveInDirty() {
  if (!moveIn) return false;
  return JSON.stringify(cleanMoveInItems(readMoveInRows())) !== JSON.stringify(cleanMoveInItems(moveIn.items))
    || mi('mi-sendable').checked !== moveIn.sendable;
}
ChangeGuard.watch(moveInDirty);

function moveInRowHtml(item) {
  return `<tr data-row>
    <td class="mi-check-col mi-email-col"><input type="checkbox" class="mi-email" aria-label="Kerüljön az e-mailbe" title="E-mailbe"${item.inEmail !== false ? ' checked' : ''}></td>
    <td class="mi-check-col mi-protocol-col"><input type="checkbox" class="mi-check" aria-label="Kerüljön a jegyzőkönyvre" title="Jegyzőkönyvbe"${item.inChecklist ? ' checked' : ''}></td>
    <td class="mi-label-col"><input type="text" class="mi-label" aria-label="Megnevezés" maxlength="200" placeholder="pl. Kapukód, wifi, kulcsok" value="${escapeHtml(item.label || '')}"></td>
    <td class="mi-note-col"><textarea class="mi-note" aria-label="Megjegyzés" maxlength="1000" rows="1">${escapeHtml(item.note || '')}</textarea></td>
    <td class="mi-del-col"><button class="icon-btn danger mi-del" type="button" title="Sor törlése" aria-label="Sor törlése"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><use href="assets/icons/icons.svg#trash"/></svg></button></td>
  </tr>`;
}

function addMoveInRow(focus) {
  mi('mi-rows').insertAdjacentHTML('beforeend', moveInRowHtml({}));
  if (focus) mi('mi-rows').lastElementChild.querySelector('.mi-label').focus();
}

function renderMoveInSide() {
  const recipients = moveIn.recipients;
  const select = mi('mi-recipient');
  const keep = select.value;
  select.innerHTML = recipients.map((r) => `<option value="${escapeHtml(r.tenantId)}">${escapeHtml(r.name)}</option>`).join('');
  if (recipients.some((r) => r.tenantId === keep)) select.value = keep;
  mi('mi-recipient-field').hidden = recipients.length < 2;

  const r = moveInRecipient();
  const info = mi('mi-recipient-info');
  if (!r) {
    info.innerHTML = '<span class="dim">Az ingatlannak nincs jelenlegi vagy leendő bérlője.</span>';
  } else {
    const sent = r.sentAt
      ? `<span class="status-tag ok">Kiküldve</span> <span class="dim">${formatDate(r.sentAt)}</span>`
      : '<span class="status-tag inactive">Még nem ment ki</span>';
    info.innerHTML = `${recipients.length < 2 ? `<strong>${escapeHtml(r.name)}</strong><br>` : ''}${
      r.email ? escapeHtml(r.email) : '<span class="dim">Nincs e-mail-címe</span>'}<br>${sent}`;
  }

  const dirty = moveInDirty();
  mi('mi-save').hidden = !dirty;
  let reason = '';
  if (dirty) reason = 'Előbb mentsd el a módosítást.';
  else if (!moveIn.items.length) reason = 'Előbb vedd fel és mentsd el a tudnivalókat.';
  else if (!moveIn.items.some((i) => i.inEmail)) reason = 'Pipálj be legalább egy sort az „E-mail” oszlopban.';
  else if (!moveIn.sendable) reason = 'A tudnivalók belső feljegyzések: pipáld be, hogy kiküldhetők.';
  else if (!r) reason = 'Rendelj bérlőt az ingatlanhoz a Bérlők oldalon.';
  else if (!r.email) reason = 'Add meg a bérlő e-mail-címét az adatlapján.';
  else if (!moveIn.emailConfigured) reason = 'Az e-mail küldés nincs beállítva.';
  mi('mi-send').disabled = !!reason;
  mi('mi-send-hint').textContent = reason || (r.sentAt ? 'Újra is kiküldheted, például ha változtak a tudnivalók.' : '');

  let protocolReason = '';
  if (dirty) protocolReason = 'Előbb mentsd el a módosítást.';
  else if (!(moveIn.protocolTenants || []).length) protocolReason = 'Rendelj bérlőt az ingatlanhoz a Bérlők oldalon.';
  mi('mi-protocol').disabled = !!protocolReason;
  mi('mi-protocol-hint').textContent = protocolReason;
}

function renderMoveIn() {
  mi('mi-rows').innerHTML = moveIn.items.map(moveInRowHtml).join('');
  if (!moveIn.items.length) addMoveInRow(false);
  mi('mi-sendable').checked = moveIn.sendable;
  renderMoveInSide();
}

function moveInChanged() {
  moveInState(moveInDirty() ? 'Nincs mentve' : '');
  renderMoveInSide();
}
mi('mi-rows').addEventListener('input', moveInChanged);
mi('mi-rows').addEventListener('change', moveInChanged);
mi('mi-rows').addEventListener('click', (e) => {
  const del = e.target.closest('.mi-del');
  if (!del) return;
  del.closest('tr').remove();
  if (!mi('mi-rows').querySelector('tr[data-row]')) addMoveInRow(false);
  moveInChanged();
});
mi('mi-add').addEventListener('click', () => addMoveInRow(true));
mi('mi-sendable').addEventListener('change', moveInChanged);
mi('mi-recipient').addEventListener('change', renderMoveInSide);

mi('mi-cancel-btn').addEventListener('click', () => {
  renderMoveIn();
  moveInState('');
});

mi('mi-save-btn').addEventListener('click', async () => {
  if (!moveInDirty()) return;
  const buttons = [mi('mi-save-btn'), mi('mi-cancel-btn')];
  buttons.forEach((b) => { b.disabled = true; });
  moveInState('Mentés…');
  try {
    const res = await apiFetch(`/api/properties/${propertyId}/move-in-info`, {
      method: 'PUT',
      body: JSON.stringify({ items: cleanMoveInItems(readMoveInRows()), sendable: mi('mi-sendable').checked }),
    });
    if (!res.ok) {
      moveInState((await res.json().catch(() => null))?.message || 'A mentés nem sikerült.', 'error');
      return;
    }
    moveIn = await res.json();
    renderMoveIn();
    moveInState('Mentve', 'ok');
  } catch {
    moveInState('A mentés nem sikerült.', 'error');
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
    renderMoveInSide();
  }
});

mi('mi-send').addEventListener('click', async () => {
  if (moveInDirty()) return;
  const r = moveInRecipient();
  if (!r?.email) return;
  const again = r.sentAt ? ` Egyszer már megkapta (${formatDate(r.sentAt)}).` : '';
  const ok = await uiConfirm(`Kiküldöd a beköltözési tudnivalókat e-mailben?\nCímzett: ${r.name} (${r.email}).${again}`,
    { title: 'Beköltözési tudnivalók kiküldése', confirmText: 'Kiküldés' });
  if (!ok) return;
  const btn = mi('mi-send');
  btn.disabled = true;
  moveInState('Küldés…');
  try {
    const res = await apiFetch(`/api/properties/${propertyId}/move-in-info/send`, { method: 'POST', body: JSON.stringify({ tenantId: r.tenantId }) });
    if (!res.ok) {
      moveInState('');
      await uiAlert((await res.json().catch(() => null))?.message || 'Az e-mailt nem sikerült elküldeni.', { title: 'Nem sikerült' });
      return;
    }
    moveIn = await res.json();
    moveInState('Kiküldve', 'ok');
  } catch {
    moveInState('');
    await uiAlert('Az e-mailt nem sikerült elküldeni. Ellenőrizd az internetkapcsolatot.', { title: 'Nem sikerült' });
  } finally {
    renderMoveInSide();
  }
});

// F-23: átadás-átvételi jegyzőkönyv be- vagy kiköltözéskor: mérőóra-állások, leltár (bútorok, eszközök), kulcsok,
// észrevételek; a „Jegyzőkönyv” oszlopban bepipált tudnivalók ellenőrzőlistaként kerülnek rá. A PDF a dokumentumok közé
// kerül, elkészülte után a dokumentum adatlapja nyílik meg (előnézet, letöltés, nyomtatás aláíráshoz). A leltár
// megmarad, a következő (pl. kiköltözési) jegyzőkönyv ebből indul.
function protocolDialog() {
  const tenants = moveIn.protocolTenants || [];
  const r = moveInRecipient();
  const sheet = property.sheet || {};
  const today = new Date();
  const dot = (d) => `${d.getFullYear()}. ${String(d.getMonth() + 1).padStart(2, '0')}. ${String(d.getDate()).padStart(2, '0')}.`;
  const meters = [
    ['Hidegvízóra', sheet.waterMeter, 'm³'], ['Melegvízóra', '', 'm³'], ['Hőmennyiségmérő', '', 'kWh'],
    ['Villanyóra', sheet.electricityMeter, 'kWh'], ['Gázóra', sheet.gasMeter, 'm³'],
  ];
  const invRow = (x = {}) => `<tr>
      <td><input type="text" class="pr-inv-name" maxlength="120" value="${escapeHtml(x.name || '')}" placeholder="pl. kanapé" aria-label="Megnevezés"></td>
      <td><input type="text" class="pr-inv-qty" maxlength="20" value="${escapeHtml(x.quantity || '')}" placeholder="1" aria-label="Darab"></td>
      <td><input type="text" class="pr-inv-cond" maxlength="200" value="${escapeHtml(x.condition || '')}" placeholder="pl. jó állapotú" aria-label="Állapot"></td>
      <td class="pr-del"><button class="icon-btn" type="button" data-del-row aria-label="Sor törlése"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#trash"/></svg></button></td>
    </tr>`;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <form class="modal modal-wide" novalidate>
      <div class="modal-head"><div><h2>Átadás-átvételi jegyzőkönyv</h2><p>Kitöltés után PDF készül, amit kinyomtatva mindkét fél aláír.</p></div>
        <button class="modal-close" type="button" data-x aria-label="Bezárás"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#x"/></svg></button></div>
      <div class="modal-body pr-body">
        <div class="form-error" data-err></div>
        <div class="pr-grid3">
          <div class="field"><label for="pr-kind">Alkalom</label><select id="pr-kind"><option value="MoveIn">Beköltözés</option><option value="MoveOut">Kiköltözés</option></select></div>
          <div class="field"><label for="pr-tenant">Bérlő</label><select id="pr-tenant">${tenants.map((t) => `<option value="${escapeHtml(t.tenantId)}"${r && r.tenantId === t.tenantId ? ' selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}</select></div>
          <div class="field"><label for="pr-date">Dátum</label><input type="text" id="pr-date" inputmode="numeric" autocomplete="off" value="${dot(today)}"></div>
        </div>
        <h3 class="pr-h">Mérőóra-állások</h3>
        <table class="pr-table"><thead><tr><th>Mérőóra</th><th>Gyári szám</th><th>Állás</th><th></th></tr></thead><tbody id="pr-meters">${meters.map(([n, serial, unit]) => `<tr>
          <td><input type="text" class="pr-m-name" maxlength="80" value="${escapeHtml(n)}" aria-label="Mérőóra"></td>
          <td><input type="text" class="pr-m-serial" maxlength="80" value="${escapeHtml(serial || '')}" aria-label="Gyári szám"></td>
          <td><input type="text" class="pr-m-reading" maxlength="40" inputmode="decimal" aria-label="Állás"></td>
          <td class="pr-unit"><input type="text" class="pr-m-unit" maxlength="10" value="${escapeHtml(unit)}" aria-label="Mértékegység"></td></tr>`).join('')}</tbody></table>
        <p class="hint">Csak a kitöltött (állással vagy gyári számmal megadott) mérőórák kerülnek a jegyzőkönyvre.</p>
        <h3 class="pr-h">Leltár (bútorok, eszközök)</h3>
        <table class="pr-table"><thead><tr><th>Megnevezés</th><th>Darab</th><th>Állapot, megjegyzés</th><th></th></tr></thead><tbody id="pr-inv">${(moveIn.inventory?.length ? moveIn.inventory : [{}]).map(invRow).join('')}</tbody></table>
        <button class="btn btn-secondary btn-sm" type="button" id="pr-inv-add"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><use href="assets/icons/icons.svg#plus"/></svg>Sor hozzáadása</button>
        ${moveIn.inventory?.length ? '<p class="hint">A leltár az előző jegyzőkönyvből töltődött be; írd át, ami változott.</p>' : ''}
        <div class="field pr-gap"><label for="pr-keys">Kulcsok, belépők</label><input type="text" id="pr-keys" maxlength="500" placeholder="pl. 2 db bejárati ajtó, 1 db kapu, 1 db postaláda"></div>
        <div class="field"><label for="pr-notes">Észrevételek</label><textarea id="pr-notes" rows="3" maxlength="2000" placeholder="pl. a nappali falán kisebb karcolás"></textarea></div>
        ${moveIn.items.some((i) => i.inChecklist) ? '<p class="hint">A „Jegyzőkönyv” oszlopban bepipált tudnivalók ellenőrzőlistaként szintén rákerülnek.</p>' : ''}
      </div>
      <div class="modal-footer"><button class="btn btn-secondary" type="button" data-x>Mégse</button><button class="btn btn-primary" type="submit" data-save>Jegyzőkönyv készítése</button></div>
    </form>`;
  document.body.appendChild(overlay);
  const $o = (sel) => overlay.querySelector(sel);
  const setDate = () => {
    const t = tenants.find((x) => x.tenantId === $o('#pr-tenant').value);
    if ($o('#pr-kind').value === 'MoveIn' && t?.moveInDate) { const [y, m, d] = t.moveInDate.split('-'); $o('#pr-date').value = `${y}. ${m}. ${d}.`; }
    else $o('#pr-date').value = dot(today);
  };
  setDate();
  $o('#pr-kind').addEventListener('change', setDate);
  $o('#pr-tenant').addEventListener('change', setDate);
  $o('#pr-inv-add').addEventListener('click', () => { $o('#pr-inv').insertAdjacentHTML('beforeend', invRow()); $o('#pr-inv tr:last-child .pr-inv-name').focus(); });
  $o('#pr-inv').addEventListener('click', (e) => { if (e.target.closest('[data-del-row]')) e.target.closest('tr').remove(); });
  requestAnimationFrame(() => overlay.classList.add('open'));
  const close = () => { overlay.classList.remove('open'); setTimeout(() => overlay.remove(), 200); };
  overlay.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', close));
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  $o('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fail = (m) => { $o('[data-err]').textContent = m; $o('[data-err]').classList.add('show'); $o('.pr-body').scrollTop = 0; };
    const m = /^(\d{4})[.\-/ ]\s*(\d{1,2})[.\-/ ]\s*(\d{1,2})\.?$/.exec($o('#pr-date').value.trim());
    if (!m) { fail('A dátumot ÉÉÉÉ. HH. NN. alakban add meg.'); return; }
    const val = (row, cls) => row.querySelector(cls).value.trim();
    const body = {
      tenantId: $o('#pr-tenant').value,
      kind: $o('#pr-kind').value,
      date: `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`,
      meters: [...overlay.querySelectorAll('#pr-meters tr')].map((row) => ({ name: val(row, '.pr-m-name'), serial: val(row, '.pr-m-serial') || null, reading: val(row, '.pr-m-reading') || null, unit: val(row, '.pr-m-unit') || null })),
      inventory: [...overlay.querySelectorAll('#pr-inv tr')].map((row) => ({ name: val(row, '.pr-inv-name'), quantity: val(row, '.pr-inv-qty') || null, condition: val(row, '.pr-inv-cond') || null })).filter((x) => x.name),
      keys: $o('#pr-keys').value.trim() || null,
      notes: $o('#pr-notes').value.trim() || null,
    };
    $o('[data-save]').disabled = true;
    try {
      const res = await apiFetch(`/api/properties/${propertyId}/move-in-info/protocol`, { method: 'POST', body: JSON.stringify(body) });
      if (!res.ok) { fail(errorMessage(res, await readJson(res), 'A jegyzőkönyvet nem sikerült elkészíteni.')); return; }
      const { documentId } = await res.json();
      window.location.href = `document-detail.html?id=${encodeURIComponent(documentId)}&from=property:${encodeURIComponent(propertyId)}`;
    } catch {
      fail('A jegyzőkönyvet nem sikerült elkészíteni. Ellenőrizd az internetkapcsolatot.');
    } finally {
      $o('[data-save]').disabled = false;
    }
  });
}

mi('mi-protocol').addEventListener('click', () => {
  if (moveInDirty()) return;
  protocolDialog();
});

async function loadMoveIn() {
  const res = await apiFetch(`/api/properties/${propertyId}/move-in-info`);
  if (!res.ok) return;
  moveIn = await res.json();
  renderMoveIn();
}

// ---------- fülek ----------

function activateTab(name) {
  // Összevont fülek: a „Bérlő és szerződés” és a „Tulajdonosok” az Adatok, a Rezsi, a Befizetések és a Bizonylatok a
  // Pénzügyek alá került (F-58, F-59); a régi nevek (link, megjegyzett fül) a megfelelő szakaszra visznek.
  // F-66, F-67: a Bizonylatok külön fül, a beállítások (szerződés, ismétlődő rezsitételek, beköltözés) a Beállítások fülön.
  const section = { utility: 'pd-rezsi', payments: 'pd-befizetesek' }[name];
  if (name === 'tenant' || name === 'owners') name = 'data';
  if (section) name = 'finance';
  document.querySelectorAll('.record-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.record-tab-pane').forEach((p) => { p.hidden = p.dataset.pane !== name; });
  try { localStorage.setItem('propertyDetailTab', name); } catch { /* privát mód: nem baj */ }
  if (name === 'data') layoutMasonry();
  document.querySelectorAll('textarea.iinput-auto').forEach(autosize); // a rejtett fülön nem mérhető
  if (name === 'log') loadLog();
  // A Pénzügyek fül: a rezsi csempék és (az első megnyitáskor) a Befizetések.
  if (name === 'finance') {
    renderUtility();
    if (!paymentsView) {
      paymentsView = PaymentsView.mount(document.getElementById('payments-body'), { propertyId });
      document.getElementById('payments-body').addEventListener('payments-changed', () => load());
    }
    if (section) requestAnimationFrame(() => document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
}
let paymentsView = null;
document.querySelectorAll('.record-tab').forEach((b) => b.addEventListener('click', () => activateTab(b.dataset.tab)));
document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-goto]');
  if (go) { e.preventDefault(); activateTab(go.dataset.goto); }
});
// Új rezsi alapból a következő bizonylat rezsi-hónapjára (annak a bizonylatára kerül).
document.getElementById('add-utility').addEventListener('click', () => window.openUtility(utilityYear, utilityMonth));

// ---------- masonry: a panelek a mindenkori legrövidebb oszlopba kerülnek ----------

function layoutMasonry() {
  const grid = document.getElementById('masonry');
  const panels = [...grid.querySelectorAll(':scope > .panel, :scope > .masonry-col > .panel')];
  const cols = Math.max(1, Math.min(3, Math.floor(grid.clientWidth / 330)));
  grid.querySelectorAll('.masonry-col').forEach((c) => c.remove());
  grid.classList.add('is-laid-out');
  grid.style.setProperty('--cols', cols);
  const columns = Array.from({ length: cols }, () => {
    const col = document.createElement('div');
    col.className = 'masonry-col';
    grid.appendChild(col);
    return col;
  });
  panels.forEach((panel) => {
    const shortest = columns.reduce((a, b) => (a.offsetHeight <= b.offsetHeight ? a : b));
    shortest.appendChild(panel);
  });
}
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layoutMasonry, 120); });

// ---------- fejléc-műveletek ----------

// „···” menü: Inaktiválás / Aktiválás, Ingatlan törlése.
const moreBtn = document.getElementById('more-btn');
const moreMenu = document.getElementById('more-menu');
const setMenu = (open) => { moreMenu.hidden = !open; moreBtn.setAttribute('aria-expanded', String(open)); };
moreBtn.addEventListener('click', (e) => { e.stopPropagation(); setMenu(moreMenu.hidden); });
document.addEventListener('click', (e) => { if (!moreMenu.hidden && !e.target.closest('.pd-more')) setMenu(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
moreMenu.addEventListener('click', () => setMenu(false));

document.getElementById('create-invoice-btn').addEventListener('click', () => openInvoiceCreateDialog({ propertyId }));
// Bizonylat készítése / újrapróbálás / törlés után az adatlap (bizonylatok, összegzés, rezsi-zárolás) frissül.
document.addEventListener('invoices-changed', () => load());

document.getElementById('toggle-active-btn').addEventListener('click', async () => {
  if (property.isActive && !(await uiConfirm('Inaktív ingatlanra nem megy ki automatikus bizonylat. Biztosan inaktiválod?', { title: 'Inaktiválás', confirmText: 'Inaktiválás' }))) return;
  const error = await save({ ...structuredClone(property), isActive: !property.isActive });
  if (error) showError(error);
});

document.getElementById('delete-btn').addEventListener('click', async () => {
  if (!(await uiConfirm(`Biztosan törlöd ezt az ingatlant: „${property.name}”? Ez nem vonható vissza.`, { title: 'Törlés', confirmText: 'Törlés', danger: true }))) return;
  const res = await apiFetch(`/api/properties/${propertyId}`, { method: 'DELETE' });
  if (res.ok || res.status === 204) {
    ChangeGuard.allowLeave();
    location.href = 'properties.html';
    return;
  }
  showError(errorMessage(res, await readJson(res), 'Nem sikerült törölni az ingatlant (lehet, hogy már van hozzá bizonylat).'));
});

// ---------- tulajdonosok szerkesztése ----------

function ownerRowHtml(ownerId, share) {
  return `<div class="owner-row">
    <select class="owner-select" aria-label="Tulajdonos"><option value="">Válassz…</option>${allOwners
      .map((o) => `<option value="${o.id}"${o.id === ownerId ? ' selected' : ''}>${escapeHtml(o.name)}</option>`).join('')}</select>
    <input type="text" class="owner-share" placeholder="pl. 1/2" aria-label="Tulajdoni hányad" value="${escapeHtml(share || '')}">
    <button class="icon-btn danger" type="button" title="Eltávolítás" aria-label="Eltávolítás" onclick="this.parentElement.remove()">${ICON('trash')}</button>
  </div>`;
}

document.getElementById('edit-owners-btn').addEventListener('click', async () => {
  if (!allOwners.length) allOwners = await (await apiFetch('/api/owners')).json();
  const rows = document.getElementById('owner-rows');
  rows.innerHTML = property.owners.length
    ? property.owners.map((o) => ownerRowHtml(o.ownerId, o.share)).join('')
    : ownerRowHtml('', '');
  document.getElementById('owners-error').classList.remove('show');
  document.getElementById('owners-overlay').classList.add('open');
});
document.getElementById('add-owner-row').addEventListener('click', () => {
  document.getElementById('owner-rows').insertAdjacentHTML('beforeend', ownerRowHtml('', ''));
});
document.querySelectorAll('[data-close-owners]').forEach((b) => b.addEventListener('click', () => {
  document.getElementById('owners-overlay').classList.remove('open');
}));
document.getElementById('save-owners-btn').addEventListener('click', async () => {
  const owners = [...document.querySelectorAll('#owner-rows .owner-row')]
    .map((row) => ({ ownerId: row.querySelector('.owner-select').value, share: row.querySelector('.owner-share').value.trim() || null }))
    .filter((o) => o.ownerId);
  const error = await save({ ...structuredClone(property), owners });
  if (error) {
    const el = document.getElementById('owners-error');
    el.textContent = error;
    el.classList.add('show');
    return;
  }
  document.getElementById('owners-overlay').classList.remove('open');
  renderOwners();
  layoutMasonry();
});

// ---------- dokumentumok ----------

// A fül egyszer épül fel (az első betöltéskor); a bérlő-választóban az ingatlan bérlői, a jelenlegi elöl.
let documentsMounted = false;
function mountPropertyDocuments() {
  if (documentsMounted) return;
  documentsMounted = true;
  mountDocuments({
    scope: { propertyId },
    container: '#documents-body',
    count: '#count-documents',
    uploadButton: '#upload-doc',
    links: async (doc) => {
      const current = currentTenant();
      const tenants = [...property.tenants].sort((a, b) => (a === current ? -1 : b === current ? 1 : (b.moveInDate || '').localeCompare(a.moveInDate || '')));
      const options = tenants.map((t) => ({ value: t.id, label: t === current ? `${t.name} (jelenlegi)` : t.name }));
      if (doc?.tenantId && !options.some((o) => o.value === doc.tenantId)) options.push({ value: doc.tenantId, label: doc.tenantName });
      return [{ key: 'tenantId', label: 'Bérlőhöz is tartozik', options, value: '', hint: 'Pl. bérleti szerződésnél: így a bérlő adatlapján is megjelenik.' }];
    },
  });
}

// ---------- betöltés ----------

async function loadUtility() {
  const res = await apiFetch(`/api/properties/${propertyId}/utility-costs`);
  utilityEntries = res.ok ? await res.json() : [];
  utilityGridRow = null; // a hónapok állapota is változhatott
  renderUtility();
  renderOverview();
}

async function load() {
  const [pRes, iRes, uRes, cRes, payRes, oRes] = await Promise.all([
    apiFetch(`/api/properties/${propertyId}`),
    apiFetch(`/api/properties/${propertyId}/invoices`),
    apiFetch(`/api/properties/${propertyId}/utility-costs`),
    company ? null : apiFetch('/api/company'),
    apiFetch(`/api/payments-overview?propertyId=${encodeURIComponent(propertyId)}`),
    allOwners.length ? null : apiFetch('/api/owners'),
  ]);
  if (cRes?.ok) company = await cRes.json();
  if (oRes?.ok) allOwners = await oRes.json();
  paymentsData = payRes.ok ? await payRes.json() : null;
  if (pRes.status === 404) {
    document.getElementById('p-name').textContent = 'Nincs ilyen ingatlan';
    showProblemState({ title: 'Ez az ingatlan nem található', text: 'Lehet, hogy törölték, vagy hibás a hivatkozás.', backHref: 'properties.html', backLabel: 'Vissza az ingatlanokhoz' });
    return;
  }
  property = await pRes.json();
  invoices = iRes.ok ? await iRes.json() : [];
  // A jelenlegi bérlő egyenlege a bérlők végpontjáról jön (az ingatlan adatlapja nem számolja).
  const tenantNow = currentTenant();
  if (tenantNow) {
    const tRes = await apiFetch(`/api/tenants/${tenantNow.id}`);
    if (tRes.ok) tenantNow.balance = (await tRes.json()).balance;
  }
  utilityEntries = uRes.ok ? await uRes.json() : [];

  renderHeader();
  renderPanels();
  renderComputed();
  renderInvoices();
  renderTenantsTab();

  // Első betöltéskor a megjegyzett (vagy a címben #fülnév alakban megadott) fül nyílik; újratöltéskor a mostani marad.
  const current = document.querySelector('.record-tab.active')?.dataset.tab;
  let tab = current || 'overview';
  if (!current) {
    try { tab = localStorage.getItem('propertyDetailTab') || tab; } catch { /* nem baj */ }
    const tabs = ['overview', 'finance', 'utility', 'invoices', 'payments', 'tenant', 'owners', 'data', 'documents', 'log', 'settings']; // régi nevek → összevont fülek
    if (tabs.includes(location.hash.slice(1))) tab = location.hash.slice(1);
    if (!tabs.includes(tab)) tab = 'overview';
  }
  activateTab(tab);
  mountPropertyDocuments();
  loadMoveIn();
  loadUtilityItems();
}

load();

// „+ Rezsi felvétele” után a rezsi és az áttekintés frissül.
window.addEventListener('utility-saved', () => location.reload());

// ---------- F-21: Ingatlannapló ----------
// Automatikus események (be-/kiköltözés, díjváltozás, jegyzőkönyv, költség, felszólítás) és kézi bejegyzések; csak a
// kézi bejegyzés törölhető.
let logData = null;
async function loadLog() {
  const res = await apiFetch(`/api/properties/${propertyId}/log`);
  if (!res.ok) { document.getElementById('log-body').innerHTML = '<div class="panel-empty">Nem sikerült betölteni a naplót.</div>'; return; }
  logData = await res.json();
  const body = document.getElementById('log-body');
  if (!logData.events.length) { body.innerHTML = '<div class="panel-empty">Még nincs esemény. A „Bejegyzés” gombbal vehetsz fel.</div>'; return; }
  body.innerHTML = `<div class="log-list">${logData.events.map((e) => `
    <div class="log-row">
      <div class="log-date">${formatDate(e.date)}</div>
      <div class="log-main">
        <div class="log-title">${e.link ? `<a class="link" href="${escapeHtml(e.link)}">${escapeHtml(e.title)}</a>` : escapeHtml(e.title)}</div>
        ${e.note ? `<div class="log-note">${escapeHtml(e.note)}</div>` : ''}
      </div>
      <span class="status-tag ${e.manual ? 'ok' : 'inactive'}">${escapeHtml(e.category)}</span>
      <div class="log-act">${e.manual ? `<button class="icon-btn danger" type="button" data-del-log="${escapeHtml(e.id)}" title="Törlés" aria-label="Bejegyzés törlése"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#trash"/></svg></button>` : ''}</div>
    </div>`).join('')}</div>`;
}
document.getElementById('log-body').addEventListener('click', async (e) => {
  const id = e.target.closest('[data-del-log]')?.dataset.delLog;
  if (!id) return;
  if (!(await uiConfirm('Biztosan törlöd ezt a naplóbejegyzést?', { title: 'Bejegyzés törlése', confirmText: 'Törlés', danger: true }))) return;
  const res = await apiFetch(`/api/properties/${propertyId}/log/${id}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 204) { await uiAlert('Nem sikerült törölni.', { title: 'Törlés' }); return; }
  loadLog();
});
document.getElementById('log-add').addEventListener('click', async () => {
  if (!logData) await loadLog();
  const today = new Date();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <form class="modal" novalidate>
      <div class="modal-head"><div><h2>Naplóbejegyzés</h2><p>Fontos esemény az ingatlan életében.</p></div>
        <button class="modal-close" type="button" data-x aria-label="Bezárás"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#x"/></svg></button></div>
      <div class="modal-body">
        <div class="form-error" data-err></div>
        <div class="field"><label for="lg-date">Dátum</label><input type="text" id="lg-date" inputmode="numeric" autocomplete="off" value="${today.getFullYear()}. ${String(today.getMonth() + 1).padStart(2, '0')}. ${String(today.getDate()).padStart(2, '0')}."></div>
        <div class="field"><label for="lg-cat">Kategória</label><select id="lg-cat">${(logData?.categories || ['Egyéb']).map((c) => `<option>${escapeHtml(c)}</option>`).join('')}</select></div>
        <div class="field"><label for="lg-title">Megnevezés</label><input type="text" id="lg-title" maxlength="200" placeholder="pl. Szerződés meghosszabbítva 2027. 12. 31-ig"></div>
        <div class="field"><label for="lg-note">Megjegyzés</label><textarea id="lg-note" rows="3" maxlength="1000"></textarea></div>
      </div>
      <div class="modal-footer"><button class="btn btn-secondary" type="button" data-x>Mégse</button><button class="btn btn-primary" type="submit">Mentés</button></div>
    </form>`;
  document.body.appendChild(overlay);
  const $o = (sel) => overlay.querySelector(sel);
  requestAnimationFrame(() => { overlay.classList.add('open'); $o('#lg-title').focus(); });
  const close = () => { overlay.classList.remove('open'); setTimeout(() => overlay.remove(), 200); };
  overlay.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', close));
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  $o('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fail = (m) => { $o('[data-err]').textContent = m; $o('[data-err]').classList.add('show'); };
    const m = /^(\d{4})[.\-/ ]\s*(\d{1,2})[.\-/ ]\s*(\d{1,2})\.?$/.exec($o('#lg-date').value.trim());
    if (!m) { fail('A dátumot ÉÉÉÉ. HH. NN. alakban add meg.'); return; }
    if (!$o('#lg-title').value.trim()) { fail('Add meg az esemény megnevezését.'); return; }
    const res = await apiFetch(`/api/properties/${propertyId}/log`, {
      method: 'POST',
      body: JSON.stringify({ date: `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`, category: $o('#lg-cat').value, title: $o('#lg-title').value.trim(), note: $o('#lg-note').value.trim() || null }),
    });
    if (!res.ok) { fail(errorMessage(res, await readJson(res), 'Nem sikerült menteni.')); return; }
    close();
    loadLog();
  });
});
