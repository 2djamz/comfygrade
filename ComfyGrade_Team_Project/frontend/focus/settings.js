// Shared settings for the timer page. The old focusTime/breakTime keys are
// kept so durations from the original version continue to work.
window.ComfyTimer = window.ComfyTimer || {};
(() => {
  const app = window.ComfyTimer;
  const storage = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, String(value)); } catch { /* The timer still works without storage. */ } }
  };
  app.storage = storage;

  const focusInput = document.querySelector('#focusTime');
  const breakInput = document.querySelector('#breakTime');
  const settingsMessage = document.querySelector('#settings-message');
  const themeButton = document.querySelector('#theme-toggle');
  const themeLabel = document.querySelector('#theme-label');
  const alarmToggle = document.querySelector('#alarm-toggle');
  const errorDialog = document.querySelector('#error-dialog');
  const errorMessage = document.querySelector('#error-dialog-message');
  const errorOk = document.querySelector('#error-ok');
  const errorClose = document.querySelector('#error-close');
  let errorReturnFocus = null;

  // Share one Windows-style error dialog between the settings and playlist forms.
  app.showError = (message, returnFocus) => {
    errorMessage.textContent = message;
    errorReturnFocus = returnFocus || null;
    if (!errorDialog.open && !errorDialog.hasAttribute('open')) {
      if (typeof errorDialog.showModal === 'function') {
        try { errorDialog.showModal(); } catch { errorDialog.setAttribute('open', ''); }
      } else {
        errorDialog.setAttribute('open', '');
      }
    }
    errorOk.focus();
  };
  function closeError() {
    if (errorDialog.open || errorDialog.hasAttribute('open')) {
      if (typeof errorDialog.close === 'function') errorDialog.close();
      else errorDialog.removeAttribute('open');
    }
    if (errorReturnFocus) errorReturnFocus.focus();
    errorReturnFocus = null;
  }
  errorOk.addEventListener('click', closeError);
  errorClose.addEventListener('click', closeError);
  errorDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeError();
  });

  // The supplied test cases reject values above 500; 500 itself is allowed.
  function validMinutes(value) {
    const number = Number(value);
    return value !== '' && Number.isInteger(number) && number >= 1 && number <= 500;
  }
  const savedFocus = storage.get('focusTime');
  const savedBreak = storage.get('breakTime');
  app.settings = {
    focusMinutes: validMinutes(savedFocus) ? Number(savedFocus) : 25,
    breakMinutes: validMinutes(savedBreak) ? Number(savedBreak) : 5,
    alarmOn: storage.get('comfygrade.alarm') !== 'off'
  };
  focusInput.value = app.settings.focusMinutes;
  breakInput.value = app.settings.breakMinutes;
  alarmToggle.checked = app.settings.alarmOn;

  document.querySelector('#timer-settings').addEventListener('submit', (event) => {
    event.preventDefault();
    const focusValid = validMinutes(focusInput.value);
    const breakValid = validMinutes(breakInput.value);
    focusInput.setAttribute('aria-invalid', String(!focusValid));
    breakInput.setAttribute('aria-invalid', String(!breakValid));
    if (!focusValid || !breakValid) {
      settingsMessage.classList.add('error');
      settingsMessage.textContent = 'Enter whole minutes from 1 to 500 for both sessions.';
      app.showError(settingsMessage.textContent, !focusValid ? focusInput : breakInput);
      return;
    }
    app.settings.focusMinutes = Number(focusInput.value);
    app.settings.breakMinutes = Number(breakInput.value);
    storage.set('focusTime', app.settings.focusMinutes);
    storage.set('breakTime', app.settings.breakMinutes);
    app.timer.reset();
    settingsMessage.classList.remove('error');
    settingsMessage.textContent = 'Saved. The timer is ready for a new focus session.';
  });

  function setTheme(dark) {
    document.body.classList.toggle('dark', dark);
    themeButton.setAttribute('aria-checked', String(dark));
    themeLabel.textContent = dark ? 'dark mode' : 'light mode';
  }
  setTheme(storage.get('comfygrade.theme') === 'dark');
  themeButton.addEventListener('click', () => {
    const dark = !document.body.classList.contains('dark');
    setTheme(dark);
    storage.set('comfygrade.theme', dark ? 'dark' : 'light');
  });
  alarmToggle.addEventListener('change', () => {
    app.settings.alarmOn = alarmToggle.checked;
    storage.set('comfygrade.alarm', alarmToggle.checked ? 'on' : 'off');
  });
})();
