// Befizetések nézet (GET /api/payments-overview): a Befizetések oldalon az összes ingatlan havi rácsa, az ingatlan
// adatlapján egy ingatlan havi csempéi; mindkettőben a várt / befizetett / hátralék összeg, a kiválasztott hónap
// részletei és az év befizetéseinek listája. Új befizetés bizonylathoz kötve vagy anélkül rögzíthető.
// Használat: PaymentsView.mount(elem, { propertyId }) — propertyId nélkül az összes ingatlan.
(function () {
  const MONTH_SHORT = ['jan', 'feb', 'már', 'ápr', 'máj', 'jún', 'júl', 'aug', 'szep', 'okt', 'nov', 'dec'];
  const kilo = (n) => `${Math.round(n / 1000)}e`;
  const STATUS = {
    paid: { cls: 'paid', label: 'Kifizetve', tag: 'paid' },
    partial: { cls: 'partial', label: 'Részben', tag: 'warn' },
    overdue: { cls: 'overdue', label: 'Lejárt', tag: 'missing' },
    open: { cls: 'open', label: 'Nyitott', tag: 'ok' },
    none: { cls: 'none', label: '', tag: '' },
    vacant: { cls: 'vacant', label: '–', tag: '' },
  };
  const isoToday = () => { const d = new Date(); return `${d.getFullYear()}. ${String(d.getMonth() + 1).padStart(2, '0')}. ${String(d.getDate()).padStart(2, '0')}.`; };
  const shortDate = (iso) => { const [y, m, d] = iso.split('-'); return `${y}. ${m}. ${d}.`; };

  function mount(root, { propertyId = null } = {}) {
    const single = !!propertyId;
    let data = null;
    let year = null;
    let filterProperty = '';
    let selected = null; // { propertyId, month }
    const q = (sel) => root.querySelector(sel);

    root.classList.add('pv');
    root.innerHTML = `
      <div class="pv-toolbar">
        ${single ? '' : '<div class="field"><label>Ingatlan</label><select data-pv="property"></select></div>'}
        <div class="field pv-year"><label>Év</label><select data-pv="year"></select></div>
      </div>
      <div class="form-error" data-pv="error"></div>
      <div class="pv-kpis" data-pv="kpis"></div>
      <div data-pv="months"></div>
      <section class="card-table pv-list">
        <div class="pv-list-head">
          <div><h2>Befizetések listája</h2><p data-pv="list-sub"></p></div>
          <button class="btn btn-secondary" type="button" data-pv="add"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><use href="assets/icons/icons.svg#plus"/></svg>Befizetés rögzítése</button>
        </div>
        <div data-pv="list"></div>
      </section>`;

    // ---------- megjelenítés ----------
    function renderKpis() {
      const scope = single ? '' : filterProperty ? (data.rows[0]?.name ?? '') : 'minden ingatlan';
      q('[data-pv="kpis"]').innerHTML = `
        <div class="pv-kpi"><span>Várt${scope ? ` (${escapeHtml(scope)}, ${data.year})` : ` ${data.year}-ban`}</span><b>${formatCurrency(data.expected)}</b></div>
        <div class="pv-kpi"><span>Befizetve</span><b>${formatCurrency(data.paid)}</b></div>
        <div class="pv-kpi${data.arrears > 0 ? ' is-due' : ''}"><span>Hátralék</span><b>${formatCurrency(data.arrears)}</b></div>`;
    }

    function cellText(c) {
      if (c.status === 'paid' || c.status === 'partial') return kilo(c.paid);
      if (c.status === 'overdue') return c.paid > 0 ? kilo(c.paid) : 'Lejárt';
      if (c.status === 'open') return 'Nyitott';
      if (c.status === 'vacant') return '–';
      return '';
    }
    const isSel = (pid, m) => selected && selected.propertyId === pid && selected.month === m;

    function renderGrid() {
      const rows = data.rows;
      q('[data-pv="months"]').innerHTML = `
        <div class="card-table pv-grid-card"><div class="pv-scroll"><table class="pv-table">
          <thead><tr><th class="pv-name-col">Ingatlan</th>${MONTH_SHORT.map((m) => `<th class="pv-m">${m}</th>`).join('')}<th class="num">Hátralék</th></tr></thead>
          <tbody>${rows.length ? rows.map((r) => `<tr>
            <td class="pv-name-col"><a class="link" href="property-detail.html?id=${encodeURIComponent(r.propertyId)}#payments">${escapeHtml(r.name)}</a><div class="cell-sub">${escapeHtml(r.tenantNames || 'üres')}</div></td>
            ${r.months.map((c) => `<td class="pv-td"><button type="button" class="pv-cell ${STATUS[c.status].cls}${isSel(r.propertyId, c.month) ? ' selected' : ''}" data-p="${escapeHtml(r.propertyId)}" data-m="${c.month}"
              ${c.invoiceId ? '' : ' disabled'} title="${escapeHtml(c.number ? `${c.number}: ${formatCurrency(c.paid)} / ${formatCurrency(c.total)}` : c.status === 'vacant' ? 'Nem lakott bérlő' : 'Nincs bizonylat')}">${escapeHtml(cellText(c))}</button></td>`).join('')}
            <td class="num pv-arrears${r.arrears > 0 ? ' is-due' : ''}">${r.arrears > 0 ? formatCurrency(r.arrears) : r.expected ? '0 Ft' : '–'}</td>
          </tr>`).join('') : `<tr class="empty-row"><td colspan="14">Nincs aktív ingatlan.</td></tr>`}</tbody>
        </table></div>${legend()}</div>`;
      const now = new Date();
      scrollToMonth(q('.pv-scroll'), q('[data-pv="months"]').querySelectorAll('.pv-m'), data.year === now.getFullYear() ? now.getMonth() + 1 : 12);
    }

    function renderTiles() {
      const r = data.rows[0];
      q('[data-pv="months"]').innerHTML = `
        <div class="card pv-tiles-card">
          <div class="pv-tiles-head"><h2>Havi befizetések, ${data.year}</h2><p>Kattints egy hónapra.</p></div>
          <div class="pv-tiles">${(r?.months || []).map((c) => `
            <button type="button" class="pv-tile ${STATUS[c.status].cls}${isSel(r.propertyId, c.month) ? ' selected' : ''}" data-p="${escapeHtml(r.propertyId)}" data-m="${c.month}"${c.invoiceId ? '' : ' disabled'}>
              <span class="pv-tile-m">${MONTH_SHORT[c.month - 1]}</span>
              <b>${c.invoiceId ? kilo(c.status === 'paid' || c.status === 'partial' ? c.paid : c.total) : '–'}</b>
              <span class="pv-tile-s">${c.invoiceId ? STATUS[c.status].label : c.status === 'vacant' ? 'Nem volt bérlő' : 'Még nincs'}</span>
            </button>`).join('')}</div>
        </div>`;
    }

    function legend() {
      return `<div class="pv-legend">
        <span><span class="pv-chip paid">254e</span>kifizetve, ezer Ft</span>
        <span><span class="pv-chip open">Nyitott</span>még nem járt le</span>
        <span><span class="pv-chip partial">Részben</span>részben fizetve</span>
        <span><span class="pv-chip overdue">Lejárt</span>határidő után, nincs (teljesen) fizetve</span>
        <span><span class="pv-chip vacant">–</span>nem volt bérlő</span>
      </div>`;
    }

    // A kiválasztott hónap részletei felugró ablakban (bezáráskor a kijelölés is megszűnik).
    function openDetail(cell) {
      const r = selected && data.rows.find((x) => x.propertyId === selected.propertyId);
      const c = r?.months.find((x) => x.month === selected.month);
      if (!c || !c.invoiceId) { selected = null; cell?.classList.remove('selected'); return; }
      const st = STATUS[c.status];
      const pill = c.status === 'overdue' ? `Lejárt · ${c.overdueDays} napja` : st.label;
      const paysFor = data.payments.filter((p) => p.invoiceId === c.invoiceId);
      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `
        <div class="modal pv-detail-modal" role="dialog" aria-modal="true">
          <div class="modal-head"><div><h2>${escapeHtml(single ? `${data.year}. ${MONTH_NAMES[c.month - 1].toLowerCase()}` : `${r.name} · ${MONTH_NAMES[c.month - 1].toLowerCase()}`)}</h2>
              <p>${escapeHtml(c.tenantName || '')}</p></div>
            <button class="modal-close" type="button" data-x aria-label="Bezárás"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#x"/></svg></button></div>
          <div class="modal-body">
            <span class="status-tag ${st.tag}">${escapeHtml(pill)}</span>
            <dl class="pv-dl">
              <div><dt>Bizonylat</dt><dd><a class="mono link" href="invoice-detail.html?id=${encodeURIComponent(c.invoiceId)}">${escapeHtml(c.number)}</a></dd></div>
              <div><dt>Fizetési határidő</dt><dd>${shortDate(c.dueDate)}</dd></div>
              <div><dt>Várt összeg</dt><dd>${formatCurrency(c.total)}</dd></div>
              <div><dt>Befizetve</dt><dd>${formatCurrency(c.paid)}${c.paid < c.total ? ` <span class="dim">(hátralék: ${formatCurrency(c.total - c.paid)})</span>` : ''}</dd></div>
              <div><dt>Befizetések</dt><dd>${paysFor.length ? paysFor.map((p) => `${shortDate(p.date)}: ${formatCurrency(p.amount)}`).join('<br>') : '<span class="dim">ehhez a bizonylathoz nincs rögzítve (a bérlő egyéb befizetéseiből számolva)</span>'}</dd></div>
            </dl>
          </div>
          <div class="modal-footer">
            <a class="btn btn-secondary" href="invoice-detail.html?id=${encodeURIComponent(c.invoiceId)}">Bizonylat megnyitása</a>
            ${c.paid < c.total ? '<button class="btn btn-primary" type="button" data-pv="pay-this">Befizetés rögzítése</button>' : ''}
          </div>
        </div>`;
      document.body.appendChild(overlay);
      requestAnimationFrame(() => overlay.classList.add('open'));
      const close = () => {
        overlay.classList.remove('open'); setTimeout(() => overlay.remove(), 200);
        selected = null; cell?.classList.remove('selected'); document.removeEventListener('keydown', onKey);
      };
      const onKey = (e) => { if (e.key === 'Escape') close(); };
      document.addEventListener('keydown', onKey);
      overlay.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', close));
      overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
      overlay.querySelector('[data-pv="pay-this"]')?.addEventListener('click', () => {
        close(); openPayment({ tenantId: c.tenantId, invoiceId: c.invoiceId, amount: c.total - c.paid });
      });
      overlay.querySelector('[data-x]').focus();
    }

    function renderList() {
      const list = data.payments;
      q('[data-pv="list-sub"]').textContent = `${single ? '' : filterProperty ? `${data.rows[0]?.name ?? ''} · ` : 'Minden ingatlan · '}${data.year} · ${list.length} tétel`;
      q('[data-pv="list"]').innerHTML = list.length ? `<table>
        <thead><tr><th>Dátum</th>${single ? '' : '<th>Befizető</th><th>Ingatlan</th>'}<th>Bizonylat</th><th>Megjegyzés</th><th class="num">Összeg</th><th></th></tr></thead>
        <tbody>${list.map((p) => `<tr>
          <td class="nowrap">${shortDate(p.date)}</td>
          ${single ? '' : `<td class="cell-main"><a class="link" href="tenant-detail.html?id=${encodeURIComponent(p.tenantId)}#balance">${escapeHtml(p.tenantName)}</a></td><td>${escapeHtml(p.propertyName || '–')}</td>`}
          <td>${p.invoiceId ? `<a class="pv-inv mono" href="invoice-detail.html?id=${encodeURIComponent(p.invoiceId)}">${escapeHtml(p.invoiceNumber)}</a>` : '<span class="dim">nincs bizonylathoz kötve</span>'}</td>
          <td>${escapeHtml(p.note || '')}</td>
          <td class="num cell-main">${formatCurrency(p.amount)}</td>
          <td class="num"><button class="icon-btn danger-ghost" type="button" title="Befizetés törlése" aria-label="Befizetés törlése" data-del="${escapeHtml(p.id)}" data-tenant="${escapeHtml(p.tenantId)}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#trash"/></svg></button></td>
        </tr>`).join('')}</tbody></table>`
        : `<div class="panel-empty">${data.year}-ban még nincs rögzített befizetés.</div>`;
    }

    function render() {
      renderKpis();
      if (single) renderTiles(); else renderGrid();
      renderList();
    }

    async function load() {
      const p = new URLSearchParams();
      if (year) p.set('year', year);
      const pid = propertyId || filterProperty;
      if (pid) p.set('propertyId', pid);
      try {
        const res = await apiFetch(`/api/payments-overview?${p}`);
        const body = await readJson(res);
        if (!res.ok) throw new Error(errorMessage(res, body, 'Nem sikerült betölteni a befizetéseket.'));
        data = body;
        year = data.year;
        q('[data-pv="year"]').innerHTML = data.years.map((y) => `<option value="${y}"${y === data.year ? ' selected' : ''}>${y}</option>`).join('');
        q('[data-pv="error"]').classList.remove('show');
        render();
      } catch (e) {
        q('[data-pv="error"]').textContent = e.message;
        q('[data-pv="error"]').classList.add('show');
      }
    }

    // ---------- új befizetés ----------
    async function openPayment({ tenantId = null, invoiceId = null, amount = null } = {}) {
      const tenants = (await (await apiFetch('/api/tenants')).json())
        .filter((t) => !(propertyId || filterProperty) || t.propertyId === (propertyId || filterProperty))
        .sort((a, b) => (!!a.moveOutDate - !!b.moveOutDate) || a.name.localeCompare(b.name, 'hu'));
      if (!tenants.length) { await uiAlert('Ehhez az ingatlanhoz még nincs bérlő.', { title: 'Nincs bérlő' }); return; }
      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `
        <form class="modal pv-modal" novalidate>
          <div class="modal-head"><div><h2>Befizetés rögzítése</h2><p>A bérlő egyenlegébe is bekerül.</p></div>
            <button class="modal-close" type="button" data-x aria-label="Bezárás"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#x"/></svg></button></div>
          <div class="modal-body">
            <div class="form-error" data-err></div>
            <div class="field"><label for="pv-tenant">Bérlő</label><select id="pv-tenant">${tenants.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}${t.propertyName ? ` · ${escapeHtml(t.propertyName)}` : ''}${t.moveOutDate ? ' (kiköltözött)' : ''}</option>`).join('')}</select></div>
            <div class="field"><label for="pv-invoice">Bizonylat</label><select id="pv-invoice"></select></div>
            <div class="pv-form-row">
              <div class="field"><label for="pv-date">Dátum</label><input id="pv-date" type="text" inputmode="numeric" autocomplete="off"></div>
              <div class="field"><label for="pv-amount">Összeg (Ft)</label><input id="pv-amount" type="text" inputmode="decimal" autocomplete="off"></div>
            </div>
            <div class="field"><label for="pv-note">Megjegyzés</label><input id="pv-note" type="text" maxlength="500" placeholder="pl. közlemény, átutalás / készpénz"></div>
          </div>
          <div class="modal-footer"><button class="btn btn-secondary" type="button" data-x>Mégse</button><button class="btn btn-primary" type="submit">Rögzítés</button></div>
        </form>`;
      document.body.appendChild(overlay);
      const $o = (s) => overlay.querySelector(s);
      $o('#pv-date').value = isoToday();
      if (tenantId) $o('#pv-tenant').value = tenantId;
      async function loadInvoices(preselect) {
        const res = await apiFetch(`/api/tenants/${$o('#pv-tenant').value}/invoices`);
        const list = (res.ok ? await res.json() : []).filter((i) => i.status !== 'Failed' && !i.cancelledAt && !i.cancelsInvoiceId);
        $o('#pv-invoice').innerHTML = '<option value="">Nincs bizonylathoz kötve (a legrégebbi tartozásra számít)</option>'
          + list.map((i) => `<option value="${escapeHtml(i.id)}">${escapeHtml(i.number)} · ${i.periodYear}. ${MONTH_NAMES[i.periodMonth - 1].toLowerCase()} · ${formatCurrency(i.amountTotal)}${i.paidAt ? ' · kifizetve' : ''}</option>`).join('');
        if (preselect) $o('#pv-invoice').value = preselect;
      }
      await loadInvoices(invoiceId);
      if (amount) $o('#pv-amount').value = String(Math.round(amount * 100) / 100).replace('.', ',');
      $o('#pv-tenant').addEventListener('change', () => loadInvoices());
      requestAnimationFrame(() => overlay.classList.add('open'));
      $o('#pv-amount').focus();
      const close = () => { overlay.classList.remove('open'); setTimeout(() => overlay.remove(), 200); };
      overlay.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', close));
      overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
      overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
      $o('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fail = (m) => { $o('[data-err]').textContent = m; $o('[data-err]').classList.add('show'); };
        const m = /^(\d{4})[.\-/ ]\s*(\d{1,2})[.\-/ ]\s*(\d{1,2})\.?$/.exec($o('#pv-date').value.trim());
        if (!m) { fail('A dátumot ÉÉÉÉ. HH. NN. alakban add meg.'); return; }
        const date = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
        const value = Number($o('#pv-amount').value.replace(/[\s ]/g, '').replace(',', '.'));
        if (!Number.isFinite(value) || value <= 0) { fail('Adj meg nullánál nagyobb összeget.'); return; }
        const note = $o('#pv-note').value.trim() || null;
        const inv = $o('#pv-invoice').value;
        const btn = $o('button[type="submit"]');
        btn.disabled = true;
        try {
          const res = inv
            ? await apiFetch(`/api/invoices/${inv}/payments`, { method: 'POST', body: JSON.stringify({ date, amount: value, note }) })
            : await apiFetch(`/api/tenants/${$o('#pv-tenant').value}/payments`, { method: 'POST', body: JSON.stringify({ date, amount: value, note }) });
          if (!res.ok) { fail(errorMessage(res, await readJson(res), 'Nem sikerült rögzíteni a befizetést.')); return; }
          close();
          await load();
          root.dispatchEvent(new CustomEvent('payments-changed', { bubbles: true }));
        } finally {
          btn.disabled = false;
        }
      });
    }

    // ---------- események ----------
    root.addEventListener('click', async (e) => {
      const cell = e.target.closest('.pv-cell, .pv-tile');
      if (cell && !cell.disabled) {
        selected = { propertyId: cell.dataset.p, month: Number(cell.dataset.m) };
        root.querySelectorAll('.pv-cell.selected, .pv-tile.selected').forEach((b) => b.classList.remove('selected'));
        cell.classList.add('selected');
        openDetail(cell);
        return;
      }
      if (e.target.closest('[data-pv="add"]')) { openPayment(); return; }
      const del = e.target.closest('[data-del]');
      if (del) {
        if (!(await uiConfirm('Biztosan törlöd ezt a befizetést? A bérlő egyenlegéből is törlődik.', { title: 'Befizetés törlése', confirmText: 'Törlés', danger: true }))) return;
        const res = await apiFetch(`/api/tenants/${del.dataset.tenant}/payments/${del.dataset.del}`, { method: 'DELETE' });
        if (!res.ok && res.status !== 204) { await uiAlert(errorMessage(res, await readJson(res), 'Nem sikerült törölni.'), { title: 'Törlés sikertelen' }); return; }
        await load();
        root.dispatchEvent(new CustomEvent('payments-changed', { bubbles: true }));
      }
    });
    q('[data-pv="year"]').addEventListener('change', (e) => { year = Number(e.target.value); selected = null; load(); });
    if (!single) {
      q('[data-pv="property"]').addEventListener('change', (e) => { filterProperty = e.target.value; selected = null; load(); });
      apiFetch('/api/properties').then((r) => (r.ok ? r.json() : [])).then((props) => {
        q('[data-pv="property"]').innerHTML = '<option value="">Minden ingatlan</option>'
          + props.filter((p) => p.isActive).map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('');
      });
    }

    load();
    return { reload: load, openPayment };
  }

  window.PaymentsView = { mount };
})();
