import en from './locales/en.json';

export type Messages = Record<string, string>;

/** Any JSON file dropped in ./locales is picked up automatically. */
const files = import.meta.glob<Messages>('./locales/*.json', { eager: true, import: 'default' });
export const locales: Record<string, Messages> = Object.fromEntries(
  Object.entries(files).map(([path, m]) => [path.slice('./locales/'.length, -'.json'.length), m]),
);

export let lang = 'en';
let messages: Messages = en;

export function t(key: string, params: Record<string, string | number> = {}): string {
  const text = messages[key] ?? (en as Messages)[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (all, name) => String(params[name] ?? all));
}

export function setLang(code: string) {
  lang = locales[code] ? code : 'en';
  messages = locales[lang];
  document.documentElement.lang = lang;
  localStorage.setItem('lang', lang);
}

/** Lets a translator try a file before contributing it. */
export function addLocale(data: unknown): string {
  const m = data as Messages;
  const code = m?.['meta.code'];
  if (typeof code !== 'string' || !/^[a-z]{2,3}(-[A-Z]{2})?$/.test(code)) throw new Error('bad locale');
  if (Object.values(m).some((v) => typeof v !== 'string')) throw new Error('bad locale');
  locales[code] = m;
  return code;
}

export const preferredLang = () => {
  const saved = localStorage.getItem('lang');
  if (saved && locales[saved]) return saved;
  return navigator.languages.map((l) => l.slice(0, 2)).find((l) => locales[l]) ?? 'en';
};
