import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronRight, Target } from 'lucide-react-native';
import { getThemeColors } from '../../theme/colors';
import { formatCurrency } from '../../utils/currency';
import type { SupportedCurrency, TransactionType } from '../../types';
import type { AccountSummaryGrouping } from '../../utils/accountBalances';
import { CardWithHeader } from './FinanceDisplay';
import {
  CategoryDistributionItem,
  CategoryDonutChart,
  MonthlyTrendBarChart,
  MonthlyTrendPoint,
  ScopeDistributionChart,
} from './FinanceCharts';

export interface BudgetProgressRow {
  category: string;
  limit: number;
  spent: number;
  pct: number;
}

interface MoneyInsightsSectionProps {
  isDark: boolean;
  accentColor: string;
  currency: SupportedCurrency;
  privateMode: boolean;
  timeRange: string;
  typeFilter: 'all' | TransactionType;
  selectedCategory: string;
  hasTransactions: boolean;
  savingsGoalsSummary: {
    count: number;
    saved: number;
    target: number;
    pct: number;
  };
  accountSummary: AccountSummaryGrouping;
  categoryChartItems: CategoryDistributionItem[];
  monthlyTrendData: MonthlyTrendPoint[];
  budgetRows: BudgetProgressRow[];
  onPressGoals: () => void;
  onPressManageWallets: () => void;
  onSelectCategory: (category: string) => void;
  onPressSetBudget: (category?: string) => void;
}

export const MoneyInsightsSection = React.memo(
  ({
    isDark,
    accentColor,
    currency,
    privateMode,
    timeRange,
    typeFilter,
    selectedCategory,
    hasTransactions,
    savingsGoalsSummary,
    accountSummary,
    categoryChartItems,
    monthlyTrendData,
    budgetRows,
    onPressGoals,
    onPressManageWallets,
    onSelectCategory,
    onPressSetBudget,
  }: MoneyInsightsSectionProps) => {
    const theme = getThemeColors(isDark);

    return (
      <>
        {/* Savings Goals Quick Access Card */}
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={onPressGoals}
          style={[
            styles.goalsBannerCard,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View
            style={[
              styles.goalsIconWrap,
              {
                backgroundColor: isDark
                  ? 'rgba(201, 227, 210, 0.16)'
                  : '#EDF2EE',
              },
            ]}
          >
            <Target size={19} color={theme.income} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.goalsBannerTitle, { color: theme.textPrimary }]}>
              Savings Goals
            </Text>
            <Text style={[styles.goalsBannerSub, { color: theme.textMuted }]}>
              {savingsGoalsSummary.count === 0
                ? 'Set targets for trips, emergency fund & more'
                : `${savingsGoalsSummary.count} goals • ${formatCurrency(
                    savingsGoalsSummary.saved,
                    currency,
                    true,
                    privateMode
                  )} / ${formatCurrency(
                    savingsGoalsSummary.target,
                    currency,
                    true,
                    privateMode
                  )} (${savingsGoalsSummary.pct}%)`}
            </Text>
          </View>
          <ChevronRight size={18} color={theme.textMuted} />
        </TouchableOpacity>

        {/* Personal vs Family Portfolio & Wallets Card */}
        <CardWithHeader
          title="Personal vs Family Wallets"
          subtitle="Ownership split & individual account balances"
          isDark={isDark}
          accentColor={isDark ? '#74B0D1' : '#24536E'}
          headerActionText="Manage"
          onHeaderActionPress={onPressManageWallets}
        >
          <ScopeDistributionChart
            personalAmount={accountSummary.personalTotal}
            familyAmount={accountSummary.familyTotal}
            currency={currency}
            isDark={isDark}
            privateMode={privateMode}
          />

          <View style={styles.scopeDetailsGrid}>
            <View
              style={[
                styles.scopeDetailCard,
                {
                  backgroundColor: isDark ? '#2B2F2C' : '#F3F1EA',
                  borderColor: theme.border,
                },
              ]}
            >
              {accountSummary.personalAccounts.map((a) => (
                <View key={a.id} style={styles.scopeSubRow}>
                  <Text
                    style={[styles.scopeSubLabel, { color: theme.textMuted }]}
                    numberOfLines={1}
                  >
                    {a.name}
                  </Text>
                  <Text style={[styles.scopeSubVal, { color: theme.textPrimary }]}>
                    {formatCurrency(
                      a.currentBalance,
                      currency,
                      true,
                      privateMode
                    )}
                  </Text>
                </View>
              ))}
            </View>

            <View
              style={[
                styles.scopeDetailCard,
                {
                  backgroundColor: isDark ? '#2B2F2C' : '#F3F1EA',
                  borderColor: theme.border,
                },
              ]}
            >
              {accountSummary.familyAccounts.map((a) => (
                <View key={a.id} style={styles.scopeSubRow}>
                  <Text
                    style={[styles.scopeSubLabel, { color: theme.textMuted }]}
                    numberOfLines={1}
                  >
                    {a.name}
                  </Text>
                  <Text style={[styles.scopeSubVal, { color: theme.textPrimary }]}>
                    {formatCurrency(
                      a.currentBalance,
                      currency,
                      true,
                      privateMode
                    )}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </CardWithHeader>

        {/* Category Distribution Donut */}
        {categoryChartItems.length > 0 && (
          <CardWithHeader
            title="Movements by Category"
            subtitle={`${
              typeFilter === 'income' ? 'Income' : 'Expense'
            } breakdown (${timeRange}) • Tap to filter`}
            isDark={isDark}
            accentColor={accentColor}
          >
            <CategoryDonutChart
              items={categoryChartItems}
              currency={currency}
              isDark={isDark}
              privateMode={privateMode}
              selectedCategory={selectedCategory}
              onSelectCategory={onSelectCategory}
              emptyText="No category movements for this filter."
            />
          </CardWithHeader>
        )}

        {/* 6-Month Cash Flow Trend */}
        {hasTransactions && (
          <CardWithHeader
            title="6-Month Cash Flow"
            subtitle="Monthly income vs. expense momentum"
            isDark={isDark}
            accentColor={accentColor}
          >
            <MonthlyTrendBarChart data={monthlyTrendData} isDark={isDark} />
          </CardWithHeader>
        )}

        {/* Monthly Category Budgets */}
        <CardWithHeader
          title="Monthly Budgets"
          subtitle="Spending limits for this month"
          isDark={isDark}
          accentColor={accentColor}
          headerActionText="Set Budget"
          onHeaderActionPress={() => onPressSetBudget(undefined)}
        >
          {budgetRows.length === 0 ? (
            <Text style={[styles.emptyBudgetText, { color: theme.textMuted }]}>
              No monthly limits set yet. Tap "Set Budget" to track spending caps.
            </Text>
          ) : (
            <View style={styles.budgetList}>
              {(() => {
                const totalLimit = budgetRows.reduce((s, r) => s + r.limit, 0);
                const totalSpent = budgetRows.reduce((s, r) => s + r.spent, 0);
                const remaining = Math.max(0, totalLimit - totalSpent);
                const now = new Date();
                const daysInMonth = new Date(
                  now.getFullYear(),
                  now.getMonth() + 1,
                  0
                ).getDate();
                const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
                const dailySafe = remaining / daysLeft;
                return (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 11,
                      paddingVertical: 8,
                      marginBottom: 8,
                      borderRadius: 11,
                      borderWidth: 1,
                      backgroundColor: isDark ? '#212523' : '#F3F1EA',
                      borderColor: theme.border,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '700',
                        color: theme.textSecondary,
                      }}
                    >
                      Daily safe-to-spend ({daysLeft}d left)
                    </Text>
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '800',
                        fontVariant: ['tabular-nums'],
                        color: remaining > 0 ? theme.income : theme.expense,
                      }}
                    >
                      {formatCurrency(dailySafe, currency, false, privateMode)}/day
                    </Text>
                  </View>
                );
              })()}
              {budgetRows.map((b) => {
                const barColor =
                  b.pct >= 100
                    ? theme.expense
                    : b.pct >= 80
                      ? theme.warning
                      : theme.income;
                return (
                  <TouchableOpacity
                    key={b.category}
                    activeOpacity={0.76}
                    onPress={() => onPressSetBudget(b.category)}
                    style={styles.budgetItem}
                  >
                    <View style={styles.budgetRowHeader}>
                      <Text
                        style={[styles.budgetCat, { color: theme.textPrimary }]}
                      >
                        {b.category}
                      </Text>
                      <Text style={[styles.budgetVal, { color: barColor }]}>
                        {formatCurrency(b.spent, currency, true, privateMode)} /{' '}
                        {formatCurrency(b.limit, currency, true, privateMode)} (
                        {b.pct}%)
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.budgetTrack,
                        { backgroundColor: theme.surfaceContainerHigh },
                      ]}
                    >
                      <View
                        style={[
                          styles.budgetFill,
                          {
                            width: `${Math.min(100, b.pct)}%`,
                            backgroundColor: barColor,
                          },
                        ]}
                      />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </CardWithHeader>
      </>
    );
  }
);
MoneyInsightsSection.displayName = 'MoneyInsightsSection';

const styles = StyleSheet.create({
  goalsBannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    marginBottom: 12,
  },
  goalsIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalsBannerTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  goalsBannerSub: {
    fontSize: 12,
    marginTop: 2,
  },
  scopeDetailsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  scopeDetailCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 6,
  },
  scopeSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  scopeSubLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  scopeSubVal: {
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  emptyBudgetText: {
    fontSize: 12.5,
    textAlign: 'center',
    paddingVertical: 8,
  },
  budgetList: { gap: 10 },
  budgetItem: { gap: 5 },
  budgetRowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  budgetCat: { fontSize: 13, fontWeight: '700' },
  budgetVal: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  budgetTrack: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  budgetFill: {
    height: '100%',
    borderRadius: 4,
  },
});
