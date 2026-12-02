'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';

const labels = {
  en: ['Switch to dark mode', 'Switch to light mode'],
  sv: ['Byt till mörkt läge', 'Byt till ljust läge'],
  de: ['Zum dunklen Modus wechseln', 'Zum hellen Modus wechseln'],
} as const;

export function ColorMode({ lang }: { lang: keyof typeof labels }) {
  const [dark, setDark] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    setSlot(document.getElementById('color-mode-slot'));
  }, [pathname]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => {
      let stored: string | null = null;
      try {
        stored = localStorage.getItem('color-mode');
      } catch {
        // The system preference still works when storage is unavailable.
      }
      const next = stored === 'dark' || (stored !== 'light' && media.matches);
      document.documentElement.dataset.colorMode = next ? 'dark' : 'light';
      setDark(next);
    };
    update();
    media.addEventListener('change', update);
    window.addEventListener('storage', update);
    return () => {
      media.removeEventListener('change', update);
      window.removeEventListener('storage', update);
    };
  }, []);

  function select(next: boolean) {
    document.documentElement.dataset.colorMode = next ? 'dark' : 'light';
    setDark(next);
    try {
      localStorage.setItem('color-mode', next ? 'dark' : 'light');
    } catch {
      // Keep the selection for this visit.
    }
  }

  const control = (
    <div className="color-mode-toggle">
      <button
        type="button"
        onClick={() => select(false)}
        aria-label={labels[lang][1]}
        title={labels[lang][1]}
        aria-pressed={!dark}
      >
        <Sun aria-hidden="true" size={16} />
      </button>
      <button
        type="button"
        onClick={() => select(true)}
        aria-label={labels[lang][0]}
        title={labels[lang][0]}
        aria-pressed={dark}
      >
        <Moon aria-hidden="true" size={16} />
      </button>
    </div>
  );
  return slot ? createPortal(control, slot) : control;
}
