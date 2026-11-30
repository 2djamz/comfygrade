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
