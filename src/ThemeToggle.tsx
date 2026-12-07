/**
 * Light, dark or follow the system. The choice sets `color-scheme` on the
 * page, which every `light-dark()` colour in styles.css follows, and is kept
 * in the browser.
 *
 * Example: picking the moon sets `color-scheme: dark`; picking the screen
 * clears it again, so macOS decides.
 */
import { useState } from 'react';

export type Theme = 'system' | 'light' | 'dark';

const KEY = 'roadmapper.theme';

export function readTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(theme: Theme) {
  document.documentElement.style.colorScheme = theme === 'system' ? '' : theme;
}

const OPTIONS: { value: Theme; label: string; icon: string }[] = [
  { value: 'system', label: 'System', icon: 'M2 3h12v8H2zM6 14h4M8 11v3' },
  { value: 'light', label: 'Light', icon: 'M8 5a3 3 0 100 6 3 3 0 000-6zM8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M3 13l1-1M12 4l1-1' },
  { value: 'dark', label: 'Dark', icon: 'M13.5 9.5A5.5 5.5 0 016.5 2.5a5.5 5.5 0 107 7z' },
];

export function ThemeToggle() {
  const [theme, setTheme] = useState(readTheme);

  function pick(next: Theme) {
    setTheme(next);
    applyTheme(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // blocked storage only means the choice is forgotten on reload
    }
  }

  return (
    <div className="theme" role="radiogroup" aria-label="Theme">
      {OPTIONS.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={theme === o.value} title={o.label} onClick={() => pick(o.value)}>
          <svg className="ico" viewBox="0 0 16 16" aria-hidden="true"><path d={o.icon} /></svg>
          {o.label}
        </button>
      ))}
    </div>
  );
}
