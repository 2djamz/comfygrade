// Paste into login.html after <script src="api.js"></script>.
// Adjust selectors if your inputs use different types/ids.
document.querySelector('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.querySelector('input[type="email"]').value;
  const password = document.querySelector('input[type="password"]').value;
  try {
    const data = await apiPost('/api/auth/login', { email, password });
    saveSession(data);
    window.location.href = 'index.html';
  } catch (err) {
    alert(err.message);
  }
});
// Also add this link under the form in login.html:
// <a href="forgot-password.html">Forgot your password?</a>
