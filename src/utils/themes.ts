export type ThemeId =
  | 'emerald-3d'
  | 'cyber-indigo-3d'
  | 'sunset-amber-3d'
  | 'nordic-ceramic-3d'
  | 'deep-olive-solid'
  | 'warm-paper-solid';

export type ThemeSurfaceStyle = '3d' | 'solid';

export interface KalaTheme {
  id: ThemeId;
  name: string;
  description: string;
  colorScheme: 'dark' | 'light';
  surfaceStyle: ThemeSurfaceStyle;
  bg: string;
  surface: string;
  surfaceElevated: string;
  surfaceAlt: string;
  recessed: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentSecondary: string;
  accentFg: string;
  accentRgb: string;
  urgent: string;
  urgentRgb: string;
  warning: string;
  warningRgb: string;
  safe: string;
  backdrop: string;
}

export const KALA_THEMES: readonly KalaTheme[] = [
  {
    id: 'emerald-3d',
    name: 'Emerald Tactile',
    description: 'Obsidian 3D berdimensi dengan cahaya emerald & teal',
    colorScheme: 'dark',
    surfaceStyle: '3d',
    bg: '#0A0C0B',
    surface: '#151917',
    surfaceElevated: '#1C221F',
    surfaceAlt: '#132920',
    recessed: '#0D100E',
    border: '#262C29',
    text: '#F3F6F4',
    muted: '#94A099',
    accent: '#4ADE80',
    accentSecondary: '#5EEAD4',
    accentFg: '#0A0C0B',
    accentRgb: '74, 222, 128',
    urgent: '#FB7185',
    urgentRgb: '251, 113, 133',
    warning: '#FBBF24',
    warningRgb: '251, 191, 36',
    safe: '#4ADE80',
    backdrop: 'rgba(6, 8, 7, 0.80)',
  },
  {
    id: 'cyber-indigo-3d',
    name: 'Midnight Cobalt',
    description: 'Biru malam sculpted 3D dengan aksen sky & violet',
    colorScheme: 'dark',
    surfaceStyle: '3d',
    bg: '#090D16',
    surface: '#121928',
    surfaceElevated: '#1A2438',
    surfaceAlt: '#162540',
    recessed: '#0C111C',
    border: '#24314A',
    text: '#EFF4FB',
    muted: '#8FA1BC',
    accent: '#60A5FA',
    accentSecondary: '#A78BFA',
    accentFg: '#090D16',
    accentRgb: '96, 165, 250',
    urgent: '#FB7185',
    urgentRgb: '251, 113, 133',
    warning: '#FBBF24',
    warningRgb: '251, 191, 36',
    safe: '#34D399',
    backdrop: 'rgba(6, 9, 16, 0.82)',
  },
  {
    id: 'sunset-amber-3d',
    name: 'Warm Obsidian',
    description: 'Arang hangat 3D dengan kilau amber & coral lembut',
    colorScheme: 'dark',
    surfaceStyle: '3d',
    bg: '#100D0B',
    surface: '#1C1613',
    surfaceElevated: '#261E1A',
    surfaceAlt: '#2C1F14',
    recessed: '#120E0C',
    border: '#352A24',
    text: '#F7F1EC',
    muted: '#A8978C',
    accent: '#F59E0B',
    accentSecondary: '#FB923C',
    accentFg: '#100D0B',
    accentRgb: '245, 158, 11',
    urgent: '#F87171',
    urgentRgb: '248, 113, 113',
    warning: '#FBBF24',
    warningRgb: '251, 191, 36',
    safe: '#4ADE80',
    backdrop: 'rgba(10, 8, 6, 0.82)',
  },
  {
    id: 'nordic-ceramic-3d',
    name: 'Nordic Ceramic',
    description: 'Mode terang 3D lembut ala keramik putih & mint',
    colorScheme: 'light',
    surfaceStyle: '3d',
    bg: '#EEF2F0',
    surface: '#FFFFFF',
    surfaceElevated: '#F7FAF8',
    surfaceAlt: '#E2F3EA',
    recessed: '#E2E8E5',
    border: '#D5DFDA',
    text: '#141D18',
    muted: '#5D6E64',
    accent: '#10B981',
    accentSecondary: '#14B8A6',
    accentFg: '#FFFFFF',
    accentRgb: '16, 185, 129',
    urgent: '#E11D48',
    urgentRgb: '225, 29, 72',
    warning: '#D97706',
    warningRgb: '217, 119, 6',
    safe: '#059669',
    backdrop: 'rgba(16, 24, 20, 0.45)',
  },
  {
    id: 'deep-olive-solid',
    name: 'Deep Olive Solid',
    description: 'Gaya flat solid matte klasik v1.0 tanpa bayangan',
    colorScheme: 'dark',
    surfaceStyle: 'solid',
    bg: '#141715',
    surface: '#1D221F',
    surfaceElevated: '#232925',
    surfaceAlt: '#242C26',
    recessed: '#101311',
    border: '#2C332E',
    text: '#E3E7E4',
    muted: '#8B948D',
    accent: '#8FA893',
    accentSecondary: '#8FA893',
    accentFg: '#141715',
    accentRgb: '143, 168, 147',
    urgent: '#C45C5C',
    urgentRgb: '196, 92, 92',
    warning: '#C7A052',
    warningRgb: '199, 160, 82',
    safe: '#5E9E76',
    backdrop: 'rgba(9, 11, 10, 0.80)',
  },
  {
    id: 'warm-paper-solid',
    name: 'Warm Paper Solid',
    description: 'Kertas hangat flat minimalis — nyaman di laptop & iPad',
    colorScheme: 'light',
    surfaceStyle: 'solid',
    bg: '#F3F2EC',
    surface: '#FFFFFF',
    surfaceElevated: '#FAF9F5',
    surfaceAlt: '#E7ECE7',
    recessed: '#E6E4DC',
    border: '#D6D4CB',
    text: '#1C221E',
    muted: '#646E67',
    accent: '#4F6F58',
    accentSecondary: '#4F6F58',
    accentFg: '#FFFFFF',
    accentRgb: '79, 111, 88',
    urgent: '#B84A4A',
    urgentRgb: '184, 74, 74',
    warning: '#A97E2C',
    warningRgb: '169, 126, 44',
    safe: '#3E7C57',
    backdrop: 'rgba(20, 23, 21, 0.52)',
  },
];

export const DEFAULT_THEME_ID: ThemeId = 'emerald-3d';

/** Maps legacy v1 theme IDs smoothly to v2 equivalents */
const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  'deep-olive': 'deep-olive-solid',
  'midnight-slate': 'cyber-indigo-3d',
  'warm-espresso': 'sunset-amber-3d',
  'dusky-plum': 'cyber-indigo-3d',
  'warm-paper': 'warm-paper-solid',
};

export function getThemeById(id: unknown): KalaTheme {
  if (typeof id === 'string') {
    const direct = KALA_THEMES.find((t) => t.id === id);
    if (direct) return direct;
    const mapped = LEGACY_THEME_MAP[id];
    if (mapped) {
      const found = KALA_THEMES.find((t) => t.id === mapped);
      if (found) return found;
    }
  }
  return KALA_THEMES[0];
}

export function applyThemeToDocument(theme: KalaTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.colorScheme = theme.colorScheme;
  root.dataset.theme = theme.id;
  root.dataset.style = theme.surfaceStyle;
  root.dataset.scheme = theme.colorScheme;

  root.style.setProperty('--kala-bg', theme.bg);
  root.style.setProperty('--kala-surface', theme.surface);
  root.style.setProperty('--kala-surface-elevated', theme.surfaceElevated);
  root.style.setProperty('--kala-surface-alt', theme.surfaceAlt);
  root.style.setProperty('--kala-recessed', theme.recessed);
  root.style.setProperty('--kala-border', theme.border);
  root.style.setProperty('--kala-text', theme.text);
  root.style.setProperty('--kala-muted', theme.muted);
  root.style.setProperty('--kala-accent', theme.accent);
  root.style.setProperty('--kala-accent-2', theme.accentSecondary);
  root.style.setProperty('--kala-accent-fg', theme.accentFg);
  root.style.setProperty('--kala-accent-rgb', theme.accentRgb);
  root.style.setProperty('--kala-urgent', theme.urgent);
  root.style.setProperty('--kala-urgent-rgb', theme.urgentRgb);
  root.style.setProperty('--kala-warning', theme.warning);
  root.style.setProperty('--kala-warning-rgb', theme.warningRgb);
  root.style.setProperty('--kala-safe', theme.safe);
  root.style.setProperty('--kala-backdrop', theme.backdrop);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme.bg);
  }
}
