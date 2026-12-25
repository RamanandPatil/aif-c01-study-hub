// Runs before the first paint, so a saved dark theme never flashes white.
// Classic script on purpose: modules load too late for this.
(function () {
  var theme = 'system';
  try {
    var saved = JSON.parse(localStorage.getItem('aifc01.progress') || '{}');
    theme = (saved.settings && saved.settings.theme) || 'system';
  } catch (e) { /* storage blocked or broken: use the system theme */ }
  if (theme !== 'light' && theme !== 'dark') {
    theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.dataset.theme = theme;
})();
