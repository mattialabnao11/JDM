(function () {
  // Redirect se non loggato
  const user = Api.getUser();
  if (!Api.getToken() || !user) { window.location.href = 'index.html'; return; }
  if (user.role === 'director') { window.location.href = 'admin.html'; return; }
  if (user.role === 'staffer')  { window.location.href = 'staff.html'; return; }

  document.getElementById('user-name').textContent = `${user.full_name} (dipendente)`;
  document.getElementById('logout-btn').addEventListener('click', () => Api.logout());

  // Tabs
  const tabs = document.querySelectorAll('.tab');
  tabs.forEach(t => t.addEventListener('click', () => {
    tabs.forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    const id = t.dataset.tab;
    ['new','history','catalog'].forEach(x => {
      document.getElementById('tab-'+x).classList.toggle('hidden', x !== id);
    });
    if (id === 'history') loadMySales();
    if (id === 'catalog') loadCatalog();
  }));

  // ---------- Listino (sola lettura per dipendente) ----------
  let catalogCache = [];
  async function loadCatalog() {
    const el = document.getElementById('catalog-list');
    el.innerHTML = '<p style="color: var(--muted);">Caricamento…</p>';
    try {
      catalogCache = await Api.get('/api/cars');
      renderCatalog();
    } catch (err) {
      el.innerHTML = `<div class="alert error">Errore: ${escapeHtml(err.message)}</div>`;
    }
  }
  function renderCatalog() {
    const q = (document.getElementById('car-search').value || '').trim().toLowerCase();
    const rows = catalogCache.filter(c => !q || c.model.toLowerCase().includes(q));
    const el = document.getElementById('catalog-list');
    if (!rows.length) {
      el.innerHTML = '<p style="color: var(--muted);">Nessuna auto nel listino.</p>';
      return;
    }
    el.innerHTML = `
      <p style="color: var(--muted); margin-top: 0;">${rows.length} auto</p>
      <table class="table">
        <thead><tr><th>Modello</th><th class="num">Prezzo</th><th>Note</th><th></th></tr></thead>
        <tbody>
          ${rows.map(c => `
            <tr>
              <td>${escapeHtml(c.model)}</td>
              <td class="num">${fmtEur(c.price)}</td>
              <td style="color: var(--muted);">${escapeHtml(c.notes || '')}</td>
              <td style="text-align: right;"><button data-sell="${c.id}" style="padding: 6px 14px; font-size: 13px;">Vendi</button></td>
            </tr>`).join('')}
        </tbody>
      </table>`;
    el.querySelectorAll('[data-sell]').forEach(b => b.addEventListener('click', () => {
      const c = catalogCache.find(x => x.id == b.dataset.sell);
      if (c) goToSale(c);
    }));
  }
  document.getElementById('car-search').addEventListener('input', renderCatalog);

  // Va al tab "Nuova vendita" e precompila i campi con l'auto scelta.
  function goToSale(car) {
    const tab = document.querySelector('.tab[data-tab="new"]');
    if (tab) tab.click();
    document.getElementById('car').value = car.model;
    document.getElementById('value').value = car.price;
    document.getElementById('buyer').value = '';
    document.getElementById('notes').value = '';
    const buyer = document.getElementById('buyer');
    if (buyer) buyer.focus();
    const sa = document.getElementById('save-alert');
    if (sa) { sa.className = 'alert info'; sa.textContent = `Vendita di "${car.model}" precompilata. Inserisci l'acquirente e salva.`; sa.classList.remove('hidden'); }
  }

  // ---------- Screenshot + Cropper + OCR ----------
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
        const imgType = it.types.find(t => t.startsWith('image/'));
        if (imgType) { loadImage(await it.getType(imgType)); return; }
      }
      showStatus('Nessuna immagine negli appunti. Usa Ctrl+V dopo aver copiato lo screen.', 'info');
    } catch (_err) {
      showStatus('Il browser non consente di leggere gli appunti. Usa Ctrl+V direttamente.', 'info');
    }
  });

  document.getElementById('clear-btn').addEventListener('click', () => {
    preview.innerHTML = '';
    actionsRow.classList.add('hidden');
    statusBox.classList.add('hidden');
    progressBox.classList.add('hidden'); progressBar.style.width = '0%';
    fileInput.value = '';
    cropper = null;
  });

  if (window.JdmDesktop && typeof window.JdmDesktop.capture === 'function') {
    const btn = document.getElementById('capture-btn');
    btn.classList.remove('hidden');
    btn.addEventListener('click', async () => {
      try { btn.disabled = true; btn.textContent = 'Cattura…';
        const dataUrl = await window.JdmDesktop.capture(); if (dataUrl) loadImage(dataUrl);
      } catch (err) { showStatus('Cattura fallita: ' + err.message, 'error'); }
      finally { btn.disabled = false; btn.textContent = 'Cattura schermata'; }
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

  // Regione di default (in %): il POS di FiveM è centrato al centro dello schermo.
  // La memorizziamo in localStorage così se il dipendente aggiusta la selezione
  // una volta, le volte successive parte già dal rettangolo giusto.
  const DEFAULT_REGION = { x: 25, y: 22, w: 50, h: 58 };
  function getRegion() {
    try {
      const s = JSON.parse(localStorage.getItem('jdm_region') || 'null');
      if (s && typeof s.x === 'number') return s;
    } catch (_) {}
    return DEFAULT_REGION;
  }
  function saveCurrentRegion() {
    if (!cropper || !cropper.hasSelection()) return;
    // NB: il cropper memorizza le coordinate in px sul display, le convertiamo in %.
    // Facciamo un round-trip via getCrop logic: accediamo allo state via il rettangolo attuale del box.
    // Per semplicità, salviamo la regione attuale solo se runOcr è stato lanciato con auto successo.
    // (La persistenza avviene solo quando l'utente aggiusta a mano e usa "Leggi selezione".)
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
      // Lancia automaticamente l'OCR sulla regione centrale.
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
      const result = await Ocr.recognize(dataUrl, (status, p) => {
        progressBar.style.width = Math.round(p * 100) + '%';
        statusBox.textContent = (auto ? 'Auto OCR' : 'OCR') + ': ' + status + ' (' + Math.round(p * 100) + '%)';
      });
      progressBar.style.width = '100%';
      document.getElementById('buyer').value = result.buyer || '';
      document.getElementById('value').value = result.value !== '' ? result.value : '';
      document.getElementById('car').value = result.car || '';
      const detected = [result.buyer, result.value, result.car].filter(v => v !== '' && v != null).length;

      if (detected === 3) {
        showStatus('OCR completato. Controlla i 3 campi e salva.', 'success');
        // Se la lettura è stata fatta con una selezione manuale (non auto), memorizzala
        // come nuovo default per le volte successive: il tool si adatta alla risoluzione.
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
    // Legge le dimensioni correnti del selBox dal DOM e le salva come percentuali.
    const wrap = preview.querySelector('.cropper-wrap');
    const imgEl = wrap && wrap.querySelector('img');
    const sel = wrap && wrap.querySelectorAll('div');
    if (!imgEl || !sel || !sel.length) return;
    const box = sel[sel.length - 1];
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

  // ---------- Form salvataggio ----------
  const saveAlert = document.getElementById('save-alert');
  document.getElementById('sale-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    saveAlert.className = 'alert hidden';

    const payload = {
      buyer_name: document.getElementById('buyer').value.trim(),
      sale_value: Number(document.getElementById('value').value),
      car_model: document.getElementById('car').value.trim(),
      notes: document.getElementById('notes').value.trim() || null,
    };
    const btn = document.getElementById('save-btn');
    btn.disabled = true; btn.textContent = 'Salvataggio…';
    try {
      await Api.post('/api/sales', payload);
      saveAlert.className = 'alert success';
      saveAlert.textContent = '✔ Vendita salvata.';
      document.getElementById('sale-form').reset();
      preview.classList.add('hidden'); preview.src = '';
      statusBox.classList.add('hidden');
    } catch (err) {
      saveAlert.className = 'alert error';
      saveAlert.textContent = 'Errore: ' + err.message;
    } finally {
      btn.disabled = false; btn.textContent = 'Salva vendita';
    }
  });
  document.getElementById('reset-btn').addEventListener('click', () => {
    document.getElementById('sale-form').reset();
  });

  // ---------- Storico ----------
  async function loadMySales() {
    const el = document.getElementById('my-sales');
    el.innerHTML = '<p style="color: var(--muted);">Caricamento…</p>';
    try {
      const rows = await Api.get('/api/sales');
      if (!rows.length) {
        el.innerHTML = '<p style="color: var(--muted);">Ancora nessuna vendita.</p>';
        return;
      }
      const total = rows.reduce((s, r) => s + Number(r.sale_value), 0);
      el.innerHTML = `
        <div class="grid-3" style="margin-bottom: 14px;">
          <div class="kpi"><div class="label">Vendite totali</div><div class="value">${rows.length}</div></div>
          <div class="kpi"><div class="label">Fatturato</div><div class="value">${fmtEur(total)}</div></div>
          <div class="kpi"><div class="label">Ultima vendita</div><div class="value" style="font-size: 16px;">${fmtDateTime(rows[0].sold_at)}</div></div>
        </div>
        <table class="table">
          <thead><tr><th>Data</th><th>Acquirente</th><th>Auto</th><th class="num">Prezzo</th></tr></thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td>${fmtDateTime(r.sold_at)}</td>
                <td>${escapeHtml(r.buyer_name)}</td>
                <td>${escapeHtml(r.car_model)}</td>
                <td class="num">${fmtEur(r.sale_value)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>`;
    } catch (err) {
      el.innerHTML = `<div class="alert error">Errore: ${escapeHtml(err.message)}</div>`;
    }
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }
})();
