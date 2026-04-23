(function () {
  const user = Api.getUser();
  if (!Api.getToken() || !user) { window.location.href = 'index.html'; return; }
  if (user.role !== 'staffer') {
    window.location.href = user.role === 'director' ? 'admin.html' : 'app.html';
    return;
  }

  document.getElementById('user-name').textContent = `${user.full_name} (staff)`;
  document.getElementById('logout-btn').addEventListener('click', () => Api.logout());

  document.getElementById('filter-btn').addEventListener('click', () => fetchSales());

  // Il backend filtra già per sale_value = 0; per il filtro dipendenti serve la lista,
  // ma lo staffer non ha permessi su /api/users. Costruiamo il menu "al volo" dai
  // dati ricevuti (i dipendenti che hanno fatto omaggi).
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

      // KPI
      document.getElementById('kpi-row').innerHTML = `
        <div class="kpi"><div class="label">Omaggi totali</div><div class="value">${rows.length}</div></div>
        <div class="kpi"><div class="label">Ultimi 7 giorni</div><div class="value">${rows.filter(r => daysAgo(r.sold_at) <= 7).length}</div></div>
        <div class="kpi"><div class="label">Dipendenti coinvolti</div><div class="value">${new Set(rows.map(r => r.employee_id)).size}</div></div>
      `;

      // Popola il filtro dipendenti (union di tutti quelli presenti nei dati)
      const sel = document.getElementById('filter-employee');
      const presentIds = new Set(Array.from(sel.options).map(o => o.value));
      rows.forEach(r => {
        if (!presentIds.has(String(r.employee_id))) {
          const opt = document.createElement('option');
          opt.value = r.employee_id;
          opt.textContent = r.employee_name + ' (' + r.employee_username + ')';
          sel.appendChild(opt);
          presentIds.add(String(r.employee_id));
        }
      });

      if (!rows.length) {
        el.innerHTML = '<p style="color: var(--muted);">Nessun omaggio registrato con questi filtri.</p>';
        return;
      }
      el.innerHTML = `
        <table class="table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Dipendente</th>
              <th>Acquirente</th>
              <th>Auto</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td>${fmtDateTime(r.sold_at)}</td>
                <td>${escapeHtml(r.employee_name)}</td>
                <td>${escapeHtml(r.buyer_name)}</td>
                <td>${escapeHtml(r.car_model)}</td>
                <td style="color: var(--muted);">${escapeHtml(r.notes || '')}</td>
              </tr>`).join('')}
          </tbody>
        </table>`;
    } catch (err) {
      el.innerHTML = `<div class="alert error">Errore: ${escapeHtml(err.message)}</div>`;
    }
  }

  function daysAgo(iso) {
    const d = new Date(iso); const now = new Date();
    return Math.floor((now - d) / (1000 * 60 * 60 * 24));
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  fetchSales();
})();
