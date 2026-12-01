// „+ Rezsi felvétele” (F-56): egy rezsitétel gyors rögzítése bármelyik oldalról, egy ablakban. Ingatlan, hónap (alapból a
// következő bizonylat rezsi-hónapja), tétel (az ingatlan eddigi tételei legördülő listában, vagy új), összeg, megjegyzés,
// tovább számlázandó. Ha a hónapban már van ilyen nevű kitöltendő tétel, annak kapja meg az összegét (nem lesz kettő).
// Mentés után „utility-saved” eseményt küld a window-ra, az oldal ebből frissíthet.
// Használat: <button data-quick-utility [data-property-id="…"]>…</button>, vagy openQuickUtility({ propertyId }).
(function () {
  const NEW = '__new__';
  let properties = null;

  async function openQuickUtility({ propertyId } = {}) {
    properties ??= (await (await apiFetch('/api/properties')).json()).filter((p) => p.isActive);
    if (!properties.length) { await uiAlert('Még nincs aktív ingatlan.', { title: 'Rezsi felvétele' }); return; }
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    const now = new Date();
    const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];
    overlay.innerHTML = `
      <form class="modal" novalidate>
        <div class="modal-head"><div><h2>Rezsi felvétele</h2><p>Egy tétel rögzítése a hónap rezsijébe.</p></div>
          <button class="modal-close" type="button" data-x aria-label="Bezárás"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="assets/icons/icons.svg#x"/></svg></button></div>
        <div class="modal-body">
          <div class="form-error" data-err></div>
          <div class="field"><label for="qu-property">Ingatlan</label><select id="qu-property">${properties.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('')}</select></div>
          <div class="qu-row">
            <div class="field"><label for="qu-year">Év</label><select id="qu-year">${years.map((y) => `<option value="${y}">${y}</option>`).join('')}</select></div>
            <div class="field"><label for="qu-month">Hónap</label><select id="qu-month">${MONTH_NAMES.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('')}</select></div>
          </div>
          <div class="field"><label for="qu-label">Tétel</label><select id="qu-label"></select>
            <input type="text" id="qu-label-new" class="qu-new" maxlength="200" placeholder="Az új tétel neve, pl. Áram" autocomplete="off" aria-label="Új tétel neve" hidden></div>
          <div class="qu-row">
            <div class="field"><label for="qu-amount">Összeg (Ft)</label><input type="number" id="qu-amount" min="1" step="1" inputmode="numeric"></div>
            <div class="field"><label for="qu-note">Szolgáltató, megjegyzés</label><input type="text" id="qu-note" maxlength="500" placeholder="pl. mérőállás"></div>
          </div>
          <label class="checkbox-row"><input type="checkbox" id="qu-forward">Tovább számlázandó <span class="dim">(a bérleti díj tartalmazza)</span></label>
          <p class="hint" data-hint></p>
        </div>
        <div class="modal-footer"><button class="btn btn-secondary" type="button" data-x>Mégse</button><button class="btn btn-primary" type="submit" data-save>Rögzítés</button></div>
      </form>`;
    document.body.appendChild(overlay);
    const $ = (sel) => overlay.querySelector(sel);
    let entries = [];

    const setPeriod = () => {
      const p = properties.find((x) => x.id === $('#qu-property').value);
      const y = p?.utilityPeriodYear || now.getFullYear();
      if (!years.includes(y)) $('#qu-year').insertAdjacentHTML('beforeend', `<option value="${y}">${y}</option>`);
      $('#qu-year').value = String(y);
      $('#qu-month').value = String(p?.utilityPeriodMonth || now.getMonth() + 1);
    };
    const syncLabel = () => {
      const isNew = $('#qu-label').value === NEW;
      $('#qu-label-new').hidden = !isNew;
      const e = monthPending();
      $('[data-hint]').textContent = e ? `A hónapban már van kitöltendő „${e.label}” tétel: ez kapja meg az összeget.` : '';
    };
    const currentLabel = () => ($('#qu-label').value === NEW ? $('#qu-label-new').value : $('#qu-label').value).trim();
    const monthPending = () => {
      const label = currentLabel().toLowerCase();
      if (!label) return null;
      return entries.find((e) => e.year === Number($('#qu-year').value) && e.month === Number($('#qu-month').value)
        && e.isPending && !e.isLocked && e.label.trim().toLowerCase() === label);
    };
    async function loadEntries() {
      const id = $('#qu-property').value;
      const res = await apiFetch(`/api/properties/${encodeURIComponent(id)}/utility-costs`);
      entries = res.ok ? await res.json() : [];
      const labels = [...new Set(entries.map((e) => e.label.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'hu'));
      $('#qu-label').innerHTML = (labels.length ? '<option value="">Válassz tételt…</option>' : '')
        + labels.map((l) => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`).join('')
        + `<option value="${NEW}">+ Új tétel…</option>`;
      $('#qu-label').value = labels.length ? '' : NEW;
      syncLabel();
    }

    if (propertyId && properties.some((p) => p.id === propertyId)) $('#qu-property').value = propertyId;
    setPeriod();
    await loadEntries();
    $('#qu-property').addEventListener('change', async () => { setPeriod(); await loadEntries(); });
    ['#qu-label', '#qu-year', '#qu-month'].forEach((s) => $(s).addEventListener('change', () => {
      syncLabel();
      if (s === '#qu-label') ($('#qu-label-new').hidden ? $('#qu-amount') : $('#qu-label-new')).focus();
    }));
    $('#qu-label-new').addEventListener('input', syncLabel);

    requestAnimationFrame(() => overlay.classList.add('open'));
    const close = () => { overlay.classList.remove('open'); setTimeout(() => overlay.remove(), 200); };
    overlay.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', close));
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
    overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

    $('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fail = (m) => { $('[data-err]').textContent = m; $('[data-err]').classList.add('show'); };
      const label = currentLabel();
      const amount = Number($('#qu-amount').value);
      if (!label) { fail('Válaszd ki vagy add meg a tételt.'); return; }
      if (!(amount > 0)) { fail('Adj meg 0-nál nagyobb összeget.'); return; }
      const id = encodeURIComponent($('#qu-property').value);
      const note = $('#qu-note').value.trim() || null;
      const existing = monthPending();
      $('[data-save]').disabled = true;
      try {
        const res = existing
          ? await apiFetch(`/api/properties/${id}/utility-costs/${existing.id}`, {
            method: 'PUT', body: JSON.stringify({ label: existing.label, amount, note: note ?? existing.note ?? null, forwardBilled: existing.forwardBilled }),
          })
          : await apiFetch(`/api/properties/${id}/utility-costs`, {
            method: 'POST',
            body: JSON.stringify({ year: Number($('#qu-year').value), month: Number($('#qu-month').value), label, amount, note, forwardBilled: $('#qu-forward').checked }),
          });
        if (!res.ok) { fail(errorMessage(res, await readJson(res), 'Nem sikerült rögzíteni.')); return; }
        close();
        properties = null; // a rezsi-állapot változhatott
        window.dispatchEvent(new CustomEvent('utility-saved', { detail: { propertyId: $('#qu-property').value } }));
      } finally {
        $('[data-save]').disabled = false;
      }
    });
  }

  window.openQuickUtility = openQuickUtility;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-quick-utility]');
    if (!b) return;
    e.preventDefault();
    openQuickUtility({ propertyId: b.dataset.propertyId || undefined });
  });
}());
