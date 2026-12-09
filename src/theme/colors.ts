export type SectionKey = 'dashboard' | 'money' | 'items' | 'tracker' | 'reminders';

export interface SectionPalette {
  background: string;
  surface: string;
  surfaceHigh: string;
  accent: string;
  onAccent: string;
  accentSoft: string;
  accentBorder: string;
  accentText: string;
  badgeBg: string;
}

/**
 * VAULT Design System — Warm Stone Linen & Mineral Ink (Light) + Deep Mineral Slate & Warm Pearl (Dark).
 * Tactile hairline borders and muted mineral accents (WCAG AA/AAA >= 4.5:1).
 */
export const SECTION_COLORS: Record<SectionKey, SectionPalette> = {
  dashboard: {
    background: '#F3F1EA',
    surface: '#FAF8F3',
    surfaceHigh: '#EAE7DE',
    accent: '#242825',
    onAccent: '#FAF8F3',
    accentSoft: '#EAE7DE',
    accentBorder: '#D5D0C3',
    accentText: '#1C1E1C',
    badgeBg: '#EAE7DE',
  },
  money: {
    background: '#F3F1EA',
    surface: '#FAF8F3',
    surfaceHigh: '#EAE7DE',
    accent: '#165E47',
    onAccent: '#FAF8F3',
    accentSoft: '#E4EFEA',
    accentBorder: '#B9D6C9',
    accentText: '#124D3A',
    badgeBg: '#E6F0EB',
  },
  items: {
    background: '#F3F1EA',
    surface: '#FAF8F3',
    surfaceHigh: '#EAE7DE',
    accent: '#24536E',
    onAccent: '#FAF8F3',
    accentSoft: '#E4ECF0',
    accentBorder: '#B9CDD9',
    accentText: '#1B4157',
    badgeBg: '#E6EEF2',
  },
  tracker: {
    background: '#F3F1EA',
    surface: '#FAF8F3',
    surfaceHigh: '#EAE7DE',
    accent: '#854F1A',
    onAccent: '#FAF8F3',
    accentSoft: '#F1EAE1',
    accentBorder: '#DECBB5',
    accentText: '#6E4012',
    badgeBg: '#F3ECE4',
  },
  reminders: {
    background: '#F3F1EA',
    surface: '#FAF8F3',
    surfaceHigh: '#EAE7DE',
    accent: '#9E4234',
    onAccent: '#FAF8F3',
    accentSoft: '#F4E8E5',
    accentBorder: '#E0C0B9',
    accentText: '#823428',
    badgeBg: '#F6EBE8',
  },
};

export const SECTION_COLORS_DARK: Record<SectionKey, SectionPalette> = {
  dashboard: {
    background: '#101211',
    surface: '#181B19',
    surfaceHigh: '#212523',
    accent: '#D9D5CA',
    onAccent: '#101211',
    accentSoft: 'rgba(217, 213, 202, 0.12)',
    accentBorder: '#2C312E',
    accentText: '#EFECE4',
    badgeBg: '#212523',
  },
  money: {
    background: '#101211',
    surface: '#181B19',
    surfaceHigh: '#212523',
    accent: '#63C29B',
    onAccent: '#0E1C16',
    accentSoft: 'rgba(99, 194, 155, 0.14)',
    accentBorder: '#2C312E',
    accentText: '#84D4B2',
    badgeBg: '#212523',
  },
  items: {
    background: '#101211',
    surface: '#181B19',
    surfaceHigh: '#212523',
    accent: '#74B0D1',
    onAccent: '#0F1A20',
    accentSoft: 'rgba(116, 176, 209, 0.14)',
    accentBorder: '#2C312E',
    accentText: '#96C5E0',
    badgeBg: '#212523',
  },
  tracker: {
    background: '#101211',
    surface: '#181B19',
    surfaceHigh: '#212523',
    accent: '#E0A967',
    onAccent: '#1D150B',
    accentSoft: 'rgba(224, 169, 103, 0.14)',
    accentBorder: '#2C312E',
    accentText: '#EBC08A',
    badgeBg: '#212523',
  },
  reminders: {
    background: '#101211',
    surface: '#181B19',
    surfaceHigh: '#212523',
    accent: '#E48978',
    onAccent: '#1F100E',
    accentSoft: 'rgba(228, 137, 120, 0.14)',
    accentBorder: '#2C312E',
    accentText: '#EEA99C',
    badgeBg: '#212523',
  },
};

export const COLORS = {
  light: {
    brand: '#24536E',
    textPrimary: '#1C1E1C',
    textSecondary: '#474B45',
    textMuted: '#666A63',
    card: '#FAF8F3',
    surfaceContainerHigh: '#EAE7DE',
    border: '#DED9CC',
    divider: '#E8E3D8',
    income: '#165E47',
    incomeBg: 'rgba(22, 94, 71, 0.11)',
    expense: '#A9322C',
    expenseBg: 'rgba(169, 50, 44, 0.11)',
    warning: '#854F1A',
    warningBg: 'rgba(133, 79, 26, 0.11)',
    info: '#24536E',
    infoBg: 'rgba(36, 83, 110, 0.11)',
    tabBar: '#FAF8F3',
    tabBarBorder: '#DED9CC',
    modalOverlay: 'rgba(20, 22, 20, 0.48)',
    inputBg: '#F0EDE4',
  },
  dark: {
    brand: '#74B0D1',
    textPrimary: '#EFECE4',
    textSecondary: '#BFC4BD',
    textMuted: '#8E948C',
    card: '#181B19',
    surfaceContainerHigh: '#212523',
    border: '#2C312E',
    divider: '#232725',
    income: '#63C29B',
    incomeBg: 'rgba(99, 194, 155, 0.14)',
    expense: '#E67A73',
    expenseBg: 'rgba(230, 122, 115, 0.14)',
    warning: '#E0A967',
    warningBg: 'rgba(224, 169, 103, 0.14)',
    info: '#74B0D1',
    infoBg: 'rgba(116, 176, 209, 0.14)',
    tabBar: '#181B19',
    tabBarBorder: '#2C312E',
    modalOverlay: 'rgba(0, 0, 0, 0.74)',
    inputBg: '#1D211F',
  },
};

export type ThemeColors = typeof COLORS.light;

export const CATEGORY_PALETTE_LIGHT = [
  '#24536E',
  '#165E47',
  '#9E4234',
  '#854F1A',
  '#47526B',
  '#1B6663',
  '#964522',
  '#6B425B',
  '#2C6447',
  '#89394B',
];

export const CATEGORY_PALETTE_DARK = [
  '#74B0D1',
  '#63C29B',
  '#E48978',
  '#E0A967',
  '#9CA9C7',
  '#67C4BD',
  '#E39567',
  '#CF96B4',
  '#79C99B',
  '#E28798',
];

export const CATEGORY_PALETTE = CATEGORY_PALETTE_LIGHT;

export function getCategoryPalette(isDark: boolean): string[] {
  return isDark ? CATEGORY_PALETTE_DARK : CATEGORY_PALETTE_LIGHT;
}

export function getSectionPalette(
  section: SectionKey,
  isDark: boolean
): SectionPalette {
  return isDark ? SECTION_COLORS_DARK[section] : SECTION_COLORS[section];
}

export function getThemeColors(isDark: boolean) {
  return isDark ? COLORS.dark : COLORS.light;
}
