(function () {
  // Se siamo dentro Electron, mostra anche il campo "URL server"
  const isElectron = navigator.userAgent.toLowerCase().includes('electron');
  if (isElectron) {
    document.getElementById('server-field').style.display = '';
    const saved = localStorage.getItem('jdm_server');
    if (saved) document.getElementById('server').value = saved;
  }

  function roleHome(role) {
    if (role === 'director') return 'admin.html';
    if (role === 'staffer') return 'staff.html';
    return 'app.html';
  }

  // Se già loggato, vai alla dashboard giusta
  const existingUser = Api.getUser();
  if (Api.getToken() && existingUser) {
    window.location.href = roleHome(existingUser.role);
    return;
  }

  const form = document.getElementById('login-form');
  const alertBox = document.getElementById('alert');
  const btn = document.getElementById('login-btn');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.classList.add('hidden');

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;

    if (isElectron) {
      const server = document.getElementById('server').value.trim();
      if (!server) {
        alertBox.textContent = 'Inserisci l\'URL del server.';
        alertBox.classList.remove('hidden');
        return;
      }
      Api.setServer(server);
    }

    btn.disabled = true;
    btn.textContent = 'Accesso in corso…';
    try {
      const res = await Api.post('/api/auth/login', { username, password });
      Api.setToken(res.token);
      Api.setUser(res.user);
      window.location.href = roleHome(res.user.role);
    } catch (err) {
      alertBox.textContent = err.message || 'Errore di login';
      alertBox.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Accedi';
    }
  });
})();
