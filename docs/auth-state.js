(function () {
  const stored = localStorage.getItem('comfygrade-user');
  const authButtons = document.getElementById('auth-buttons');
  const userMenu = document.getElementById('user-menu');
  const userAvatar = document.getElementById('user-avatar');
  const userName = document.getElementById('user-name');
  const logoutBtn = document.getElementById('logout-btn');

  if (!authButtons || !userMenu) return;

  if (stored) {
    try {
      const user = JSON.parse(stored);
      authButtons.style.display = 'none';
      userMenu.style.display = 'flex';
      if (userAvatar) userAvatar.textContent = (user.name || user.email || '?').trim().charAt(0).toUpperCase();
      if (userName) userName.textContent = user.name || user.email;
    } catch (e) {
      localStorage.removeItem('comfygrade-user');
    }
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      localStorage.removeItem('comfygrade-user');
      window.location.reload();
    });
  }
})();
