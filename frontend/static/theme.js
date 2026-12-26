// Run before first paint so a saved preference takes effect immediately.
(() => {
  const key = 'craftulaura.theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  let mode = 'system';

  function apply() {
    const dark = mode === 'system' ? system.matches : mode === 'dark';
    root.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]').content = dark ? '#18161e' : '#fbfafd';
    const picker = document.getElementById('theme');
    if (picker) {
      picker.title = dark ? 'Включить светлую тему' : 'Включить тёмную тему';
      picker.setAttribute('aria-label', picker.title);
    }
  }

  function restore() {
    try {
      const saved = localStorage.getItem(key);
      mode = ['light', 'dark'].includes(saved) ? saved : 'system';
    } catch {
      // Storage may be disabled. Keep this page's selection.
    }
    apply();
  }

  restore();
  system.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) restore();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) restore();
  });
  document.addEventListener('DOMContentLoaded', () => {
    apply();
    document.getElementById('theme').onclick = () => {
      mode = root.dataset.theme === 'dark' ? 'light' : 'dark';
      apply();
      try {
        localStorage.setItem(key, mode);
      } catch {
        // The current selection still applies until navigation.
      }
    };
  });
})();
