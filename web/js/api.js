// Piccolo wrapper per chiamare l'API. Salva il token in localStorage.
// Se siamo nell'app Electron, l'URL del server viene letto da localStorage (impostato al login).

const Api = (() => {
  const TOKEN_KEY = 'jdm_token';
  const USER_KEY = 'jdm_user';
  const SERVER_KEY = 'jdm_server';

  function getServer() {
    // In desktop/Electron l'URL è salvato; nel browser usiamo l'origin corrente.
    const stored = localStorage.getItem(SERVER_KEY);
    if (stored) return stored.replace(/\/$/, '');
    if (typeof window !== 'undefined' && window.location && window.location.origin && !window.location.origin.startsWith('file:')) {
      return window.location.origin;
    }
    return '';
  }

  function setServer(url) { localStorage.setItem(SERVER_KEY, url.replace(/\/$/, '')); }
  function getToken() { return localStorage.getItem(TOKEN_KEY); }
  function setToken(t) { localStorage.setItem(TOKEN_KEY, t); }
  function getUser()  { try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; } }
  function setUser(u) { localStorage.setItem(USER_KEY, JSON.stringify(u)); }
  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    window.location.href = 'index.html';
  }

  async function request(method, path, body) {
    const server = getServer();
    const token = getToken();
    const res = await fetch(server + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok) {
      if (res.status === 401) {
        // Token scaduto -> logout
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
      }
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  return {
    get: (p) => request('GET', p),
    post: (p, b) => request('POST', p, b),
    patch: (p, b) => request('PATCH', p, b),
    del: (p) => request('DELETE', p),
    getServer, setServer, getToken, setToken, getUser, setUser, logout,
  };
})();

// Keep-alive per Render: ogni 10 minuti pinga /api/health, così il piano gratis
// non manda in sleep il servizio. Parte quando la pagina viene caricata e si
// ferma da solo quando l'utente chiude il browser o l'app desktop.
(function keepAlive() {
  const PING_MS = 10 * 60 * 1000; // 10 minuti
  async function ping() {
    const server = Api.getServer();
    if (!server) return;
    try {
      await fetch(server + '/api/health', { cache: 'no-store' });
    } catch (_) { /* silenzioso: se la rete è giù, riproviamo fra 10 min */ }
  }
  setInterval(ping, PING_MS);
})();

// Espone un helper di formattazione valuta
function fmtEur(v) {
  const n = Number(v || 0);
  return n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
}
function fmtDateTime(s) {
  if (!s) return '';
  return new Date(s).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });
}
