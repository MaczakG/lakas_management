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
    tile($('tax-flat'), '10% költséghányaddal', t.flatTax, diff > 0 && t.flatTax < t.itemizedTax, diff, [
      ['Bevétel', huf(t.income)],
      ['Költséghányad (10%)', signed(-(t.income - t.flatProfit))],
      ['Jövedelem', huf(t.flatProfit)],
    ]);
    tile($('tax-itemized'), 'Tételes költségelszámolással', t.itemizedTax, diff > 0 && t.itemizedTax < t.flatTax, diff, [
      ['Bevétel', huf(t.income)],
      ['Elszámolható költségek', signed(-t.costs)],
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
