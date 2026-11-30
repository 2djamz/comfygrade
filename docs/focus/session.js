// The note and the streak stay on this browser and do not require an account.
(() => {
  const app = window.ComfyTimer;
  const taskInput = document.querySelector('#session-task');
  const taskPreview = document.querySelector('#task-preview');
  const clearTaskButton = document.querySelector('#clear-task');
  const taskPopup = document.querySelector('#task-popup');
  const dismissTaskPopup = document.querySelector('#dismiss-task-popup');
  const noteCanvas = document.querySelector('#note-canvas');
  const colorSelect = document.querySelector('#note-color-select');
  const colorInputs = [...document.querySelectorAll('.paint-swatch')];
  const streakValue = document.querySelector('#streak-value');
  const streakBest = document.querySelector('#streak-best');
  const historyCount = document.querySelector('#finished-task-count');
  const historyList = document.querySelector('#finished-task-list');
  const historyEmpty = document.querySelector('#empty-task-history');
  const clearHistoryButton = document.querySelector('#clear-task-history');

  function updateTask() {
    const task = taskInput.value.trim();
    taskPreview.textContent = task || 'write a task on your sticky note →';
    taskPreview.classList.toggle('task-placeholder', !task);
    app.storage.set('comfygrade.task', taskInput.value);
  }
  taskInput.value = (app.storage.get('comfygrade.task') || '').slice(0, 120);
  let lastAnnouncedTask = taskInput.value.trim();
  let popupTimer = null;
  function hideTaskPopup() {
    taskPopup.hidden = true;
    window.clearTimeout(popupTimer);
    popupTimer = null;
  }
  function finishWritingTask() {
    const task = taskInput.value.trim();
    if (!task || task === lastAnnouncedTask) return;
    lastAnnouncedTask = task;
    taskPopup.hidden = false;
    window.clearTimeout(popupTimer);
    popupTimer = window.setTimeout(hideTaskPopup, 9000);
  }
  taskInput.addEventListener('input', updateTask);
  taskInput.addEventListener('blur', (event) => {
    if (event.relatedTarget !== clearTaskButton) finishWritingTask();
  });
  taskInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      finishWritingTask();
      taskInput.blur();
    }
  });
  dismissTaskPopup.addEventListener('click', hideTaskPopup);
  clearTaskButton.addEventListener('click', () => {
    taskInput.value = '';
    lastAnnouncedTask = '';
    hideTaskPopup();
    updateTask();
    taskInput.focus();
  });
  updateTask();

  // Use the colors in the original Paint palette and keep text readable.
  function readableText(hex) {
    const rgb = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
    const linear = rgb.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    return luminance > 0.179 ? '#000000' : '#ffffff';
  }
  function setNoteColor(value) {
    const color = colorInputs.some(input => input.value === value) ? value : '#ffff7b';
    noteCanvas.style.setProperty('--note-color', color);
    noteCanvas.style.setProperty('--note-ink', readableText(color));
    colorInputs.forEach(input => { input.checked = input.value === color; });
    colorSelect.value = color;
    app.storage.set('comfygrade.noteColor', color);
  }
  colorInputs.forEach(input => input.addEventListener('change', () => setNoteColor(input.value)));
  colorSelect.addEventListener('change', () => setNoteColor(colorSelect.value));
  setNoteColor(app.storage.get('comfygrade.noteColor'));

  // Keep a small, local list of tasks the user marked as finished.
  let finishedTasks = [];
  try {
    const saved = JSON.parse(app.storage.get('comfygrade.finishedTasks') || '[]');
    if (Array.isArray(saved)) finishedTasks = saved.filter(task => typeof task === 'string' && task.trim()).slice(0, 50);
  } catch { /* Ignore an invalid saved list. */ }
  function renderTaskHistory() {
    historyCount.textContent = String(finishedTasks.length);
    historyEmpty.hidden = finishedTasks.length > 0;
    clearHistoryButton.hidden = finishedTasks.length === 0;
    historyList.replaceChildren();
    finishedTasks.forEach((task) => {
      const item = document.createElement('li');
      item.textContent = task;
      historyList.appendChild(item);
    });
  }
  app.getTask = () => taskInput.value.trim();
  app.completeTask = () => {
    const task = app.getTask();
    if (task) {
      finishedTasks.unshift(task);
      finishedTasks = finishedTasks.slice(0, 50);
      app.storage.set('comfygrade.finishedTasks', JSON.stringify(finishedTasks));
    }
    taskInput.value = '';
    lastAnnouncedTask = '';
    hideTaskPopup();
    updateTask();
    renderTaskHistory();
  };
  clearHistoryButton.addEventListener('click', () => {
    finishedTasks = [];
    app.storage.set('comfygrade.finishedTasks', '[]');
    renderTaskHistory();
  });
  renderTaskHistory();

  // Number local calendar dates instead of measuring 24-hour periods, so a
  // daylight-saving time change does not interrupt an otherwise valid streak.
  function localDay(timestamp) {
    const date = new Date(timestamp);
    return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  }
  function savedNumber(key, fallback) {
    const value = app.storage.get(key);
    const number = Number(value);
    return value !== null && Number.isSafeInteger(number) && number >= 0 ? number : fallback;
  }
  let lastDay = savedNumber('comfygrade.streakDay', null);
  let count = savedNumber('comfygrade.streakCount', 0);
  let best = savedNumber('comfygrade.streakBest', 0);

  app.renderStreak = () => {
    const today = localDay(Date.now());
    const current = lastDay === today || lastDay === today - 1 ? count : 0;
    streakValue.textContent = `${current} day streak`;
    streakBest.textContent = `best: ${best} ${best === 1 ? 'day' : 'days'}`;
  };
  app.recordFocusCompleted = (finishedAt) => {
    const day = localDay(finishedAt);
    // Several sessions on the same date count as one streak day.
    // Ignore an older completion if the device clock has moved backwards.
    if (lastDay !== null && day <= lastDay) return;
    count = lastDay !== null && day === lastDay + 1 ? count + 1 : 1;
    best = Math.max(best, count);
    lastDay = day;
    app.storage.set('comfygrade.streakDay', day);
    app.storage.set('comfygrade.streakCount', count);
    app.storage.set('comfygrade.streakBest', best);
    app.renderStreak();
  };
  app.renderStreak();
  // Refresh an idle page after the local calendar day changes.
  window.setInterval(app.renderStreak, 60000);
})();
