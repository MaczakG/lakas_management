// Megosztott auth/API segédfüggvények — minden oldal betölti <script src="app.js"> a saját
// inline szkriptje előtt. localStorage-ban tárolja a munkamenetet (nincs "emlékezz rám" opció).
// A bejelentkezés kétlépcsős: jelszó + e-mailben kapott 6 jegyű kód (ld. login.html), a kapott JWT
// a szerveren visszavonható (jelszócsere/inaktiválás után 401 → automatikus kijelentkeztetés).
// Élesben (AWS EC2) a frontend és az API ugyanazon origin alól szolgál ki — az nginx
// reverse-proxyzza az /api/-t a backend felé, ezért üres (relatív) API_BASE kell. Helyi
// fejlesztésnél az API külön porton fut.
const API_BASE = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
  ? 'http://localhost:5080'
  : '';

function getAuth() {
  const raw = localStorage.getItem('lakaskezelo_auth');
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

function storeAuth(authResponse) {
  localStorage.setItem('lakaskezelo_auth', JSON.stringify(authResponse));
  markActivity(); // új belépés / meghosszabbítás: a tétlenségi idő innen indul
}

function clearAuth() {
  localStorage.removeItem('lakaskezelo_auth');
}

function authHeaders() {
  const auth = getAuth();
  return auth ? { Authorization: `Bearer ${auth.accessToken}` } : {};
}

// Minden oldal (a login/forgot/reset kivételével) ezt hívja a szkriptje elején — ha nincs
// munkamenet, azonnal a bejelentkezési oldalra irányít, mielőtt bármi más lefutna.
function requireAuth() {
  const auth = getAuth();
  if (!auth) {
    location.href = 'login.html';
    return null;
  }
  startIdleWatch();
  return auth;
}

// F-70: kijelentkeztetés 60 perc tétlenség után; minden kattintás és billentyű újraindítja az időt (az utolsó
// tevékenység a localStorage-ban van, így több lapon is közös). Használat közben a munkamenet (JWT) negyedóránként
// meghosszabbodik, ezért aktív felhasználót a token lejárta sem léptet ki.
const IDLE_LIMIT_MS = 60 * 60 * 1000;
const ACTIVITY_KEY = 'lakaskezelo_last_activity';
let idleWatchStarted = false;
let lastRefreshAt = 0;

function lastActivity() {
  try { return Number(localStorage.getItem(ACTIVITY_KEY)) || 0; } catch { return 0; }
}
function markActivity() {
  try { localStorage.setItem(ACTIVITY_KEY, String(Date.now())); } catch { /* privát mód: nem baj */ }
}
function idleLogout() {
  clearAuth();
  location.href = 'login.html?idle=1';
}
async function refreshSession() {
  const auth = getAuth();
  if (!auth || Date.now() - lastRefreshAt < 15 * 60 * 1000) return;
  lastRefreshAt = Date.now();
  try {
    const res = await fetch(`${API_BASE}/api/auth/refresh`, { method: 'POST', headers: authHeaders() });
    if (!res.ok) return;
    const data = await res.json();
    storeAuth({ ...getAuth(), accessToken: data.accessToken, expiresAt: data.expiresAt });
  } catch { /* hálózati hiba: a következő tevékenységnél újra próbálja */ }
}
function startIdleWatch() {
  if (idleWatchStarted) return;
  idleWatchStarted = true;
  const last = lastActivity();
  if (last && Date.now() - last > IDLE_LIMIT_MS) { idleLogout(); return; }
  markActivity();
  lastRefreshAt = Date.now();
  let throttle = 0;
  const onActivity = () => {
    if (Date.now() - throttle < 5000) return;
    throttle = Date.now();
    markActivity();
    refreshSession();
  };
  ['click', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, onActivity, { capture: true, passive: true }));
  setInterval(() => { if (Date.now() - lastActivity() > IDLE_LIMIT_MS) idleLogout(); }, 30 * 1000);
}

// Cégen belüli adminisztrátor-e (a szerver úgyis ellenőrzi — ez csak a felület elrejtéséhez kell).
function isAdmin() {
  return getAuth()?.user?.role === 'Admin';
}

function logout() {
  clearAuth();
  location.href = 'login.html';
}

// Közös fetch-wrapper: JSON body/response, Authorization fejléc, és 401 esetén automatikus
// kijelentkeztetés (lejárt/érvénytelen token) — így minden oldalnak csak a saját üzleti logikáját
// kell írnia, nem kell mindenhol külön kezelnie a lejárt munkamenetet.
async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    clearAuth();
    location.href = 'login.html';
    throw new Error('Nincs érvényes munkamenet.');
  }

  return res;
}

// Fájl letöltése az API-ról (PDF, ZIP) — sima <a href> nem küldené el a Bearer tokent, ezért
// fetch-csel töltjük le, és egy ideiglenes blob-linkkel mentetjük el a böngészővel.
async function downloadFile(path, fallbackName) {
  const res = await fetch(`${API_BASE}${path}`, { headers: authHeaders() });
  if (res.status === 401) {
    clearAuth();
    location.href = 'login.html';
    return;
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    await uiAlert(data.message || 'Nem sikerült letölteni a fájlt.', { title: 'Letöltés sikertelen' });
    return;
  }

  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename\*=UTF-8''([^;]+)/i) || disposition.match(/filename="?([^";]+)"?/i);
  const name = match ? decodeURIComponent(match[1]) : fallbackName;

  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Magyar számformátum explicit szeparátorokkal ("100 000", "1 234,56") — nem a böngésző
// locale-adataira bízzuk, mert egyes környezetekben vesszőt tett ezres elválasztónak.
// Nem törő szóközt használunk, hogy az összeg ne törjön két sorba.
// Hibaválasz szövege: a backend { message } JSON-t ad, de a túl sok kérésre (429) az nginx is
// válaszolhat saját, nem JSON törzzsel — ezért a JSON-olvasás itt nem dobhat hibát.
async function readJson(res) {
  return res.json().catch(() => ({}));
}

function errorMessage(res, data, fallback) {
  if (data && data.message) return data.message;
  if (res.status === 429) return 'Túl sok próbálkozás. Várj egy kicsit, és próbáld újra.';
  return fallback;
}

// Teszt-környezetben (a szerver /api/version-je "staging"-et mond) a böngészőfül címe "[TESZT]"-tel kezdődik
// (a korábbi sáv az oldal tetején megszűnt).
// A nyilvános /api/version (verzió, környezet, termék neve, nyitva van-e a regisztráció) — egyszer
// kérjük le, minden oldal ezt a promise-t használja.
// A menü alján a kiadás neve látszik (pl. „V1.1”); a pontos, dátum-alapú változat fölé állva olvasható.
function showVersionTag(v) {
  const tag = document.getElementById('version-tag');
  if (!tag || !v.version) return;
  tag.textContent = v.release ? `V${v.release}` : `v${v.version}`;
  tag.title = `Változat: ${v.version}`;
}

const APP_INFO = fetch(`${API_BASE}/api/version`).then((r) => r.json()).catch(() => ({}));

APP_INFO.then((v) => {
  if (!v.environment || v.environment === 'production') return;
  const show = () => {
    if (!document.title.startsWith('[TESZT]')) document.title = `[TESZT] ${document.title}`;
  };
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
}).catch(() => {});

// Az oldalfejléc élő számlálója (Yardly-minta): [{ n: 8, label: 'aktív', tone: 'ok' }, ...]
// → "● 8 aktív  ● 2 hiányzó rezsi". A 0 értékű, tone-nal jelölt (figyelmeztető) tételek kimaradnak.
function setPageState(parts) {
  const el = document.getElementById('page-state');
  if (!el) return;
  el.innerHTML = parts
    .filter((p) => !(p.tone && p.tone !== 'ok' && !p.n))
    .map((p) => `<span class="s ${p.tone || ''}"><b>${Number(p.n) || 0}</b> ${escapeHtml(p.label)}</span>`)
    .join('');
}

// HTML-escape szöveghez ÉS attribútumértékhez is (az idézőjeleket is kódolja) — minden oldal ezt
// használja, ha API-ból jövő szöveget tesz innerHTML-be vagy egy attribútumba.
function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Inline eseménykezelő (onclick="f(${jsArg(x)})") szöveges argumentuma: JS-string literál, ami
// HTML-attribútumban is biztonságos. Idézőjelek NÉLKÜL kell beilleszteni — a literál hozza a sajátját.
function jsArg(s) {
  return escapeHtml(JSON.stringify(String(s ?? '')));
}

function formatNumber(amount, decimals = 0) {
  const [intPart, fracPart] = Math.abs(Number(amount) || 0).toFixed(decimals).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  return `${Number(amount) < 0 ? '-' : ''}${grouped}${fracPart ? ',' + fracPart : ''}`;
}

function formatCurrency(amount) {
  return `${formatNumber(amount)} Ft`;
}

// A bérleti díj devizájának választéka: a forint és az Árfolyamok oldalon követett devizák (GET /api/exchange-rates).
// current: a bérlőnél most beállított deviza — akkor is szerepel, ha (már) nincs a követettek között.
function rentCurrencyOptions(rates, current) {
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const options = [{ value: 'HUF', label: 'Forint (Ft)' }, ...(rates || []).map((r) => ({
    value: r.currencyCode,
    label: r.name && r.name !== r.currencyCode ? `${cap(r.name)} (${r.currencyCode})` : r.currencyCode,
  }))];
  if (current && !options.some((o) => o.value === current)) options.push({ value: current, label: `${current} (nincs árfolyama)` });
  return options;
}

// Devizanem-érzékeny formázás — HUF-nál a megszokott "N Ft" (tizedesjegy nélkül), EUR/USD/GBP-nél
// "N,NN EUR/USD" (2 tizedesjeggyel, mivel ott gyakori a törtösszeg).
function formatMoney(amount, currency) {
  if (!currency || currency === 'HUF') return formatCurrency(amount);
  return `${formatNumber(amount, 2)} ${currency}`;
}

function formatDate(value) {
  if (!value) return '–';
  const d = new Date(value);
  return d.toLocaleDateString('hu-HU');
}

const MONTH_NAMES = ['Január', 'Február', 'Március', 'Április', 'Május', 'Június', 'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December'];

// ======================================================================================================
// Saját felugró ablakok és legördülő listák — a böngésző alert/confirm/prompt ablakai és a natív select-lista
// helyett, hogy minden a Lakáskezelő dizájnjában jelenjen meg. A stílusok a styles.css „ui-” részében.
// ======================================================================================================

// Párbeszédablak. Visszaad: alertnél undefined, confirmnál true/false, promptnál a beírt szöveg vagy null.
// opts: { title, confirmText, cancelText, danger, input: { value, placeholder, type, label } }
function uiDialog(kind, message, opts = {}) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay ui-dialog-overlay';
    const title = opts.title || (kind === 'alert' ? 'Értesítés' : kind === 'prompt' ? 'Megadás' : 'Megerősítés');
    const confirmText = opts.confirmText || (kind === 'alert' ? 'Rendben' : kind === 'prompt' ? 'Mentés' : 'Igen');
    const cancelText = opts.cancelText || 'Mégse';
    const input = opts.input || {};
    overlay.innerHTML = `
      <div class="modal ui-dialog" role="${kind === 'alert' ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-labelledby="ui-dialog-title">
        <div class="modal-head"><div><h2 id="ui-dialog-title"></h2></div></div>
        <div class="modal-body">
          <p class="ui-dialog-message"></p>
          ${kind === 'prompt' ? `<div class="field ui-dialog-field">${input.label ? '<label for="ui-dialog-input"></label>' : ''}<input id="ui-dialog-input" type="${input.type === 'number' ? 'number' : 'text'}" autocomplete="off"></div>` : ''}
        </div>
        <div class="modal-footer">
          ${kind === 'alert' ? '' : '<button class="btn btn-secondary" type="button" data-ui-cancel></button>'}
          <button class="btn ${opts.danger ? 'btn-danger-solid' : 'btn-primary'}" type="button" data-ui-ok></button>
        </div>
      </div>`;
    // A szövegek textContenttel kerülnek be (adatból is jöhetnek).
    overlay.querySelector('#ui-dialog-title').textContent = title;
    overlay.querySelector('.ui-dialog-message').textContent = message || '';
    overlay.querySelector('[data-ui-ok]').textContent = confirmText;
    const cancelBtn = overlay.querySelector('[data-ui-cancel]');
    if (cancelBtn) cancelBtn.textContent = cancelText;
    const field = overlay.querySelector('#ui-dialog-input');
    if (field) {
      field.value = input.value ?? '';
      if (input.placeholder) field.placeholder = input.placeholder;
      const label = overlay.querySelector('.ui-dialog-field label');
      if (label) label.textContent = input.label;
    }
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));

    const close = (result) => {
      overlay.classList.remove('open');
      document.removeEventListener('keydown', onKey, true);
      setTimeout(() => overlay.remove(), 200);
      if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
      resolve(result);
    };
    const ok = () => close(kind === 'prompt' ? field.value : kind === 'confirm' ? true : undefined);
    const cancel = () => close(kind === 'prompt' ? null : kind === 'confirm' ? false : undefined);
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
      else if (e.key === 'Enter' && (kind === 'alert' || document.activeElement === field)) { e.preventDefault(); ok(); }
      else if (e.key === 'Tab') {
        // a fókusz az ablakon belül marad
        const items = [...overlay.querySelectorAll('input,button')];
        const i = items.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); items[items.length - 1].focus(); }
        else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    overlay.querySelector('[data-ui-ok]').addEventListener('click', ok);
    if (cancelBtn) cancelBtn.addEventListener('click', cancel);
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay && kind !== 'alert') cancel(); });
    setTimeout(() => (field || (opts.danger && cancelBtn) || overlay.querySelector('[data-ui-ok]')).focus(), 30);
    if (field) setTimeout(() => field.select(), 40);
  });
}
const uiAlert = (message, opts) => uiDialog('alert', message, opts);
const uiConfirm = (message, opts) => uiDialog('confirm', message, opts);
const uiPrompt = (message, opts) => uiDialog('prompt', message, opts);

// Legördülő lista: minden egyszeres <select> natív lenyíló listája helyett saját lista nyílik (egérrel, érintéssel,
// billentyűzettel: Szóköz / Enter / Alt+↓). A <select> maga megmarad — az értéke, az eseményei (change) és a
// stílusa változatlan, így az oldalak kódja nem változik. Eseménydelegálással működik a később létrejövőkre is.
(function () {
  let menu = null;
  let current = null; // a nyitott <select>
  let active = -1;
  let typed = '';
  let typedTimer = null;

  const usable = (el) => el instanceof HTMLSelectElement && !el.multiple && !el.disabled && el.size <= 1;
  const options = () => [...current.options].filter((o) => !o.hidden);

  function close(refocus = true) {
    if (!menu) return;
    menu.remove();
    menu = null;
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('pointerdown', onOutside, true);
    window.removeEventListener('resize', onReflow);
    window.removeEventListener('scroll', onScroll, true);
    const sel = current;
    current = null;
    if (refocus && sel) sel.focus();
  }

  function setActive(i) {
    const items = menu.querySelectorAll('.ui-option');
    if (!items.length) return;
    active = Math.max(0, Math.min(items.length - 1, i));
    items.forEach((el, k) => el.classList.toggle('active', k === active));
    items[active].scrollIntoView({ block: 'nearest' });
  }

  function choose(index) {
    const opt = options()[index];
    if (!opt || opt.disabled) return;
    const sel = current;
    const changed = sel.value !== opt.value || sel.selectedIndex !== opt.index;
    sel.selectedIndex = opt.index;
    close();
    if (changed) {
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function position() {
    const r = current.getBoundingClientRect();
    menu.style.minWidth = `${Math.max(r.width, 160)}px`;
    menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - menu.offsetWidth - 8))}px`;
    const below = window.innerHeight - r.bottom - 8;
    const above = r.top - 8;
    const h = Math.min(menu.scrollHeight, 300);
    if (below >= Math.min(h, 200) || below >= above) {
      menu.style.top = `${r.bottom + 4}px`;
      menu.style.maxHeight = `${Math.min(300, below - 4)}px`;
    } else {
      menu.style.top = `${Math.max(8, r.top - 4 - Math.min(h, above - 4))}px`;
      menu.style.maxHeight = `${Math.min(300, above - 4)}px`;
    }
  }

  function open(sel) {
    if (menu) close(false);
    current = sel;
    menu = document.createElement('div');
    menu.className = 'ui-menu';
    menu.setAttribute('role', 'listbox');
    const label = sel.labels && sel.labels[0] ? sel.labels[0].textContent.trim() : sel.getAttribute('aria-label');
    if (label) menu.setAttribute('aria-label', label);
    options().forEach((o, i) => {
      const item = document.createElement('div');
      item.className = `ui-option${o.selected ? ' selected' : ''}${o.disabled ? ' disabled' : ''}`;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(o.selected));
      const text = document.createElement('span');
      text.textContent = o.textContent;
      item.appendChild(text);
      item.addEventListener('pointermove', () => setActive(i));
      item.addEventListener('click', () => choose(i));
      menu.appendChild(item);
    });
    if (!menu.children.length) {
      const empty = document.createElement('div');
      empty.className = 'ui-option disabled';
      empty.textContent = 'Nincs választható elem';
      menu.appendChild(empty);
    }
    document.body.appendChild(menu);
    position();
    const selIndex = options().findIndex((o) => o.selected);
    setActive(selIndex >= 0 ? selIndex : 0);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onOutside, true);
    window.addEventListener('resize', onReflow);
    window.addEventListener('scroll', onScroll, true);
  }

  function onKey(e) {
    if (!menu) return;
    const count = menu.querySelectorAll('.ui-option').length;
    // A lista által kezelt billentyű ne jusson tovább (pl. a választó Enter ne nyissa újra a listát).
    if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp', 'Enter', ' ', 'Escape'].includes(e.key)) e.stopPropagation();
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); setActive(active + 1); break;
      case 'ArrowUp': e.preventDefault(); setActive(active - 1); break;
      case 'Home': e.preventDefault(); setActive(0); break;
      case 'End': e.preventDefault(); setActive(count - 1); break;
      case 'PageDown': e.preventDefault(); setActive(active + 8); break;
      case 'PageUp': e.preventDefault(); setActive(active - 8); break;
      case 'Enter': case ' ': e.preventDefault(); choose(active); break;
      case 'Escape': e.preventDefault(); e.stopPropagation(); close(); break;
      case 'Tab': close(false); break;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          // gépelésre ugrás az első egyező elemre
          clearTimeout(typedTimer);
          typed += e.key.toLowerCase();
          typedTimer = setTimeout(() => { typed = ''; }, 700);
          const i = options().findIndex((o) => o.textContent.trim().toLowerCase().startsWith(typed));
          if (i >= 0) setActive(i);
        }
    }
  }
  function onOutside(e) {
    if (menu && !menu.contains(e.target) && e.target !== current && e.target.closest?.('label')?.control !== current) close(false);
  }
  function onReflow() { if (menu) position(); }
  function onScroll(e) { if (menu && !menu.contains(e.target)) close(false); }

  // Egér és érintés: a natív lista helyett a saját nyílik.
  document.addEventListener('mousedown', (e) => {
    const sel = e.target;
    if (!usable(sel) || e.button !== 0) return;
    e.preventDefault();
    sel.focus();
    if (menu && current === sel) close(); else open(sel);
  });
  // A mező feliratára kattintva a böngésző a saját listáját nyitná meg: helyette a saját nyílik.
  document.addEventListener('click', (e) => {
    const label = e.target.closest && e.target.closest('label');
    const sel = label && label.control;
    if (!usable(sel) || e.target === sel) return;
    e.preventDefault();
    sel.focus();
    if (menu && current === sel) close(); else open(sel);
  }, true);
  document.addEventListener('touchstart', (e) => {
    const sel = e.target;
    if (!usable(sel)) return;
    e.preventDefault();
    sel.focus();
    if (menu && current === sel) close(); else open(sel);
  }, { passive: false });
  document.addEventListener('keydown', (e) => {
    const sel = e.target;
    if (menu || !usable(sel)) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'F4' || (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp'))) {
      e.preventDefault();
      open(sel);
    }
  });
})();

// Egy rezsi-hónap állapota a tételei alapján (tételenkénti zárolás): van kitöltendő (még összeg nélküli) tétel →
// „Kitöltendő”; mind bizonylaton → „Bizonylaton”; van bizonylaton lévő és még nyitott is (utólag felvett) →
// „Utólagos tétel” (a következő bizonylatra kerül); egyik sem → „Rendben”; nincs tétel → „Hiányzik”. A szavak
// ugyanazok, mint az ingatlan rezsiállapotánál (utilityStateTag), hogy minden oldalon egyformán szerepeljenek. A „tovább számlázandó” tétel soha nem
// kerül bizonylatra, ezért a zárolásnál nem számít.
function utilityPeriodTag(entries) {
  if (!entries.length) return '<span class="status-tag missing">Hiányzik</span>';
  if (entries.some((e) => e.isPending && !e.isLocked)) {
    return '<span class="status-tag warn" title="Van még összeg nélküli tétel: amíg nincs kitöltve, nem kerül bizonylatra">Kitöltendő</span>';
  }
  const billable = entries.filter((e) => !e.forwardBilled);
  const locked = billable.filter((e) => e.isLocked).length;
  if (billable.length && locked === billable.length) {
    return billable.some((e) => e.invoiceId) ? '<span class="status-tag inactive">Bizonylaton</span>' : '<span class="status-tag inactive">Lezárva</span>';
  }
  if (locked > 0) return '<span class="status-tag warn" title="Az utólag felvett tételek a következő bizonylatra kerülnek">Utólagos tétel</span>';
  return '<span class="status-tag ok">Rendben</span>';
}

// Több e-mail-cím egy mezőben (a bérlő értesítőinek címzettjei): vesszővel, pontosvesszővel, szóközzel vagy új
// sorral elválasztva. { value } a ", "-vel összefűzött címeket adja (üresnél null), { error } a hibaüzenetet.
const EMAIL_LIST_MAX = 5;
function splitEmails(text) {
  const seen = new Set();
  return String(text ?? '').split(/[,;\s]+/).filter((a) => {
    if (!a || seen.has(a.toLowerCase())) return false;
    seen.add(a.toLowerCase());
    return true;
  });
}
function parseEmailList(text) {
  const addresses = splitEmails(text);
  if (!addresses.length) return { value: null };
  const invalid = addresses.find((a) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a));
  if (invalid) return { error: `Érvénytelen e-mail-cím: ${invalid}` };
  if (addresses.length > EMAIL_LIST_MAX) return { error: `Legfeljebb ${EMAIL_LIST_MAX} e-mail-cím adható meg.` };
  return { value: addresses.join(', ') };
}

// A bérleti szerződés lejáratának jelzése: a megadott napon belül „N nap múlva lejár”, utána „N napja lejárt”;
// távolabbi lejáratnál (és kiköltözött bérlőnél) üres. noticeDays: a Beállításokban megadott értesítési idő.
function leaseEndTag(leaseEndDate, noticeDays = 30, movedOut = false) {
  if (!leaseEndDate || movedOut) return '';
  const [y, m, d] = String(leaseEndDate).split('-').map(Number);
  const now = new Date();
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  if (days > noticeDays) return '';
  if (days > 0) return `<span class="status-tag warn">${days} nap múlva lejár</span>`;
  if (days === 0) return '<span class="status-tag warn">Ma jár le</span>';
  return `<span class="status-tag missing">${-days} napja lejárt</span>`;
}

// A következő bizonylat rezsijének állapota (PropertyDto.utilityState): Ok / Pending / Missing → Rendben / Kitöltendő /
// Hiányzik — minden oldalon ugyanezekkel a szavakkal.
function utilityStateTag(state) {
  if (state === 'Pending') return '<span class="status-tag warn" title="Van kitöltendő (nem fix) rezsitétel">Kitöltendő</span>';
  if (state === 'Missing') return '<span class="status-tag missing">Hiányzik</span>';
  return '<span class="status-tag ok">Rendben</span>';
}

// F-42: a havi rácsok (Rezsi, Befizetések) keskeny képernyőn vízszintesen görgethetők; betöltéskor az aktuális hónap
// oszlopa látszódjon (ne kelljen odagörgetni). headCells: a 12 hónap fejléccellája, month: 1–12.
function scrollToMonth(scroller, headCells, month) {
  if (!scroller || scroller.scrollWidth <= scroller.clientWidth) return;
  const th = headCells[Math.min(Math.max(month, 1), 12) - 1];
  if (!th) return;
  // A kiválasztott hónap után még két hónap (vagy a sor vége) látszódjon.
  scroller.scrollLeft = Math.max(0, th.offsetLeft + th.offsetWidth * 3 - scroller.clientWidth);
}

// ---------- Illusztrációk (assets/illustrations — Home Owner csomag, a fő színre festve) ----------

// Üres lista: a táblák üres sora (.empty-row) és a panelek üres állapota (.panel-empty) egy kis rajzot kap a szöveg
// fölé, a szöveg tartalma szerint. A „Betöltés…” és a hibaüzenetek nem kapnak rajzot.
const EMPTY_ILLUSTRATIONS = [
  [/nincs találat|szűrés/i, 'empty-search'], [/bérlő/i, 'empty-tenants'], [/bizonylat|számla/i, 'empty-invoices'],
  [/dokumentum|fájl|csatolmány/i, 'empty-documents'], [/befizet|díjfizet|költség|tétel|rezsi|időszak/i, 'empty-payments'],
  [/ingatlan|tulajdonos/i, 'empty-properties'],
];
function decorateEmptyStates(root = document) {
  root.querySelectorAll('.empty-row td, .panel-empty').forEach((el) => {
    if (el.querySelector('.empty-illu')) return;
    const text = el.textContent.trim();
    if (!text || /betöltés|nem sikerült|nem érhető el/i.test(text)) return;
    const kind = (EMPTY_ILLUSTRATIONS.find(([re]) => re.test(text)) || [null, 'empty-search'])[1];
    const img = document.createElement('img');
    img.className = 'empty-illu';
    img.src = `assets/illustrations/${kind}.svg`;
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    el.prepend(img);
  });
}
(function watchEmptyStates() {
  let queued = false;
  const run = () => { queued = false; decorateEmptyStates(); };
  const start = () => {
    run();
    new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

// Nem található / nincs jogosultság: a tartalom helyén rajz, egy mondat és egy „vissza” gomb (adatlapok).
function showProblemState({ kind = 'not-found', title, text, backHref, backLabel }) {
  const main = document.querySelector('.main');
  if (!main) return;
  const box = document.createElement('div');
  box.className = 'problem-state';
  box.innerHTML = `<img src="assets/illustrations/${kind === 'forbidden' ? 'access-denied' : 'not-found'}.svg" alt="" aria-hidden="true">
    <h2></h2><p></p>${backHref ? '<a class="btn btn-primary"></a>' : ''}`;
  box.querySelector('h2').textContent = title;
  box.querySelector('p').textContent = text || '';
  if (backHref) { const a = box.querySelector('a'); a.href = backHref; a.textContent = backLabel || 'Vissza'; }
  [...main.children].forEach((c) => { c.hidden = true; });
  main.appendChild(box);
}

// ---------- Lapozás: minden táblázat legfeljebb 50 sort mutat, alatta lapozóval ----------
// Közös, a DOM-on dolgozik (nem kell minden listát külön átírni): ha egy táblázat törzsében 50-nél több (látható)
// sor van, csak az aktuális oldal sorai látszanak, a táblázat alatt lapozó jelenik meg. Új tartalomnál (szűrés,
// újratöltés) az első oldalra ugrik.
const PAGE_SIZE = 50;
function paginateTables(root = document) {
  root.querySelectorAll('table').forEach((table) => {
    const tbody = table.tBodies[0];
    if (!tbody) return;
    const rows = [...tbody.rows].filter((r) => !r.classList.contains('empty-row') && !r.hidden);
    const sig = `${rows.length}|${tbody.firstElementChild ? tbody.firstElementChild.textContent.slice(0, 60) : ''}`;
    if (rows.length <= PAGE_SIZE) {
      tbody.querySelectorAll('tr.pg-off').forEach((r) => r.classList.remove('pg-off'));
      if (table._pager) { table._pager.remove(); table._pager = null; }
      table._pgSig = sig;
      return;
    }
    if (table._pgSig !== sig) { table._pgSig = sig; table._page = 1; }
    const pages = Math.ceil(rows.length / PAGE_SIZE);
    const page = Math.min(Math.max(table._page || 1, 1), pages);
    table._page = page;
    rows.forEach((r, i) => r.classList.toggle('pg-off', Math.floor(i / PAGE_SIZE) + 1 !== page));
    if (!table._pager) {
      const pager = document.createElement('nav');
      pager.className = 'pagination';
      pager.setAttribute('aria-label', 'Lapozás');
      pager.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-page]');
        if (!b || b.disabled) return;
        table._page = Number(b.dataset.page);
        paginateTables(table.parentElement);
        table.scrollIntoView({ block: 'nearest' });
      });
      table.after(pager);
      table._pager = pager;
    }
    const from = (page - 1) * PAGE_SIZE + 1;
    const to = Math.min(page * PAGE_SIZE, rows.length);
    const nums = [];
    for (let p = 1; p <= pages; p++) {
      if (p === 1 || p === pages || Math.abs(p - page) <= 1) nums.push(p);
      else if (nums[nums.length - 1] !== '…') nums.push('…');
    }
    const html = `<button type="button" data-page="${page - 1}"${page === 1 ? ' disabled' : ''}>‹ Előző</button>
      ${nums.map((p) => (p === '…' ? '<span class="page-info">…</span>'
        : `<button type="button" data-page="${p}"${p === page ? ' class="active" aria-current="page"' : ''}>${p}</button>`)).join('')}
      <button type="button" data-page="${page + 1}"${page === pages ? ' disabled' : ''}>Következő ›</button>
      <span class="page-info">${from}–${to} / ${rows.length}</span>`;
    if (table._pagerHtml !== html) { table._pager.innerHTML = html; table._pagerHtml = html; }
  });
}
(function watchTables() {
  let queued = false;
  const run = () => { queued = false; paginateTables(); };
  const start = () => {
    run();
    new MutationObserver((muts) => {
      if (queued) return;
      // A lapozó saját változásai nem indítanak újabb kört.
      if (muts.every((m) => m.target.closest && m.target.closest('.pagination'))) return;
      queued = true; requestAnimationFrame(run);
    }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

// ---------- Teendő-típus csempe (vezérlőpult Teendők, csengő) ----------
// A sor elején a határidő-naptárcsempével egyforma (44px), típusszínű ikoncsempe.
const TODO_TYPES = {
  overdue: ['pay', 'ph-currency-circle-dollar', 'Fizetés'],
  leaseExpired: ['lease', 'ph-scroll', 'Szerződés'], leaseEnding: ['lease', 'ph-scroll', 'Szerződés'],
  utilityMissing: ['utility', 'ph-lightning', 'Rezsi'], utilityPending: ['utility', 'ph-lightning', 'Rezsi'],
  failed: ['invoice', 'ph-receipt', 'Bizonylat'], unsent: ['invoice', 'ph-receipt', 'Bizonylat'],
  subscription: ['sub', 'ph-credit-card', 'Előfizetés'],
  invoiceIssued: ['invoice', 'ph-receipt', 'Bizonylat kiállítva'],
  paymentIn: ['paid', 'ph-hand-coins', 'Befizetés'],
};
function todoTypeTile(kind) {
  const [cls, icon, label] = TODO_TYPES[kind] || ['other', 'ph-receipt', 'Teendő'];
  return `<span class="type-tile type-${cls}" role="img" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><use href="assets/icons/icons.svg#${icon}"/></svg></span>`;
}

// ---------- Dokumentum megnyitása azonosító alapján (pl. rezsitétel melléklete, jegyzőkönyv) ----------
// PDF és kép a böngésző saját nézegetőjében, új ablakban; minden más fájl letöltődik. Az ablak rögtön, a kattintásra
// nyílik (különben a felugróablak-tiltó megfogná), a fájl utána töltődik bele. <a data-doc-open="id"> bárhol működik.
window.openDocumentById = async (id) => {
  const w = window.open('', '_blank');
  if (w) w.document.title = 'Betöltés…';
  try {
    const res = await apiFetch(`/api/documents/${encodeURIComponent(id)}`);
    if (!res.ok) throw new Error(errorMessage(res, await readJson(res), 'A dokumentum nem található.'));
    const doc = (await res.json()).document;
    const viewable = doc.contentType === 'application/pdf' || /^image\/(jpeg|png|gif|webp)$/.test(doc.contentType || '');
    if (!viewable) { w?.close(); await downloadFile(`/api/documents/${encodeURIComponent(id)}/content?purpose=download`, doc.fileName); return; }
    const file = await fetch(`${API_BASE}/api/documents/${encodeURIComponent(id)}/content?purpose=view`, { headers: authHeaders() });
    if (!file.ok) throw new Error((await readJson(file)).message || 'Nem sikerült betölteni a dokumentumot.');
    const url = URL.createObjectURL(new Blob([await file.blob()], { type: doc.contentType }));
    if (w) w.location.href = url; else window.open(url, '_blank');
  } catch (e) {
    w?.close();
    uiAlert(e.message || 'Nem sikerült megnyitni a dokumentumot.', { title: 'Megnyitás sikertelen' });
  }
};
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('[data-doc-open]');
  if (!a) return;
  e.preventDefault();
  e.stopPropagation(); // a sor saját kattintása (pl. szerkesztés) ne fusson le
  openDocumentById(a.dataset.docOpen);
}, true);

// ---------- Teendők: a Vezérlőpult sorai és az „Összes teendő” felugró lista (Vezérlőpult, csengő) ----------
function todoRowHtml(t) {
  const monthShort = ['jan', 'feb', 'már', 'ápr', 'máj', 'jún', 'júl', 'aug', 'szep', 'okt', 'nov', 'dec'];
  const huf = (n) => formatCurrency(Math.round(n));
  const dayDiff = (iso) => Math.round((new Date(`${iso}T00:00:00`) - new Date(new Date().toDateString())) / 86400000);
  const shortDate = (iso) => { const d = new Date(`${iso}T00:00:00`); return `${monthShort[d.getMonth()]}. ${d.getDate()}.`; };
  const names = (list, max = 2) => (list.length <= max ? list.join(', ') : `${list.slice(0, max).join(', ')} és még ${list.length - max}`);
  const tenantLink = t.tenantId ? `tenant-detail.html?id=${encodeURIComponent(t.tenantId)}` : null;
  const monthName = t.month ? MONTH_NAMES[t.month - 1].toLowerCase() : '';
  const az = /^[aáeéiíoóöőuúüű]/.test(monthName) ? 'z' : '';
  let title; let sub; let href;
  switch (t.kind) {
    case 'utilityMissing':
    case 'utilityPending':
      title = t.kind === 'utilityMissing' ? `Hiányzik a${az} ${monthName}i rezsi` : `Kitöltendő tétel a${az} ${monthName}i rezsiben`;
      sub = `${t.propertyName} · a bizonylat ${shortDate(t.date)} készül`;
      href = `property-detail.html?id=${encodeURIComponent(t.propertyId)}#utility`;
      break;
    case 'overdue': {
      const days = -dayDiff(t.date);
      title = `Lejárt fizetés: ${huf(t.amount)}`;
      sub = t.count > 1
        ? `${t.tenantName} · ${t.count} bizonylat, a legrégebbi (${t.reference}) ${days} napja lejárt`
        : `${t.tenantName} · ${t.reference}, ${days} napja lejárt`;
      href = tenantLink && `${tenantLink}#balance`;
      break;
    }
    case 'failed':
    case 'unsent':
      title = t.kind === 'failed' ? `${t.count} bizonylat kiküldése sikertelen` : `${t.count} bizonylat kiküldésre vár`;
      sub = names(t.names || []);
      href = 'invoice-bundles.html';
      break;
    case 'leaseExpired':
    case 'leaseEnding':
      title = t.kind === 'leaseExpired' ? 'Lejárt szerződés' : 'Lejáró szerződés';
      sub = `${t.tenantName} · ${t.propertyName} · ${formatDate(t.date)}`;
      href = tenantLink;
      break;
    default:
      return '';
  }
  // A sor egésze a teendő helyére visz (a felszólítás a Kintlévőség ablakban küldhető).
  const tag = href ? `a href="${escapeHtml(href)}"` : 'div';
  return `<${tag} class="todo">
    ${todoTypeTile(t.kind)}
    <div class="todo-main"><div class="todo-title">${escapeHtml(title)}</div><div class="todo-sub">${escapeHtml(sub)}</div></div>
  </${href ? 'a' : 'div'}>`;
}

function openTodosModal(todos) {
  const rows = (todos || []).map(todoRowHtml).filter(Boolean);
  const urgent = (todos || []).filter((t) => t.severity === 'urgent').length;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal todos-modal" role="dialog" aria-modal="true" aria-labelledby="todos-modal-title">
      <div class="modal-head"><div class="todos-modal-title"><h2 id="todos-modal-title">Összes teendő</h2>${rows.length ? `<span class="panel-count">${rows.length}</span>` : ''}
          ${urgent ? `<span class="status-tag missing">${urgent} sürgős</span>` : ''}</div>
        <button class="modal-close" type="button" data-x aria-label="Bezárás"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#x"/></svg></button></div>
      <div class="modal-body">${rows.length ? `<div class="todo-list">${rows.join('')}</div>` : '<div class="panel-empty">Nincs teendő, minden rendben.</div>'}</div>
    </div>`;
  document.body.appendChild(overlay);
  const close = () => { overlay.classList.remove('open'); document.removeEventListener('keydown', onKey); setTimeout(() => overlay.remove(), 200); };
  const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) close(); };
  document.addEventListener('keydown', onKey);
  overlay.querySelector('[data-x]').addEventListener('click', close);
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  requestAnimationFrame(() => { overlay.classList.add('open'); overlay.querySelector('[data-x]').focus(); });
}

// ---------- Belépés / regisztráció Google-lel (Google Identity Services) ----------
// A gomb csak akkor jelenik meg, ha a szerveren be van állítva a Google kliensazonosító (/api/version).
// onCredential(credential): a Google ID tokenje, amit a backend ellenőriz (/api/auth/google, /api/auth/register).
async function mountGoogleButton(container, { text = 'signin_with', onCredential }) {
  const info = await APP_INFO;
  if (!info?.googleClientId || !container) return false;
  if (!window.google?.accounts?.id) {
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client?hl=hu';
      s.async = true;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    }).catch(() => null);
  }
  if (!window.google?.accounts?.id) return false;
  google.accounts.id.initialize({ client_id: info.googleClientId, callback: (r) => onCredential(r.credential), ux_mode: 'popup' });
  google.accounts.id.renderButton(container, { type: 'standard', theme: 'outline', size: 'large', text, shape: 'rectangular',
    logo_alignment: 'center', locale: 'hu', width: Math.min(container.clientWidth || 360, 400) });
  container.closest('[data-google]')?.removeAttribute('hidden');
  return true;
}
