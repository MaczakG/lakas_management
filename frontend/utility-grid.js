// Rezsi oldal: havi rács ingatlanonként (GET /api/utility-grid), alatta a kiválasztott ingatlan-hónap tételei és új
// tétel rögzítése, mellette az előző hónap tételei (egy kattintással átmásolhatók). A részletes szerkesztés
// (módosítás, törlés, csatolmányok) a közös rezsi-ablakban (utility-modal.js) marad.
requireAuth();

(function () {
  const $ = (id) => document.getElementById(id);
  const MONTH_SHORT = ['jan', 'feb', 'már', 'ápr', 'máj', 'jún', 'júl', 'aug', 'szep', 'okt', 'nov', 'dec'];
  const lower = (m) => MONTH_NAMES[m - 1].toLowerCase();
  const kilo = (n) => {
    const k = n / 1000;
    return `${k < 10 && k !== Math.round(k) ? k.toLocaleString('hu-HU', { maximumFractionDigits: 1 }) : Math.round(k)}e`;
  };
  const ATTACH_MAX_BYTES = 15 * 1024 * 1024;
  const NEW_LABEL = '__new__'; // a „Tétel” listában az „Új tétel…” értéke

  let grid = null;
  let selected = null; // { propertyId, month }
  let entries = [];    // a kiválasztott ingatlan összes rezsitétele
  let files = [];      // a „Számla csatolása” gombbal kiválasztott, mentéskor feltöltendő fájlok

  // ---------- rács ----------
  function cellHtml(row, c) {
    const sel = selected && selected.propertyId === row.propertyId && selected.month === c.month ? ' selected' : '';
    let cls; let text; let title;
    if (c.kind === 'next') {
      cls = c.state === 'Missing' ? 'missing' : c.state === 'Pending' ? 'pending' : 'recorded';
      text = c.state === 'Missing' ? 'Hiányzik' : c.state === 'Pending' ? (c.amount ? kilo(c.amount) : 'Kitöltendő') : kilo(c.amount);
      title = `A következő bizonylat rezsije${c.state === 'Pending' ? ' (van kitöltendő tétel)' : ''}`;
    } else if (c.kind === 'recorded') { cls = c.pending ? 'pending' : 'recorded'; text = kilo(c.amount); }
    else if (c.kind === 'pending') { cls = 'pending'; text = 'Kitöltendő'; }
    else if (c.kind === 'vacant') { cls = 'vacant'; text = '–'; title = 'Nem lakott bérlő'; }
    else if (c.kind === 'empty') { cls = 'empty'; text = '0'; title = 'Nincs rögzített tétel'; }
    else { cls = 'future'; text = ''; title = 'Jövőbeli hónap'; }
    const label = `${row.name}, ${grid.year}. ${lower(c.month)}`;
    return `<td class="ug-td"><button type="button" class="ug-cell ${cls}${c.kind === 'next' ? ' is-next' : ''}${sel}" data-p="${escapeHtml(row.propertyId)}" data-m="${c.month}"
      aria-label="${escapeHtml(label)}"${title ? ` title="${escapeHtml(title)}"` : ''}>${escapeHtml(text)}</button></td>`;
  }

  function renderGrid() {
    $('ug-head').innerHTML = `<th class="ug-name-col">Ingatlan</th>${MONTH_SHORT.map((m) => `<th class="ug-m">${m}</th>`).join('')}<th class="num">Összesen</th>`;
    if (!grid.rows.length) {
      $('ug-body').innerHTML = '<tr class="empty-row"><td colspan="14">Még nincs aktív ingatlan. Az Ingatlanok oldalon vehetsz fel.</td></tr>';
      return;
    }
    $('ug-body').innerHTML = grid.rows.map((r) => `<tr>
        <td class="ug-name-col"><a class="link" href="property-detail.html?id=${encodeURIComponent(r.propertyId)}">${escapeHtml(r.name)}</a><div class="cell-sub">${escapeHtml(r.tenantNames || 'üres')}</div></td>
        ${r.months.map((c) => cellHtml(r, c)).join('')}
        <td class="num ug-total">${r.total ? `${Math.round(r.total / 1000).toLocaleString('hu-HU')} e Ft` : '–'}</td>
      </tr>`).join('');
    const now = new Date();
    scrollToMonth(document.querySelector('.ug-scroll'), document.querySelectorAll('#ug-head .ug-m'), grid.year === now.getFullYear() ? now.getMonth() + 1 : 12);
    const ready = $('ug-ready');
    ready.hidden = !grid.readyTotal;
    if (grid.readyTotal) {
      $('ug-ready-text').innerHTML = `${escapeHtml(MONTH_NAMES[grid.readyMonth - 1])}i bizonylatokhoz: <b>${grid.readyCount} / ${grid.readyTotal} kész</b>`;
      $('ug-ready-fill').style.width = `${Math.round((grid.readyCount / grid.readyTotal) * 100)}%`;
    }
  }

  async function loadGrid(year) {
    try {
      const res = await apiFetch(`/api/utility-grid${year ? `?year=${year}` : ''}`);
      const body = await readJson(res);
      if (!res.ok) throw new Error(errorMessage(res, body, 'Nem sikerült betölteni a rezsit.'));
      grid = body;
      $('ug-year').innerHTML = grid.years.map((y) => `<option value="${y}"${y === grid.year ? ' selected' : ''}>${y}</option>`).join('');
      $('ug-error').classList.remove('show');
      renderGrid();
    } catch (e) {
      $('ug-error').textContent = e.message;
      $('ug-error').classList.add('show');
    }
  }

  // ---------- kiválasztott ingatlan-hónap ----------
  const row = () => grid.rows.find((r) => r.propertyId === selected.propertyId);
  const cell = () => row()?.months.find((c) => c.month === selected.month);
  const monthEntries = (y, m) => entries.filter((e) => e.year === y && e.month === m);
  const prevOf = (y, m) => (m === 1 ? [y - 1, 12] : [y, m - 1]);

  function selTag(c, list) {
    if (!c) return '';
    if (list.some((e) => e.isLocked)) return '<span class="status-tag inactive">Bizonylaton</span>';
    if (c.kind === 'next') return utilityStateTag(c.state);
    if (list.some((e) => e.isPending)) return '<span class="status-tag warn">Kitöltendő</span>';
    if (c.kind === 'vacant') return '<span class="status-tag inactive">Nem volt bérlő</span>';
    return list.length ? '<span class="status-tag ok">Rendben</span>' : '';
  }

  function renderSelection() {
    const r = row();
    const c = cell();
    if (!r || !c) { $('ug-bottom').hidden = true; return; }
    $('ug-bottom').hidden = false;
    const y = grid.year;
    const m = selected.month;
    const list = monthEntries(y, m);
    $('ug-sel-sub').textContent = `${r.name} · ${y}. ${lower(m)}`;
    $('ug-sel-tag').innerHTML = selTag(c, list);

    const locked = list.find((e) => e.isLocked && e.invoiceNumber);
    $('ug-late-note').hidden = !locked;
    $('ug-late-note').textContent = locked ? `Erre a hónapra már kiállították a(z) ${locked.invoiceNumber} bizonylatot. Az itt most felvett tétel a következő bizonylatra kerül, ezzel a hónappal jelölve.` : '';

    $('ug-entries').innerHTML = list.length ? `<table class="ug-entry-table"><tbody>${list.map((e) => `
        <tr>
          <td><span class="ug-entry-label">${escapeHtml(e.label)}</span>${e.forwardBilled ? ' <span class="status-tag inactive" title="A bérleti díj tartalmazza, nem kerül a bérlő bizonylatára">Tovább számlázandó</span>' : ''}${e.note ? `<div class="cell-sub">${escapeHtml(e.note)}</div>` : ''}</td>
          <td class="num">${e.isPending && !e.isLocked
            ? `<span class="ug-fill"><input type="number" min="1" step="1" inputmode="numeric" data-fill="${e.id}" placeholder="Összeg (Ft)" aria-label="${escapeHtml(e.label)} összege"><button class="btn btn-primary btn-sm" type="button" data-fill-save="${e.id}">Mentés</button></span>`
            : e.isPending ? '<span class="dim">–</span>' : formatCurrency(e.amount)}</td>
        </tr>`).join('')}</tbody></table>
        <div class="ug-entry-total">Összesen: <b>${formatCurrency(list.reduce((s, e) => s + e.amount, 0))}</b></div>`
      : '<p class="ug-empty">Ebben a hónapban még nincs rögzített tétel.</p>';

    const labels = [...new Set(entries.map((e) => e.label.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'hu'));
    // A „Tétel” legördülő lista: az ingatlan eddigi tételei, a végén „Új tétel…” (szabad szöveggel).
    const sel = $('ug-label-select');
    const keep = sel.value;
    sel.innerHTML = '<option value="">Válassz tételt…</option>'
      + labels.map((l) => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`).join('')
      + `<option value="${NEW_LABEL}">+ Új tétel…</option>`;
    sel.value = labels.includes(keep) || keep === NEW_LABEL ? keep : (labels.length ? '' : NEW_LABEL);
    syncLabel();

    const [py, pm] = prevOf(y, m);
    const prev = monthEntries(py, pm).filter((e) => e.amount > 0);
    $('ug-prev').innerHTML = prev.length
      ? `<p class="ug-prev-month">${py}. ${lower(pm)}</p><div class="ug-prev-list">${prev.map((e) => `
          <button type="button" class="ug-prev-row" data-copy="${e.id}" title="Átmásolás az űrlapba">
            <span><b>${escapeHtml(e.label)}</b>${e.note ? ` · <span class="dim">${escapeHtml(e.note)}</span>` : ''}</span>
            <span class="num">${formatCurrency(e.amount)}</span>
          </button>`).join('')}</div>`
      : `<p class="ug-empty">${py}. ${lower(pm)} hónapban nincs összeggel rögzített tétel.</p>`;
    $('ug-copy-all').hidden = !prev.length;
  }

  async function select(propertyId, month, { scroll = false } = {}) {
    selected = { propertyId, month };
    document.querySelectorAll('.ug-cell.selected').forEach((b) => b.classList.remove('selected'));
    document.querySelector(`.ug-cell[data-p="${CSS.escape(propertyId)}"][data-m="${month}"]`)?.classList.add('selected');
    resetForm();
    // Mint a rezsi-ablak megnyitásakor: ha biztonságos, a hónap rezsije elkészül a rezsitételekből.
    try {
      await apiFetch(`/api/properties/${propertyId}/utility-costs/prepare`, { method: 'POST', body: JSON.stringify({ year: grid.year, month }) });
    } catch { /* kézzel is felvehetők a tételek */ }
    await loadEntries();
    renderSelection();
    if (scroll) $('ug-bottom').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function loadEntries() {
    const res = await apiFetch(`/api/properties/${selected.propertyId}/utility-costs`);
    entries = res.ok ? await res.json() : [];
  }

  async function refreshAll() {
    await loadGrid(grid.year);
    if (selected) { await loadEntries(); renderSelection(); }
  }
  window.addEventListener('utility-saved', refreshAll);

  // ---------- új tétel ----------
  // Új tétel választásakor a lista alatt szövegmező nyílik a névnek.
  function syncLabel() {
    $('ug-label').hidden = $('ug-label-select').value !== NEW_LABEL;
  }
  function setLabel(label) {
    const sel = $('ug-label-select');
    const has = [...sel.options].some((o) => o.value === label && o.value !== NEW_LABEL && label);
    sel.value = has ? label : NEW_LABEL;
    $('ug-label').value = has ? '' : label;
    syncLabel();
  }
  const currentLabel = () => ($('ug-label-select').value === NEW_LABEL ? $('ug-label').value : $('ug-label-select').value).trim();
  $('ug-label-select').addEventListener('change', () => {
    syncLabel();
    if (!$('ug-label').hidden) $('ug-label').focus(); else $('ug-amount').focus();
  });

  function resetForm() {
    $('ug-form').reset();
    syncLabel();
    files = [];
    renderFiles();
    $('ug-form-error').classList.remove('show');
  }

  function renderFiles() {
    $('ug-files').innerHTML = files.map((f, i) => `<span class="ug-file">${escapeHtml(f.name)}<button type="button" data-remove-file="${i}" aria-label="Eltávolítás: ${escapeHtml(f.name)}">×</button></span>`).join('');
  }

  async function upload(entryId, file) {
    if (file.size > ATTACH_MAX_BYTES) return `A(z) „${file.name}” túl nagy: egy fájl legfeljebb 15 MB lehet.`;
    const form = new FormData();
    form.append('file', file);
    form.append('utilityCostEntryId', entryId);
    try {
      const res = await fetch(`${API_BASE}/api/documents`, { method: 'POST', headers: authHeaders(), body: form });
      if (!res.ok) return (await res.json().catch(() => null))?.message || `A(z) „${file.name}” feltöltése nem sikerült.`;
      return null;
    } catch {
      return `A(z) „${file.name}” feltöltése nem sikerült.`;
    }
  }

  function formError(text) {
    $('ug-form-error').textContent = text;
    $('ug-form-error').classList.toggle('show', !!text);
  }

  // Egy tétel felvétele a kiválasztott hónapra. Ha a hónapban már van ilyen nevű kitöltendő tétel (a rezsitételekből),
  // annak kapja meg az összegét, nem lesz kettő belőle. Hibánál az üzenetet adja vissza.
  async function addEntry({ label, amount, note, forwardBilled }) {
    const existing = monthEntries(grid.year, selected.month)
      .find((e) => e.isPending && !e.isLocked && e.label.trim().toLowerCase() === label.trim().toLowerCase());
    const res = existing
      ? await apiFetch(`/api/properties/${selected.propertyId}/utility-costs/${existing.id}`, {
        method: 'PUT', body: JSON.stringify({ label: existing.label, amount, note: note ?? existing.note ?? null, forwardBilled: existing.forwardBilled }),
      })
      : await apiFetch(`/api/properties/${selected.propertyId}/utility-costs`, {
        method: 'POST', body: JSON.stringify({ year: grid.year, month: selected.month, label, amount, note, forwardBilled }),
      });
    const body = await readJson(res);
    return res.ok ? { entry: body } : { error: errorMessage(res, body, `Nem sikerült rögzíteni: ${label}.`) };
  }

  $('ug-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const label = currentLabel();
    const amount = Number($('ug-amount').value);
    if (!label) { formError('Válaszd ki vagy add meg a tételt.'); ($('ug-label').hidden ? $('ug-label-select') : $('ug-label')).focus(); return; }
    if (!(amount > 0)) { formError('Adj meg 0-nál nagyobb összeget.'); $('ug-amount').focus(); return; }
    formError('');
    $('ug-save').disabled = true;
    try {
      const { entry, error } = await addEntry({ label, amount, note: $('ug-note').value.trim() || null, forwardBilled: $('ug-forward').checked });
      if (error) { formError(error); return; }
      const errors = [];
      for (const f of files) { const err = await upload(entry.id, f); if (err) errors.push(err); }
      resetForm();
      await refreshAll();
      if (errors.length) await uiAlert(errors.join('\n'), { title: 'Nem minden fájl töltődött fel' });
    } finally {
      $('ug-save').disabled = false;
    }
  });

  $('ug-attach').addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.pdf,.jpg,.jpeg,.png,.gif,.webp,.heic,.heif,.doc,.docx,.xls,.xlsx,.odt,.ods,.txt,.csv';
    input.addEventListener('change', () => { files.push(...input.files); renderFiles(); });
    input.click();
  });
  $('ug-files').addEventListener('click', (e) => {
    const i = e.target.closest('[data-remove-file]')?.dataset.removeFile;
    if (i != null) { files.splice(Number(i), 1); renderFiles(); }
  });

  // Kitöltendő tétel összege a listában.
  async function fill(id) {
    const input = document.querySelector(`[data-fill="${id}"]`);
    const amount = Number(input?.value);
    if (!(amount > 0)) { input?.focus(); return; }
    const entry = entries.find((x) => x.id === id);
    const res = await apiFetch(`/api/properties/${selected.propertyId}/utility-costs/${id}`, {
      method: 'PUT', body: JSON.stringify({ label: entry.label, amount, note: entry.note || null, forwardBilled: !!entry.forwardBilled }),
    });
    if (!res.ok) { await uiAlert(errorMessage(res, await readJson(res), 'Nem sikerült menteni.'), { title: 'Mentés sikertelen' }); return; }
    await refreshAll();
  }
  $('ug-entries').addEventListener('click', (e) => { const id = e.target.closest('[data-fill-save]')?.dataset.fillSave; if (id) fill(id); });
  $('ug-entries').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.dataset.fill) { e.preventDefault(); fill(e.target.dataset.fill); }
  });

  // ---------- előző hónap ----------
  $('ug-prev').addEventListener('click', (e) => {
    const id = e.target.closest('[data-copy]')?.dataset.copy;
    const src = entries.find((x) => x.id === id);
    if (!src) return;
    setLabel(src.label);
    $('ug-note').value = src.note || '';
    $('ug-amount').value = src.amount;
    $('ug-forward').checked = !!src.forwardBilled;
    $('ug-amount').focus();
    $('ug-amount').select();
  });

  $('ug-copy-all').addEventListener('click', async () => {
    const [py, pm] = prevOf(grid.year, selected.month);
    const current = monthEntries(grid.year, selected.month);
    const has = (label) => current.some((e) => !e.isPending && e.label.trim().toLowerCase() === label.trim().toLowerCase());
    const todo = monthEntries(py, pm).filter((e) => e.amount > 0 && !has(e.label));
    if (!todo.length) { await uiAlert('Az előző hónap minden tétele szerepel már ebben a hónapban.', { title: 'Nincs mit átmásolni' }); return; }
    $('ug-copy-all').disabled = true;
    const errors = [];
    try {
      for (const e of todo) {
        const { error } = await addEntry({ label: e.label, amount: e.amount, note: e.note || null, forwardBilled: !!e.forwardBilled });
        if (error) errors.push(error);
        else await loadEntries(); // a következő tétel már lássa az előzőt (kitöltendő → kitöltött)
      }
    } finally {
      $('ug-copy-all').disabled = false;
    }
    await refreshAll();
    if (errors.length) await uiAlert(errors.join('\n'), { title: 'Nem minden tétel került át' });
  });

  $('ug-details').addEventListener('click', () => {
    const r = row();
    if (r) openUtilityModal(r.propertyId, r.name, grid.year, selected.month, { onClose: refreshAll, onSaved: refreshAll });
  });

  // ---------- indulás ----------
  $('ug-body').addEventListener('click', (e) => {
    const b = e.target.closest('.ug-cell');
    if (b) select(b.dataset.p, Number(b.dataset.m), { scroll: true });
  });
  $('ug-year').addEventListener('change', async (e) => {
    await loadGrid(Number(e.target.value));
    if (selected) { renderSelection(); }
  });

  (async () => {
    await loadGrid();
    // ?id=…: az ingatlan következő bizonylatának rezsi-hónapja nyílik meg (pl. a Vezérlőpult „Rögzítés” linkjéről).
    const id = new URLSearchParams(location.search).get('id');
    const r = grid?.rows.find((x) => x.propertyId === id);
    if (r) {
      if (r.nextYear !== grid.year) await loadGrid(r.nextYear);
      await select(r.propertyId, r.nextMonth, { scroll: true });
    }
  })();
})();
