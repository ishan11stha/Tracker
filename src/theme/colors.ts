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
 * VAULT Design System Tokens & Section Identities.
 * Brand Blue: #0F3375 | Success: #059669 | Danger: #DC2626
 */
export const SECTION_COLORS: Record<SectionKey, SectionPalette> = {
  dashboard: {
    background: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceHigh: '#F1F5F9',
    accent: '#0F172A',
    onAccent: '#FFFFFF',
    accentSoft: '#EEF2F6',
    accentBorder: '#CBD5E1',
    accentText: '#0F172A',
    badgeBg: '#F1F5F9',
  },
  money: {
    background: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceHigh: '#F1F5F9',
    accent: '#059669',
    onAccent: '#FFFFFF',
    accentSoft: '#ECFDF5',
    accentBorder: '#A7F3D0',
    accentText: '#065F46',
    badgeBg: '#ECFDF5',
  },
  items: {
    background: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceHigh: '#F1F5F9',
    accent: '#2563EB',
    onAccent: '#FFFFFF',
    accentSoft: '#EFF6FF',
    accentBorder: '#BFDBFE',
    accentText: '#1E40AF',
    badgeBg: '#EFF6FF',
  },
  tracker: {
    background: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceHigh: '#F1F5F9',
    accent: '#7C3AED',
    onAccent: '#FFFFFF',
    accentSoft: '#F5F3FF',
    accentBorder: '#DDD6FE',
    accentText: '#5B21B6',
    badgeBg: '#F5F3FF',
  },
  reminders: {
    background: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceHigh: '#F1F5F9',
    accent: '#EA580C',
    onAccent: '#FFFFFF',
    accentSoft: '#FFF7ED',
    accentBorder: '#FED7AA',
    accentText: '#9A3412',
    badgeBg: '#FFF7ED',
  },
};

export const SECTION_COLORS_DARK: Record<SectionKey, SectionPalette> = {
  dashboard: {
    background: '#0B0F19',
    surface: '#131A29',
    surfaceHigh: '#1E293B',
    accent: '#38BDF8',
    onAccent: '#0B0F19',
    accentSoft: 'rgba(56, 189, 248, 0.18)',
    accentBorder: '#1E293B',
    accentText: '#F8FAFC',
    badgeBg: '#1E293B',
  },
  money: {
    background: '#0B0F19',
    surface: '#131A29',
    surfaceHigh: '#1E293B',
    accent: '#34D399',
    onAccent: '#0B0F19',
    accentSoft: 'rgba(52, 211, 153, 0.18)',
    accentBorder: '#1E293B',
    accentText: '#ECFDF5',
    badgeBg: '#1E293B',
  },
  items: {
    background: '#0B0F19',
    surface: '#131A29',
    surfaceHigh: '#1E293B',
    accent: '#60A5FA',
    onAccent: '#0B0F19',
    accentSoft: 'rgba(96, 165, 250, 0.18)',
    accentBorder: '#1E293B',
    accentText: '#EFF6FF',
    badgeBg: '#1E293B',
  },
  tracker: {
    background: '#0B0F19',
    surface: '#131A29',
    surfaceHigh: '#1E293B',
    accent: '#A78BFA',
    onAccent: '#0B0F19',
    accentSoft: 'rgba(167, 139, 250, 0.18)',
    accentBorder: '#1E293B',
    accentText: '#F5F3FF',
    badgeBg: '#1E293B',
  },
  reminders: {
    background: '#0B0F19',
    surface: '#131A29',
    surfaceHigh: '#1E293B',
    accent: '#FB923C',
    onAccent: '#0B0F19',
    accentSoft: 'rgba(251, 146, 60, 0.18)',
    accentBorder: '#1E293B',
    accentText: '#FFF7ED',
    badgeBg: '#1E293B',
  },
};

export const COLORS = {
  light: {
    brand: '#1D4ED8',
    textPrimary: '#0F172A',
    textSecondary: '#334155',
    textMuted: '#64748B',
    card: '#FFFFFF',
    surfaceContainerHigh: '#EEF1F6',
    border: '#E2E8F0',
    divider: '#F1F5F9',
    income: '#15803D',
    incomeBg: 'rgba(21, 128, 61, 0.14)',
    expense: '#DC2626',
    expenseBg: 'rgba(220, 38, 38, 0.14)',
    warning: '#B45309',
    warningBg: 'rgba(180, 83, 9, 0.14)',
    info: '#1D4ED8',
    infoBg: 'rgba(29, 78, 216, 0.14)',
    tabBar: '#FFFFFF',
    tabBarBorder: '#E5E7EB',
    modalOverlay: 'rgba(15, 23, 42, 0.48)',
    inputBg: '#F8FAFC',
  },
  dark: {
    brand: '#93C5FD',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    card: '#161B22',
    surfaceContainerHigh: '#21262D',
    border: '#30363D',
    divider: '#21262D',
    income: '#4ADE80',
    incomeBg: 'rgba(74, 222, 128, 0.18)',
    expense: '#F87171',
    expenseBg: 'rgba(248, 113, 113, 0.18)',
    warning: '#FBBF24',
    warningBg: 'rgba(251, 191, 36, 0.2)',
    info: '#60A5FA',
    infoBg: 'rgba(96, 165, 250, 0.2)',
    tabBar: '#161B22',
    tabBarBorder: '#30363D',
    modalOverlay: 'rgba(0, 0, 0, 0.72)',
    inputBg: '#0D1117',
  },
};

export const CATEGORY_PALETTE_LIGHT = [
  '#1D4ED8',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#DC2626',
  '#0891B2',
  '#C2410C',
  '#4F46E5',
  '#0D9488',
  '#BE185D',
];

export const CATEGORY_PALETTE_DARK = [
  '#60A5FA',
  '#34D399',
  '#FBBF24',
  '#C084FC',
  '#F87171',
  '#22D3EE',
  '#FB923C',
  '#818CF8',
  '#2DD4BF',
  '#F472B6',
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
