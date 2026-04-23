(function () {
  const user = Api.getUser();
  if (!Api.getToken() || !user) { window.location.href = 'index.html'; return; }
  if (user.role !== 'director') {
    window.location.href = user.role === 'staffer' ? 'staff.html' : 'app.html';
    return;
  }

  document.getElementById('user-name').textContent = `${user.full_name} (direttore)`;
  document.getElementById('logout-btn').addEventListener('click', () => Api.logout());

  const tabs = document.querySelectorAll('.tab');
  tabs.forEach(t => t.addEventListener('click', () => {
    tabs.forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    const id = t.dataset.tab;
    ['overview','sales','catalog','employees','new'].forEach(x => {
      document.getElementById('tab-'+x).classList.toggle('hidden', x !== id);
    });
    if (id === 'overview') loadOverview();
    if (id === 'sales') loadSales();
    if (id === 'catalog') loadCatalog();
    if (id === 'employees') loadUsers();
  }));

  // ---------- Overview ----------
  async function loadOverview() {
    try {
      const stats = await Api.get('/api/sales/stats');
      const t = stats.totals;
      document.getElementById('kpi-row').innerHTML = `
        <div class="kpi"><div class="label">Vendite totali</div><div class="value">${t.total_sales}</div></div>
        <div class="kpi"><div class="label">Fatturato totale</div><div class="value">${fmtEur(t.total_revenue)}</div></div>
        <div class="kpi"><div class="label">Valore medio</div><div class="value">${fmtEur(t.avg_value)}</div></div>
        <div class="kpi"><div class="label">Venditori attivi</div><div class="value">${stats.by_employee.filter(e => e.sales_count > 0).length}</div></div>
      `;
      // Classifica
      const max = Math.max(1, ...stats.by_employee.map(e => Number(e.total_value)));
      document.getElementById('ranking').innerHTML = stats.by_employee.map(e => `
        <div class="bar-row">
          <div>${escapeHtml(e.full_name)} <small style="color: var(--muted);">(${e.sales_count})</small></div>
          <div class="bar"><span style="width:${(Number(e.total_value)/max*100).toFixed(1)}%"></span></div>
          <div class="num" style="text-align:right;">${fmtEur(e.total_value)}</div>
        </div>
      `).join('') || '<p style="color: var(--muted);">Nessun dato.</p>';

      // Top auto
      const maxCar = Math.max(1, ...stats.by_car.map(c => c.count));
      document.getElementById('top-cars').innerHTML = stats.by_car.map(c => `
        <div class="bar-row">
          <div>${escapeHtml(c.car_model)}</div>
          <div class="bar"><span style="width:${(c.count/maxCar*100).toFixed(1)}%"></span></div>
          <div class="num" style="text-align:right;">${c.count}</div>
        </div>
      `).join('') || '<p style="color: var(--muted);">Nessun dato.</p>';

      // By day
      const maxDay = Math.max(1, ...stats.by_day.map(d => d.count));
      document.getElementById('by-day').innerHTML = stats.by_day.map(d => `
        <div class="bar-row">
          <div>${new Date(d.day).toLocaleDateString('it-IT')}</div>
          <div class="bar"><span style="width:${(d.count/maxDay*100).toFixed(1)}%"></span></div>
          <div class="num" style="text-align:right;">${d.count} · ${fmtEur(d.total_value)}</div>
        </div>
      `).join('') || '<p style="color: var(--muted);">Nessuna vendita negli ultimi 30 giorni.</p>';

    } catch (err) {
      document.getElementById('kpi-row').innerHTML = `<div class="alert error">Errore: ${escapeHtml(err.message)}</div>`;
    }
  }

  // ---------- Vendite ----------
  async function loadSales() {
    // riempi il filtro dipendenti
    const select = document.getElementById('filter-employee');
    if (select.options.length <= 1) {
      try {
        const users = await Api.get('/api/users');
        users.forEach(u => {
          const opt = document.createElement('option');
          opt.value = u.id; opt.textContent = u.full_name + ' (' + u.username + ')';
          select.appendChild(opt);
        });
      } catch (_e) { /* ignore */ }
    }
    await fetchSales();
  }
  document.getElementById('filter-btn').addEventListener('click', () => fetchSales());

  async function fetchSales() {
    const employeeId = document.getElementById('filter-employee').value;
    const from = document.getElementById('filter-from').value.trim();
    const to = document.getElementById('filter-to').value.trim();
    const qs = new URLSearchParams();
    if (employeeId) qs.set('employee_id', employeeId);
    if (from) qs.set('from', from);
    if (to) qs.set('to', to + 'T23:59:59');
    const el = document.getElementById('sales-list');
    el.innerHTML = '<p style="color: var(--muted);">Caricamento…</p>';
    try {
      const rows = await Api.get('/api/sales?' + qs.toString());
      if (!rows.length) { el.innerHTML = '<p style="color: var(--muted);">Nessuna vendita con questi filtri.</p>'; return; }
      const total = rows.reduce((s, r) => s + Number(r.sale_value), 0);
      el.innerHTML = `
        <p style="color: var(--muted); margin-top: 0;">${rows.length} vendite — totale ${fmtEur(total)}</p>
        <table class="table">
          <thead><tr><th>Data</th><th>Dipendente</th><th>Acquirente</th><th>Auto</th><th class="num">Prezzo</th><th></th></tr></thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td>${fmtDateTime(r.sold_at)}</td>
                <td>${escapeHtml(r.employee_name)}</td>
                <td>${escapeHtml(r.buyer_name)}</td>
                <td>${escapeHtml(r.car_model)}</td>
                <td class="num">${fmtEur(r.sale_value)}</td>
                <td><button class="btn-ghost" data-del="${r.id}" title="Elimina">✕</button></td>
              </tr>`).join('')}
          </tbody>
        </table>`;
      el.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
        if (!confirm('Eliminare questa vendita?')) return;
        try { await Api.del('/api/sales/' + b.dataset.del); fetchSales(); }
        catch (err) { alert('Errore: ' + err.message); }
      }));
    } catch (err) { el.innerHTML = `<div class="alert error">Errore: ${escapeHtml(err.message)}</div>`; }
  }

  // ---------- Utenti ----------
  async function loadUsers() {
    const el = document.getElementById('users-list');
    el.innerHTML = '<p style="color: var(--muted);">Caricamento…</p>';
    try {
      const users = await Api.get('/api/users');
      el.innerHTML = `
        <table class="table">
          <thead><tr><th>Nome</th><th>Username</th><th>Ruolo</th><th class="num">Vendite</th><th>Stato</th><th></th></tr></thead>
          <tbody>
            ${users.map(u => `
              <tr>
                <td>${escapeHtml(u.full_name)}</td>
                <td>${escapeHtml(u.username)}</td>
                <td><span class="badge ${u.role}">${u.role === 'director' ? 'Direttore' : u.role === 'staffer' ? 'Staffer' : 'Dipendente'}</span></td>
                <td class="num">${u.sales_count}</td>
                <td>${u.active ? '<span class="badge employee">Attivo</span>' : '<span class="badge inactive">Disattivato</span>'}</td>
                <td>
                  <button class="btn-ghost" data-toggle="${u.id}" data-active="${u.active}">${u.active ? 'Disattiva' : 'Riattiva'}</button>
                  <button class="btn-ghost" data-pw="${u.id}">Reset pwd</button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>`;
      el.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', async () => {
        try {
          const wasActive = b.dataset.active === 'true';
          await Api.patch('/api/users/' + b.dataset.toggle, { active: !wasActive });
          loadUsers();
        } catch (err) { alert('Errore: ' + err.message); }
      }));
      el.querySelectorAll('[data-pw]').forEach(b => b.addEventListener('click', async () => {
        const pw = prompt('Nuova password (min 6 caratteri):');
        if (!pw) return;
        try { await Api.post('/api/users/' + b.dataset.pw + '/password', { password: pw }); alert('Password aggiornata.'); }
        catch (err) { alert('Errore: ' + err.message); }
      }));
    } catch (err) { el.innerHTML = `<div class="alert error">Errore: ${escapeHtml(err.message)}</div>`; }
  }

  document.getElementById('create-user-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertBox = document.getElementById('create-alert');
    alertBox.className = 'alert hidden';
    const payload = {
      full_name: document.getElementById('new-full-name').value.trim(),
      username: document.getElementById('new-username').value.trim(),
      password: document.getElementById('new-password').value,
      role: document.getElementById('new-role').value,
    };
    try {
      await Api.post('/api/users', payload);
      alertBox.className = 'alert success';
      alertBox.textContent = '✔ Utente creato.';
      e.target.reset();
      loadUsers();
    } catch (err) {
      alertBox.className = 'alert error';
      alertBox.textContent = 'Errore: ' + err.message;
    }
  });

  // Va al tab "Registra vendita" e precompila i campi con l'auto scelta.
  function goToSale(car) {
    const tab = document.querySelector('.tab[data-tab="new"]');
    if (tab) tab.click();
    document.getElementById('car').value = car.model;
    document.getElementById('value').value = car.price;
    document.getElementById('buyer').value = '';
    document.getElementById('notes').value = '';
    const buyer = document.getElementById('buyer');
    if (buyer) { buyer.focus(); }
    const sa = document.getElementById('save-alert');
    if (sa) { sa.className = 'alert info'; sa.textContent = `Vendita di "${car.model}" precompilata. Inserisci l'acquirente e salva.`; sa.classList.remove('hidden'); }
  }

  // ---------- Listino auto (CRUD) ----------
  let catalogCache = [];
  const carForm = document.getElementById('car-form');
  const carAlert = document.getElementById('car-alert');
  const carFormTitle = document.getElementById('car-form-title');
  const carSaveBtn = document.getElementById('car-save-btn');
  const carCancelBtn = document.getElementById('car-cancel-btn');
  const carSearch = document.getElementById('car-search');
  const carShowInactive = document.getElementById('car-show-inactive');

  async function loadCatalog() {
    try {
      catalogCache = await Api.get('/api/cars?all=1');
      renderCatalog();
    } catch (err) {
      document.getElementById('catalog-list').innerHTML = `<div class="alert error">Errore: ${escapeHtml(err.message)}</div>`;
    }
  }

  function renderCatalog() {
    const q = carSearch.value.trim().toLowerCase();
    const showInactive = carShowInactive.checked;
    const rows = catalogCache
      .filter(c => showInactive || c.active)
      .filter(c => !q || c.model.toLowerCase().includes(q));
    const el = document.getElementById('catalog-list');
    if (!rows.length) {
      el.innerHTML = '<p style="color: var(--muted);">Nessuna auto nel listino.</p>';
      return;
    }
    el.innerHTML = `
      <table class="table">
        <thead><tr><th>Modello</th><th class="num">Prezzo</th><th>Stato</th><th></th></tr></thead>
        <tbody>
          ${rows.map(c => `
            <tr style="${c.active ? '' : 'opacity: 0.55;'}">
              <td>${escapeHtml(c.model)}${c.notes ? `<br><small style="color: var(--muted);">${escapeHtml(c.notes)}</small>` : ''}</td>
              <td class="num">${fmtEur(c.price)}</td>
              <td>${c.active ? '<span class="badge employee">Attiva</span>' : '<span class="badge inactive">Disattivata</span>'}</td>
              <td style="white-space: nowrap; text-align: right;">
                ${c.active ? `<button data-sell="${c.id}" style="padding: 6px 12px; font-size: 13px;">Vendi</button>` : ''}
                <button class="btn-ghost" data-edit="${c.id}">Modifica</button>
                <button class="btn-ghost" data-toggle-car="${c.id}" data-active="${c.active}">${c.active ? 'Disattiva' : 'Riattiva'}</button>
                <button class="btn-ghost" data-del-car="${c.id}" title="Elimina definitivamente">✕</button>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>`;

    el.querySelectorAll('[data-sell]').forEach(b => b.addEventListener('click', () => {
      const c = catalogCache.find(x => x.id == b.dataset.sell);
      if (c) goToSale(c);
    }));
    el.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => {
      const c = catalogCache.find(x => x.id == b.dataset.edit);
      if (!c) return;
      document.getElementById('car-id').value = c.id;
      document.getElementById('car-model').value = c.model;
      document.getElementById('car-price').value = c.price;
      document.getElementById('car-notes').value = c.notes || '';
      carFormTitle.textContent = 'Modifica auto';
      carSaveBtn.textContent = 'Aggiorna';
      carCancelBtn.style.display = '';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }));
    el.querySelectorAll('[data-toggle-car]').forEach(b => b.addEventListener('click', async () => {
      try {
        await Api.patch('/api/cars/' + b.dataset.toggleCar, { active: !(b.dataset.active === 'true') });
        loadCatalog();
      } catch (err) { alert('Errore: ' + err.message); }
    }));
    el.querySelectorAll('[data-del-car]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Eliminare definitivamente questa auto dal listino?')) return;
      try { await Api.del('/api/cars/' + b.dataset.delCar); loadCatalog(); }
      catch (err) { alert('Errore: ' + err.message); }
    }));
  }

  carSearch.addEventListener('input', renderCatalog);
  carShowInactive.addEventListener('change', renderCatalog);

  carCancelBtn.addEventListener('click', resetCarForm);
  function resetCarForm() {
    carForm.reset();
    document.getElementById('car-id').value = '';
    carFormTitle.textContent = 'Aggiungi auto al listino';
    carSaveBtn.textContent = 'Salva';
    carAlert.className = 'alert hidden';
  }

  carForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    carAlert.className = 'alert hidden';
    const id = document.getElementById('car-id').value;
    const payload = {
      model: document.getElementById('car-model').value.trim(),
      price: Number(document.getElementById('car-price').value),
      notes: document.getElementById('car-notes').value.trim() || null,
    };
    try {
      if (id) await Api.patch('/api/cars/' + id, payload);
      else await Api.post('/api/cars', payload);
      carAlert.className = 'alert success';
      carAlert.textContent = id ? '✔ Auto aggiornata.' : '✔ Auto aggiunta al listino.';
      resetCarForm();
      loadCatalog();
    } catch (err) {
      carAlert.className = 'alert error';
      carAlert.textContent = 'Errore: ' + err.message;
    }
  });

  // ---------- Registra vendita (con cropper) ----------
  const dropZone = document.getElementById('drop');
  const fileInput = document.getElementById('file-input');
  const preview = document.getElementById('preview');
  const statusBox = document.getElementById('ocr-status');
  const progressBox = document.getElementById('ocr-progress');
  const progressBar = progressBox.querySelector('span');
  const actionsRow = document.getElementById('ocr-actions');
  const cropBtn = document.getElementById('ocr-crop-btn');
  const fullBtn = document.getElementById('ocr-full-btn');
  let cropper = null;

  dropZone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => { const f = e.target.files[0]; if (f) loadImage(f); });
  dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault(); dropZone.classList.remove('dragover');
    const f = e.dataTransfer.files[0]; if (f) loadImage(f);
  });
  window.addEventListener('paste', (e) => {
    const items = e.clipboardData && e.clipboardData.items; if (!items) return;
    for (const it of items) if (it.type.startsWith('image/')) { const b = it.getAsFile(); if (b) loadImage(b); return; }
  });
  document.getElementById('paste-btn').addEventListener('click', async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) {
        const t = it.types.find(x => x.startsWith('image/'));
        if (t) { loadImage(await it.getType(t)); return; }
      }
    } catch (_err) { /* fallback: usare Ctrl+V */ }
  });
  document.getElementById('clear-btn').addEventListener('click', () => {
    preview.innerHTML = '';
    actionsRow.classList.add('hidden');
    statusBox.classList.add('hidden'); progressBox.classList.add('hidden'); progressBar.style.width = '0%';
    fileInput.value = ''; cropper = null;
  });

  if (window.JdmDesktop && typeof window.JdmDesktop.capture === 'function') {
    const btn = document.getElementById('capture-btn');
    btn.classList.remove('hidden');
    btn.addEventListener('click', async () => {
      try { btn.disabled = true; btn.textContent = 'Cattura…';
        const dataUrl = await window.JdmDesktop.capture(); if (dataUrl) loadImage(dataUrl);
      } finally { btn.disabled = false; btn.textContent = 'Cattura schermata'; }
    });
    if (window.JdmDesktop.onGlobalCapture) {
      window.JdmDesktop.onGlobalCapture((dataUrl) => { if (dataUrl) loadImage(dataUrl); });
    }
  }

  cropBtn.addEventListener('click', () => runOcr(true));
  fullBtn.addEventListener('click', () => runOcr(false));

  function showStatus(msg, kind) {
    statusBox.className = 'alert ' + (kind || 'info');
    statusBox.textContent = msg;
    statusBox.classList.remove('hidden');
  }

  const DEFAULT_REGION = { x: 25, y: 22, w: 50, h: 58 };
  function getRegion() {
    try {
      const s = JSON.parse(localStorage.getItem('jdm_region') || 'null');
      if (s && typeof s.x === 'number') return s;
    } catch (_) {}
    return DEFAULT_REGION;
  }

  function loadImage(input) {
    cropper = Cropper.attach(preview, input);
    cropper.onSelectionChange((has) => { cropBtn.disabled = !has; });
    actionsRow.classList.remove('hidden');
    cropBtn.disabled = true;
    showStatus('Caricamento immagine…', 'info');

    cropper.ready.then(() => {
      const r = getRegion();
      cropper.setSelectionPercent(r.x, r.y, r.w, r.h);
      runOcr(true, /* auto */ true);
    });
  }

  async function runOcr(useSelection, auto) {
    if (!cropper) return;
    const dataUrl = useSelection ? cropper.getCrop(2) : cropper.getFullImage(1);
    if (!dataUrl) return;
    progressBox.classList.remove('hidden'); progressBar.style.width = '0%';
    cropBtn.disabled = true; fullBtn.disabled = true;
    showStatus(auto ? 'Auto-crop sul centro, lettura OCR…' : 'Lettura OCR in corso…', 'info');
    try {
      const r = await Ocr.recognize(dataUrl, (s, p) => {
        progressBar.style.width = Math.round(p * 100) + '%';
        statusBox.textContent = (auto ? 'Auto OCR' : 'OCR') + ': ' + s + ' (' + Math.round(p * 100) + '%)';
      });
      document.getElementById('buyer').value = r.buyer || '';
      document.getElementById('value').value = r.value !== '' ? r.value : '';
      document.getElementById('car').value = r.car || '';
      const detected = [r.buyer, r.value, r.car].filter(v => v !== '' && v != null).length;
      if (detected === 3) {
        showStatus('OCR completato. Controlla i 3 campi e salva.', 'success');
        if (!auto && cropper.hasSelection()) saveManualRegion();
      } else if (detected >= 1) {
        showStatus(`OCR completato, ${detected}/3 campi rilevati. Se sbagliato, trascina un rettangolo diverso e riprova.`, 'info');
      } else {
        showStatus('Nessun campo rilevato. Trascina un rettangolo più preciso sulla finestra POS e clicca "Leggi selezione".', 'error');
      }
      setTimeout(() => progressBox.classList.add('hidden'), 800);
    } catch (err) {
      showStatus('Errore OCR: ' + err.message, 'error');
      progressBox.classList.add('hidden');
    } finally {
      cropBtn.disabled = !(cropper && cropper.hasSelection());
      fullBtn.disabled = false;
    }
  }

  function saveManualRegion() {
    const wrap = preview.querySelector('.cropper-wrap');
    const imgEl = wrap && wrap.querySelector('img');
    const divs = wrap && wrap.querySelectorAll('div');
    if (!imgEl || !divs || !divs.length) return;
    const box = divs[divs.length - 1];
    const rect = imgEl.getBoundingClientRect();
    const x = parseFloat(box.style.left) || 0;
    const y = parseFloat(box.style.top) || 0;
    const w = parseFloat(box.style.width) || 0;
    const h = parseFloat(box.style.height) || 0;
    if (w < 10 || h < 10) return;
    const region = {
      x: (x / rect.width) * 100,
      y: (y / rect.height) * 100,
      w: (w / rect.width) * 100,
      h: (h / rect.height) * 100,
    };
    try { localStorage.setItem('jdm_region', JSON.stringify(region)); } catch (_) {}
  }

  const saveAlert = document.getElementById('save-alert');
  document.getElementById('sale-form').addEventListener('submit', async (e) => {
    e.preventDefault(); saveAlert.className = 'alert hidden';
    const payload = {
      buyer_name: document.getElementById('buyer').value.trim(),
      sale_value: Number(document.getElementById('value').value),
      car_model: document.getElementById('car').value.trim(),
      notes: document.getElementById('notes').value.trim() || null,
    };
    try {
      await Api.post('/api/sales', payload);
      saveAlert.className = 'alert success'; saveAlert.textContent = '✔ Vendita salvata.';
      e.target.reset(); preview.classList.add('hidden'); preview.src = '';
    } catch (err) {
      saveAlert.className = 'alert error'; saveAlert.textContent = 'Errore: ' + err.message;
    }
  });
  document.getElementById('reset-btn').addEventListener('click', () => document.getElementById('sale-form').reset());

  // carica la panoramica all'apertura
  loadOverview();

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }
})();
