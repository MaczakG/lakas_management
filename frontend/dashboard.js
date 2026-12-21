// Vezérlőpult — a 2026.11.22-i minta szerint: teendők, határidők, négy mutató, ingatlan-kártyák. A formázók a közös
// charts.js-ből (VizCharts) jönnek.
requireAuth();

(function () {
  const $ = (id) => document.getElementById(id);

  let data = null;

  const { MONTH_SHORT, huf, inYear } = VizCharts;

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
    $('go-utility').dataset.propertyId = d.propertyId || '';
  }

  // ---------- mutatók ----------
  function renderKpis() {
    const d = data;
    $('kpi-invoiced-label').textContent = `Kiállítva ${inYear(d.year)}`;
    $('kpi-invoiced').textContent = huf(d.invoicedTotal);
    $('kpi-invoiced-sub').textContent = d.invoiceCount
      ? `${d.invoiceCount} bizonylat · lakbér ${huf(d.invoicedRent)} · rezsi ${huf(d.invoicedUtility)}`
      : 'Még nincs kiállított bizonylat.';
    $('kpi-paid-label').textContent = `Befizetve ${inYear(d.year)}`;
    $('kpi-paid').textContent = huf(d.paidInYear);
    $('kpi-paid-sub').textContent = d.invoicedTotal > 0
      ? `${(d.paidInYear / d.invoicedTotal * 100).toLocaleString('hu-HU', { maximumFractionDigits: 1 })}% a kiállítottból`
      : 'Nincs kiállított bizonylat.';
    $('kpi-outstanding-card').classList.toggle('is-due', d.outstandingTotal > 0);
    $('kpi-outstanding').textContent = huf(d.outstandingTotal);
    $('kpi-outstanding-sub').innerHTML = d.outstandingTenants
      ? `${d.outstandingTenants} bérlő · <span class="dash-link">részletek</span>`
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
        action = link(`property-detail.html?id=${encodeURIComponent(t.propertyId)}#utility`, 'Rögzítés');
        break;
      case 'overdue': {
        const days = -dayDiff(t.date);
        title = `Lejárt fizetés: ${huf(t.amount)}`;
        sub = t.count > 1
          ? `${t.tenantName} · ${t.count} bizonylat, a legrégebbi (${t.reference}) ${days} napja lejárt`
          : `${t.tenantName} · ${t.reference}, ${days} napja lejárt`;
        // F-44: felszólítás kiküldése (e-mail a lejárt bizonylatokról) és az egyenleg.
        action = `<button type="button" class="dash-link" data-remind="${escapeHtml(t.tenantId)}" data-name="${escapeHtml(t.tenantName)}">Felszólítás</button> · ${link(`${tenantLink}#balance`, 'Folyószámla')}`;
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
    const limit = 4; // legfeljebb 4 sor; a többi a „+ N további teendő” alatt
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
        : e.kind === 'paymentDue' ? 'payments.html' : null;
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

  function renderAll() {
    if (!data) return;
    renderLead();
    renderTodos();
    renderDeadlines();
    renderKpis();
    renderPropertyCards();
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
  load();
  window.addEventListener('utility-saved', () => load(data?.year));
  // A Bizonylatok menüpont megszűnt: a bizonylat közvetlenül innen készíthető (a kiválasztott ingatlanra, ha van).
  $('create-invoice-btn').addEventListener('click', () => openInvoiceCreateDialog({ propertyId: data?.propertyId || null, onDone: () => load(data?.year) }));

  // ---------- F-51: a mutatók a megfelelő menüpontra visznek; F-46: kintlévőség részletezése ----------
  document.querySelectorAll('.kpi.is-link').forEach((card) => {
    const go = () => {
      if (card.dataset.action === 'outstanding') { openOutstanding(); return; }
      const pid = data?.propertyId;
      // Egy ingatlanra szűrve a Rezsi az ingatlan Pénzügyek fülére visz (F-58).
      if (pid && card.dataset.href === 'utility-entry.html') { location.href = `property-detail.html?id=${encodeURIComponent(pid)}#utility`; return; }
      location.href = card.dataset.href + (pid && card.dataset.href !== 'invoice-bundles.html' ? `?id=${encodeURIComponent(pid)}` : '');
    };
    card.addEventListener('click', (e) => { if (!e.target.closest('a,button')) go(); });
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });

  async function sendReminder(tenantId, name) {
    if (!(await uiConfirm(`Kiküldjük a fizetési felszólítást ${name} részére? Az e-mail a lejárt bizonylatokat, a hátralékot és a bankszámlaszámot tartalmazza.`,
      { title: 'Fizetési felszólítás', confirmText: 'Kiküldés' }))) return null;
    const res = await apiFetch(`/api/outstanding/${encodeURIComponent(tenantId)}/reminder`, { method: 'POST' });
    const body = await readJson(res);
    if (!res.ok) { await uiAlert(errorMessage(res, body, 'Nem sikerült kiküldeni a felszólítást.'), { title: 'Felszólítás' }); return null; }
    await uiAlert(`A felszólítás elment ${name} részére.`, { title: 'Felszólítás elküldve' });
    return body;
  }

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-remind]');
    if (!b) return;
    e.preventDefault();
    b.disabled = true;
    try {
      const r = await sendReminder(b.dataset.remind, b.dataset.name);
      if (r && b.closest('.os-row')) b.closest('.os-row').querySelector('.os-sent').textContent = `felszólítva: ${formatDate(new Date().toISOString().slice(0, 10))}`;
    } finally { b.disabled = false; }
  });

  async function openOutstanding() {
    const res = await apiFetch(`/api/outstanding${data?.propertyId ? `?propertyId=${encodeURIComponent(data.propertyId)}` : ''}`);
    const list = res.ok ? await res.json() : [];
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    const period = (i) => `${i.year}. ${MONTH_LOWER[i.month - 1]}`;
    overlay.innerHTML = `
      <div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="os-title">
        <div class="modal-head"><div><h2 id="os-title">Kintlévőség</h2><p>Melyik bérlő tartozik, és melyik bizonylatból adódik.</p></div>
          <button class="modal-close" type="button" data-x aria-label="Bezárás"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#x"/></svg></button></div>
        <div class="modal-body os-body">${list.length ? list.map((t) => `
          <section class="os-row">
            <div class="os-head">
              <div><a class="os-name" href="tenant-detail.html?id=${encodeURIComponent(t.tenantId)}#balance">${escapeHtml(t.tenantName)}</a>
                <div class="os-sub">${escapeHtml(t.propertyName || 'nincs ingatlan')} · <span class="os-sent">${t.reminderSentAt ? `felszólítva: ${formatDate(t.reminderSentAt.slice(0, 10))}` : 'még nem volt felszólítva'}</span></div></div>
              <div class="os-amount"><b>${huf(t.balance)}</b><small>${t.overdueAmount > 0 ? `ebből lejárt: ${huf(t.overdueAmount)}` : 'nincs lejárt'}</small></div>
            </div>
            ${t.invoices.length ? `<table class="os-table"><thead><tr><th>Bizonylat</th><th>Időszak</th><th>Határidő</th><th class="num">Nyitott</th></tr></thead><tbody>${t.invoices.map((i) => `
              <tr><td><a class="link" href="invoice-detail.html?id=${encodeURIComponent(i.id)}">${escapeHtml(i.number)}</a></td><td>${period(i)}</td>
                <td>${formatDate(i.dueDate)}${i.overdue ? ' <span class="status-tag missing">lejárt</span>' : ''}</td><td class="num">${huf(i.open)}</td></tr>`).join('')}</tbody></table>`
              : '<p class="os-note">A tartozás utólagos rezsiből vagy bizonylathoz nem kötött tételből adódik, ld. a bérlő egyenlegét.</p>'}
            <div class="os-actions">
              ${t.overdueAmount > 0 && t.email ? `<button class="btn btn-secondary btn-sm" type="button" data-remind="${escapeHtml(t.tenantId)}" data-name="${escapeHtml(t.tenantName)}">Felszólítás küldése</button>` : ''}
              <a class="btn btn-secondary btn-sm" href="tenant-detail.html?id=${encodeURIComponent(t.tenantId)}#balance">Egyenleg</a>
              ${t.propertyId ? `<a class="btn btn-secondary btn-sm" href="property-detail.html?id=${encodeURIComponent(t.propertyId)}#payments">Befizetések</a>` : ''}
            </div>
          </section>`).join('') : '<div class="panel-empty">Minden bérlő rendezett.</div>'}
        </div>
      </div>`;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));
    const close = () => { overlay.classList.remove('open'); setTimeout(() => overlay.remove(), 200); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    overlay.querySelector('[data-x]').addEventListener('click', close);
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  }
})();
