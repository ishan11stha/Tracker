import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { getCategoryPalette, getThemeColors } from '../../theme/colors';
import {
  formatCurrency,
  getFinanceHealthMeta,
} from '../../utils/currency';
import type { SupportedCurrency } from '../../types';

export { getFinanceHealthMeta };

export interface CategoryDistributionItem {
  category: string;
  amount: number;
}

interface CategoryDonutChartProps {
  items: CategoryDistributionItem[];
  currency: SupportedCurrency;
  isDark: boolean;
  privateMode?: boolean;
  emptyText?: string;
  selectedCategory?: string;
  onSelectCategory?: (category: string) => void;
}

export const CategoryDonutChart: React.FC<CategoryDonutChartProps> = ({
  items,
  currency,
  isDark,
  privateMode = false,
  emptyText = 'No category movements in this period.',
  selectedCategory,
  onSelectCategory,
}) => {
  const theme = getThemeColors(isDark);
  const categoryPalette = getCategoryPalette(isDark);
  const total = useMemo(
    () => items.reduce((acc, i) => acc + i.amount, 0),
    [items]
  );

  if (items.length === 0 || total <= 0) {
    return (
      <Text style={[styles.emptyChartText, { color: theme.textMuted }]}>
        {emptyText}
      </Text>
    );
  }

  const topItems = items.slice(0, 5);
  const size = 116;
  const strokeWidth = 16;
  const cx = size / 2;
  const cy = size / 2;
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;

  let accumulatedAngle = -90;

  return (
    <View style={styles.donutContainer}>
      <View style={styles.donutSvgWrap}>
        <Svg width={size} height={size}>
          <Circle
            cx={cx}
            cy={cy}
            r={r}
            stroke={isDark ? '#252A25' : '#ECE8DE'}
            strokeWidth={strokeWidth}
            fill="none"
          />
          {topItems.map((item, idx) => {
            const pct = item.amount / total;
            const dash = Math.max(pct * circumference - 3, 2);
            const rotation = accumulatedAngle;
            accumulatedAngle += pct * 360;
            const color = categoryPalette[idx % categoryPalette.length];

            return (
              <Circle
                key={item.category}
                cx={cx}
                cy={cy}
                r={r}
                stroke={color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${dash} ${circumference}`}
                strokeLinecap="round"
                fill="none"
                origin={`${cx}, ${cy}`}
                rotation={rotation}
              />
            );
          })}
        </Svg>
        <View style={styles.donutCenterLabel}>
          <Text style={[styles.donutCount, { color: theme.textPrimary }]}>
            {items.length}
          </Text>
          <Text style={[styles.donutSub, { color: theme.textMuted }]}>
            Cats
          </Text>
        </View>
      </View>

      <View style={styles.legendList}>
        {topItems.map((item, idx) => {
          const pct = Math.round((item.amount / total) * 100);
          const color = categoryPalette[idx % categoryPalette.length];
          const isSelected = selectedCategory === item.category;
          const RowWrapper = onSelectCategory ? TouchableOpacity : View;
          return (
            <RowWrapper
              key={item.category}
              activeOpacity={0.72}
              onPress={
                onSelectCategory
                  ? () => onSelectCategory(item.category)
                  : undefined
              }
              style={[
                styles.legendRow,
                isSelected && {
                  backgroundColor: `${color}${isDark ? '24' : '16'}`,
                  borderRadius: 8,
                  paddingHorizontal: 6,
                  paddingVertical: 3,
                  marginHorizontal: -6,
                },
              ]}
            >
              <View style={[styles.legendDot, { backgroundColor: color }]} />
              <Text
                style={[styles.legendName, { color: theme.textPrimary }]}
                numberOfLines={1}
              >
                {item.category}
              </Text>
              <View
                style={[
                  styles.pctPill,
                  { backgroundColor: `${color}${isDark ? '2E' : '1A'}` },
                ]}
              >
                <Text style={[styles.pctPillText, { color }]}>{pct}%</Text>
              </View>
              <Text
                style={[styles.legendAmount, { color: theme.textSecondary }]}
              >
                {formatCurrency(item.amount, currency, true, privateMode)}
              </Text>
            </RowWrapper>
          );
        })}
      </View>
    </View>
  );
};

export interface ScopeDistributionChartProps {
  personalAmount: number;
  familyAmount: number;
  currency: SupportedCurrency;
  isDark: boolean;
  privateMode?: boolean;
}

export const ScopeDistributionChart: React.FC<ScopeDistributionChartProps> = ({
  personalAmount,
  familyAmount,
  currency,
  isDark,
  privateMode = false,
}) => {
  const theme = getThemeColors(isDark);
  const pSafe = Math.max(0, personalAmount);
  const fSafe = Math.max(0, familyAmount);
  const total = pSafe + fSafe;
  const personalPct = total > 0 ? Math.round((pSafe / total) * 100) : 50;
  const familyPct = total > 0 ? 100 - personalPct : 50;

  return (
    <View style={styles.scopeDistContainer}>
      <View
        style={[
          styles.scopeBarWrapper,
          { backgroundColor: isDark ? '#252A25' : '#ECE8DE' },
        ]}
      >
        <View
          style={[
            styles.scopeBarSegment,
            {
              flex: Math.max(personalPct, 5),
              backgroundColor: isDark ? '#5EA8D6' : '#1C5D7A',
              borderTopLeftRadius: 10,
              borderBottomLeftRadius: 10,
              borderTopRightRadius: familyPct === 0 ? 10 : 2,
              borderBottomRightRadius: familyPct === 0 ? 10 : 2,
            },
          ]}
        />
        <View style={{ width: 4 }} />
        <View
          style={[
            styles.scopeBarSegment,
            {
              flex: Math.max(familyPct, 5),
              backgroundColor: isDark ? '#E5A94E' : '#8E520E',
              borderTopRightRadius: 10,
              borderBottomRightRadius: 10,
              borderTopLeftRadius: personalPct === 0 ? 10 : 2,
              borderBottomLeftRadius: personalPct === 0 ? 10 : 2,
            },
          ]}
        />
      </View>

      <View style={styles.scopeDistLegend}>
        <View style={styles.scopeLegendItem}>
          <View
            style={[
              styles.scopeColorDot,
              { backgroundColor: isDark ? '#5EA8D6' : '#1C5D7A' },
            ]}
          />
          <Text style={[styles.scopeLegendTitle, { color: theme.textPrimary }]}>
            Personal:{' '}
            <Text style={{ color: isDark ? '#C3D2DF' : '#40597A' }}>
              {formatCurrency(personalAmount, currency, true, privateMode)}
            </Text>
          </Text>
          <View
            style={[
              styles.pctPill,
              {
                backgroundColor: isDark
                  ? 'rgba(195, 216, 233, 0.22)'
                  : '#D3DEE9',
              },
            ]}
          >
            <Text
              style={[
                styles.pctPillText,
                { color: isDark ? '#C3D2DF' : '#40597A' },
              ]}
            >
              {personalPct}%
            </Text>
          </View>
        </View>

        <View style={styles.scopeLegendItem}>
          <View
            style={[
              styles.scopeColorDot,
              { backgroundColor: isDark ? '#E5A94E' : '#8E520E' },
            ]}
          />
          <Text style={[styles.scopeLegendTitle, { color: theme.textPrimary }]}>
            Family:{' '}
            <Text style={{ color: isDark ? '#E5A94E' : '#8E520E' }}>
              {formatCurrency(familyAmount, currency, true, privateMode)}
            </Text>
          </Text>
          <View
            style={[
              styles.pctPill,
              {
                backgroundColor: isDark
                  ? 'rgba(216, 196, 221, 0.22)'
                  : '#EFEAF0',
              },
            ]}
          >
            <Text
              style={[
                styles.pctPillText,
                { color: isDark ? '#E5A94E' : '#8E520E' },
              ]}
            >
              {familyPct}%
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};

export interface MonthlyTrendPoint {
  label: string;
  income: number;
  expense: number;
}

export const MonthlyTrendBarChart: React.FC<{
  data: MonthlyTrendPoint[];
  isDark: boolean;
}> = ({ data, isDark }) => {
  const theme = getThemeColors(isDark);
  const maxVal = useMemo(() => {
    let m = 0;
    for (const d of data) {
      if (d.income > m) m = d.income;
      if (d.expense > m) m = d.expense;
    }
    return m || 1;
  }, [data]);

  const incomeColor = isDark ? '#4CC38A' : '#1B6B4A';
  const expenseColor = isDark ? '#EB6F6A' : '#BD342D';
  const trackBg = isDark ? '#252A25' : '#ECE8DE';

  return (
    <View>
      <View style={styles.trendBarsRow}>
        {data.map((pt) => {
          const incPct = Math.max(pt.income > 0 ? 8 : 0, Math.round((pt.income / maxVal) * 100));
          const expPct = Math.max(pt.expense > 0 ? 8 : 0, Math.round((pt.expense / maxVal) * 100));
          return (
            <View key={pt.label} style={styles.trendCol}>
              <View style={styles.trendPairWrap}>
                <View style={[styles.trendTrack, { backgroundColor: trackBg }]}>
                  <View
                    style={[
                      styles.trendFill,
                      { height: `${incPct}%`, backgroundColor: incomeColor },
                    ]}
                  />
                </View>
                <View style={[styles.trendTrack, { backgroundColor: trackBg }]}>
                  <View
                    style={[
                      styles.trendFill,
                      { height: `${expPct}%`, backgroundColor: expenseColor },
                    ]}
                  />
                </View>
              </View>
              <Text style={[styles.trendLabel, { color: theme.textMuted }]}>
                {pt.label}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={styles.trendLegendRow}>
        <View style={styles.trendLegendItem}>
          <View style={[styles.scopeColorDot, { backgroundColor: incomeColor }]} />
          <Text style={[styles.trendLegendText, { color: theme.textSecondary }]}>
            Income
          </Text>
        </View>
        <View style={styles.trendLegendItem}>
          <View style={[styles.scopeColorDot, { backgroundColor: expenseColor }]} />
          <Text style={[styles.trendLegendText, { color: theme.textSecondary }]}>
            Expense
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  trendBarsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 92,
    gap: 8,
    paddingTop: 6,
  },
  trendCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  trendPairWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    height: 70,
  },
  trendTrack: {
    width: 10,
    height: '100%',
    borderRadius: 5,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  trendFill: {
    width: '100%',
    borderRadius: 5,
  },
  trendLabel: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  trendLegendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 10,
  },
  trendLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  trendLegendText: {
    fontSize: 11,
    fontWeight: '700',
  },
  scopeDistContainer: {
    paddingVertical: 4,
  },
  scopeBarWrapper: {
    flexDirection: 'row',
    height: 12,
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 12,
  },
  scopeBarSegment: {
    height: '100%',
  },
  scopeDistLegend: {
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  scopeLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scopeColorDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  scopeLegendTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyChartText: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 14,
  },
  donutContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingTop: 4,
  },
  donutSvgWrap: {
    width: 116,
    height: 116,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCenterLabel: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutCount: {
    fontSize: 18,
    fontWeight: '700',
  },
  donutSub: {
    fontSize: 10,
    fontWeight: '700',
  },
  legendList: {
    flex: 1,
    gap: 7,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendName: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  pctPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  pctPillText: {
    fontSize: 10,
    fontWeight: '600',
  },
  legendAmount: {
    fontSize: 12,
    fontWeight: '700',
    minWidth: 58,
    textAlign: 'right',
  },
});
