// Adatlap-kártyák szerkesztése popupban (ingatlan, bérlő, tulajdonos). A kártyán csak olvasható értékek állnak, a
// fejléc jobb oldalán kék „Szerkesztés” gomb nyitja a popupot, benne a kártya mezőivel. A mezők kirajzolása,
// ellenőrzése és mentése az oldal meglévő mezőleírásával és ChangeGuard.sheet-jével történik.
const CardEditor = (() => {
  const opts = (field) => (typeof field.options === 'function' ? field.options() : field.options || [])
    .map((o) => (typeof o === 'string' ? { value: o, label: o } : o));

  // Egy mező olvasható alakja a kártyán.
  function display(field, value) {
    if (field.type === 'select') {
      const hit = opts(field).find((o) => String(o.value) === String(value ?? ''));
      if (hit) return hit.label;
      if (value == null || value === '') return field.emptyLabel ? field.emptyLabel() : '–';
      return String(value);
    }
    if (value == null || value === '') return '–';
    if (field.type === 'date') { const [y, m, d] = String(value).split('-'); return `${y}. ${m}. ${d}.`; }
    if (field.type === 'number') {
      const n = field.group ? formatNumber(value, value % 1 ? 2 : 0) : String(value).replace('.', ',');
      return field.suffix ? `${n} ${field.suffix()}` : n;
    }
    if (field.type === 'email' && field.multiple) return splitEmails(value).join(', ');
    return String(value);
  }

  // A kártya sorai: címke és érték (a megjegyzés több sorban).
  function view(fields, getValue) {
    return fields.map((f) => {
      const text = display(f, getValue(f));
      return `<div class="prop${f.wide ? ' wide' : ''}"><dt>${escapeHtml(f.label)}</dt><dd${f.type === 'textarea' ? ' class="pre"' : ''}${text === '–' ? ' data-empty' : ''}>${escapeHtml(text)}</dd></div>`;
    }).join('');
  }

  // A „Szerkesztés” gomb a kártya fejlécébe (újrarajzoláskor nem duplázódik).
  function button(panel, onClick) {
    const head = panel?.querySelector(':scope > .panel-head');
    if (!head) return;
    let btn = head.querySelector(':scope > .card-edit-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary btn-sm card-edit-btn';
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><use href="assets/icons/icons.svg#pen-line"/></svg>Szerkesztés';
      head.appendChild(btn);
    }
    btn.onclick = onClick;
  }

  // A popup: fields kirajzolva renderField-del, bind() köti be őket a sheet-hez, savePanel(panel) ment.
  function open({ title, fields, renderField, bind, savePanel, onSaved }) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal card-edit-modal" role="dialog" aria-modal="true">
        <section class="panel">
          <div class="panel-head modal-head"><div><h2>${escapeHtml(title)}</h2></div>
            <button class="modal-close" type="button" data-x aria-label="Bezárás"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#x"/></svg></button></div>
          <dl class="props modal-body">${fields.map(renderField).join('')}</dl>
        </section>
        <div class="modal-footer"><button class="btn btn-secondary" type="button" data-x>Mégse</button><button class="btn btn-primary" type="button" data-save>Mentés</button></div>
      </div>`;
    document.body.appendChild(overlay);
    bind(fields);
    const panel = overlay.querySelector('.panel');
    const close = () => { overlay.classList.remove('open'); document.removeEventListener('keydown', onKey); setTimeout(() => overlay.remove(), 200); };
    const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) close(); };
    document.addEventListener('keydown', onKey);
    overlay.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', close));
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
    const saveBtn = overlay.querySelector('[data-save]');
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      try {
        if (await savePanel(panel)) { close(); onSaved?.(); }
      } finally { saveBtn.disabled = false; }
    });
    requestAnimationFrame(() => {
      overlay.classList.add('open');
      overlay.querySelector('.iinput')?.focus();
    });
  }

  return { view, button, open, display };
})();
