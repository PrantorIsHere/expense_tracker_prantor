/**
 * Display preferences that make the app easier to see.
 * Text size and contrast are saved on this device (localStorage); the theme is an
 * account setting saved with the other settings and applied here.
 */
export type TextSize = 'default' | 'large' | 'xlarge';
export type Contrast = 'standard' | 'high';
export type Theme = 'light' | 'dark' | 'system';

export interface Appearance {
  textSize: TextSize;
  contrast: Contrast;
}

const KEY = 'expense_tracker_appearance';
const ROOT_SIZE: Record<TextSize, string> = { default: '', large: '112.5%', xlarge: '125%' };
const DEFAULTS: Appearance = { textSize: 'default', contrast: 'standard' };

export function getAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? JSON.parse(raw) : {};
    return {
      textSize: ['default', 'large', 'xlarge'].includes(saved.textSize) ? saved.textSize : DEFAULTS.textSize,
      contrast: saved.contrast === 'high' ? 'high' : DEFAULTS.contrast,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

/** Applies text size and contrast to the page. */
export function applyAppearance(appearance: Appearance = getAppearance()) {
  const root = document.documentElement;
  // Every size in the app is in rem, so the root font size scales the whole interface.
  root.style.fontSize = ROOT_SIZE[appearance.textSize];
  root.classList.toggle('contrast-high', appearance.contrast === 'high');
}

export function setAppearance(change: Partial<Appearance>): Appearance {
  const next = { ...getAppearance(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch { /* private mode: still applies for this visit */ }
  applyAppearance(next);
  return next;
}

/** Applies light, dark or the operating system's choice. */
export function applyTheme(theme: string) {
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}
