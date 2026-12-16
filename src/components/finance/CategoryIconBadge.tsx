import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Briefcase,
  Building2,
  Car,
  Clapperboard,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  Send,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Users,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { TransactionType } from '../../types';

interface CategoryIconBadgeProps {
  category: string;
  type: TransactionType;
  isDark: boolean;
  size?: 'sm' | 'md';
}

/* One quiet mineral palette instead of a different neon hue per category. */
const GLYPH_LIGHT = ['#9E4234', '#165E47', '#24536E', '#854F1A', '#A9322C', '#3A726A'];
const GLYPH_DARK = ['#E48978', '#63C29B', '#74B0D1', '#E0A967', '#E67A73', '#B7DDD5'];

const RULES: { match: string[]; Icon: LucideIcon }[] = [
  { match: ['food', 'dining', 'coffee'], Icon: Utensils },
  { match: ['grocer'], Icon: ShoppingCart },
  { match: ['transport', 'fuel', 'travel'], Icon: Car },
  { match: ['rent', 'utilit', 'rental'], Icon: Home },
  { match: ['shop'], Icon: ShoppingBag },
  { match: ['health', 'medical'], Icon: HeartPulse },
  { match: ['edu'], Icon: GraduationCap },
  { match: ['entertain'], Icon: Clapperboard },
  { match: ['family', 'bill'], Icon: Users },
  { match: ['salary'], Icon: Wallet },
  { match: ['freelance'], Icon: Laptop },
  { match: ['business'], Icon: Building2 },
  { match: ['invest'], Icon: TrendingUp },
  { match: ['remit'], Icon: Send },
  { match: ['gift'], Icon: Gift },
  { match: ['work'], Icon: Briefcase },
];

function resolveCategoryVisual(category: string, type: TransactionType) {
  const key = (category || '').toLowerCase();
  const rule = RULES.find((entry) => entry.match.some((token) => key.includes(token)));
  if (rule) {
    return { Icon: rule.Icon, colorIndex: rule.match.join('').length % 6 };
  }
  return type === 'income'
    ? { Icon: ArrowDownLeft, colorIndex: 1 }
    : { Icon: ArrowUpRight, colorIndex: 4 };
}

export const CategoryIconBadge = React.memo(
  ({ category, type, isDark, size = 'md' }: CategoryIconBadgeProps) => {
    const { Icon, colorIndex } = resolveCategoryVisual(category, type);
    const boxSize = size === 'sm' ? 36 : 38;
    const iconSize = size === 'sm' ? 16 : 17;
    const radius = size === 'sm' ? 10 : 11;
    const glyphPalette = isDark ? GLYPH_DARK : GLYPH_LIGHT;

    return (
      <View
        style={[
          styles.badge,
          {
            width: boxSize,
            height: boxSize,
            borderRadius: radius,
            backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F1EEE6',
            borderColor: isDark ? '#2A2E37' : '#E4E0D5',
          },
        ]}
      >
        <Icon
          size={iconSize}
          color={glyphPalette[colorIndex]}
          strokeWidth={1.7}
        />
      </View>
    );
  }
);
CategoryIconBadge.displayName = 'CategoryIconBadge';

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
