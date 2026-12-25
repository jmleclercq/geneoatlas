export interface Theme {
  name: string; bg: string; card: string; ink: string; muted: string; line: string; accent: string;
  /** CSS filter applied to the map. */
  mapFilter: string;
}

const KEYS = ['bg', 'card', 'ink', 'muted', 'line', 'accent'] as const;

const files = import.meta.glob<Theme>('./themes/*.json', { eager: true, import: 'default' });
export const themes: Record<string, Theme> = Object.fromEntries(Object.values(files).map((th) => [th.name, th]));

/** Rejects anything that is not a plain colour or a plain filter function. */
export function checkTheme(data: unknown): Theme {
  const th = data as Theme;
  const colour = /^(#[0-9a-f]{3,8}|[a-z]+)$/i;
  const filter = /^(none|((invert|sepia|saturate|hue-rotate|brightness|contrast|grayscale)\(-?[\d.]+(deg|%)?\) ?)+)$/;
  if (!th?.name || KEYS.some((k) => !colour.test(th[k])) || !filter.test(th.mapFilter)) throw new Error('bad theme');
  return th;
}

const custom = (): unknown[] => {
  try { return JSON.parse(localStorage.getItem('themes') ?? '[]'); } catch { return []; }
};

export function addTheme(data: unknown): Theme {
  const th = checkTheme(data);
  themes[th.name] = th;
  const others = custom().filter((x) => (x as Theme).name !== th.name);
  localStorage.setItem('themes', JSON.stringify([...others, th]));
  return th;
}

export function applyTheme(name: string) {
  const th = themes[name] ?? themes.Light;
  const style = document.documentElement.style;
  for (const k of KEYS) style.setProperty(`--${k}`, th[k]);
  style.setProperty('--map-filter', th.mapFilter);
  localStorage.setItem('theme', th.name);
}

export const currentTheme = () => localStorage.getItem('theme') ?? 'Light';

export function initTheme() {
  for (const data of custom()) {
    try { const th = checkTheme(data); themes[th.name] = th; } catch { /* ignore a damaged entry */ }
  }
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(localStorage.getItem('theme') ?? (dark ? 'Dark' : 'Light'));
}
