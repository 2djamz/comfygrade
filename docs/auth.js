document.querySelectorAll('.auth-form').forEach((form) => {
  const message = form.querySelector('[data-form-message]');
  const password = form.querySelector('[name="password"]');
  const confirmation = form.querySelector('[name="confirmPassword"]');

  if (confirmation) {
    const clearConfirmationError = () => confirmation.setCustomValidity('');
    password.addEventListener('input', clearConfirmationError);
    confirmation.addEventListener('input', clearConfirmationError);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    if (confirmation && password.value !== confirmation.value) {
      confirmation.setCustomValidity('Passwords must match.');
      confirmation.reportValidity();
      return;
    }

    message.textContent = form.dataset.authAction === 'signup'
      ? 'Account creation is not connected yet.'
      : 'Sign-in is not connected yet.';
  });
});

// ---- Connected auth: calls the backend (/api/auth/signup and /api/auth/login) ----
document.addEventListener('submit', async (event) => {
  const form = event.target;
  const pwFields = form.querySelectorAll('input[type="password"]');
  if (pwFields.length === 0) return; // not a login/signup form

  event.preventDefault();
  event.stopImmediatePropagation(); // stop the old "not connected yet" handler

  const isSignup = form.dataset.authAction
    ? form.dataset.authAction === 'signup'
    : pwFields.length > 1;

  let message = form.querySelector('[class*="message"], [id*="message"], [role="status"], output');
  if (!message) {
    message = document.createElement('p');
    form.appendChild(message);
  }

  const password = pwFields[0].value;
  if (isSignup && pwFields[1] && password !== pwFields[1].value) {
    message.textContent = 'Passwords do not match.';
    return;
  }

  const emailField = form.querySelector('input[type="email"], input[name="email"]');
  const nameField = form.querySelector('input[name="name"], input[type="text"]');
  const payload = { email: emailField ? emailField.value : '', password };
  if (isSignup && nameField) payload.name = nameField.value;

  message.textContent = isSignup ? 'Creating account...' : 'Signing in...';

  try {
    const res = await fetch(isSignup ? '/api/auth/signup' : '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      message.textContent = data.error || 'Something went wrong. Please try again.';
      return;
    }
    if (data.user) localStorage.setItem('comfygrade-user', JSON.stringify(data.user));
    message.textContent = isSignup ? 'Account created! Redirecting...' : 'Signed in! Redirecting...';
    setTimeout(() => { window.location.href = 'index.html'; }, 800);
  } catch (err) {
    message.textContent = 'Could not reach the server. Is it running?';
  }
}, true);
