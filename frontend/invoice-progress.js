// Bizonylat készítése és a bizonylat-műveletek (ingatlan-adatlap, Bizonylat csomagok, bérlő/tulajdonos adatlap):
// „Bizonylat készítése” ablak, generálás folyamatjelzővel, újrapróbálás és törlés.
// A szerver (POST /api/invoices/generate/stream) soronként jelzi a lépéseket (application/x-ndjson):
// {"type":"plan","steps":[…]}, {"type":"step","step":"pdf"}, …, {"type":"done","invoice":{…}} | {"type":"error",…}.
// A sáv a valós lépésekhez igazodik; egy lépésen belül lassan kúszik, hogy látszódjon, hogy dolgozik.
(function () {
  const STEP_LABELS = {
    data: 'Adatok összegyűjtése (bérleti díj, rezsitételek)',
    pdf: 'Bizonylat (PDF) elkészítése',
    provider: 'Számla kiállítása a számlázóban',
    upload: 'Mentés a tárhelyre',
    email: 'E-mail küldése a bérlőnek',
    save: 'Rögzítés',
  };
  const DEFAULT_PLAN = ['data', 'pdf', 'email', 'save'];
  const ICON = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><use href="assets/icons/icons.svg#${id}"/></svg>`;

  const style = document.createElement('style');
  style.textContent = `
    .gp-bar{height:10px;border-radius:999px;background:var(--accent-bg);overflow:hidden;margin:6px 0 4px;}
    .gp-fill{height:100%;width:0;border-radius:999px;background:var(--accent);transition:width .45s ease, background-color .2s ease;
      background-image:linear-gradient(45deg,rgba(255,255,255,.18) 25%,transparent 25%,transparent 50%,rgba(255,255,255,.18) 50%,rgba(255,255,255,.18) 75%,transparent 75%,transparent);
      background-size:16px 16px;animation:gp-stripes .8s linear infinite;}
    .gp-fill.done{animation:none;background-image:none;background-color:var(--green-solid);}
    .gp-fill.failed{animation:none;background-image:none;background-color:var(--coral-solid);}
    @keyframes gp-stripes{from{background-position:16px 0}to{background-position:0 0}}
    .gp-pct{display:flex;justify-content:space-between;font-size:12.5px;font-weight:600;color:var(--ink-soft);margin-bottom:14px;}
    .gp-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:9px;}
    .gp-steps li{display:flex;align-items:center;gap:10px;font-size:13.5px;color:var(--muted);font-weight:500;}
    .gp-steps .dot{width:22px;height:22px;border-radius:50%;border:1.5px solid var(--line-strong);display:flex;align-items:center;justify-content:center;flex-shrink:0;}
    .gp-steps .dot svg{width:12px;height:12px;}
    .gp-steps li.active{color:var(--ink);font-weight:600;}
    .gp-steps li.active .dot{border-color:var(--accent);border-top-color:transparent;animation:gp-spin .8s linear infinite;}
    .gp-steps li.ok{color:var(--ink-soft);}
    .gp-steps li.ok .dot{border-color:var(--green-solid);background:var(--green-solid);color:#fff;}
    @keyframes gp-spin{to{transform:rotate(360deg)}}
    .gp-result{margin-top:16px;padding:12px 14px;border-radius:10px;font-size:13.5px;font-weight:600;display:none;}
    .gp-result.show{display:block;}
    .gp-result.ok{background:var(--green-bg);color:var(--green);border:1px solid var(--green-border);}
    .gp-result.warn{background:var(--amber-bg);color:var(--amber);border:1px solid var(--amber-border);}
    .gp-result.error{background:var(--coral-bg);color:var(--coral);border:1px solid var(--coral-border);}
    .gp-result small{display:block;font-weight:500;margin-top:3px;}
    @media (prefers-reduced-motion: reduce){ .gp-fill,.gp-steps li.active .dot{animation:none;} .gp-fill{transition:none;} }
  `;
  document.head.appendChild(style);

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="gp-title">
      <div class="modal-head"><div><h2 id="gp-title">Bizonylat generálása</h2><p id="gp-sub"></p></div></div>
      <div class="modal-body">
        <div class="gp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-labelledby="gp-title"><div class="gp-fill" id="gp-fill"></div></div>
        <div class="gp-pct"><span id="gp-state">Indítás…</span><span id="gp-pct">0%</span></div>
        <ul class="gp-steps" id="gp-steps"></ul>
        <div class="gp-result" id="gp-result" role="status"></div>
      </div>
      <div class="modal-footer"><button class="btn btn-primary" type="button" id="gp-close" disabled>Generálás folyamatban…</button></div>
    </div>`;
  document.body.appendChild(overlay);
  const $ = (id) => overlay.querySelector(`#${id}`);

  let plan = DEFAULT_PLAN;
  let current = -1;
  let pct = 0;
  let creep = null;

  function setPct(value) {
    pct = Math.max(pct, Math.min(100, value));
    $('gp-fill').style.width = `${pct}%`;
    $('gp-pct').textContent = `${Math.round(pct)}%`;
    overlay.querySelector('.gp-bar').setAttribute('aria-valuenow', Math.round(pct));
  }
  function renderSteps() {
    $('gp-steps').innerHTML = plan.map((s, i) => {
      const cls = i < current ? 'ok' : i === current ? 'active' : '';
      return `<li class="${cls}"><span class="dot">${i < current ? ICON('check') : ''}</span>${STEP_LABELS[s] || s}</li>`;
    }).join('');
  }
  // Egy lépésen belül a sáv a lépés sávjának ~85%-áig kúszik, a következő lépésnél ugrik tovább.
  function enterStep(index) {
    current = index;
    renderSteps();
    const share = 100 / plan.length;
    setPct(share * index);
    $('gp-state').textContent = STEP_LABELS[plan[index]] || 'Folyamatban…';
    clearInterval(creep);
    const ceiling = share * (index + 0.85);
    creep = setInterval(() => setPct(pct + (ceiling - pct) * 0.08), 200);
  }
  function finish(kind, title, detail) {
    clearInterval(creep);
    current = kind === 'error' ? current : plan.length;
    renderSteps();
    const fill = $('gp-fill');
    fill.classList.toggle('done', kind !== 'error');
    fill.classList.toggle('failed', kind === 'error');
    if (kind !== 'error') setPct(100);
    $('gp-state').textContent = kind === 'error' ? 'Megszakadt' : 'Kész';
    const result = $('gp-result');
    result.className = `gp-result show ${kind}`;
    result.innerHTML = `${escapeHtml(title)}${detail ? `<small>${escapeHtml(detail)}</small>` : ''}`;
    const close = $('gp-close');
    close.disabled = false;
    close.textContent = 'Bezárás';
    close.focus();
  }

  // A rezsitételek csatolmányai (pl. szolgáltatói számlák) a bizonylat levelével kiküldhetők. Ha a bérlőnél be van
  // állítva, hogy kéri-e őket, az dönt. Ha nincs, itt egyszer rákérdezünk, felsorolva a csatolmányokat.
  // Eredmény: true / false (a válasz), null (nem kellett kérdezni), 'cancel' (a felhasználó visszalépett).
  async function askAttachments({ propertyId, year, month }) {
    let plan = null;
    try {
      const res = await apiFetch(`/api/invoices/attachment-plan?propertyId=${encodeURIComponent(propertyId)}&year=${year}&month=${month}`);
      if (res.ok) plan = await res.json();
    } catch { /* a csatolmányok nélkül is elkészülhet a bizonylat */ }
    if (!plan || !plan.attachments.length || plan.preference !== 'Ask' || !plan.willEmail) return null;

    return new Promise((resolve) => {
      const size = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
      const box = document.createElement('div');
      box.className = 'modal-overlay ui-dialog-overlay';
      box.innerHTML = `
        <div class="modal ui-dialog attach-ask" role="dialog" aria-modal="true" aria-labelledby="attach-ask-title">
          <div class="modal-head"><div><h2 id="attach-ask-title">Mellékletekkel küldöd?</h2>
            <p>A bizonylat rezsitételeihez ${plan.attachments.length} csatolmány tartozik. Menjenek a bérlőnek a bizonylat levelével?</p></div></div>
          <div class="modal-body">
            <ul class="attach-ask-list">${plan.attachments.map((a) => `
              <li><span class="attach-ask-name">${escapeHtml(a.fileName)}</span><span class="dim">${escapeHtml(a.entryLabel)}, ${size(a.sizeBytes)}</span></li>`).join('')}</ul>
            <p class="attach-ask-hint">${plan.tenantName ? `${escapeHtml(plan.tenantName)} adatlapján` : 'A bérlő adatlapján'} beállíthatod, hogy mindig kapja-e a mellékleteket, így legközelebb nem kell kérdezni.</p>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" type="button" data-answer="cancel">Mégse</button>
            <button class="btn btn-secondary" type="button" data-answer="no">Mellékletek nélkül</button>
            <button class="btn btn-primary" type="button" data-answer="yes">Mellékletekkel</button>
          </div>
        </div>`;
      document.body.appendChild(box);
      requestAnimationFrame(() => box.classList.add('open'));
      const done = (answer) => {
        box.classList.remove('open');
        document.removeEventListener('keydown', onKey, true);
        setTimeout(() => box.remove(), 200);
        resolve(answer === 'yes' ? true : answer === 'no' ? false : 'cancel');
      };
      const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done('cancel'); } };
      document.addEventListener('keydown', onKey, true);
      box.addEventListener('mousedown', (e) => { if (e.target === box) done('cancel'); });
      box.querySelectorAll('[data-answer]').forEach((b) => b.addEventListener('click', () => done(b.dataset.answer)));
      setTimeout(() => box.querySelector('[data-answer="yes"]').focus(), 30);
    });
  }

  // Visszaadja a kész bizonylatot (InvoiceDto), vagy null-t, ha a generálás nem jutott el a mentésig (vagy a
  // felhasználó a mellékletek kérdésénél visszalépett).
  window.generateInvoiceWithProgress = async function (args) {
    const sendAttachments = await askAttachments(args);
    if (sendAttachments === 'cancel') return null;
    return runGeneration({ ...args, sendAttachments });
  };

  function runGeneration({ propertyId, year, month, propertyName, sendAttachments }) {
    plan = DEFAULT_PLAN;
    current = -1;
    pct = 0;
    $('gp-fill').className = 'gp-fill';
    $('gp-fill').style.width = '0';
    $('gp-pct').textContent = '0%';
    $('gp-state').textContent = 'Indítás…';
    $('gp-result').className = 'gp-result';
    $('gp-sub').textContent = `${propertyName ? `${propertyName}, ` : ''}${year}. ${MONTH_NAMES[month - 1].toLowerCase()}`;
    const close = $('gp-close');
    close.disabled = true;
    close.textContent = 'Generálás folyamatban…';
    renderSteps();
    overlay.classList.add('open');

    return new Promise((resolve) => {
      let invoice = null;
      close.onclick = () => { overlay.classList.remove('open'); resolve(invoice); };

      (async () => {
        try {
          const res = await apiFetch('/api/invoices/generate/stream', { method: 'POST', body: JSON.stringify({ propertyId, year, month, sendAttachments }) });
          if (!res.ok || !res.body) {
            const data = await res.json().catch(() => ({}));
            finish('error', 'Nem sikerült elindítani a generálást.', errorMessage(res, data, ''));
            return;
          }
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let ended = false;
          const handle = (msg) => {
            if (msg.type === 'plan' && Array.isArray(msg.steps) && msg.steps.length) { plan = msg.steps; renderSteps(); }
            else if (msg.type === 'step') { const i = plan.indexOf(msg.step); if (i >= 0) enterStep(i); }
            else if (msg.type === 'done') {
              ended = true;
              invoice = msg.invoice;
              if (invoice.status === 'Failed') finish('error', 'A bizonylat nem készült el.', invoice.errorMessage || '');
              else if (invoice.status === 'Sent') finish('ok', `${invoice.number}: elkészült, és elküldtük a bérlőnek.`, `Összeg: ${formatCurrency(invoice.amountTotal)}`);
              else finish('warn', `${invoice.number}: elkészült, de e-mailben nem ment ki.`, 'A bérlőnek nincs e-mail-címe, vagy a küldés nem sikerült. A PDF a bizonylatok listájából letölthető.');
            } else if (msg.type === 'error') { ended = true; finish('error', msg.message || 'Hiba történt a generálás során.'); }
          };
          for (;;) {
            const { value, done } = await reader.read();
            if (value) buffer += decoder.decode(value, { stream: true });
            let nl;
            while ((nl = buffer.indexOf('\n')) >= 0) {
              const line = buffer.slice(0, nl).trim();
              buffer = buffer.slice(nl + 1);
              if (line) { try { handle(JSON.parse(line)); } catch { /* hiányos sor — kihagyjuk */ } }
            }
            if (done) break;
          }
          if (!ended) finish('error', 'A kapcsolat megszakadt a generálás közben.', 'Frissítsd az oldalt, és nézd meg a bizonylat állapotát.');
        } catch (e) {
          finish('error', 'Hiba történt a generálás során.', e.message || '');
        }
      })();
    });
  };
})();

// ---------- Bizonylat készítése ablak ----------
// propertyId megadásakor az ingatlan rögzített (adatlap), különben választható (Bizonylat csomagok).
// Alapból a következő kiküldés időszaka (annak a rezsije kerül rá). onDone: a generálás után hívódik.
(function () {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="ic-title">
      <div class="modal-head">
        <div><h2 id="ic-title">Bizonylat készítése</h2><p id="ic-sub">Válaszd ki az időszakot. A bizonylatra az időszak rezsitételei kerülnek.</p></div>
        <button class="modal-close" type="button" data-ic-close aria-label="Bezárás"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#x"/></svg></button>
      </div>
      <div class="modal-body">
        <div class="form-error" id="ic-error"></div>
        <form id="ic-form">
          <div class="field" id="ic-property-field"><label for="ic-property">Ingatlan</label><select id="ic-property" required></select></div>
          <div class="field-row">
            <div class="field"><label for="ic-year">Év</label><input type="number" id="ic-year" min="2000" max="2100" required></div>
            <div class="field"><label for="ic-month">Hónap</label><select id="ic-month" required></select></div>
          </div>
          <p class="hint" id="ic-hint"></p>
        </form>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" type="button" data-ic-close>Mégse</button>
        <button class="btn btn-primary" type="submit" form="ic-form" id="ic-submit">Bizonylat készítése</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const $ = (id) => overlay.querySelector(`#${id}`);
  $('ic-month').innerHTML = MONTH_NAMES.map((n, i) => `<option value="${i + 1}">${n}</option>`).join('');

  let properties = [];
  let onDone = null;
  const close = () => overlay.classList.remove('open');
  overlay.querySelectorAll('[data-ic-close]').forEach((b) => b.addEventListener('click', close));
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('.ui-menu')) close(); });

  function applyDefaults() {
    const p = properties.find((x) => x.id === $('ic-property').value);
    const now = new Date();
    $('ic-year').value = p?.nextPeriodYear ?? now.getFullYear();
    $('ic-month').value = String(p?.nextPeriodMonth ?? now.getMonth() + 1);
    $('ic-hint').textContent = p
      ? `A következő automatikus kiküldés: ${String(p.nextBillingAt).slice(0, 10).replace(/-/g, '. ')}, ez a ${MONTH_NAMES[p.nextPeriodMonth - 1].toLowerCase()}i bizonylat.${p.isActive ? '' : ' Az ingatlan inaktív.'}`
      : '';
  }
  $('ic-property').addEventListener('change', applyDefaults);

  window.openInvoiceCreateDialog = async function ({ propertyId = null, onDone: done = null } = {}) {
    onDone = done;
    $('ic-error').classList.remove('show');
    const res = await apiFetch('/api/properties');
    properties = res.ok ? await res.json() : [];
    const list = propertyId ? properties.filter((p) => p.id === propertyId) : properties.filter((p) => p.isActive);
    $('ic-property').innerHTML = list.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');
    $('ic-property-field').hidden = !!propertyId;
    $('ic-sub').textContent = propertyId && list[0]
      ? `${list[0].name}: válaszd ki az időszakot. A bizonylatra az időszak rezsitételei kerülnek.`
      : 'Válaszd ki az ingatlant és az időszakot. A bizonylatra az időszak rezsitételei kerülnek.';
    if (!list.length) {
      await uiAlert('Nincs aktív ingatlan, amihez bizonylat készülhetne.', { title: 'Bizonylat készítése' });
      return;
    }
    applyDefaults();
    overlay.classList.add('open');
    setTimeout(() => (propertyId ? $('ic-month') : $('ic-property')).focus(), 50);
  };

  $('ic-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const propertyId = $('ic-property').value;
    const year = Number($('ic-year').value);
    const month = Number($('ic-month').value);
    const property = properties.find((p) => p.id === propertyId);
    if (!propertyId || !(year >= 2000 && year <= 2100)) {
      $('ic-error').textContent = 'Válassz ingatlant és érvényes évet.';
      $('ic-error').classList.add('show');
      return;
    }
    // Ha az időszakra már van bizonylat, a generálás azt frissíti (ugyanazzal a sorszámmal) — ezt előbb jóvá kell hagyni.
    const invRes = await apiFetch(`/api/properties/${propertyId}/invoices`);
    const existing = invRes.ok ? (await invRes.json()).find((i) => i.periodYear === year && i.periodMonth === month && invoiceIsActive(i)) : null;
    if (existing && existing.status !== 'Failed') {
      const sent = existing.status === 'Sent';
      const ok = await uiConfirm(
        `Erre az időszakra már van ${sent ? 'kiküldött' : 'legenerált'} bizonylat: ${existing.number} (${formatCurrency(existing.amountTotal)}).\n\n`
        + `Újrakészítéskor ugyanezzel a sorszámmal, a mostani adatokkal készül el${sent ? ', és a bérlő e-mailben újra megkapja' : ''}.`,
        { title: 'Bizonylat újrakészítése', confirmText: 'Újrakészítés', danger: sent });
      if (!ok) return;
    }
    close();
    await generateInvoiceWithProgress({ propertyId, year, month, propertyName: property?.name });
    document.dispatchEvent(new CustomEvent('invoices-changed'));
    if (onDone) onDone();
  });
})();

// ---------- Bizonylat-műveletek a bizonylattáblákban (onclick-ből hívva) ----------
window.invoiceRetry = async (propertyId, year, month, propertyName) => {
  await generateInvoiceWithProgress({ propertyId, year, month, propertyName });
  document.dispatchEvent(new CustomEvent('invoices-changed'));
};

// Aktív bizonylat: nem sztornó bizonylat, és nem is sztornózták (ilyenből egy van időszakonként; ez zárja a rezsit).
window.invoiceIsActive = (i) => !i.cancelledAt && !i.cancelsInvoiceId;

// A kiállított bizonylat nem törölhető és nem archiválható, csak sztornózható: ilyenkor külön sztornó bizonylat
// készül (negatív összegekkel, az eredetire hivatkozva). Mindkettő megmarad és a havi csomagba is bekerül; az időszak
// rezsitételei újra szerkeszthetők, és új bizonylat készíthető rá.
window.invoiceCancel = async (id, number, sent) => {
  const ok = await uiConfirm(
    `A(z) ${number} bizonylat sztornózásakor:\n\n`
    + `• külön sztornó bizonylat készül (${number}-S) negatív összegekkel, az eredetire hivatkozva;\n`
    + '• az eredeti „sztornózott” jelölést kap, mindkettő bekerül a havi csomagba;\n'
    + (sent ? '• a bérlő e-mailben megkapja a sztornó bizonylatot;\n' : '')
    + '• az időszak rezsitételei újra szerkeszthetők, és új bizonylat készíthető rá.\n\n'
    + 'A sztornózás nem vonható vissza.',
    { title: 'Bizonylat sztornózása', confirmText: 'Sztornózás', danger: true });
  if (!ok) return false;
  const res = await apiFetch(`/api/invoices/${id}/cancel`, { method: 'POST' });
  if (!res.ok) {
    await uiAlert(errorMessage(res, await readJson(res), 'Nem sikerült sztornózni a bizonylatot.'), { title: 'Sztornózás sikertelen' });
    return false;
  }
  document.dispatchEvent(new CustomEvent('invoices-changed'));
  return true;
};

// Fizetés rögzíthető: kiállított, aktív bizonylat bérlővel, amelyből még van hátralék.
window.invoiceRemaining = (i) => Math.max(0, Math.round((Number(i.amountTotal) - Number(i.paidAmount || 0)) * 100) / 100);
window.invoiceCanBePaid = (i) => invoiceIsActive(i) && i.status !== 'Failed' && !!i.tenantName && invoiceRemaining(i) > 0;

// Fizetés rögzítése a bizonylatra: dátum (alapból ma), összeg (alapból a hátralék — SZJA-t fizető bérlőnél a végösszeg
// már az SZJA-mentes összeg), megjegyzés. Részletekben is rögzíthető; a bérlő egyenlegébe is bekerül.
window.invoiceMarkPaid = (invoice) => new Promise((resolve) => {
  const i = invoice;
  const remaining = invoiceRemaining(i);
  const szja = (i.lines || []).some((l) => /^SZJA levonás/.test(l.label));
  const t = new Date();
  const today = `${t.getFullYear()}. ${String(t.getMonth() + 1).padStart(2, '0')}. ${String(t.getDate()).padStart(2, '0')}.`;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay ui-dialog-overlay';
  overlay.innerHTML = `
    <form class="modal ui-dialog" role="dialog" aria-modal="true" aria-labelledby="ip-title" novalidate>
      <div class="modal-head"><div><h2 id="ip-title">Fizetés rögzítése</h2><p class="ip-sub"></p></div></div>
      <div class="modal-body">
        <dl class="ip-sum"></dl>
        <div class="field"><label for="ip-date">Fizetés dátuma</label><input id="ip-date" type="text" inputmode="numeric" placeholder="ÉÉÉÉ. HH. NN." autocomplete="off"></div>
        <div class="field"><label for="ip-amount">Befizetett összeg (Ft)</label><input id="ip-amount" type="text" inputmode="decimal" autocomplete="off"></div>
        <div class="field"><label for="ip-note">Megjegyzés</label><input id="ip-note" type="text" maxlength="500" placeholder="pl. átutalás, készpénz" autocomplete="off"></div>
        <div class="form-error" id="ip-error"></div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" type="button" data-ip-cancel>Mégse</button>
        <button class="btn btn-primary" type="submit" data-ip-ok>Rögzítés</button>
      </div>
    </form>`;
  overlay.querySelector('.ip-sub').textContent = `${i.number} · a bérlő egyenlegébe is bekerül`;
  const row = (k, v) => `<div><dt>${escapeHtml(k)}</dt><dd>${v}</dd></div>`;
  overlay.querySelector('.ip-sum').innerHTML = [
    row(szja ? 'Végösszeg (SZJA-mentes)' : 'Végösszeg', formatCurrency(i.amountTotal)),
    Number(i.paidAmount) > 0 ? row('Eddig befizetve', formatCurrency(i.paidAmount)) : '',
    row('Hátralék', `<b>${formatCurrency(remaining)}</b>`),
  ].join('');
  overlay.querySelector('#ip-date').value = today;
  overlay.querySelector('#ip-amount').value = String(remaining).replace('.', ',');
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('open'));
  overlay.querySelector('#ip-amount').focus();
  overlay.querySelector('#ip-amount').select();
  const close = (result) => { overlay.classList.remove('open'); setTimeout(() => overlay.remove(), 200); resolve(result); };
  overlay.querySelector('[data-ip-cancel]').addEventListener('click', () => close(false));
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(false); });
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(false); });
  overlay.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = overlay.querySelector('#ip-error');
    const fail = (msg) => { err.textContent = msg; err.classList.add('show'); };
    const m = /^(\d{4})[.\-/ ]\s*(\d{1,2})[.\-/ ]\s*(\d{1,2})\.?$/.exec(overlay.querySelector('#ip-date').value.trim());
    if (!m) { fail('A dátumot ÉÉÉÉ. HH. NN. alakban add meg.'); return; }
    const date = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    const amount = Number(overlay.querySelector('#ip-amount').value.replace(/[\s ]/g, '').replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) { fail('Adj meg nullánál nagyobb összeget.'); return; }
    const btn = overlay.querySelector('[data-ip-ok]');
    btn.disabled = true;
    try {
      const res = await apiFetch(`/api/invoices/${i.id}/payments`, {
        method: 'POST', body: JSON.stringify({ date, amount, note: overlay.querySelector('#ip-note').value.trim() || null }),
      });
      if (!res.ok) { fail(errorMessage(res, await readJson(res), 'Nem sikerült rögzíteni a fizetést.')); return; }
      close(true);
      document.dispatchEvent(new CustomEvent('invoices-changed'));
    } finally {
      btn.disabled = false;
    }
  });
});

// A bizonylat összes befizetésének visszavonása.
window.invoiceUnmarkPaid = async (id, number) => {
  if (!(await uiConfirm(`Visszavonod a(z) ${number} bizonylatra rögzített összes befizetést? A bérlő egyenlegéből is törlődnek.`,
    { title: 'Befizetések visszavonása', confirmText: 'Visszavonás', danger: true }))) return false;
  const res = await apiFetch(`/api/invoices/${id}/payments`, { method: 'DELETE' });
  if (!res.ok) { await uiAlert(errorMessage(res, await readJson(res), 'Nem sikerült visszavonni.'), { title: 'Sikertelen' }); return false; }
  document.dispatchEvent(new CustomEvent('invoices-changed'));
  return true;
};

// A tábla-gombokból: a bizonylat adatait (sorokkal együtt) a gyorsítótárból vesszük.
window.__invoiceCache = new Map();
window.invoiceMarkPaidById = (id) => { const i = window.__invoiceCache.get(id); if (i) invoiceMarkPaid(i); };

// A bizonylat adatlapjának címe; a from paraméterrel tér vissza oda, ahonnan megnyitották.
window.invoiceDetailUrl = (i, from) => `invoice-detail.html?id=${encodeURIComponent(i.id)}${from ? `&from=${encodeURIComponent(from)}` : ''}`;

// A bizonylat PDF-je a böngésző saját PDF-nézegetőjében, új ablakban (onnan nyomtatható). Az ablakot rögtön, a kattintásra
// nyitjuk meg (különben a böngésző letiltaná), és a letöltött PDF-et utána töltjük bele.
window.invoiceOpenPdf = async (id) => {
  const w = window.open('', '_blank');
  if (w) w.document.title = 'PDF betöltése…';
  try {
    const res = await fetch(`${API_BASE}/api/invoices/${id}/pdf`, { headers: authHeaders() });
    if (res.status === 401) { w?.close(); clearAuth(); location.href = 'login.html'; return; }
    if (!res.ok) throw new Error((await readJson(res)).message || 'Nem sikerült betölteni a PDF-et.');
    const url = URL.createObjectURL(new Blob([await res.blob()], { type: 'application/pdf' }));
    if (w) w.location.href = url; else window.open(url, '_blank');
  } catch (e) {
    w?.close();
    uiAlert(e.message || 'Nem sikerült betölteni a PDF-et.', { title: 'PDF megnyitása' });
  }
};

// A „…” gomb felugró ablaka: a bizonylat sorszáma és bérlője, alatta a használható műveletek egymás alatt.
const invoiceMenuActions = (i) => [
  invoiceCanBePaid(i) && ['pay', 'ph-hand-coins', 'Fizetés rögzítése', 'btn-secondary'],
  invoiceIsActive(i) && i.status !== 'Failed' && ['cancel', 'x', 'Sztornó', 'btn-danger'],
  i.status !== 'Failed' && ['download', 'download', 'Letöltés', 'btn-secondary'],
  i.status === 'Failed' && invoiceIsActive(i) && ['retry', 'rotate-ccw', 'Újrapróbálás', 'btn-secondary'],
].filter(Boolean);

window.invoiceOpenMenu = (id) => {
  const i = window.__invoiceCache.get(id);
  if (!i) return;
  const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><use href="assets/icons/icons.svg#${n}"/></svg>`;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal inv-menu" role="dialog" aria-modal="true" aria-labelledby="inv-menu-title">
      <div class="modal-head"><div><h2 id="inv-menu-title"></h2><p></p></div>
        <button class="modal-close" type="button" data-x aria-label="Bezárás">${icon('x')}</button></div>
      <div class="modal-body inv-menu-actions">${invoiceMenuActions(i).map(([act, ico, label, cls]) =>
        `<button class="btn ${cls}" type="button" data-act="${act}">${icon(ico)}${label}</button>`).join('')}</div>
    </div>`;
  overlay.querySelector('h2').textContent = i.number;
  overlay.querySelector('.modal-head p').textContent = i.tenantName || 'Nincs bérlő';
  document.body.appendChild(overlay);
  const close = () => { overlay.classList.remove('open'); document.removeEventListener('keydown', onKey); setTimeout(() => overlay.remove(), 200); };
  const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) close(); };
  document.addEventListener('keydown', onKey);
  overlay.querySelector('[data-x]').addEventListener('click', close);
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  overlay.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
    close();
    ({
      pay: () => invoiceMarkPaid(i),
      cancel: () => invoiceCancel(i.id, i.number, i.status === 'Sent'),
      download: () => downloadFile(`/api/invoices/${i.id}/pdf`, `${i.number}.pdf`),
      retry: () => invoiceRetry(i.propertyId, i.periodYear, i.periodMonth, i.propertyName),
    })[b.dataset.act]();
  }));
  requestAnimationFrame(() => { overlay.classList.add('open'); overlay.querySelector('[data-act]')?.focus(); });
};

// A bizonylattáblák Művelet oszlopa: nyomtatás (a PDF a böngésző nézegetőjében, új ablakban) és „…” (a többi művelet
// felugró ablakban: fizetés rögzítése, sztornó, letöltés; sikertelennél újrapróbálás).
window.invoiceActionButtons = function (i) {
  const icon = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><use href="assets/icons/icons.svg#${id}"/></svg>`;
  window.__invoiceCache.set(i.id, i);
  const buttons = [];
  if (i.status !== 'Failed') {
    buttons.push(`<button class="icon-btn" type="button" title="Megnyitás nyomtatáshoz" aria-label="${escapeHtml(i.number)} megnyitása nyomtatáshoz" onclick="invoiceOpenPdf(${jsArg(i.id)})">${icon('ph-printer')}</button>`);
  }
  if (invoiceMenuActions(i).length) {
    buttons.push(`<button class="icon-btn icon-btn-plain" type="button" title="További műveletek" aria-label="${escapeHtml(i.number)}: további műveletek" aria-haspopup="dialog" onclick="invoiceOpenMenu(${jsArg(i.id)})">${icon('ph-dots-three')}</button>`);
  }
  return `<span class="invoice-actions">${buttons.join('')}</span>`;
};

// Állapotcímke a bizonylattáblákhoz: a sztornó bizonylat „Sztornó”, a sztornózott „Sztornózott” jelölést kap.
window.invoiceStatusTag = function (i, labels) {
  if (i.cancelsInvoiceId) return '<span class="status-tag storno">Sztornó</span>';
  if (i.cancelledAt) return '<span class="status-tag cancelled" title="Sztornózva: ' + escapeHtml(formatDate(i.cancelledAt)) + '">Sztornózott</span>';
  if (i.paidAt) return `<span class="status-tag paid" title="${escapeHtml(labels[i.status] || i.status)}">Fizetve ${escapeHtml(formatDate(i.paidAt))}</span>`;
  if (Number(i.paidAmount) > 0) return `<span class="status-tag warn partial" title="Befizetve ${escapeHtml(formatCurrency(i.paidAmount))} / ${escapeHtml(formatCurrency(i.amountTotal))}">Részben fizetve</span>`;
  return `<span class="status-tag ${escapeHtml(i.status)}">${labels[i.status] || escapeHtml(i.status)}</span>`;
};
