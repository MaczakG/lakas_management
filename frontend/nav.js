// Megosztott oldalsáv és felső sáv — minden oldal <div class="app"> után rögtön behúzza <script src="nav.js">.
// document.write() a script-tag helyére teszi a markupot (klasszikus, szinkron script). A csak
// adminisztrátornak szóló menüpontok (data-admin-only) munkatársnál rejtve vannak — a szerver úgyis
// ellenőrzi a jogosultságot, ez csak a felületet tisztítja.
// Az ikonok a Phosphor-sprite-ból jönnek (assets/icons/icons.svg).
(function () {
  const icon = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><use href="assets/icons/icons.svg#${id}"/></svg>`;
  // only: 'admin' (adminisztrátor), 'billing' (fizető cég adminisztrátora — az üzemeltető saját cége nem fizet)
  const item = (href, ico, label, only) => `<a class="nav-item" href="${href}"${only ? ` data-only="${only}" hidden` : ''}><span class="ico">${icon(ico)}</span>${label}</a>`;

  document.write(`
  <button class="mobile-nav-toggle" id="mobile-nav-toggle" aria-label="Menü">${icon('menu')}</button>
  <div class="sidebar-backdrop" id="sidebar-backdrop"></div>
  <aside class="sidebar">
    <a class="brand" href="dashboard.html">
      <span class="brand-mark">${icon('house')}</span>
      <span class="brand-name">Lakáskezelő<small>Bérbeadás és bizonylatok</small></span>
    </a>

    <nav class="nav-scroll">
      ${item('dashboard.html', 'ph-squares-four', 'Vezérlőpult')}
      ${item('properties.html', 'ph-house-line', 'Ingatlanok')}
      ${item('owners.html', 'ph-key', 'Tulajdonosok')}
      ${item('tenants.html', 'ph-users-three', 'Bérlők')}
      ${item('payments.html', 'ph-hand-coins', 'Befizetések')}
      ${item('tax-report.html', 'ph-chart-bar', 'Adó és éves kimutatás')}
      ${item('subscription.html', 'ph-credit-card', 'Előfizetés', 'billing')}
    </nav>

    <span class="sidebar-version"><span id="version-tag"></span><br><a href="aszf.html" target="_blank">ÁSZF</a> · <a href="adatkezeles.html" target="_blank">Adatkezelés</a></span>
  </aside>
  <header class="topbar">
    <div class="bell" id="bell">
      <button class="bell-btn" type="button" id="bell-btn" aria-label="Értesítések" aria-haspopup="true" aria-expanded="false">${icon('bell')}<span class="bell-count" id="bell-count" hidden></span></button>
      <div class="bell-panel" id="bell-panel" hidden>
        <div class="bell-head"><b>Értesítések</b><span id="bell-sum"></span></div>
        <div class="bell-list" id="bell-list"><div class="bell-empty">Betöltés…</div></div>
        <button class="bell-foot" type="button" id="bell-all">Összes teendő</button>
      </div>
    </div>
    <a class="bell-btn hdr-btn" href="users.html" title="Felhasználók" aria-label="Felhasználók">${icon('ph-user-gear')}</a>
    <a class="bell-btn hdr-btn" href="settings.html" title="Beállítások" aria-label="Beállítások" data-only="admin" hidden>${icon('ph-gear-six')}</a>
    <span class="hdr-sep" aria-hidden="true"></span>
    <div class="sidebar-footer">
      <div class="avatar" id="avatar"></div>
      <div class="who"><span id="who-name">–</span><small id="who-company"></small></div>
    </div>
    <button class="btn btn-secondary btn-sm logout-btn" type="button" id="logout-link">${icon('log-out')}Kilépés</button>
  </header>`);

  // Az adatlap (property-detail.html) az Ingatlanok menüpont alá tartozik.
  const page = location.pathname.split('/').pop() || 'dashboard.html';
  // A dokumentum adatlapja ahhoz a menüponthoz tartozik, ahonnan megnyitották (?from=property:…).
  // A bizonylat adatlapja is (?from=…; alapból a Bizonylatok menüpont).
  const from = (new URLSearchParams(location.search).get('from') || '').split(':')[0];
  const fromPage = { property: 'properties.html', tenant: 'tenants.html', owner: 'owners.html', bundles: 'invoice-bundles.html' }[from];
  // Az Árfolyamok a Beállítások alá tartozik.
  const activePage = { 'property-detail.html': 'properties.html', 'tenant-detail.html': 'tenants.html', 'owner-detail.html': 'owners.html',
    'exchange-rates.html': 'settings.html', 'utility-entry.html': 'properties.html', 'invoice-bundles.html': 'dashboard.html',
    'document-detail.html': fromPage || 'properties.html', 'invoice-detail.html': fromPage || 'invoice-bundles.html' }[page] || page;
  window.__currentPage = page;
  // A Felhasználók és a Beállítások a fejlécben ül: az aktív oldal ikonja ott kap kiemelést.
  document.querySelectorAll('.topbar .hdr-btn[href]').forEach((a) => {
    if (a.getAttribute('href') === activePage) { a.classList.add('active'); a.setAttribute('aria-current', 'page'); }
  });
  document.querySelectorAll('.sidebar .nav-item[href]').forEach((a) => {
    if (a.getAttribute('href') === activePage) a.classList.add('active');
  });

  document.getElementById('mobile-nav-toggle')?.addEventListener('click', () => document.querySelector('.app').classList.toggle('sidebar-open'));
  document.getElementById('sidebar-backdrop')?.addEventListener('click', () => document.querySelector('.app').classList.remove('sidebar-open'));

  document.getElementById('logout-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    // Módosított adatlapról kilépve előbb rákérdez (ld. change-guard.js); máshol azonnal kiléptet.
    if (window.ChangeGuard) window.ChangeGuard.leave(logout); else logout();
  });

  const renderWho = () => {
    const auth = getAuth();
    if (!auth?.user) return;
    const name = auth.user.fullName || auth.user.email;
    document.getElementById('who-name').textContent = name;
    document.getElementById('who-name').title = auth.user.email;
    document.getElementById('who-company').textContent = auth.companyName || auth.user.email;
    document.getElementById('avatar').textContent = name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
    const visible = {
      admin: isAdmin(),
      billing: isAdmin() && auth.billingEnabled && !auth.billingExempt,
    };
    document.querySelectorAll('.sidebar [data-only], .topbar [data-only]').forEach((el) => { el.hidden = !visible[el.dataset.only]; });
  };
  renderWho();

  // A szerepkör és a cég neve közben változhat (pl. az admin átállította) — a tárolt munkamenetet
  // oldalbetöltéskor frissítjük a szerverről.
  if (getAuth()) {
    apiFetch('/api/auth/me').then((r) => (r.ok ? r.json() : null)).then((me) => {
      const auth = getAuth();
      if (!me || !auth) return;
      storeAuth({ ...auth, user: me.user, companyName: me.companyName });
      renderWho();
    }).catch(() => {});

    // Teendők a csengőbe (a Vezérlőpult teendői, az összes ingatlanra).
    apiFetch('/api/dashboard/todos').then((r) => (r.ok ? r.json() : [])).then((list) => { bellNotices.todos = list; renderBell(); })
      .catch(() => { bellNotices.todos = []; renderBell(); });

    // Előfizetés: értesítés a csengőben (próbaidő vége közel, sikertelen fizetés, lemondva, csak olvasható).
    apiFetch('/api/subscription/status').then((r) => (r.ok ? r.json() : null)).then((st) => {
      const auth = getAuth();
      if (!st || !auth) return;
      storeAuth({ ...auth, billingEnabled: st.billingEnabled, billingExempt: st.isOperator });
      renderWho();
      if (!st.billingEnabled || st.isOperator) return;
      showSubscriptionBanner(st);
    }).catch(() => {});
  }

  // ---------- Csengő: minden teendő egy helyen (a számláló a nyitott teendők száma; piros, ha van sürgős) ----------
  const bellNotices = { sub: null, todos: null };
  const MONTHS = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
  const art = (w) => (/^[aáeéiíoóöőuúüű]/i.test(w) ? 'az' : 'a');
  const namesText = (list) => (!list || !list.length ? '' : list.length <= 2 ? list.join(', ') : `${list.slice(0, 2).join(', ')} és még ${list.length - 2}`);
  function todoNotice(t) {
    const month = t.month ? MONTHS[t.month - 1] : '';
    const tenant = t.tenantId ? `tenant-detail.html?id=${encodeURIComponent(t.tenantId)}` : null;
    switch (t.kind) {
      case 'utilityMissing':
      case 'utilityPending':
        return { title: t.kind === 'utilityMissing' ? `Hiányzik ${art(month)} ${month}i rezsi` : `Kitöltendő tétel ${art(month)} ${month}i rezsiben`,
          sub: `${t.propertyName} · a bizonylat ${formatDate(t.date)} készül`, href: `property-detail.html?id=${encodeURIComponent(t.propertyId)}#utility` };
      case 'overdue':
        return { title: `Lejárt fizetés: ${formatCurrency(t.amount)}`,
          sub: `${t.tenantName} · ${t.count > 1 ? `${t.count} lejárt bizonylat` : t.reference}`, href: tenant && `${tenant}#balance` };
      case 'failed':
      case 'unsent':
        return { title: t.kind === 'failed' ? `${t.count} bizonylat kiküldése sikertelen` : `${t.count} bizonylat kiküldésre vár`,
          sub: namesText(t.names), href: 'invoice-bundles.html' };
      case 'leaseExpired':
      case 'leaseEnding':
        return { title: t.kind === 'leaseExpired' ? 'Lejárt szerződés' : 'Lejáró szerződés',
          sub: `${t.tenantName} · ${t.propertyName} · ${formatDate(t.date)}`, href: tenant };
      default:
        return null;
    }
  }
  function renderBell() {
    const list = document.getElementById('bell-list');
    if (!list) return;
    if (bellNotices.todos === null) return;
    const items = [
      ...(bellNotices.sub ? [bellNotices.sub] : []),
      ...bellNotices.todos.map((t) => { const n = todoNotice(t); return n && { ...n, tone: t.severity, kind: t.kind }; }).filter(Boolean),
    ];
    const urgent = items.filter((n) => n.tone === 'urgent').length;
    const count = document.getElementById('bell-count');
    count.hidden = !items.length;
    count.textContent = items.length > 99 ? '99+' : String(items.length);
    count.classList.toggle('is-urgent', urgent > 0);
    document.getElementById('bell-btn').setAttribute('aria-label', items.length ? `Értesítések: ${items.length}` : 'Értesítések');
    document.getElementById('bell-sum').textContent = urgent ? `${urgent} sürgős` : '';
    list.innerHTML = items.length
      ? items.map((n) => `<${n.href ? `a href="${escapeHtml(n.href)}"` : 'div'} class="bell-item tone-${escapeHtml(n.tone)}">
          ${todoTypeTile(n.kind)}
          <span class="bell-text"><b>${escapeHtml(n.title)}</b><small>${escapeHtml(n.sub || '')}</small></span>
        </${n.href ? 'a' : 'div'}>`).join('')
      : '<div class="bell-empty">Nincs teendő, minden rendben.</div>';
  }
  (function wireBell() {
    const btn = document.getElementById('bell-btn');
    const panel = document.getElementById('bell-panel');
    if (!btn || !panel) return;
    const close = () => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    document.getElementById('bell-all')?.addEventListener('click', () => { close(); openTodosModal(bellNotices.todos || []); });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      panel.hidden = !panel.hidden;
      btn.setAttribute('aria-expanded', String(!panel.hidden));
    });
    document.addEventListener('click', (e) => { if (!panel.hidden && !e.target.closest('#bell')) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  })();

  function showSubscriptionBanner(st) {
    const fmt = (d) => new Date(d).toLocaleDateString('hu-HU');
    const daysLeft = (d) => Math.max(0, Math.ceil((new Date(d) - Date.now()) / 86400000));
    let tone = 'info';
    let text = null;
    if (st.locked) {
      tone = 'danger';
      text = 'A fiók csak olvasható, mert nincs érvényes előfizetés. Az adataid megvannak, előfizetés után újra szerkesztheted őket.';
    } else if (st.status === 'PastDue') {
      tone = 'warn';
      text = `Nem sikerült megújítani az előfizetést. ${st.graceEndsAt ? fmt(st.graceEndsAt) + '-ig' : 'Néhány napig'} még használható. Fizess új kártyával.`;
    } else if (st.status === 'Trial') {
      const n = daysLeft(st.trialEndsAt);
      tone = n <= 3 ? 'warn' : 'info';
      text = `Ingyenes próbaidő: még ${n} nap (${fmt(st.trialEndsAt)}-ig).`;
    } else if (st.status === 'Active' && st.cancelAtPeriodEnd && st.paidUntil) {
      tone = 'warn';
      text = `Lemondtad az előfizetést: ${fmt(st.paidUntil)}-ig használható.`;
    }
    if (!text) return;
    bellNotices.sub = { tone: tone === 'danger' ? 'urgent' : tone === 'warn' ? 'warning' : 'info', kind: 'subscription', title: 'Előfizetés', sub: text,
      href: isAdmin() && window.__currentPage !== 'subscription.html' ? 'subscription.html' : null };
    renderBell();
  }

  // Melyik verzió fut éppen — nem hitelesített végpont, támogatáshoz/hibakereséshez hasznos.
  APP_INFO.then((v) => {
    showVersionTag(v);
  });
})();
