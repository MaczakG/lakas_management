// Vezérlőpult — a diagramok a közös charts.js-ből (VizCharts) jönnek.
requireAuth();

(function () {
  const $ = (id) => document.getElementById(id);
  const ICON = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><use href="assets/icons/icons.svg#${id}"/></svg>`;
  const css = (name) => getComputedStyle($('dash')).getPropertyValue(name).trim();

  let data = null;

  const { MONTH_SHORT, huf, inYear, showTip, hideTip, renderColumns, legend, categoryColor } = VizCharts;

  const MONTH_LOWER = MONTH_NAMES.map((m) => m.toLowerCase());
  const dayDiff = (iso) => Math.round((new Date(`${iso}T00:00:00`) - new Date(new Date().toDateString())) / 86400000);
  const shortDate = (iso) => { const d = new Date(`${iso}T00:00:00`); return `${MONTH_SHORT[d.getMonth()]}. ${d.getDate()}.`; };
  const link = (href, text) => `<a class="dash-link" href="${href}">${escapeHtml(text)}</a>`;
  const names = (list, max = 2) => list.length <= max ? list.join(', ') : `${list.slice(0, max).join(', ')} és még ${list.length - max}`;

  // ---------- fejléc ----------
  function renderLead() {
    const d = data;
    const today = new Date().toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }); // „2026. december 1., kedd”
    let what;
    if (d.propertyId) {
      const selected = d.properties.find((p) => p.id === d.propertyId);
      what = `${selected?.name ?? ''} · ${!selected?.isActive ? 'inaktív' : d.rentedProperties ? `kiadva${d.currentTenantName ? `, ${d.currentTenantName}` : ''}` : 'üres'}`;
    } else {
      what = d.activeProperties ? `${d.activeProperties} ingatlan, ebből ${d.rentedProperties} kiadva` : 'Még nincs aktív ingatlan.';
    }
    $('dash-lead').textContent = `${today} · ${what}`;
    $('go-utility').href = d.propertyId ? `utility-entry.html?id=${encodeURIComponent(d.propertyId)}` : 'utility-entry.html';
  }

  // ---------- mutatók ----------
  function renderKpis() {
    const d = data;
    $('kpi-invoiced-label').textContent = `Kiállítva ${inYear(d.year)}`;
    $('kpi-invoiced').textContent = huf(d.invoicedTotal);
    $('kpi-invoiced-sub').textContent = `${d.invoiceCount} bizonylat`;
    $('kpi-paid-label').textContent = `Befizetve ${inYear(d.year)}`;
    $('kpi-paid').textContent = huf(d.paidInYear);
    $('kpi-paid-sub').textContent = d.invoicedTotal > 0
      ? `${(d.paidInYear / d.invoicedTotal * 100).toLocaleString('hu-HU', { maximumFractionDigits: 1 })}% a kiállítottból`
      : 'Nincs kiállított bizonylat.';
    $('kpi-outstanding-card').classList.toggle('is-due', d.outstandingTotal > 0);
    $('kpi-outstanding').textContent = huf(d.outstandingTotal);
    $('kpi-outstanding-sub').innerHTML = d.outstandingTenants
      ? `${d.outstandingTenants} bérlő · ${link('tenants.html', 'részletek')}`
      : 'Minden bérlő rendezett.';
    $('kpi-utility-label').textContent = `Rezsi ${inYear(d.year)}`;
    $('kpi-utility').textContent = huf(d.utilityTotal);
    $('kpi-utility-sub').textContent = `${d.utilityEntryCount} rögzített tétel`;
  }

  // ---------- teendők ----------
  function todoHtml(t) {
    const tenantLink = t.tenantId ? `tenant-detail.html?id=${encodeURIComponent(t.tenantId)}` : null;
    const monthName = t.month ? MONTH_LOWER[t.month - 1] : '';
    let title; let sub; let action;
    switch (t.kind) {
      case 'utilityMissing':
      case 'utilityPending':
        title = t.kind === 'utilityMissing' ? `Hiányzik a${/^[aáeéiíoóöőuúüű]/.test(monthName) ? 'z' : ''} ${monthName}i rezsi` : `Kitöltendő tétel a${/^[aáeéiíoóöőuúüű]/.test(monthName) ? 'z' : ''} ${monthName}i rezsiben`;
        sub = `${t.propertyName} · a bizonylat ${shortDate(t.date)} készül`;
        action = link(`utility-entry.html?id=${encodeURIComponent(t.propertyId)}`, 'Rögzítés');
        break;
      case 'overdue': {
        const days = -dayDiff(t.date);
        title = `Lejárt fizetés: ${huf(t.amount)}`;
        sub = t.count > 1
          ? `${t.tenantName} · ${t.count} bizonylat, a legrégebbi (${t.reference}) ${days} napja lejárt`
          : `${t.tenantName} · ${t.reference}, ${days} napja lejárt`;
        action = link(`${tenantLink}#balance`, 'Egyenleg');
        break;
      }
      case 'failed':
      case 'unsent':
        title = t.kind === 'failed' ? `${t.count} bizonylat kiküldése sikertelen` : `${t.count} bizonylat kiküldésre vár`;
        sub = names(t.names);
        action = link('invoice-bundles.html', 'Megnyitás');
        break;
      case 'leaseExpired':
      case 'leaseEnding':
        title = t.kind === 'leaseExpired' ? 'Lejárt szerződés' : 'Lejáró szerződés';
        sub = `${t.tenantName} · ${t.propertyName} · ${formatDate(t.date)}`;
        action = link(tenantLink, 'Szerződés');
        break;
      default:
        return '';
    }
    return `<div class="todo">
      <span class="todo-dot ${t.severity}" aria-hidden="true"></span>
      <div class="todo-main"><div class="todo-title">${escapeHtml(title)}</div><div class="todo-sub">${escapeHtml(sub)}</div></div>
      <div class="todo-action">${action}</div>
    </div>`;
  }

  function renderTodos() {
    const list = data.todos;
    const urgent = list.filter((t) => t.severity === 'urgent').length;
    $('todo-urgent').hidden = !urgent;
    $('todo-urgent').textContent = `${urgent} sürgős`;
    if (!list.length) {
      $('todos').innerHTML = '<div class="panel-empty">Nincs teendő, minden rendben.</div>';
      return;
    }
    const limit = 6;
    $('todos').innerHTML = `<div class="todo-list">${list.slice(0, limit).map(todoHtml).join('')}</div>
      ${list.length > limit ? `<details class="more-details"><summary>+ ${list.length - limit} további teendő</summary><div class="todo-list">${list.slice(limit).map(todoHtml).join('')}</div></details>` : ''}`;
  }

  // ---------- közelgő határidők ----------
  function deadlineHtml(e) {
    const date = new Date(`${e.date}T00:00:00`);
    const tenant = e.tenantName ?? '';
    const [title, sub] = {
      billing: [e.count > 1 ? 'Bizonylatok kiállítása' : 'Bizonylat kiállítása', names(e.names)],
      paymentDue: ['Fizetési határidő', `${e.count} bizonylat, ${huf(e.amount)}`],
      leaseEnd: ['Szerződés lejár', `${tenant} · ${e.names[0]}`],
      moveIn: ['Beköltözés', `${tenant} · ${e.names[0]}`],
      moveOut: ['Kiköltözés', `${tenant} · ${e.names[0]}`],
    }[e.kind] || ['', ''];
    const href = e.tenantId ? `tenant-detail.html?id=${encodeURIComponent(e.tenantId)}`
      : e.propertyId ? `property-detail.html?id=${encodeURIComponent(e.propertyId)}`
        : e.kind === 'paymentDue' ? 'tenants.html' : null;
    const body = `<div class="date"><small>${MONTH_SHORT[date.getMonth()].toUpperCase()}</small><b>${date.getDate()}</b></div>
      <div class="what"><div class="t">${escapeHtml(title)}</div><div class="d">${escapeHtml(sub)}</div></div>`;
    return href ? `<a class="event" href="${href}">${body}</a>` : `<div class="event">${body}</div>`;
  }

  function renderDeadlines() {
    const list = data.deadlines;
    if (!list.length) {
      $('deadlines').innerHTML = '<div class="panel-empty">A következő hetekben nincs határidő.</div>';
      return;
    }
    const limit = 5;
    $('deadlines').innerHTML = `<div class="events">${list.slice(0, limit).map(deadlineHtml).join('')}</div>
      ${list.length > limit ? `<details class="more-details"><summary>+ ${list.length - limit} további határidő</summary><div class="events">${list.slice(limit).map(deadlineHtml).join('')}</div></details>` : ''}`;
  }

  // ---------- ingatlanok ----------
  function renderPropertyCards() {
    const balances = new Map((data.balanceByProperty || []).map((b) => [b.propertyId, b.expected - b.paid]));
    const list = propertyList.filter((p) => p.isActive && (!data.propertyId || p.id === data.propertyId));
    if (!list.length) {
      $('prop-cards').innerHTML = `<div class="panel-empty">Még nincs aktív ingatlan. ${link('properties.html', 'Ingatlan felvétele')}</div>`;
      return;
    }
    $('prop-cards').innerHTML = list.map((p) => {
      const rented = !!p.tenantNames;
      const bal = balances.get(p.id) ?? 0;
      const balHtml = !rented && bal === 0 ? '–'
        : bal > 0 ? `<span class="neg">${huf(bal)} tartozás</span>`
          : bal < 0 ? `<span class="pos">${huf(-bal)} túlfizetés</span>` : '<span class="pos">Rendezett</span>';
      const uMonth = MONTH_NAMES[(p.utilityPeriodMonth || p.nextPeriodMonth) - 1];
      const next = new Date(p.nextBillingAt);
      return `<a class="prop-card" href="property-detail.html?id=${encodeURIComponent(p.id)}">
        <div class="prop-card-head">
          <div class="prop-card-name"><b>${escapeHtml(p.name)}</b><small>${escapeHtml(p.tenantNames || 'Nincs bérlő')}</small></div>
          <span class="status-tag ${rented ? 'ok' : 'inactive'}">${rented ? 'Kiadva' : 'Üres'}</span>
        </div>
        <dl class="prop-card-rows">
          <div><dt>Bérleti díj</dt><dd>${rented && p.rentAmount ? escapeHtml(formatMoney(p.rentAmount, p.rentCurrency)) : '–'}</dd></div>
          <div><dt>Egyenleg</dt><dd>${balHtml}</dd></div>
          <div><dt>${escapeHtml(uMonth)}i rezsi</dt><dd>${utilityStateTag(p.utilityState)}</dd></div>
          <div><dt>Következő bizonylat</dt><dd>${next.toLocaleDateString('hu-HU')}</dd></div>
        </dl>
      </a>`;
    }).join('');
  }

  // Egyenleg (teljes időszak): várt − kifizetett. Pozitív = tartozás, negatív = túlfizetés.
  function renderBalance() {
    const d = data;
    const rows = d.balanceByProperty || [];
    const expected = { name: 'Várt', color: css('--viz-context'), values: rows.map((r) => r.expected) };
    const paid = { name: 'Kifizetett', color: css('--viz-accent'), values: rows.map((r) => r.paid) };
    $('balance-title').textContent = d.propertyId ? 'Várt és kifizetett összeg' : 'Várt és kifizetett összeg ingatlanonként';
    legend($('balance-legend'), [expected, paid]);
    const diff = (r) => {
      const b = r.expected - r.paid;
      return b > 0 ? `${huf(b)} tartozás` : b < 0 ? `${huf(-b)} túlfizetés` : 'rendezett';
    };
    renderColumns($('balance-chart'), {
      series: [expected, paid],
      stacked: false,
      labels: rows.map((r) => r.name),
      emptyText: 'Még nincs kiállított bizonylat vagy befizetés.',
      ariaLabel: 'Várt és kifizetett összeg ingatlanonként',
      tooltip: (i) => ({
        title: rows[i].name,
        rows: [
          { color: expected.color, label: 'Várt', value: huf(rows[i].expected) },
          { color: paid.color, label: 'Kifizetett', value: huf(rows[i].paid) },
        ],
        foot: `Egyenleg: ${diff(rows[i])}`,
      }),
    });
    $('balance-table').innerHTML = `<table><thead><tr><th>Ingatlan</th><th class="num">Várt</th><th class="num">Kifizetett</th><th class="num">Egyenleg</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td><a href="property-detail.html?id=${encodeURIComponent(r.propertyId)}">${escapeHtml(r.name)}</a></td><td class="num">${huf(r.expected)}</td><td class="num">${huf(r.paid)}</td><td class="num">${escapeHtml(diff(r))}</td></tr>`).join('')}
    </tbody></table>`;
  }

  function renderMonthly() {
    const d = data;
    const cur = { name: String(d.year), color: css('--viz-accent'), values: d.monthly.map((m) => m.amount) };
    const prev = { name: String(d.year - 1), color: css('--viz-context'), values: d.monthly.map((m) => m.previousAmount) };
    $('monthly-title').textContent = `Kiállított összeg havonta (${d.year})`;
    legend($('monthly-legend'), [cur, prev]);
    renderColumns($('monthly-chart'), {
      series: [prev, cur],
      stacked: false,
      capSeries: 1,
      emptyText: 'Ebben az évben még nincs bizonylat.',
      ariaLabel: `Kiállított összeg havonta, ${d.year} és ${d.year - 1}`,
      tooltip: (i) => ({
        title: `${MONTH_NAMES[i]}`,
        rows: [
          { color: cur.color, label: cur.name, value: huf(cur.values[i]) },
          { color: prev.color, label: prev.name, value: huf(prev.values[i]) },
        ],
        foot: `${d.monthly[i].count} db bizonylat ${inYear(d.year)}`,
      }),
    });
    $('monthly-table').innerHTML = `<table><thead><tr><th>Hónap</th><th class="num">${d.year}</th><th class="num">Bizonylatok</th><th class="num">${d.year - 1}</th></tr></thead><tbody>
      ${d.monthly.map((m, i) => `<tr><td>${MONTH_NAMES[i]}</td><td class="num">${huf(m.amount)}</td><td class="num">${m.count} db</td><td class="num">${huf(m.previousAmount)}</td></tr>`).join('')}
      <tr><td class="cell-main">Összesen</td><td class="num cell-main">${huf(d.invoicedTotal)}</td><td class="num">${d.invoiceCount} db</td><td class="num">${huf(d.monthly.reduce((s, m) => s + m.previousAmount, 0))}</td></tr>
    </tbody></table>`;
  }

  function renderStatus() {
    const d = data;
    const parts = [
      { key: 'sent', name: 'Kiküldve', tone: 'good', color: css('--status-good'), icon: 'check', ...d.sent },
      { key: 'generated', name: 'Nem küldött', tone: 'warning', color: css('--status-warning'), icon: 'hourglass', ...d.generated, darkInk: true },
      { key: 'failed', name: 'Sikertelen', tone: 'critical', color: css('--status-critical'), icon: 'triangle-alert', ...d.failed },
    ];
    const total = parts.reduce((s, p) => s + p.count, 0);
    $('status-sub').textContent = total ? `${total} bizonylat` : `${inYear(d.year)} még nincs bizonylat.`;
    const bar = total
      ? `<div class="segbar" role="img" aria-label="${escapeHtml(parts.map((p) => `${p.name}: ${p.count} db (${Math.round((p.count / total) * 100)}%)`).join(', '))}">
          ${parts.filter((p) => p.count > 0).map((p) => {
            const share = Math.round((p.count / total) * 100);
            return `<span class="seg${p.darkInk ? ' dark-ink' : ''}" data-key="${p.key}" style="flex:${p.count} 1 0;background:${p.color}">${share}%</span>`;
          }).join('')}
        </div>`
      : '<div class="segbar empty"></div>';
    $('status-chart').innerHTML = `${bar}
      <div class="status-list">
        ${parts.map((p) => `<div class="status-item${p.count ? '' : ' zero'}">
          <span class="ico ${p.tone}">${ICON(p.icon)}</span>
          <div><div class="name"><span class="sw" style="background:${p.color}"></span>${p.name}</div><div class="amt">${huf(p.amount)}</div></div>
          <span class="num">${p.count} db</span>
        </div>`).join('')}
      </div>
      ${d.failed.count || d.generated.count ? '<a class="link status-link" href="invoice-bundles.html">Megnyitás a Bizonylatok között<svg class="inline-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#arrow-right"/></svg></a>' : ''}`;
    // A túl keskeny szelet nem kap feliratot (nem vágjuk le) — az értéke a listában és a buborékban van.
    $('status-chart').querySelectorAll('.seg').forEach((seg) => {
      if (seg.scrollWidth > seg.clientWidth) seg.textContent = '';
      const p = parts.find((x) => x.key === seg.dataset.key);
      const content = { title: p.name, rows: [{ color: p.color, label: `${Math.round((p.count / total) * 100)}%`, value: `${p.count} db` }], foot: huf(p.amount) };
      seg.addEventListener('pointermove', (e) => showTip(content, e.clientX, e.clientY));
      seg.addEventListener('pointerleave', hideTip);
    });
  }

  function renderProperties() {
    // Egy ingatlannál az ingatlanonkénti bontásnak nincs értelme.
    $('property-card').hidden = !!data.propertyId;
    if (data.propertyId) return;
    $('property-chart-title').textContent = `Kiállított összeg ingatlanonként (${data.year})`;
    const list = data.byProperty;
    if (!list.length) {
      $('property-chart').innerHTML = `<div class="panel-empty">${inYear(data.year)} még nincs kiállított bizonylat.</div>`;
      return;
    }
    const limit = 10;
    const max = list[0].amount || 1;
    $('property-chart').innerHTML = `<div class="hbars">${list.slice(0, limit).map((p) => `
      <div class="hbar-row">
        <div class="hbar-name"><a href="property-detail.html?id=${encodeURIComponent(p.propertyId)}">${escapeHtml(p.name)}</a><span class="cnt">${p.count} db</span></div>
        <div class="hbar-line"><span class="hbar" style="width:calc((100% - 120px) * ${(p.amount / max).toFixed(4)})"></span><span class="hbar-val">${huf(p.amount)}</span></div>
      </div>`).join('')}</div>
      ${list.length > limit ? `<div class="more-note">+ ${list.length - limit} további ingatlan, összesen ${huf(list.slice(limit).reduce((s, p) => s + p.amount, 0))}</div>` : ''}`;
  }

  function renderUtility() {
    const d = data;
    const series = d.utilityCategories.map((name, i) => ({
      name,
      color: categoryColor($('dash'), i, name === 'Egyéb' && i === d.utilityCategories.length - 1),
      values: d.utilityMonthly.map((m) => m.values[i]),
    }));
    legend($('utility-legend'), series);
    const totals = d.utilityMonthly.map((m) => m.values.reduce((s, v) => s + v, 0));
    renderColumns($('utility-chart'), {
      series,
      stacked: true,
      emptyText: `${inYear(d.year)} még nincs felvett rezsi.`,
      ariaLabel: `Rezsi havonta kategóriánként, ${d.year}`,
      tooltip: (i) => ({
        title: MONTH_NAMES[i],
        rows: series.slice().reverse().map((s) => ({ color: s.color, label: s.name, value: huf(s.values[i]) })),
        foot: `Összesen: ${huf(totals[i])}`,
      }),
    });
    $('utility-table').innerHTML = series.length
      ? `<table><thead><tr><th>Hónap</th>${series.map((s) => `<th class="num">${escapeHtml(s.name)}</th>`).join('')}<th class="num">Összesen</th></tr></thead><tbody>
        ${MONTH_NAMES.map((m, i) => `<tr><td>${m}</td>${series.map((s) => `<td class="num">${huf(s.values[i])}</td>`).join('')}<td class="num cell-main">${huf(totals[i])}</td></tr>`).join('')}
      </tbody></table>`
      : '<div class="panel-empty">Nincs adat.</div>';
  }

  // Adózási kimutatás: SZJA 10% költséghányaddal és tételes költségelszámolással (ld. a szerveren: TaxEstimate).
  function renderTax() {
    const t = data.tax;
    $('tax-card').hidden = !t;
    if (!t) return;
    $('tax-title').textContent = `Adózási kimutatás ${inYear(data.year)}`;
    $('tax-sub').textContent = `Becsült SZJA (15%) a kiállított bizonylatok alapján. Bevétel: ${huf(t.income)}.`;
    const diff = Math.abs(t.flatTax - t.itemizedTax);
    const tile = (title, tax, better, rows) => `
      <div class="tax-tile-head"><span class="kpi-label">${title}</span>${better ? `<span class="tax-better">Kedvezőbb, ${huf(diff)}-tal kevesebb adó</span>` : ''}</div>
      <div class="kpi-value">${huf(tax)}</div>
      <dl class="tax-rows">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
    $('tax-flat').className = `tax-tile${diff && t.flatTax < t.itemizedTax ? ' is-better' : ''}`;
    $('tax-flat').innerHTML = tile('Adó 10% költséghányaddal', t.flatTax, diff > 0 && t.flatTax < t.itemizedTax, [
      ['Bevétel', huf(t.income)],
      ['Költséghányad (10%)', `− ${huf(t.income - t.flatProfit)}`],
      ['Jövedelem', huf(t.flatProfit)],
    ]);
    $('tax-itemized').className = `tax-tile${diff && t.itemizedTax < t.flatTax ? ' is-better' : ''}`;
    $('tax-itemized').innerHTML = tile('Adó tételes költségelszámolással', t.itemizedTax, diff > 0 && t.itemizedTax < t.flatTax, [
      ['Bevétel', huf(t.income)],
      ['Felvett költségek', `− ${huf(t.costs)}`],
      ['Jövedelem', t.itemizedProfit < 0 ? `− ${huf(-t.itemizedProfit)} (veszteség)` : huf(t.itemizedProfit)],
    ]);
    $('tax-withheld').hidden = !(t.withheld > 0);
    $('tax-withheld').textContent = t.withheld > 0 ? `Ebből ${huf(t.withheld)} SZJA-t a bérlő von le a bérleti díjból, és ő fizet be (a bizonylatokon szerepel).` : '';
    const signed = (n) => (n < 0 ? `− ${huf(-n)}` : huf(n));
    // Veszteséges hónapnál az éves tételes adó kisebb a havi adók összegénél (az éves jövedelemből számol).
    const lossMonth = t.months.some((m) => m.itemizedProfit < 0);
    $('tax-table').innerHTML = `<table><thead>
        <tr><th rowspan="2">Hónap</th><th class="num" rowspan="2">Bevétel</th><th class="num" rowspan="2">Költség</th><th class="num" colspan="2">10% költséghányad</th><th class="num" colspan="2">Tételes</th></tr>
        <tr><th class="num">Jövedelem</th><th class="num">Adó</th><th class="num">Jövedelem</th><th class="num">Adó</th></tr>
      </thead><tbody>
      ${t.months.map((m, i) => `<tr><td>${MONTH_NAMES[i]}</td><td class="num">${huf(m.income)}</td><td class="num">${huf(m.costs)}</td><td class="num">${huf(m.flatProfit)}</td><td class="num">${huf(m.flatTax)}</td><td class="num">${signed(m.itemizedProfit)}</td><td class="num">${huf(m.itemizedTax)}</td></tr>`).join('')}
      <tr><td class="cell-main">Összesen</td><td class="num cell-main">${huf(t.income)}</td><td class="num cell-main">${huf(t.costs)}</td><td class="num cell-main">${huf(t.flatProfit)}</td><td class="num cell-main">${huf(t.flatTax)}</td><td class="num cell-main">${signed(t.itemizedProfit)}</td><td class="num cell-main">${huf(t.itemizedTax)}</td></tr>
    </tbody></table>${lossMonth ? '<p class="tax-table-note">A veszteséges hónap az éves jövedelmet csökkenti, ezért az éves tételes adó kisebb lehet a havi adók összegénél.</p>' : ''}`;
  }

  function renderAll() {
    if (!data) return;
    renderLead();
    renderTodos();
    renderDeadlines();
    renderKpis();
    renderPropertyCards();
    renderTax();
    renderBalance();
    renderMonthly();
    renderStatus();
    renderProperties();
    renderUtility();
  }

  let propertyId = ''; // '' = összes ingatlan
  let propertyList = []; // az ingatlan-kártyákhoz (GET /api/properties)

  async function load(year) {
    $('dash').classList.add('loading'); // újratöltés közben a régi kép marad, halványítva
    try {
      const query = new URLSearchParams();
      if (year) query.set('year', year);
      if (propertyId) query.set('propertyId', propertyId);
      const [res, propsRes] = await Promise.all([
        apiFetch(`/api/dashboard${query.size ? `?${query}` : ''}`),
        apiFetch('/api/properties'),
      ]);
      const body = await readJson(res);
      if (!res.ok) throw new Error(errorMessage(res, body, 'Nem sikerült betölteni a vezérlőpultot.'));
      if (propsRes.ok) propertyList = await propsRes.json();
      data = body;
      const select = $('year-select');
      select.innerHTML = data.years.map((y) => `<option value="${y}"${y === data.year ? ' selected' : ''}>${y}</option>`).join('');
      $('property-select').innerHTML = '<option value="">Összes ingatlan</option>' + data.properties.map((p) =>
        `<option value="${escapeHtml(p.id)}"${p.id === data.propertyId ? ' selected' : ''}>${escapeHtml(p.name)}${p.isActive ? '' : ' (inaktív)'}</option>`).join('');
      $('page-error').classList.remove('show');
      renderAll();
    } catch (e) {
      $('page-error').textContent = e.message;
      $('page-error').classList.add('show');
    } finally {
      $('dash').classList.remove('loading');
    }
  }

  // Magyar névsorrend: a keresztnév a név végén.
  const name = (getAuth()?.user?.fullName || '').trim().split(/\s+/).pop();
  const hour = new Date().getHours();
  const hello = hour < 9 ? 'Jó reggelt' : hour < 18 ? 'Jó napot' : 'Jó estét';
  $('greeting').textContent = name ? `${hello}, ${name}!` : `${hello}!`;

  // ---------- mentés képként ----------
  // A html-to-image (assets/html-to-image) SVG-be ágyazva rajzolja újra az oldalt; a külső ikon-sprite hivatkozásait
  // (<use href="…icons.svg#…">) ott nem tudja feloldani, ezért mentés előtt az ikonok tartalma a helyükre kerül.
  let sprite = null;
  async function inlineIcons(root) {
    const uses = [...root.querySelectorAll('svg use')].filter((u) => (u.getAttribute('href') || '').includes('icons.svg#'));
    if (!uses.length) return;
    sprite ??= new DOMParser().parseFromString(await (await fetch('assets/icons/icons.svg')).text(), 'image/svg+xml');
    uses.forEach((u) => {
      const symbol = sprite.getElementById(u.getAttribute('href').split('#')[1]);
      if (!symbol) return;
      const svg = u.ownerSVGElement;
      if (symbol.getAttribute('viewBox')) svg.setAttribute('viewBox', symbol.getAttribute('viewBox'));
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      [...symbol.childNodes].forEach((n) => g.appendChild(document.importNode(n, true)));
      u.replaceWith(g);
    });
  }

  $('export-btn').addEventListener('click', async () => {
    const btn = $('export-btn');
    btn.disabled = true;
    try {
      const node = $('dash-export');
      await inlineIcons(node);
      await document.fonts.ready;
      const padX = 28;
      const padY = 24;
      const width = node.offsetWidth + padX * 2;
      const height = node.offsetHeight + padY * 2;
      const url = await htmlToImage.toPng(node, {
        pixelRatio: 2,
        width,
        height,
        backgroundColor: getComputedStyle(document.querySelector('.main')).backgroundColor,
        style: { padding: `${padY}px ${padX}px`, width: `${width}px`, height: `${height}px`, boxSizing: 'border-box', margin: '0' },
        filter: (n) => !(n.classList && n.classList.contains('no-export')),
      });
      const a = document.createElement('a');
      const d = new Date();
      a.download = `vezerlopult-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.png`;
      a.href = url;
      a.click();
    } catch {
      uiDialog('alert', 'Nem sikerült elmenteni a képet. Próbáld újra.');
    } finally {
      btn.disabled = false;
    }
  });

  $('year-select').addEventListener('change', (e) => load(Number(e.target.value)));
  $('property-select').addEventListener('change', (e) => { propertyId = e.target.value; load(data?.year); });
  let resizeTimer;
  let lastWidth = $('dash').clientWidth;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if ($('dash').clientWidth === lastWidth) return;
      lastWidth = $('dash').clientWidth;
      hideTip();
      renderBalance();
      renderMonthly();
      renderUtility();
    }, 120);
  });
  load();
})();
