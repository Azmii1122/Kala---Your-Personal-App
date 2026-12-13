export type ThemeId =
  | 'deep-olive'
  | 'midnight-slate'
  | 'warm-espresso'
  | 'dusky-plum'
  | 'warm-paper';

export interface KalaTheme {
  id: ThemeId;
  name: string;
  description: string;
  colorScheme: 'dark' | 'light';
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentFg: string;
  accentRgb: string;
  urgent: string;
  warning: string;
  safe: string;
  backdrop: string;
}

export const KALA_THEMES: readonly KalaTheme[] = [
  {
    id: 'deep-olive',
    name: 'Deep Olive',
    description: 'Zaitun gelap minimalis khas Kala',
    colorScheme: 'dark',
    bg: '#141715',
    surface: '#1D221F',
    surfaceAlt: '#242C26',
    border: '#2C332E',
    text: '#E3E7E4',
    muted: '#8B948D',
    accent: '#8FA893',
    accentFg: '#141715',
    accentRgb: '143, 168, 147',
    urgent: '#C45C5C',
    warning: '#C7A052',
    safe: '#5E9E76',
    backdrop: 'rgba(9, 11, 10, 0.80)',
  },
  {
    id: 'midnight-slate',
    name: 'Midnight Slate',
    description: 'Biru malam tenang dengan aksen baja',
    colorScheme: 'dark',
    bg: '#10151C',
    surface: '#18202B',
    surfaceAlt: '#212D3C',
    border: '#2A3647',
    text: '#E2E8F0',
    muted: '#8A99AD',
    accent: '#7BA4CE',
    accentFg: '#10151C',
    accentRgb: '123, 164, 206',
    urgent: '#C96464',
    warning: '#CBA358',
    safe: '#5FA380',
    backdrop: 'rgba(8, 11, 16, 0.82)',
  },
  {
    id: 'warm-espresso',
    name: 'Warm Espresso',
    description: 'Cokelat kopi hangat dengan pasir lembut',
    colorScheme: 'dark',
    bg: '#171412',
    surface: '#231E1B',
    surfaceAlt: '#2F2721',
    border: '#38302B',
    text: '#ECE6DF',
    muted: '#9C9086',
    accent: '#C99D6F',
    accentFg: '#171412',
    accentRgb: '201, 157, 111',
    urgent: '#C7625A',
    warning: '#D1A254',
    safe: '#6B9E78',
    backdrop: 'rgba(12, 10, 8, 0.82)',
  },
  {
    id: 'dusky-plum',
    name: 'Dusky Plum',
    description: 'Ungu arang lembut dengan aksen mauve',
    colorScheme: 'dark',
    bg: '#171319',
    surface: '#221C26',
    surfaceAlt: '#2E2534',
    border: '#362D3B',
    text: '#EAE4ED',
    muted: '#9A8FA1',
    accent: '#BC93BD',
    accentFg: '#171319',
    accentRgb: '188, 147, 189',
    urgent: '#CA6470',
    warning: '#CAA25C',
    safe: '#64A180',
    backdrop: 'rgba(11, 9, 13, 0.82)',
  },
  {
    id: 'warm-paper',
    name: 'Warm Paper',
    description: 'Kertas hangat terang dengan hijau hutan',
    colorScheme: 'light',
    bg: '#F3F2EC',
    surface: '#FFFFFF',
    surfaceAlt: '#E7ECE7',
    border: '#D6D4CB',
    text: '#1C221E',
    muted: '#646E67',
    accent: '#4F6F58',
    accentFg: '#FFFFFF',
    accentRgb: '79, 111, 88',
    urgent: '#B84A4A',
    warning: '#A97E2C',
    safe: '#3E7C57',
    backdrop: 'rgba(20, 23, 21, 0.55)',
  },
];

export const DEFAULT_THEME_ID: ThemeId = 'deep-olive';

export function getThemeById(id: unknown): KalaTheme {
  const found = KALA_THEMES.find((t) => t.id === id);
  return found ?? KALA_THEMES[0];
}

export function applyThemeToDocument(theme: KalaTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.colorScheme = theme.colorScheme;
  root.dataset.theme = theme.id;

  root.style.setProperty('--kala-bg', theme.bg);
  root.style.setProperty('--kala-surface', theme.surface);
  root.style.setProperty('--kala-surface-alt', theme.surfaceAlt);
  root.style.setProperty('--kala-border', theme.border);
  root.style.setProperty('--kala-text', theme.text);
  root.style.setProperty('--kala-muted', theme.muted);
  root.style.setProperty('--kala-accent', theme.accent);
  root.style.setProperty('--kala-accent-fg', theme.accentFg);
  root.style.setProperty('--kala-accent-rgb', theme.accentRgb);
  root.style.setProperty('--kala-urgent', theme.urgent);
  root.style.setProperty('--kala-warning', theme.warning);
  root.style.setProperty('--kala-safe', theme.safe);
  root.style.setProperty('--kala-backdrop', theme.backdrop);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme.bg);
  }
}
