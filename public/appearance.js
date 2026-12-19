/* Resolve the saved choice before first paint, including on a cold start. */
(function () {
  var root = document.documentElement;
  var key = 'mijia.overview.theme';
  var system = matchMedia('(prefers-color-scheme: dark)');
  function saved() {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  }
  function apply(choice) {
    var mode = choice === 'light' || choice === 'dark' ? choice : 'system';
    var theme = mode === 'system' ? (system.matches ? 'dark' : 'light') : mode;
    var color = theme === 'dark' ? '#1d1d1b' : '#f3f1ec';
    root.dataset.appearance = mode;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    if (!root.classList.contains('desktop-widget-document')) root.style.backgroundColor = color;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
    window.dispatchEvent(new Event('appearance-change'));
  }
  apply(saved());
  system.addEventListener('change', function () {
    if (root.dataset.appearance === 'system') apply('system');
  });
  window.addEventListener('storage', function (event) {
    if (event.key === key || event.key === null) apply(saved());
  });
  window.addEventListener('appearance-select', function (event) {
    var mode = event.detail;
    if (mode !== 'light' && mode !== 'dark' && mode !== 'system') return;
    try {
      if (mode === 'system') localStorage.removeItem(key);
      else localStorage.setItem(key, mode);
    } catch (_) { /* An in-memory choice still applies when storage is unavailable. */ }
    apply(mode);
  });
})();
