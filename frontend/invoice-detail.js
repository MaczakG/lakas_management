// A bizonylat adatlapja: adatok, tételek, kapcsolódó bizonylatok (ugyanannak az ingatlannak ugyanarra az időszakra:
// az eredeti, a sztornója, az új bizonylat), és a PDF előnézete (alapból 60%). Műveletek: PDF letöltése, újrapróbálás
// (sikertelennél), sztornózás (aktív, kiállított bizonylatnál). A ?from= paraméter: bundles | property:<id> |
// tenant:<id> | owner:<id> — a morzsamenühöz.
const invoiceId = new URLSearchParams(location.search).get('id');
if (!invoiceId) location.replace('invoice-bundles.html');
const fromParam = new URLSearchParams(location.search).get('from') || '';

// A bérlő által levont SZJA sora (ld. InvoiceGenerationService.SzjaLabel).
const SZJA_LABEL = 'SZJA levonás (15%)';
const STATUS_LABELS = { Sent: 'Kiküldve', Generated: 'Nem küldött', Failed: 'Sikertelen' };
let invoice = null;
let detail = null;

const $ = (id) => document.getElementById(id);
const preview = Docs.createPreview($('pv-stage'), { onInfo: renderPreviewHead });

function showError(message) {
  const el = $('load-error');
  el.textContent = message;
  el.classList.add('show');
}

const periodText = (i) => `${i.periodYear}. ${MONTH_NAMES[i.periodMonth - 1].toLowerCase()}`;

function crumbs() {
  const [kind, id] = fromParam.split(':');
  const back = {
    property: ['Ingatlanok', 'properties.html', `property-detail.html?id=${encodeURIComponent(id)}#invoices`, invoice.propertyName],
    tenant: ['Bérlők', 'tenants.html', `tenant-detail.html?id=${encodeURIComponent(id)}#invoices`, invoice.tenantName],
    owner: ['Tulajdonosok', 'owners.html', `owner-detail.html?id=${encodeURIComponent(id)}#invoices`, null],
  }[kind];
  if (back && id) {
    return `<li><a href="${back[1]}">${back[0]}</a></li>${back[3] ? `<li><a href="${back[2]}">${escapeHtml(back[3])}</a></li>` : `<li><a href="${back[2]}">Adatlap</a></li>`}<li><a href="${back[2]}">Bizonylatok</a></li>`;
  }
  return `<li><a href="invoice-bundles.html">Bizonylatok</a></li><li>${invoice.periodYear}. ${MONTH_NAMES[invoice.periodMonth - 1]}</li>`;
}

// Fizetettség: teljes (dátummal), részben (befizetve / hátralék) vagy nincs; alatta a befizetések.
function paidHtml() {
  if (invoice.cancelsInvoiceId) return '<span class="dim">–</span>';
  const paid = Number(invoice.paidAmount) || 0;
  const list = (detail.payments || []).map((p) => `<small class="prop-sub">${formatDate(p.date)}: ${formatCurrency(p.amount)}${p.note ? `, ${escapeHtml(p.note)}` : ''}</small>`).join('');
  if (invoice.paidAt) return `<b>${formatDate(invoice.paidAt)}</b> <span class="dim">${formatCurrency(paid)}</span>${list}`;
  if (paid > 0) return `<b>${formatCurrency(paid)}</b> <span class="dim">befizetve, hátralék ${formatCurrency(invoiceRemaining(invoice))}</span>${list}`;
  return '<span class="dim">Nincs fizetve</span>';
}

function render() {
  document.title = `${invoice.number} | Lakáskezelő`;
  $('crumbs').innerHTML = crumbs();
  $('i-number').textContent = invoice.cancelsInvoiceId ? `${invoice.number} (sztornó)` : invoice.number;
  $('i-status').innerHTML = invoiceStatusTag(invoice, STATUS_LABELS);
  $('i-sub').innerHTML = [
    `<a class="link" href="property-detail.html?id=${encodeURIComponent(invoice.propertyId)}">${escapeHtml(invoice.propertyName)}</a>`,
    invoice.tenantName ? escapeHtml(invoice.tenantName) : null,
    periodText(invoice),
  ].filter(Boolean).join('<span class="sep"></span>');

  const active = invoiceIsActive(invoice);
  $('download-btn').hidden = invoice.status === 'Failed';
  $('retry-btn').hidden = !(active && invoice.status === 'Failed');
  $('cancel-btn').hidden = !(active && invoice.status !== 'Failed');
  $('paid-btn').hidden = !invoiceCanBePaid(invoice);
  $('unpaid-btn').hidden = !(Number(invoice.paidAmount) > 0);

  const original = detail.related.find((r) => r.id === invoice.cancelsInvoiceId);
  const storno = detail.related.find((r) => r.cancelsInvoiceId === invoice.id);
  const link = (r) => `<a class="link mono" href="${invoiceDetailUrl(r, fromParam)}">${escapeHtml(r.number)}</a>`;
  const rows = [
    detailRow('Sorszám', `<span class="mono">${escapeHtml(invoice.number)}</span>`),
    detailRow('Bizonylat', (() => {
      const provider = { Billingo: 'Billingo', Szamlazzhu: 'Számlázz.hu' }[invoice.provider];
      const kind = provider ? `számla (${provider})` : 'bizonylat';
      return invoice.cancelsInvoiceId
        ? `Sztornó ${kind}${original ? `<small class="prop-sub">a(z) ${link(original)} sztornója</small>` : ''}`
        : (provider ? `Számla, kiállítva: ${provider}` : 'Számviteli bizonylat');
    })()),
    detailRow('Állapot', invoiceStatusTag(invoice, STATUS_LABELS)),
    detailRow('Ingatlan', `<a class="link" href="property-detail.html?id=${encodeURIComponent(invoice.propertyId)}">${escapeHtml(invoice.propertyName)}</a>`),
    detailRow('Bérlő', escapeHtml(invoice.tenantName || '–')),
    detailRow('Időszak', periodText(invoice)),
    detailRow('Kiállítva', formatDate(invoice.issuedAt)),
    detailRow('Fizetési határidő', formatDate(invoice.dueDate)),
    detailRow('Fizetve', paidHtml()),
    detailRow('Kiküldve', invoice.sentAt ? Docs.formatDateTime(invoice.sentAt) : '<span class="dim">–</span>'),
    detailRow('Összeg', `<b>${formatCurrency(invoice.amountTotal)}</b>`),
  ];
  if (invoice.cancelledAt) {
    rows.push(detailRow('Sztornózva', `${Docs.formatDateTime(invoice.cancelledAt)}${detail.cancelledByName ? `<small class="prop-sub">${escapeHtml(detail.cancelledByName)}</small>` : ''}${storno ? `<small class="prop-sub">sztornó: ${link(storno)}</small>` : ''}`));
  }
  // A rezsitételek csatolmányai: kimentek-e a bizonylat levelével.
  if (invoice.attachmentsAvailable > 0) {
    const all = invoice.attachmentsAvailable;
    const sent = invoice.attachmentsSent;
    rows.push(detailRow('Mellékletek', sent >= all
      ? `<span class="status-tag ok">${all} db elküldve</span>`
      : sent > 0
        ? `<span class="status-tag missing">${all} db-ból ${sent} ment ki</span><span class="dim">, a többi nem fért a levélbe</span>`
        : `<span class="status-tag inactive">${all} db, nem lett elküldve</span>`));
  }
  if (invoice.errorMessage) rows.push(detailRow('Hiba', `<span class="inv-error">${escapeHtml(invoice.errorMessage)}</span>`));
  if (detail.rentConversionNote) rows.push(detailRow('Árfolyam', `<span class="inv-note">${escapeHtml(detail.rentConversionNote)}</span>`));
  $('props').innerHTML = rows.join('');

  // A bérlő által levont SZJA nem tétel: a bizonylat a teljes összegről szól (a PDF-en is), a levonás és az
  // átutalandó összeg (= a bizonylat nyilvántartott összege) a végösszeg alatt áll.
  // F-41: az előző egyenleg (kiállításkori) tájékoztatásul, és a fizetendő összesen — a bizonylat összegének nem része.
  const prevBalanceRows = () => {
    const prev = Number(invoice.previousBalance || 0);
    if (!prev || invoice.cancelsInvoiceId) return '';
    return `<tr class="inv-sub"><td>Előző egyenleg (${prev > 0 ? 'hátralék' : 'túlfizetés'}, tájékoztató)</td><td class="num">${prev > 0 ? '' : '− '}${formatCurrency(Math.abs(prev))}</td></tr>
      <tr class="inv-total"><td>Fizetendő összesen</td><td class="num">${formatCurrency(Math.max(0, Number(invoice.amountTotal) + prev))}</td></tr>`;
  };
  const isSzja = (l) => l.label === SZJA_LABEL;
  const items = invoice.lines.filter((l) => !isSzja(l));
  const szja = invoice.lines.filter(isSzja).reduce((sum, l) => sum + Number(l.amount), 0);
  const gross = items.reduce((sum, l) => sum + Number(l.amount), 0);
  $('lines').innerHTML = invoice.lines.length ? `<table>
    <thead><tr><th>Tétel</th><th class="num">Összeg</th></tr></thead>
    <tbody>${items.map((l) => `<tr><td>${escapeHtml(l.label)}</td><td class="num">${formatCurrency(l.amount)}</td></tr>`).join('')}
      <tr class="inv-total"><td>Összesen</td><td class="num">${formatCurrency(szja ? gross : invoice.amountTotal)}</td></tr>
      ${szja ? `<tr class="inv-sub"><td>A bérlő által levont és befizetett SZJA</td><td class="num">${formatCurrency(szja)}</td></tr>
      <tr class="inv-total"><td>Átutalandó tárgyhóra vonatkozóan</td><td class="num">${formatCurrency(invoice.amountTotal)}</td></tr>` : ''}
      ${prevBalanceRows()}</tbody></table>`
    : '<div class="panel-empty">Nincsenek tételek.</div>';

  $('related-panel').hidden = !detail.related.length;
  $('count-related').textContent = detail.related.length || '';
  $('related').innerHTML = detail.related.map((r) => `
    <a class="inv-related-row" href="${invoiceDetailUrl(r, fromParam)}">
      <span class="mono">${escapeHtml(r.number)}</span>
      <span class="inv-related-meta">${formatDate(r.issuedAt)} · ${formatCurrency(r.amountTotal)}</span>
      ${invoiceStatusTag(r, STATUS_LABELS)}
    </a>`).join('');
}

function renderPreviewHead(info) {
  const bits = [escapeHtml(`${invoice?.number || ''}.pdf`)];
  if (info.pages) bits.push(`${info.pages} oldal`);
  $('pv-title').innerHTML = bits.join('<span class="sep"></span>');
  $('pv-zoom').hidden = !info.zoomable;
  $('zoom-val').textContent = `${Math.round(info.zoom * 100)}%`;
}
$('zoom-in').addEventListener('click', () => preview.zoomIn());
$('zoom-out').addEventListener('click', () => preview.zoomOut());
$('zoom-val').addEventListener('click', () => preview.reset());

function showPdf() {
  if (invoice.status === 'Failed') {
    $('pv-title').textContent = 'Előnézet';
    $('pv-stage').innerHTML = `<div class="dv-message">${Docs.ICO('triangle-alert')}<h3>A bizonylat nem készült el</h3><p></p></div>`;
    $('pv-stage').querySelector('p').textContent = invoice.errorMessage || 'Próbáld újra az Újrapróbálás gombbal.';
    return;
  }
  preview.showFile(
    { name: invoice.number, fileName: `${invoice.number}.pdf`, contentType: 'application/pdf' },
    async () => {
      const res = await fetch(`${API_BASE}/api/invoices/${invoiceId}/pdf`, { headers: authHeaders() });
      if (res.status === 401) { clearAuth(); location.href = 'login.html'; throw new Error('Nincs érvényes munkamenet.'); }
      if (!res.ok) throw new Error((await readJson(res)).message || 'Nem sikerült betölteni a PDF-et.');
      return res.blob();
    },
    () => downloadFile(`/api/invoices/${invoiceId}/pdf`, `${invoice.number}.pdf`));
}

$('download-btn').addEventListener('click', () => downloadFile(`/api/invoices/${invoiceId}/pdf`, `${invoice.number}.pdf`));
$('retry-btn').addEventListener('click', () => invoiceRetry(invoice.propertyId, invoice.periodYear, invoice.periodMonth, invoice.propertyName));
$('paid-btn').addEventListener('click', () => invoiceMarkPaid(invoice));
$('unpaid-btn').addEventListener('click', () => invoiceUnmarkPaid(invoice.id, invoice.number));
$('cancel-btn').addEventListener('click', () => invoiceCancel(invoice.id, invoice.number, invoice.status === 'Sent'));
document.addEventListener('invoices-changed', () => load());

async function load() {
  const res = await apiFetch(`/api/invoices/${invoiceId}`);
  if (res.status === 404) {
    $('i-number').textContent = 'Nem található';
    showProblemState({ title: 'Ez a bizonylat nem található', text: 'Lehet, hogy törölték, vagy hibás a hivatkozás.', backHref: 'dashboard.html', backLabel: 'Vissza a Vezérlőpultra' });
    return;
  }
  if (!res.ok) { showError(errorMessage(res, await readJson(res), 'Nem sikerült betölteni a bizonylatot.')); return; }
  detail = await res.json();
  const changed = !invoice || invoice.status !== detail.invoice.status;  // a PDF csak állapotváltáskor töltődik újra
  invoice = detail.invoice;
  render();
  if (changed) showPdf();
}

load();
