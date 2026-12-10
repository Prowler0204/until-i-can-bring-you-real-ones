import { create } from 'zustand';

export type ThemeId = 'daylight' | 'midnight' | 'dusk' | 'system';
export type Quality = 'auto' | 'high' | 'performance';
export type RenderMode = '3d' | 'illustrated';
export type IllustrationStyle = 'watercolour' | 'ink' | 'vintage';
export type MotionPref = 'system' | 'full' | 'reduced';

export interface Settings {
  theme: ThemeId;
  quality: Quality;
  renderMode: RenderMode;
  illustration: IllustrationStyle;
  sound: boolean;
  volume: number;
  motion: MotionPref;
  cinematic: boolean; // bouquet completion animation
  themeChosen: boolean; // true once the visitor picks a theme; until then the night sky is used
  introOnEveryVisit: boolean;
  visits: number;
  favourites: string[]; // flower ids
  recent: string[]; // flower ids
}

const KEY = 'urw.settings.v1';
const DEFAULTS: Settings = { theme: 'midnight', themeChosen: false, quality: 'auto', renderMode: '3d', illustration: 'watercolour', sound: false, volume: 0.5, motion: 'system', cinematic: true, introOnEveryVisit: true, visits: 0, favourites: [], recent: [] };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const o = JSON.parse(raw);
      // Before the redesign the default was 'system'; keep a stored theme only if it was picked on purpose.
      if (o && typeof o === 'object') return { ...DEFAULTS, ...o, theme: o.themeChosen === true ? o.theme : DEFAULTS.theme, themeChosen: o.themeChosen === true, favourites: Array.isArray(o.favourites) ? o.favourites.slice(0, 200) : [], recent: Array.isArray(o.recent) ? o.recent.slice(0, 24) : [] };
    }
  } catch {
    /* storage unavailable (private mode) — use defaults */
  }
  return { ...DEFAULTS };
}

interface SettingsStore extends Settings {
  set: (p: Partial<Settings>) => void;
  toggleFavourite: (id: string) => void;
  pushRecent: (id: string) => void;
}

export const useSettings = create<SettingsStore>((set, get) => ({
  ...load(),
  set: (p) => {
    set(p);
    persist(get());
  },
  toggleFavourite: (id) => {
    const f = get().favourites;
    set({ favourites: f.includes(id) ? f.filter((x) => x !== id) : [id, ...f] });
    persist(get());
  },
  pushRecent: (id) => {
    set({ recent: [id, ...get().recent.filter((x) => x !== id)].slice(0, 16) });
    persist(get());
  },
}));

function persist(s: Settings) {
  try {
    const { theme, themeChosen, quality, renderMode, illustration, sound, volume, motion, cinematic, introOnEveryVisit, visits, favourites, recent } = s;
    localStorage.setItem(KEY, JSON.stringify({ theme, themeChosen, quality, renderMode, illustration, sound, volume, motion, cinematic, introOnEveryVisit, visits, favourites, recent }));
  } catch {
    /* ignore */
  }
}

export function resolvedTheme(t: ThemeId): Exclude<ThemeId, 'system'> {
  if (t !== 'system') return t;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'midnight' : 'daylight';
}

export function prefersReducedMotion(m: MotionPref) {
  if (m === 'reduced') return true;
  if (m === 'full') return false;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** Device-dependent rendering budget. */
export function qualityProfile(q: Quality) {
  const mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || (window.matchMedia?.('(pointer: coarse)').matches ?? false);
  const lowMem = ((navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
  const level = q === 'auto' ? (mobile || lowMem ? 'performance' : 'high') : q;
  return level === 'high'
    ? { level, detail: 1, dpr: [1, 2] as [number, number], shadows: true, shadowMap: 2048, sway: true, glass: 'high' as const, maxFlowersSoft: 120 }
    : { level, detail: 0.6, dpr: [0.8, 1.25] as [number, number], shadows: !mobile, shadowMap: 1024, sway: false, glass: 'low' as const, maxFlowersSoft: 70 };
}
