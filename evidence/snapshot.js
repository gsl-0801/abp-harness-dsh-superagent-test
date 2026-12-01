// In-page truth snapshot for the timer page; installed by evidence/cdp.mjs
// right after the page loads. Runs inside the page.
window.__timerSnapshot = function () {
  var card = document.getElementById('card');
  var ring = document.getElementById('ringValue');
  var toast = document.getElementById('toast');
  var timeText = document.getElementById('timeDisplay').textContent;
  var parts = timeText.split(':');
  return {
    time: timeText,
    seconds: Number(parts[0]) * 60 + Number(parts[1]),
    modeLabel: document.getElementById('modeLabel').textContent,
    cardMode: card.getAttribute('data-mode'),
    startLabel: document.getElementById('startPauseBtn').textContent,
    focusSelected: document.getElementById('focusBtn').getAttribute('aria-selected'),
    breakSelected: document.getElementById('breakBtn').getAttribute('aria-selected'),
    status: document.getElementById('status').textContent,
    toast: toast.hidden ? null : toast.textContent,
    toastVisible: toast.classList.contains('is-visible'),
    title: document.title,
    dashOffset: Number(ring.style.strokeDashoffset),
    dashArray: Number(ring.style.strokeDasharray),
    accent: getComputedStyle(card).getPropertyValue('--accent').trim(),
    ringStroke: getComputedStyle(ring).stroke,
    frozen: Boolean(window.__clock && window.__clock.isFrozen()),
    pageErrors: window.__pageErrors ? window.__pageErrors.slice() : []
  };
};