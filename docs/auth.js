document.querySelectorAll('.auth-form').forEach((form) => {
  const message = form.querySelector('[data-form-message]');
  const password = form.querySelector('[name="password"]');
  const confirmation = form.querySelector('[name="confirmPassword"]');

  if (confirmation) {
    const clearConfirmationError = () => confirmation.setCustomValidity('');
    password.addEventListener('input', clearConfirmationError);
    confirmation.addEventListener('input', clearConfirmationError);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (confirmation && password.value !== confirmation.value) {
      confirmation.setCustomValidity('Passwords must match.');
      confirmation.reportValidity();
      return;
    }

    const action = form.dataset.authAction;
    const endpoint = action === 'signup' ? '/api/signup' : '/api/login';

    const payload = {
      email: form.querySelector('[name="email"]').value,
      password: password.value,
    };
    if (action === 'signup') {
      payload.name = form.querySelector('[name="name"]').value;
    }

    message.textContent = action === 'signup' ? 'Creating account...' : 'Signing in...';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.error === 'email_taken') {
          message.textContent = 'An account with that email already exists.';
        } else if (data.error === 'invalid_credentials') {
          message.textContent = 'Incorrect email or password.';
        } else {
          message.textContent = 'Something went wrong. Please try again.';
        }
        return;
      }

      localStorage.setItem('comfygrade-user', JSON.stringify(data.user));
      message.textContent = action === 'signup' ? 'Account created! Redirecting...' : 'Signed in! Redirecting...';
      setTimeout(() => { window.location.href = 'index.html'; }, 800);
    } catch (err) {
      message.textContent = 'Could not reach the server. Is it running?';
    }
  });
});