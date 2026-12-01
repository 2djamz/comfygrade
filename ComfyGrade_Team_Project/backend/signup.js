// signup.html wiring for ComfyGrade.
// Add these two lines just before </body> in signup.html (api.js must come first):
//   <script src="api.js"></script>
//   <script src="signup.js"></script>      <!-- this file, saved as signup.js -->
//
// Form it targets: Name, Email, Password (min 8), Confirm password, "Create account".
(() => {
  const form = document.querySelector('form');
  if (!form) return;

  // Find fields by type/name first, then fall back to their order on the page.
  const textInputs = form.querySelectorAll('input[type="text"], input:not([type])');
  const nameInput = form.querySelector('input[name="name"], input[autocomplete="name"]') || textInputs[0];
  const emailInput = form.querySelector('input[type="email"]');
  const [passwordInput, confirmInput] = form.querySelectorAll('input[type="password"]');
  const submitBtn = form.querySelector('button[type="submit"], button:not([type]), input[type="submit"]');

  // Inline message area: reuses an existing one if present, otherwise creates it above the button.
  let msg = form.querySelector('[role="alert"], #form-message, .form-message');
  if (!msg) {
    msg = document.createElement('p');
    msg.setAttribute('role', 'alert');
    msg.style.margin = '0.75rem 0';
    msg.style.fontSize = '0.95rem';
    (submitBtn ? submitBtn.parentNode : form).insertBefore(msg, submitBtn || null);
  }
  const showError = (text) => { msg.textContent = text; msg.style.color = '#b3261e'; };
  const showInfo = (text) => { msg.textContent = text; msg.style.color = 'inherit'; };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showInfo('');

    const name = nameInput ? nameInput.value.trim() : '';
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (nameInput && !name) return showError('Please enter your name.');
    if (!email) return showError('Please enter your email.');
    if (password.length < 8) return showError('Password must be at least 8 characters.');
    if (confirmInput && confirmInput.value !== password) return showError('Passwords do not match.');

    const originalLabel = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Creating account…'; }

    try {
      const data = await apiPost('/api/auth/signup', { name, email, password });
      saveSession(data);
      showInfo('Account created! Taking you to ComfyGrade…');
      window.location.href = 'index.html';
    } catch (err) {
      showError(err.message);
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = originalLabel; }
    }
  });
})();
