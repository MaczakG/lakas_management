// Adó és éves kimutatás: becsült SZJA tulajdonosonként (a tulajdoni hányaddal arányosan) vagy az összes ingatlanra,
// egy évre (GET /api/tax-report). Letölthető Excelben és PDF-ben (ugyanaz a tartalom).
requireAuth();

(function () {
  const $ = (id) => document.getElementById(id);
  const huf = (n) => formatCurrency(Math.round(n));
  const signed = (n) => (n < 0 ? `− ${huf(-n)}` : huf(n));
  const ALL = 'all'; // „Minden ingatlan” (tulajdonos nélkül, teljes összeggel)
  let data = null;

  const query = () => {
    const p = new URLSearchParams();
    if (data?.year) p.set('year', data.year);
    const owner = $('owner-select').value;
    if (owner && owner !== ALL) p.set('ownerId', owner);
    return p.toString();
  };

  function tile(el, title, tax, better, diff, rows) {
    el.className = `tax-tile${better ? ' is-better' : ''}`;
    el.innerHTML = `
      <div class="tax-tile-head"><span class="kpi-label">${title}</span>${better ? `<span class="tax-better">Kedvezőbb: ${huf(diff)}-tal kevesebb</span>` : ''}</div>
      <div class="kpi-value">${huf(tax)}</div>
      <dl class="tax-rows">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  }

  function render() {
    const d = data;
    $('business-note').hidden = !d.isBusiness;
    $('report').hidden = d.isBusiness;
    $('xlsx-btn').disabled = $('pdf-btn').disabled = d.isBusiness;
    if (d.isBusiness) return;
    const t = d.tax;
    const diff = Math.abs(t.flatTax - t.itemizedTax);
    // F-45: a bevétel tartalmazza a bérlő által levont SZJA-t (a kiállított bizonylatok végösszege ennyivel kevesebb).
    const income = t.withheld > 0
      ? [['Bevétel', huf(t.income)], ['<span class="tax-sub">ebből a bérlő által levont SZJA</span>', `<span class="tax-sub">${huf(t.withheld)}</span>`]]
      : [['Bevétel', huf(t.income)]];
    tile($('tax-flat'), '10% költséghányaddal', t.flatTax, diff > 0 && t.flatTax < t.itemizedTax, diff, [
      ...income,
      ['Költséghányad (10%)', signed(-(t.income - t.flatProfit))],
      ['Jövedelem', huf(t.flatProfit)],
    ]);
    tile($('tax-itemized'), 'Tételes költségelszámolással', t.itemizedTax, diff > 0 && t.itemizedTax < t.flatTax, diff, [
      ...income,
      ['Rezsi költségek', signed(-d.utilityCosts)],
      ['Egyéb költségek', signed(-d.otherCosts)],
      ['Jövedelem', t.itemizedProfit < 0 ? `${signed(t.itemizedProfit)} (veszteség)` : huf(t.itemizedProfit)],
    ]);
    $('tax-withheld').hidden = !(t.withheld > 0);
    $('tax-withheld').textContent = t.withheld > 0 ? `Ebből ${huf(t.withheld)} SZJA-t a bérlő von le a bérleti díjból, és ő fizet be.` : '';

    $('table-sub').textContent = d.ownerId ? 'A tulajdoni hányaddal arányosan' : 'Teljes összeggel';
    const rows = d.properties;
    if (!rows.length) {
      $('rows').innerHTML = `<tr class="empty-row"><td colspan="5">${d.ownerId ? 'Ehhez a tulajdonoshoz nincs ingatlan rendelve.' : 'Ebben az évben nincs bevétel vagy költség.'}</td></tr>`;
      return;
    }
    const pct = (s) => `${(s * 100).toLocaleString('hu-HU', { maximumFractionDigits: 1 })}%`;
    const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
    $('rows').innerHTML = rows.map((r) => `<tr>
        <td class="cell-main"><a class="link" href="property-detail.html?id=${encodeURIComponent(r.propertyId)}">${escapeHtml(r.name)}</a></td>
        <td class="num">${pct(r.share)}</td>
        <td class="num">${huf(r.income)}</td>
        <td class="num">${huf(r.costs)}</td>
        <td class="num">${huf(r.withheld)}</td>
      </tr>`).join('')
      + `<tr class="total"><td>Összesen</td><td></td><td class="num">${huf(sum('income'))}</td><td class="num">${huf(sum('costs'))}</td><td class="num">${huf(sum('withheld'))}</td></tr>`;
  }

  // ---------- egyéb levonható költségek ----------
  let properties = null;
  const isoDate = (iso) => { const [y, m, d] = iso.split('-'); return `${y}. ${m}. ${d}.`; };
  async function loadExpenses() {
    if (!data || data.isBusiness) return;
    const p = new URLSearchParams({ year: data.year });
    if (data.ownerId) p.set('ownerId', data.ownerId);
    const res = await apiFetch(`/api/expenses?${p}`);
    const list = res.ok ? await res.json() : [];
    $('expense-rows').innerHTML = list.length ? list.map((e) => `<tr${e.deductible ? '' : ' class="is-excluded" title="Javítás számla nélkül: nem számít bele"'}>
        <td class="nowrap">${isoDate(e.date)}</td>
        <td>${escapeHtml(e.propertyName)}</td>
        <td>${escapeHtml(e.category)}${e.category === 'Javítás' ? (e.invoiceBacked ? ' <span class="status-tag paid">számlával</span>' : ' <span class="status-tag inactive">számla nélkül, nem számít</span>') : ''}</td>
        <td>${escapeHtml(e.note || '')}</td>
        <td class="num">${huf(e.amount)}</td>
        <td class="num"><button class="icon-btn" type="button" title="Törlés" aria-label="Költség törlése" data-del-expense="${escapeHtml(e.id)}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#trash"/></svg></button></td>
      </tr>`).join('') : `<tr class="empty-row"><td colspan="6">${data.year}-ban még nincs rögzített egyéb költség.</td></tr>`;
  }

  async function openExpense() {
    properties ??= (await (await apiFetch('/api/properties')).json()).filter((p) => p.isActive);
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    const today = new Date();
    overlay.innerHTML = `
      <form class="modal" novalidate>
        <div class="modal-head"><div><h2>Költség rögzítése</h2><p>A tételes költségelszámolásban számít (tájékoztató becslés).</p></div>
          <button class="modal-close" type="button" data-x aria-label="Bezárás"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#x"/></svg></button></div>
        <div class="modal-body">
          <div class="form-error" data-err></div>
          <div class="field"><label for="ex-property">Ingatlan</label><select id="ex-property">${properties.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('')}</select></div>
          <div class="field"><label for="ex-category">Kategória</label><select id="ex-category">${data.expenseCategories.map((c) => `<option>${escapeHtml(c)}</option>`).join('')}</select></div>
          <div class="expense-form-row">
            <div class="field"><label for="ex-date">Dátum</label><input id="ex-date" type="text" inputmode="numeric" autocomplete="off" value="${today.getFullYear()}. ${String(today.getMonth() + 1).padStart(2, '0')}. ${String(today.getDate()).padStart(2, '0')}."></div>
            <div class="field"><label for="ex-amount">Összeg (Ft)</label><input id="ex-amount" type="text" inputmode="decimal" autocomplete="off"></div>
          </div>
          <div class="field"><label for="ex-note">Megjegyzés</label><input id="ex-note" type="text" maxlength="500" placeholder="pl. biztosító, számlaszám, mi készült"></div>
          <label class="checkbox-row" id="ex-backed-row" hidden><input type="checkbox" id="ex-backed">Számlával igazolt <span class="dim">(javítás csak így számít költségnek)</span></label>
        </div>
        <div class="modal-footer"><button class="btn btn-secondary" type="button" data-x>Mégse</button><button class="btn btn-primary" type="submit">Rögzítés</button></div>
      </form>`;
    document.body.appendChild(overlay);
    const $o = (sel) => overlay.querySelector(sel);
    const sync = () => { $o('#ex-backed-row').hidden = $o('#ex-category').value !== 'Javítás'; };
    $o('#ex-category').addEventListener('change', sync);
    sync();
    requestAnimationFrame(() => overlay.classList.add('open'));
    const close = () => { overlay.classList.remove('open'); setTimeout(() => overlay.remove(), 200); };
    overlay.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', close));
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
    overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    $o('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fail = (m) => { $o('[data-err]').textContent = m; $o('[data-err]').classList.add('show'); };
      const m = /^(\d{4})[.\-/ ]\s*(\d{1,2})[.\-/ ]\s*(\d{1,2})\.?$/.exec($o('#ex-date').value.trim());
      if (!m) { fail('A dátumot ÉÉÉÉ. HH. NN. alakban add meg.'); return; }
      const amount = Number($o('#ex-amount').value.replace(/[\s\u00A0]/g, '').replace(',', '.'));
      if (!Number.isFinite(amount) || amount <= 0) { fail('Adj meg nullánál nagyobb összeget.'); return; }
      const res = await apiFetch('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: $o('#ex-property').value,
          date: `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`,
          category: $o('#ex-category').value,
          amount,
          note: $o('#ex-note').value.trim() || null,
          invoiceBacked: $o('#ex-category').value === 'Javítás' && $o('#ex-backed').checked,
        }),
      });
      if (!res.ok) { fail(errorMessage(res, await readJson(res), 'Nem sikerült rögzíteni.')); return; }
      close();
      await load();
    });
  }

  $('expense-add').addEventListener('click', openExpense);
  $('expense-rows').addEventListener('click', async (e) => {
    const id = e.target.closest('[data-del-expense]')?.dataset.delExpense;
    if (!id) return;
    if (!(await uiConfirm('Biztosan törlöd ezt a költséget?', { title: 'Költség törlése', confirmText: 'Törlés', danger: true }))) return;
    const res = await apiFetch(`/api/expenses/${id}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) { await uiAlert(errorMessage(res, await readJson(res), 'Nem sikerült törölni.'), { title: 'Törlés sikertelen' }); return; }
    await load();
  });

  async function load(q = query()) {
    $('report').classList.add('loading');
    try {
      const res = await apiFetch(`/api/tax-report${q ? `?${q}` : ''}`);
      const body = await readJson(res);
      if (!res.ok) throw new Error(errorMessage(res, body, 'Nem sikerült betölteni a kimutatást.'));
      data = body;
      $('year-select').innerHTML = data.years.map((y) => `<option value="${y}"${y === data.year ? ' selected' : ''}>${y}</option>`).join('');
      $('owner-select').innerHTML = data.owners.map((o) => `<option value="${escapeHtml(o.id)}"${o.id === data.ownerId ? ' selected' : ''}>${escapeHtml(o.name)}</option>`).join('')
        + `<option value="${ALL}"${data.ownerId ? '' : ' selected'}>Minden ingatlan (hányad nélkül)</option>`;
      $('page-error').classList.remove('show');
      render();
      loadExpenses();
    } catch (e) {
      $('page-error').textContent = e.message;
      $('page-error').classList.add('show');
    } finally {
      $('report').classList.remove('loading');
    }
  }

  $('owner-select').addEventListener('change', () => load());
  $('year-select').addEventListener('change', (e) => { data.year = Number(e.target.value); load(); });
  $('xlsx-btn').addEventListener('click', () => downloadFile(`/api/tax-report/xlsx?${query()}`, 'ado-kimutatas.xlsx'));
  $('pdf-btn').addEventListener('click', () => downloadFile(`/api/tax-report/pdf?${query()}`, 'ado-kimutatas.pdf'));

  // Alapból az első tulajdonos (a minta szerint), ha van; különben minden ingatlan.
  (async () => {
    await load('');
    if (data?.owners.length && !data.isBusiness) await load(`year=${data.year}&ownerId=${encodeURIComponent(data.owners[0].id)}`);
  })();
})();
