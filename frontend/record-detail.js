// Közös építőkövek az adatlapokhoz (bérlő, tulajdonos) — az ingatlan-adatlap (property-detail.js) mintájára:
// popupban szerkeszthető kártyák (card-editor.js), panelek rácsa, fülek és a
// bizonylatok táblája.
const DETAIL_ICON = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><use href="assets/icons/icons.svg#${id}"/></svg>`;
const DETAIL_INVOICE_STATUS = { Sent: 'Kiküldve', Generated: 'Nem küldött', Failed: 'Sikertelen' };

// Helyben szerkeszthető mezők egy rekordon. getRecord(): az aktuális rekord; save(draft): elmenti a módosított
// másolatot, és hibánál az üzenetet adja vissza (különben null).
// Mező: { path, label, type?: 'text'|'email'|'textarea'|'select'|'date'|'number', options?: [{value,label}],
//         required?, placeholder?, wide?, multiple? (e-mail: több cím vesszővel elválasztva),
//         wrap? (egysoros szöveg, ami keskeny oszlopban több sorba törik, pl. cím) }
function createInlineEditor({ getRecord, save }) {
  const idOf = (field) => `f-${field.path.replace(/\./g, '-')}`;
  const get = (path) => path.split('.').reduce((o, k) => o?.[k], getRecord());
  const set = (target, path, value) => {
    const keys = path.split('.');
    const last = keys.pop();
    keys.reduce((o, k) => o[k], target)[last] = value;
  };
  const shown = (field, value) => {
    if (value == null) return '';
    if (field.type === 'date') { const [y, m, d] = String(value).split('-'); return `${y}. ${m}. ${d}.`; }
    if (field.type === 'number') return String(value).replace('.', ',');
    if (field.type === 'email' && field.multiple) return splitEmails(value).join(',\n');   // soronként egy cím
    return String(value);
  };

  function renderField(field) {
    const value = get(field.path);
    const id = idOf(field);
    let control;
    if (field.type === 'select') {
      control = `<select class="iinput" id="${id}">${field.required ? '' : '<option value="">Nincs megadva</option>'}${field.options
        .map((o) => `<option value="${escapeHtml(o.value)}"${String(o.value) === String(value ?? '') ? ' selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}</select>`;
    } else if (field.type === 'email' && field.multiple) {
      // Több cím nem fér ki egy sorban: a mező a tartalmához nő (ld. autosize).
      control = `<textarea class="iinput iinput-auto" id="${id}" rows="1" inputmode="email" spellcheck="false" autocomplete="off" placeholder="${escapeHtml(field.placeholder || '–')}">${escapeHtml(shown(field, value))}</textarea>`;
    } else if (field.wrap) {
      // Hosszabb szöveg (pl. cím): egysoros érték, de keskeny oszlopban több sorba törik, hogy ne vágódjon le.
      control = `<textarea class="iinput iinput-auto iinput-oneline" id="${id}" rows="1" placeholder="${escapeHtml(field.placeholder || (field.required ? '' : '–'))}" autocomplete="off">${escapeHtml(shown(field, value))}</textarea>`;
    } else if (field.type === 'textarea') {
      control = `<textarea class="iinput" id="${id}" placeholder="${escapeHtml(field.placeholder || '')}">${escapeHtml(value ?? '')}</textarea>`;
    } else {
      const mode = field.type === 'email' ? ' inputmode="email"' : field.type === 'number' ? ' inputmode="decimal"' : field.type === 'date' ? ' inputmode="numeric"' : '';
      control = `<input class="iinput" id="${id}" type="text"${mode} value="${escapeHtml(shown(field, value))}" placeholder="${escapeHtml(field.placeholder || (field.required ? '' : '–'))}" autocomplete="off">`;
    }
    const multi = field.type === 'email' && field.multiple;
    return `<div class="prop${field.wide ? ' wide' : ''}${multi ? ' multi' : ''}">
      <dt><label for="${id}">${escapeHtml(field.label)}</label></dt>
      <dd><div class="ifield${multi ? ' ifield-stack' : ''}"><div class="ictl">${control}</div><span class="istate" data-state="${field.path}"></span></div></dd>
    </div>`;
  }

  function parse(field, raw) {
    const text = raw.trim();
    if (!text) return field.required ? { error: 'Kötelező mező.' } : { value: null };
    if (field.type === 'email' && field.multiple) return parseEmailList(text);
    if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return { error: 'Érvénytelen e-mail-cím.' };
    if (field.type === 'date') {
      const m = /^(\d{4})[.\-/ ]\s*(\d{1,2})[.\-/ ]\s*(\d{1,2})\.?$/.exec(text);
      if (!m) return { error: 'Dátum: ÉÉÉÉ.HH.NN.' };
      const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
      if (Number.isNaN(Date.parse(iso))) return { error: 'Érvénytelen dátum.' };
      return { value: iso };
    }
    if (field.type === 'number') {
      const n = Number(text.replace(/[\s\u00A0]/g, '').replace(',', '.'));
      return Number.isFinite(n) ? { value: n } : { error: 'Számot adj meg.' };
    }
    return { value: field.wrap ? text.replace(/\s*\n\s*/g, ' ') : text };
  }

  // A mezők nem mentődnek maguktól: a módosított tábla jobb felső sarkában megjelenő Mentés gomb menti a tábla
  // összes módosított mezőjét egyszerre, a Mégse visszaírja őket (ld. change-guard.js).
  const sheet = ChangeGuard.sheet({
    getValue: (field) => get(field.path),
    parse,
    format: shown,
    save: (changes) => {
      const draft = structuredClone(getRecord());
      changes.forEach(({ field, value }) => set(draft, field.path, value));
      return save(draft);
    },
  });

  // A tartalmához növő mező (több e-mail-cím): beíráskor, a tábla Mentés/Mégse gombja után és átméretezéskor.
  const autosize = (el) => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; };
  const autosizeAll = () => document.querySelectorAll('textarea.iinput-auto').forEach(autosize);
  window.addEventListener('resize', autosizeAll);
  function bind(fields) {
    sheet.bind(fields);
    document.querySelectorAll('textarea.iinput-auto').forEach((el) => {
      autosize(el);
      el.addEventListener('input', () => autosize(el));
      el.closest('.panel')?.addEventListener('click', () => setTimeout(() => autosize(el), 0));
      el.addEventListener('keydown', () => setTimeout(() => autosize(el), 0));
    });
  }

  // Kártyák: csak olvasható értékek, a fejlécben „Szerkesztés” gomb, a szerkesztés popupban (card-editor.js).
  // groups: [[dl-azonosító, mezők]]; rerender(): mentés után a kártyák újrarajzolása.
  function cards(groups, rerender) {
    groups.forEach(([id, fields]) => {
      const dl = document.getElementById(id);
      dl.innerHTML = CardEditor.view(fields, (f) => get(f.path));
      const panel = dl.closest('.panel');
      CardEditor.button(panel, () => CardEditor.open({
        title: panel.querySelector('.panel-title')?.textContent.trim() || 'Szerkesztés',
        fields, renderField, bind, savePanel: sheet.savePanel, onSaved: rerender,
      }));
    });
  }

  return { renderField, bind, cards };
}

// Panelrács: soronként egyforma magas kártyák (mint az ingatlan-adatlapon).
function layoutMasonry() {
  const grid = document.getElementById('masonry');
  if (!grid) return;
  const panels = [...grid.querySelectorAll(':scope > .panel, :scope > .masonry-col > .panel')];
  const cols = Math.max(1, Math.min(3, Math.floor(grid.clientWidth / 330)));
  // Sima soros rács: egy sor kártyái egyforma magasak (a régi oszlopos elrendezés maradványait visszarakja).
  grid.querySelectorAll('.masonry-col').forEach((c) => c.remove());
  panels.forEach((p) => grid.appendChild(p));
  grid.classList.add('is-laid-out');
  grid.style.setProperty('--cols', cols);
}
let detailResizeTimer;
window.addEventListener('resize', () => { clearTimeout(detailResizeTimer); detailResizeTimer = setTimeout(layoutMasonry, 120); });

// Fülek: a választott fül oldalanként megmarad (storageKey).
function setupTabs(storageKey, fallback) {
  const activate = (name) => {
    document.querySelectorAll('.record-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.record-tab-pane').forEach((p) => { p.hidden = p.dataset.pane !== name; });
    document.querySelectorAll('[data-tab-action]').forEach((b) => { b.hidden = b.dataset.tabAction !== name; });
    // A rejtett fülön a panelek nem rendezhetők oszlopokba: megjelenéskor újra.
    if (document.querySelector(`.record-tab-pane[data-pane="${name}"] #masonry`)) layoutMasonry();
    // A több sorba törő mezők magassága is csak láthatóan mérhető.
    window.dispatchEvent(new Event('resize'));
    try { localStorage.setItem(storageKey, name); } catch { /* privát mód */ }
  };
  document.querySelectorAll('.record-tab').forEach((b) => b.addEventListener('click', () => activate(b.dataset.tab)));
  let saved = null;
  try { saved = localStorage.getItem(storageKey); } catch { /* privát mód */ }
  // #fülnév a címben (pl. a dokumentum adatlapjáról visszalépve: …#documents) elsőbbséget kap.
  const fromHash = location.hash.slice(1);
  if (document.querySelector(`.record-tab[data-tab="${fromHash}"]`)) saved = fromHash;
  activate(document.querySelector(`.record-tab[data-tab="${saved}"]`) ? saved : fallback);
}

function renderInvoiceTable(invoices, emptyText, { showProperty = true, showTenant = true, showPeriod = true, from = '' } = {}) {
  if (!invoices.length) return `<div class="panel-empty">${escapeHtml(emptyText)}</div>`;
  return `<table>
    <thead><tr><th>Sorszám</th>${showPeriod ? '<th>Időszak</th>' : ''}${showProperty ? '<th>Ingatlan</th>' : ''}${showTenant ? '<th>Bérlő</th>' : ''}<th>Kiállítva</th><th class="num">Összeg</th><th>Állapot</th><th></th></tr></thead>
    <tbody>${invoices.map((i) => `
      <tr${(i.cancelledAt || i.cancelsInvoiceId) ? ' class="is-archived"' : ''}>
        <td><a class="mono link" href="invoice-detail.html?id=${encodeURIComponent(i.id)}${from ? `&from=${encodeURIComponent(from)}` : ''}">${escapeHtml(i.number)}</a></td>
        ${showPeriod ? `<td>${i.periodYear}. ${MONTH_NAMES[i.periodMonth - 1].toLowerCase()}</td>` : ''}
        ${showProperty ? `<td><a class="link" href="property-detail.html?id=${encodeURIComponent(i.propertyId)}">${escapeHtml(i.propertyName)}</a></td>` : ''}
        ${showTenant ? `<td>${escapeHtml(i.tenantName || '–')}</td>` : ''}
        <td>${formatDate(i.issuedAt)}</td>
        <td class="num">${formatCurrency(i.amountTotal)}</td>
        <td>${window.invoiceStatusTag ? invoiceStatusTag(i, DETAIL_INVOICE_STATUS) : `<span class="status-tag ${escapeHtml(i.status)}">${DETAIL_INVOICE_STATUS[i.status] || escapeHtml(i.status)}</span>`}</td>
        <td class="num">${window.invoiceActionButtons ? invoiceActionButtons(i, from)
          : (i.status !== 'Failed' ? `<button class="icon-btn" type="button" title="PDF letöltése" aria-label="PDF letöltése" onclick="downloadFile('/api/invoices/${i.id}/pdf', ${jsArg(i.number + '.pdf')})">${DETAIL_ICON('download')}</button>` : '')}</td>
      </tr>`).join('')}</tbody></table>`;
}

function detailRow(label, html) {
  return `<div class="prop"><dt>${escapeHtml(label)}</dt><dd>${html}</dd></div>`;
}
