// Shared helper. Include on every page BEFORE the page's own script:
//   <script src="api.js"></script>
// Set API to your deployed backend URL.
const API = 'http://localhost:3000'; // e.g. 'https://comfygrade-api.onrender.com'

async function apiPost(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    credentials: 'include', // so the session cookie is stored
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

function saveSession(data) {
  // Fallback for browsers that block third-party cookies (e.g. Safari)
  try { localStorage.setItem('cg_token', data.token); } catch {}
}

// Call on protected pages: returns the user, or redirects to login.html
async function requireLogin() {
  const token = (() => { try { return localStorage.getItem('cg_token') || ''; } catch { return ''; } })();
  const res = await fetch(`${API}/api/auth/me`, {
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) { window.location.href = 'login.html'; return null; }
  return (await res.json()).user;
}

async function logout() {
  try { await apiPost('/api/auth/logout', {}); } catch {}
  try { localStorage.removeItem('cg_token'); } catch {}
  window.location.href = 'login.html';
}
