// A deadline-based clock stays accurate when the browser slows background tabs.
(() => {
  const app = window.ComfyTimer;
  const startButton = document.querySelector('.start');
  const pauseButton = document.querySelector('.pause');
  const resetButton = document.querySelector('.reset');
  const minutesDisplay = document.querySelector('.mins');
  const secondsDisplay = document.querySelector('.secs');
  const sessionLabel = document.querySelector('#session-label');
  const sessionBadge = document.querySelector('#session-badge');
  const sessionHint = document.querySelector('#session-hint');
  const status = document.querySelector('#timer-status');
  const countDisplay = document.querySelector('#completed-count');
  const completionDialog = document.querySelector('#session-complete-dialog');
  const completionTask = document.querySelector('#completion-task');
  const finishedButton = document.querySelector('#task-finished');
  const extendButton = document.querySelector('#extend-session');
  const breakButton = document.querySelector('#break-with-task');
  const savedCount = Number(app.storage.get('comfygrade.completedFocus'));

  let phase = 'focus';
  let remaining = app.settings.focusMinutes * 60 * 1000;
  let duration = remaining;
  let deadline = 0;
  let running = false;
  let awaitingDecision = false;
  let interval = null;
  let completed = Number.isSafeInteger(savedCount) && savedCount >= 0 ? savedCount : 0;

  function durationFor(which) {
    return (which === 'focus' ? app.settings.focusMinutes : app.settings.breakMinutes) * 60 * 1000;
  }
  function render() {
    const seconds = Math.ceil(Math.max(0, remaining) / 1000);
    const minutesText = String(Math.floor(seconds / 60));
    const secondsText = String(seconds % 60).padStart(2, '0');
    minutesDisplay.textContent = minutesText;
    secondsDisplay.textContent = secondsText;
    app.setProgress((1 - remaining / duration) * 100);
    const isFocus = phase === 'focus';
    sessionLabel.textContent = isFocus ? 'FOCUS SESSION' : 'BREAK SESSION';
    sessionBadge.textContent = isFocus ? 'focus mode' : 'break mode';
    sessionHint.textContent = isFocus ? "Settle in. You've got this." : 'Take a breath. You earned this.';
    countDisplay.textContent = `${completed} focus ${completed === 1 ? 'session' : 'sessions'} completed`;
    app.renderStreak();
    startButton.disabled = running || awaitingDecision;
    pauseButton.disabled = !running;
    startButton.firstChild.textContent = remaining < duration ? 'Resume ' : (isFocus ? 'Start focus ' : 'Start break ');
    document.title = awaitingDecision ? 'Session complete | Comfygrade' :
      (running ? `${minutesText}:${secondsText} · ${isFocus ? 'Focus' : 'Break'} | Comfygrade` : 'Comfygrade | Focus timer');
  }
  function promptIsOpen() {
    return completionDialog.open || completionDialog.hasAttribute('open');
  }
  function closePrompt() {
    if (!promptIsOpen()) return;
    if (typeof completionDialog.close === 'function') completionDialog.close();
    else completionDialog.removeAttribute('open');
  }
  function showPrompt() {
    const task = app.getTask();
    completionTask.textContent = task || 'No task was written for this session.';
    if (promptIsOpen()) return;
    if (typeof completionDialog.showModal === 'function') {
      try { completionDialog.showModal(); return; } catch { /* Use the open attribute as a fallback. */ }
    }
    completionDialog.setAttribute('open', '');
  }

  function tick() {
    if (!running) return;
    const now = Date.now();
    let breakFinished = false;
    if (now >= deadline && phase === 'break') {
      // Breaks still transition automatically to focus, even after a delayed tab.
      phase = 'focus';
      duration = durationFor('focus');
      deadline += duration;
      breakFinished = true;
    }
    if (now >= deadline && phase === 'focus') {
      completed += 1;
      app.storage.set('comfygrade.completedFocus', completed);
      app.recordFocusCompleted(deadline);
      remaining = 0;
      running = false;
      awaitingDecision = true;
      window.clearInterval(interval);
      interval = null;
      status.textContent = 'Focus complete. Choose whether to finish the task or continue.';
      render();
      if (app.settings.alarmOn && app.playChime) app.playChime();
      showPrompt();
      return; // The clock waits here until the user chooses what to do next.
    }
    remaining = Math.max(0, deadline - now);
    if (breakFinished) {
      status.textContent = 'Break complete. Focus session started.';
      if (app.settings.alarmOn && app.playChime) app.playChime();
    }
    render();
  }

  function startPhase(nextPhase) {
    phase = nextPhase;
    remaining = duration = durationFor(phase);
    awaitingDecision = false;
    running = true;
    deadline = Date.now() + remaining;
    interval = window.setInterval(tick, 250);
    status.textContent = phase === 'focus' ? 'Another focus session started.' : 'Break started.';
    if (app.unlockAudio) app.unlockAudio();
    render();
  }
  function chooseNext(choice) {
    if (!awaitingDecision) return;
    if (choice === 'finished') app.completeTask();
    closePrompt();
    startPhase(choice === 'extend' ? 'focus' : 'break');
  }
  finishedButton.addEventListener('click', () => chooseNext('finished'));
  extendButton.addEventListener('click', () => chooseNext('extend'));
  breakButton.addEventListener('click', () => chooseNext('break'));
  completionDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    chooseNext('break'); // Escape takes a break without marking the task finished.
  });

  startButton.addEventListener('click', () => {
    if (running || awaitingDecision) return;
    if (app.unlockAudio) app.unlockAudio(); // A click permits the later chime in most browsers.
    running = true;
    deadline = Date.now() + remaining;
    interval = window.setInterval(tick, 250);
    status.textContent = phase === 'focus' ? 'Focus timer running.' : 'Break timer running.';
    render();
  });
  pauseButton.addEventListener('click', () => {
    if (!running) return;
    tick();
    if (!running) return; // tick() may have reached the completion prompt.
    running = false;
    window.clearInterval(interval);
    interval = null;
    status.textContent = 'Timer paused.';
    render();
  });
  app.timer = {
    reset() {
      window.clearInterval(interval);
      interval = null;
      running = false;
      awaitingDecision = false;
      closePrompt();
      phase = 'focus';
      remaining = duration = durationFor('focus');
      status.textContent = 'Timer reset. Focus session ready.';
      render();
    }
  };
  resetButton.addEventListener('click', app.timer.reset);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (running) tick();
      else render();
    }
  });
  render();
})();
