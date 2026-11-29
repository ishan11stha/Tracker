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
} from 'lucide-react-native';
import { TransactionType } from '../../types';

interface CategoryIconBadgeProps {
  category: string;
  type: TransactionType;
  isDark: boolean;
  size?: 'sm' | 'md';
}

function resolveCategoryVisual(
  category: string,
  type: TransactionType,
  isDark: boolean
) {
  const key = (category || '').toLowerCase();

  if (key.includes('food') || key.includes('dining') || key.includes('coffee')) {
    return {
      Icon: Utensils,
      color: isDark ? '#FB923C' : '#EA580C',
      bg: isDark ? 'rgba(251, 146, 60, 0.18)' : '#FFF7ED',
    };
  }
  if (key.includes('grocer')) {
    return {
      Icon: ShoppingCart,
      color: isDark ? '#34D399' : '#059669',
      bg: isDark ? 'rgba(52, 211, 153, 0.18)' : '#ECFDF5',
    };
  }
  if (key.includes('transport') || key.includes('fuel') || key.includes('travel')) {
    return {
      Icon: Car,
      color: isDark ? '#60A5FA' : '#2563EB',
      bg: isDark ? 'rgba(96, 165, 250, 0.18)' : '#EFF6FF',
    };
  }
  if (key.includes('rent') || key.includes('utilit') || key.includes('rental')) {
    return {
      Icon: Home,
      color: isDark ? '#C084FC' : '#7C3AED',
      bg: isDark ? 'rgba(192, 132, 252, 0.18)' : '#F5F3FF',
    };
  }
  if (key.includes('shop')) {
    return {
      Icon: ShoppingBag,
      color: isDark ? '#F472B6' : '#DB2777',
      bg: isDark ? 'rgba(244, 114, 182, 0.18)' : '#FDF2F8',
    };
  }
  if (key.includes('health') || key.includes('medical')) {
    return {
      Icon: HeartPulse,
      color: isDark ? '#F87171' : '#DC2626',
      bg: isDark ? 'rgba(248, 113, 113, 0.18)' : '#FEF2F2',
    };
  }
  if (key.includes('edu')) {
    return {
      Icon: GraduationCap,
      color: isDark ? '#818CF8' : '#4F46E5',
      bg: isDark ? 'rgba(129, 140, 248, 0.18)' : '#EEF2FF',
    };
  }
  if (key.includes('entertain')) {
    return {
      Icon: Clapperboard,
      color: isDark ? '#FBBF24' : '#D97706',
      bg: isDark ? 'rgba(251, 191, 36, 0.18)' : '#FFFBEB',
    };
  }
  if (key.includes('family') || key.includes('bill')) {
    return {
      Icon: Users,
      color: isDark ? '#22D3EE' : '#0891B2',
      bg: isDark ? 'rgba(34, 211, 238, 0.18)' : '#ECFEFF',
    };
  }
  if (key.includes('salary')) {
    return {
      Icon: Wallet,
      color: isDark ? '#4ADE80' : '#15803D',
      bg: isDark ? 'rgba(74, 222, 128, 0.18)' : '#ECFDF5',
    };
  }
  if (key.includes('freelance')) {
    return {
      Icon: Laptop,
      color: isDark ? '#38BDF8' : '#0284C7',
      bg: isDark ? 'rgba(56, 189, 248, 0.18)' : '#F0F9FF',
    };
  }
  if (key.includes('business')) {
    return {
      Icon: Building2,
      color: isDark ? '#A78BFA' : '#6D28D9',
      bg: isDark ? 'rgba(167, 139, 250, 0.18)' : '#F5F3FF',
    };
  }
  if (key.includes('invest')) {
    return {
      Icon: TrendingUp,
      color: isDark ? '#34D399' : '#059669',
      bg: isDark ? 'rgba(52, 211, 153, 0.18)' : '#ECFDF5',
    };
  }
  if (key.includes('remit')) {
    return {
      Icon: Send,
      color: isDark ? '#60A5FA' : '#1D4ED8',
      bg: isDark ? 'rgba(96, 165, 250, 0.18)' : '#EFF6FF',
    };
  }
  if (key.includes('gift')) {
    return {
      Icon: Gift,
      color: isDark ? '#F472B6' : '#BE185D',
      bg: isDark ? 'rgba(244, 114, 182, 0.18)' : '#FDF2F8',
    };
  }
  if (key.includes('work')) {
    return {
      Icon: Briefcase,
      color: isDark ? '#818CF8' : '#4338CA',
      bg: isDark ? 'rgba(129, 140, 248, 0.18)' : '#EEF2FF',
    };
  }

  return type === 'income'
    ? {
        Icon: ArrowDownLeft,
        color: isDark ? '#4ADE80' : '#15803D',
        bg: isDark ? 'rgba(74, 222, 128, 0.18)' : 'rgba(21, 128, 61, 0.14)',
      }
    : {
        Icon: ArrowUpRight,
        color: isDark ? '#F87171' : '#DC2626',
        bg: isDark ? 'rgba(248, 113, 113, 0.18)' : 'rgba(220, 38, 38, 0.14)',
      };
}

export const CategoryIconBadge = React.memo(
  ({ category, type, isDark, size = 'md' }: CategoryIconBadgeProps) => {
    const { Icon, color, bg } = resolveCategoryVisual(category, type, isDark);
    const boxSize = size === 'sm' ? 36 : 38;
    const iconSize = size === 'sm' ? 16 : 18;
    const radius = size === 'sm' ? 11 : 12;

    return (
      <View
        style={[
          styles.badge,
          {
            width: boxSize,
            height: boxSize,
            borderRadius: radius,
            backgroundColor: bg,
          },
        ]}
      >
        <Icon size={iconSize} color={color} strokeWidth={2.2} />
      </View>
    );
  }
);
CategoryIconBadge.displayName = 'CategoryIconBadge';

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
