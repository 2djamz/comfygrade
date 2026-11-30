// Draw the amount of the current session that has elapsed.
(() => {
  const circle = document.querySelector('.progress-ring__circle');
  const circumference = 2 * Math.PI * Number(circle.getAttribute('r'));
  circle.style.strokeDasharray = String(circumference);
  window.ComfyTimer.setProgress = (percent) => {
    const clamped = Math.max(0, Math.min(100, percent));
    circle.style.strokeDashoffset = String(circumference * (1 - clamped / 100));
  };
  window.ComfyTimer.setProgress(0);
})();
