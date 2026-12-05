// When logged in: replace Log in / Sign up with [avatar + name -> profile.html] and a Log out button
(async function () {
  let user = null;
  try {
    const res = await fetch('/api/auth/me', { credentials: 'include' });
    if (res.ok) { const d = await res.json(); user = d.user || d; }
  } catch (e) {}
  if (!user || !user.email) { localStorage.removeItem('comfygrade-user'); return; }
  localStorage.setItem('comfygrade-user', JSON.stringify(user));

  const authLinks = [...document.querySelectorAll('a[href*="login.html"], a[href*="signup.html"]')]
    .filter(a => a.closest('header, nav'));
  if (!authLinks.length) return;

  const style = document.createElement('style');
  style.textContent =
    '.user-menu{display:flex;align-items:center;gap:12px}' +
    '.user-chip{display:inline-flex;align-items:center;gap:10px;text-decoration:none;color:inherit;font-weight:600;padding:4px 16px 4px 4px;border:1px solid currentColor;border-radius:999px}' +
    '.user-chip:hover{opacity:.85}' +
    '.user-chip-avatar{width:34px;height:34px;border-radius:50%;background:#a9c8ec;color:#111823;display:grid;place-items:center;font-weight:700}';
  document.head.append(style);

  const display = user.name || user.email;

  const chip = document.createElement('a');
  chip.href = 'profile.html';
  chip.className = 'user-chip';
  chip.title = 'Your profile';
  const avatar = document.createElement('span');
  avatar.className = 'user-chip-avatar';
  avatar.textContent = display.trim()[0].toUpperCase();
  const name = document.createElement('span');
  name.textContent = display.split(' ')[0];
  chip.append(avatar, name);

  const logout = document.createElement('button');
  logout.type = 'button';
  logout.textContent = 'Log out';
  logout.className = authLinks[0].className; // same style as the old "Log in" button
  logout.style.cursor = 'pointer';
  logout.addEventListener('click', async () => {
    try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }); } catch (e) {}
    localStorage.removeItem('comfygrade-user');
    window.location.href = 'index.html';
  });

  const menu = document.createElement('div');
  menu.className = 'user-menu';
  menu.append(chip, logout);
  authLinks[0].replaceWith(menu);
  authLinks.slice(1).forEach(a => a.remove());
})();
