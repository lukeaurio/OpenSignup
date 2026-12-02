const labels = {
  en: ['Switch to dark mode', 'Switch to light mode'],
  sv: ['Byt till mörkt läge', 'Byt till ljust läge'],
  de: ['Zum dunklen Modus wechseln', 'Zum hellen Modus wechseln'],
} as const;

// Runs in the head before paint; controls may arrive later or change on navigation.
export const colorModeScript = `(() => {
  const root = document.documentElement;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  let choice;
  try { choice = localStorage.getItem('color-mode'); } catch {}
  const sync = () => {
    const dark = choice === 'dark' || (choice !== 'light' && media.matches);
    root.dataset.colorMode = dark ? 'dark' : 'light';
    document.querySelectorAll('[data-color-mode-choice]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.colorModeChoice === root.dataset.colorMode));
    });
    const fallback = document.getElementById('color-mode-fallback');
    if (fallback) fallback.hidden = !!document.getElementById('color-mode-slot');
  };
  sync();
  new MutationObserver(sync).observe(root, { childList: true, subtree: true });
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-color-mode-choice]');
    if (!button) return;
    choice = button.dataset.colorModeChoice;
    try { localStorage.setItem('color-mode', choice); } catch {}
    sync();
  });
  media.addEventListener('change', sync);
  window.addEventListener('storage', event => {
    if (event.key !== 'color-mode' && event.key !== null) return;
    try { choice = localStorage.getItem('color-mode'); } catch { choice = null; }
    sync();
  });
})();`;

export function ColorMode({ lang }: { lang: keyof typeof labels }) {
  return (
    <div className="color-mode-toggle">
      <button
        type="button"
        data-color-mode-choice="light"
        aria-label={labels[lang][1]}
        title={labels[lang][1]}
        aria-pressed="true"
        suppressHydrationWarning
      >
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
        </svg>
      </button>
      <button
        type="button"
        data-color-mode-choice="dark"
        aria-label={labels[lang][0]}
        title={labels[lang][0]}
        aria-pressed="false"
        suppressHydrationWarning
      >
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />
        </svg>
      </button>
    </div>
  );
}
