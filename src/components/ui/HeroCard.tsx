import { ReactNode } from 'react';
import {
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LAYOUT } from '../../theme/layout';
import { getThemeColors } from '../../theme/colors';

interface ScreenShellProps {
  backgroundColor: string;
  children: ReactNode;
  modals?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * Shared safe-area + compact scrollable screen wrapper used across VAULT tabs.
 */
export function ScreenShell({
  backgroundColor,
  children,
  modals,
  contentStyle,
}: ScreenShellProps) {
  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor }]} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scrollContent, contentStyle]}
      >
        {children}
      </ScrollView>
      {modals}
    </SafeAreaView>
  );
}

interface HeroCardProps {
  isDark: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Unified flat Hero Card shared across all 5 VAULT main tabs: a hairline
 * border on warm paper, no gradient sheen and no neon glow.
 */
export function HeroCard({
  isDark,
  children,
  style,
}: HeroCardProps) {
  const theme = getThemeColors(isDark);
  return (
    <View
      style={[
        styles.heroCard,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
          ...(isDark
            ? {}
            : {
                shadowColor: '#1F1B16',
                shadowOpacity: 0.04,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 2 },
                elevation: 1,
              }),
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

interface HeroPillOption<T extends string> {
  key: T;
  label: string;
}

interface HeroPillTabsProps<T extends string> {
  options: readonly HeroPillOption<T>[];
  value: T;
  onChange: (value: T) => void;
  isDark?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Segmented pill switcher inside a HeroCard with crisp light/dark contrast.
 */
export function HeroPillTabs<T extends string>({
  options,
  value,
  onChange,
  isDark = false,
  style,
}: HeroPillTabsProps<T>) {
  const theme = getThemeColors(isDark);
  return (
    <View
      style={[
        styles.pillBar,
        {
          backgroundColor: theme.surfaceContainerHigh,
          borderWidth: 1,
          borderColor: theme.border,
        },
        style,
      ]}
    >
      {options.map((opt) => {
        const active = value === opt.key;
        return (
          <TouchableOpacity
            key={opt.key}
            activeOpacity={0.75}
            onPress={() => onChange(opt.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[
              styles.pillBtn,
              active && {
                backgroundColor: isDark ? '#F3F1EC' : '#1F1B16',
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.pillText,
                {
                  fontWeight: active ? '700' : '600',
                  color: active
                    ? isDark
                      ? '#0E0F12'
                      : '#FFFDF9'
                    : theme.textSecondary,
                },
              ]}
            >
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    maxWidth: LAYOUT.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: LAYOUT.horizontalPadding,
    paddingTop: LAYOUT.topPadding,
    paddingBottom: LAYOUT.bottomPadding,
  },
  heroCard: {
    borderRadius: LAYOUT.heroRadius,
    borderWidth: 1,
    padding: 16,
    marginBottom: LAYOUT.cardGap,
    overflow: 'hidden',
  },
  pillBar: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 12,
    gap: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  pillBtn: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  pillText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
