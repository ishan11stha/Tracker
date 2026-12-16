import { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useShallow } from 'zustand/react/shallow';
import {
  ArrowLeftRight,
  ArrowUpDown,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Plus,
  Search,
  Lightbulb,
  Trash2,
  X,
} from 'lucide-react-native';
import {
  calculateAccountBalances,
  calculateFinancialSummary,
  useVaultStore,
} from '../../store/useVaultStore';
import { getSectionPalette, getThemeColors } from '../../theme/colors';
import { LAYOUT } from '../../theme/layout';
import { formatCurrency } from '../../utils/currency';
import {
  AD_MONTHS_EN,
  BS_MONTHS_EN,
  BS_MONTHS_NE,
  adToBs,
  formatADDateFull,
  formatBSDateNepali,
  toNepaliDigits,
} from '../../utils/nepaliDate';
import { useCurrentNPT } from '../../hooks/useCurrentNPT';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import {
  AccountScope,
  Transaction,
  TransactionType,
  isTransferTransaction,
} from '../../types';
import { TransactionFormModal } from '../../components/modals/TransactionFormModal';
import { BudgetEditorModal } from '../../components/modals/BudgetEditorModal';
import { AccountManagerModal } from '../../components/modals/AccountManagerModal';
import { PhotoPreviewModal } from '../../components/modals/PhotoPreviewModal';
import { CategoryIconBadge } from '../../components/finance/CategoryIconBadge';
import { UndoSnackbar } from '../../components/ui/UndoSnackbar';
import {
  CurrencyDisplayer,
  TrendingValueChip,
} from '../../components/finance/FinanceDisplay';
import { MoneyInsightsSection } from '../../components/finance/MoneyInsightsSection';
import { HeroCard, HeroPillTabs } from '../../components/ui/HeroCard';
import { EmptyState } from '../../components/ui/EmptyState';

const MONEY_PERIOD_TABS: readonly { key: TimeRangeKey; label: string }[] = [
  { key: 'daily', label: 'Day' },
  { key: 'weekly', label: 'Week' },
  { key: 'monthly', label: 'Month' },
  { key: 'yearly', label: 'Year' },
  { key: 'all', label: 'All' },
];

type TimeRangeKey = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'all';
type SortOption =
  | 'date_desc'
  | 'date_asc'
  | 'amount_desc'
  | 'amount_asc'
  | 'title_asc';

const SORT_OPTIONS: { key: SortOption; label: string }[] = [
  { key: 'date_desc', label: 'Newest ↓' },
  { key: 'amount_desc', label: 'Highest ↓' },
  { key: 'date_asc', label: 'Oldest ↑' },
  { key: 'amount_asc', label: 'Lowest ↑' },
  { key: 'title_asc', label: 'A–Z' },
];

export default function MoneyManagerScreen() {
  const router = useRouter();
  const {
    settings,
    updateSettings,
    accounts,
    transactions,
    savingsGoals,
    addTransaction,
    removeTransaction,
  } = useVaultStore(
    useShallow((s) => ({
      settings: s.settings,
      updateSettings: s.updateSettings,
      accounts: s.accounts,
      transactions: s.transactions,
      savingsGoals: s.savingsGoals,
      addTransaction: s.addTransaction,
      removeTransaction: s.removeTransaction,
    }))
  );
  const isDark = settings.theme === 'dark';
  const privateMode = Boolean(settings.privateMode);
  const theme = getThemeColors(isDark);
  const palette = getSectionPalette('money', isDark);

  const [moneyView, setMoneyView] = useState<'ledger' | 'insights'>('ledger');
  const [timeRange, setTimeRange] = useState<TimeRangeKey>('monthly');
  const [scopeFilter, setScopeFilter] = useState<'all' | AccountScope>('all');
  const [sortBy, setSortBy] = useState<SortOption>('date_desc');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType | 'transfer'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 120);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const [modalVisible, setModalVisible] = useState(false);
  const [modalInitialType, setModalInitialType] =
    useState<TransactionType>('expense');
  const [modalInitialTransfer, setModalInitialTransfer] = useState(false);
  const [editingTxn, setEditingTxn] = useState<Transaction | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{
    uri: string;
    title: string;
  } | null>(null);
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [editingBudgetCat, setEditingBudgetCat] = useState<string | undefined>(
    undefined
  );
  const [walletModalVisible, setWalletModalVisible] = useState(false);
  const [deletedTxnUndo, setDeletedTxnUndo] = useState<Transaction | null>(
    null
  );

  const nptToday = useCurrentNPT();
  const isBS = settings.preferredCalendar === 'BS';
  const todayBS = useMemo(() => adToBs(nptToday.isoDate), [nptToday.isoDate]);
  // Month offset relative to current month (0 = this month, -1 = last month, etc.)
  const [monthOffset, setMonthOffset] = useState(0);

  const selectedMonthMeta = useMemo(() => {
    if (isBS) {
      let y = todayBS.year;
      let m = todayBS.month + monthOffset;
      while (m <= 0) {
        m += 12;
        y -= 1;
      }
      while (m > 12) {
        m -= 12;
        y += 1;
      }
      return {
        year: y,
        month: m,
        label: `${BS_MONTHS_NE[m - 1]} ${toNepaliDigits(y)} (${BS_MONTHS_EN[m - 1]})`,
      };
    }
    const dt = new Date(Date.UTC(nptToday.year, nptToday.month - 1 + monthOffset, 1));
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth() + 1;
    return {
      year: y,
      month: m,
      label: `${AD_MONTHS_EN[m - 1]} ${y}`,
    };
  }, [isBS, todayBS.year, todayBS.month, nptToday.year, nptToday.month, monthOffset]);

  const accountById = useMemo(() => {
    const map = new Map<string, string>();
    for (const acc of accounts) {
      map.set(acc.id, acc.name);
    }
    return map;
  }, [accounts]);

  const accountSummary = useMemo(
    () => calculateAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  const allTimeSummary = useMemo(
    () => calculateFinancialSummary(transactions),
    [transactions]
  );

  const periodTransactions = useMemo(() => {
    const todayParts = nptToday.isoDate.split('-').map(Number);
    const todayUTC = Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2]);

    return transactions.filter((t) => {
      if (timeRange === 'all') return true;
      if (timeRange === 'daily') {
        return t.dateISO === nptToday.isoDate;
      }
      const parts = t.dateISO.split('-').map(Number);
      const tUTC = Date.UTC(parts[0], parts[1] - 1, parts[2]);
      const diffDays = Math.floor((todayUTC - tUTC) / 86400000);

      if (timeRange === 'weekly') {
        return diffDays >= 0 && diffDays <= 7;
      }
      if (timeRange === 'monthly') {
        if (isBS) {
          const bs = adToBs(t.dateISO);
          return (
            bs.year === selectedMonthMeta.year &&
            bs.month === selectedMonthMeta.month
          );
        }
        return (
          parts[0] === selectedMonthMeta.year &&
          parts[1] === selectedMonthMeta.month
        );
      }
      if (timeRange === 'yearly') {
        if (isBS) {
          const bs = adToBs(t.dateISO);
          return bs.year === todayBS.year;
        }
        return parts[0] === nptToday.year;
      }
      return true;
    });
  }, [
    transactions,
    timeRange,
    nptToday.isoDate,
    nptToday.year,
    todayBS,
    isBS,
    selectedMonthMeta.year,
    selectedMonthMeta.month,
  ]);

  const periodSummary = useMemo(
    () => calculateFinancialSummary(periodTransactions),
    [periodTransactions]
  );

  const categoryChartItems = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of periodTransactions) {
      if (isTransferTransaction(t)) continue;
      if (typeFilter === 'income' && t.type !== 'income') continue;
      if (typeFilter !== 'income' && t.type !== 'expense') continue;
      map[t.category] = (map[t.category] || 0) + t.amount;
    }
    return Object.entries(map)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [periodTransactions, typeFilter]);

  // Dynamic category list without a duplicate 'All' chip
  const dynamicCategories = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => {
      const isTransfer = isTransferTransaction(t);
      if (typeFilter === 'transfer' && !isTransfer) return;
      if (typeFilter === 'income' && (isTransfer || t.type !== 'income')) return;
      if (typeFilter === 'expense' && (isTransfer || t.type !== 'expense')) return;
      set.add(t.category);
    });
    return Array.from(set);
  }, [transactions, typeFilter]);

  const filteredTransactions = useMemo(() => {
    let list = periodTransactions.filter((t) => {
      const isTransfer = isTransferTransaction(t);
      if (
        scopeFilter !== 'all' &&
        (t.accountScope || 'Personal') !== scopeFilter
      ) {
        return false;
      }
      if (typeFilter === 'transfer' && !isTransfer) return false;
      if (typeFilter === 'income' && (isTransfer || t.type !== 'income'))
        return false;
      if (typeFilter === 'expense' && (isTransfer || t.type !== 'expense'))
        return false;
      if (selectedCategory !== 'All' && t.category !== selectedCategory)
        return false;
      if (debouncedSearch.trim()) {
        const q = debouncedSearch.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q) ||
          t.paymentMethod.toLowerCase().includes(q) ||
          (t.accountScope || 'Personal').toLowerCase().includes(q)
        );
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortBy === 'date_desc') return b.dateISO.localeCompare(a.dateISO);
      if (sortBy === 'date_asc') return a.dateISO.localeCompare(b.dateISO);
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      if (sortBy === 'amount_asc') return a.amount - b.amount;
      if (sortBy === 'title_asc') return a.title.localeCompare(b.title);
      return 0;
    });

    return list;
  }, [
    periodTransactions,
    scopeFilter,
    typeFilter,
    selectedCategory,
    debouncedSearch,
    sortBy,
  ]);

  const dateGroupedTransactions = useMemo(() => {
    const groups: {
      dateISO: string;
      bsFormatted: string;
      dailyNet: number;
      items: Transaction[];
    }[] = [];
    const map = new Map<string, (typeof groups)[0]>();

    for (const t of filteredTransactions) {
      let grp = map.get(t.dateISO);
      if (!grp) {
        const bs = adToBs(t.dateISO);
        grp = {
          dateISO: t.dateISO,
          bsFormatted: isBS
            ? formatBSDateNepali(bs, true)
            : formatADDateFull(t.dateISO),
          dailyNet: 0,
          items: [],
        };
        map.set(t.dateISO, grp);
        groups.push(grp);
      }
      grp.items.push(t);
      if (!isTransferTransaction(t)) {
        grp.dailyNet += t.type === 'income' ? t.amount : -t.amount;
      }
    }
    return groups;
  }, [filteredTransactions, isBS]);

  const handleOpenAdd = (type: TransactionType) => {
    setEditingTxn(null);
    setModalInitialType(type);
    setModalInitialTransfer(false);
    setModalVisible(true);
  };

  const handleOpenTransfer = () => {
    setEditingTxn(null);
    setModalInitialType('expense');
    setModalInitialTransfer(true);
    setModalVisible(true);
  };

  const handleOpenEdit = (txn: Transaction) => {
    setEditingTxn(txn);
    setModalInitialType(txn.type);
    setModalInitialTransfer(isTransferTransaction(txn));
    setModalVisible(true);
  };

  const handleDelete = (txn: Transaction) => {
    setDeletedTxnUndo(txn);
    void removeTransaction(txn.id);
  };

  const handleUndoDeleteTxn = async () => {
    const t = deletedTxnUndo;
    if (!t) return;
    setDeletedTxnUndo(null);
    await addTransaction({
      type: t.type,
      title: t.title,
      amount: t.amount,
      category: t.category,
      dateISO: t.dateISO,
      paymentMethod: t.paymentMethod,
      accountId: t.accountId,
      accountScope: t.accountScope,
      description: t.description,
    });
  };

  const cycleSort = () => {
    const idx = SORT_OPTIONS.findIndex((s) => s.key === sortBy);
    const next = SORT_OPTIONS[(idx + 1) % SORT_OPTIONS.length];
    setSortBy(next.key);
  };

  const currentSortLabel =
    SORT_OPTIONS.find((s) => s.key === sortBy)?.label || 'Newest ↓';

  const savingsPct =
    periodSummary.totalIncome > 0
      ? ((periodSummary.totalIncome - periodSummary.totalExpense) /
          periodSummary.totalIncome) *
        100
      : 0;

  const savingsGoalsSummary = useMemo(() => {
    const saved = savingsGoals.reduce((acc, g) => acc + g.savedAmount, 0);
    const target = savingsGoals.reduce((acc, g) => acc + g.targetAmount, 0);
    const pct =
      target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
    return { count: savingsGoals.length, saved, target, pct };
  }, [savingsGoals]);

  // 6-Month Income vs Expense Trend (last 6 calendar months)
  const monthlyTrendData = useMemo(() => {
    const SHORT_MONTHS = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    const buckets: { key: string; label: string; income: number; expense: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(Date.UTC(nptToday.year, nptToday.month - 1 - i, 1));
      const y = dt.getUTCFullYear();
      const m = dt.getUTCMonth() + 1;
      buckets.push({
        key: `${y}-${String(m).padStart(2, '0')}`,
        label: SHORT_MONTHS[m - 1],
        income: 0,
        expense: 0,
      });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    for (const t of transactions) {
      if (isTransferTransaction(t)) continue;
      const bucket = map.get(t.dateISO.slice(0, 7));
      if (!bucket) continue;
      if (t.type === 'income') bucket.income += t.amount;
      else bucket.expense += t.amount;
    }
    return buckets;
  }, [transactions, nptToday.year, nptToday.month]);

  // Monthly Category Budgets progress for the current month
  const categoryBudgets = settings.categoryBudgets || {};
  const budgetRows = useMemo(() => {
    const entries = Object.entries(categoryBudgets).filter(
      ([, limit]) => Number(limit) > 0
    );
    if (entries.length === 0) return [];
    const currentMonthPrefix = `${nptToday.year}-${String(nptToday.month).padStart(2, '0')}`;
    const spentByCat: Record<string, number> = {};
    for (const t of transactions) {
      if (
        !isTransferTransaction(t) &&
        t.type === 'expense' &&
        t.dateISO.startsWith(currentMonthPrefix)
      ) {
        spentByCat[t.category] = (spentByCat[t.category] || 0) + t.amount;
      }
    }
    return entries
      .map(([category, limit]) => {
        const spent = spentByCat[category] || 0;
        const pct = Math.round((spent / limit) * 100);
        return { category, limit, spent, pct };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [categoryBudgets, transactions, nptToday.year, nptToday.month]);

  // 1-line smart offline financial insight
  const smartInsight = useMemo(() => {
    const alertBudget = budgetRows.find((b) => b.pct >= 80);
    if (alertBudget) {
      return {
        tone: alertBudget.pct >= 100 ? ('danger' as const) : ('warn' as const),
        text:
          alertBudget.pct >= 100
            ? `${alertBudget.category} exceeded its monthly budget (${alertBudget.pct}%).`
            : `${alertBudget.category} is at ${alertBudget.pct}% of your monthly budget.`,
      };
    }
    const thisMonth = monthlyTrendData[monthlyTrendData.length - 1];
    const lastMonth = monthlyTrendData[monthlyTrendData.length - 2];
    if (thisMonth && lastMonth && lastMonth.expense > 0 && thisMonth.expense > 0) {
      const deltaPct = Math.round(
        ((thisMonth.expense - lastMonth.expense) / lastMonth.expense) * 100
      );
      if (Math.abs(deltaPct) >= 5) {
        return {
          tone: deltaPct < 0 ? ('good' as const) : ('info' as const),
          text:
            deltaPct < 0
              ? `Spending is down ${Math.abs(deltaPct)}% compared to last month.`
              : `Spending is up ${deltaPct}% compared to last month.`,
        };
      }
    }
    if (categoryChartItems.length > 0) {
      const top = categoryChartItems[0];
      const totalExp = categoryChartItems.reduce((a, b) => a + b.amount, 0);
      const pct = totalExp > 0 ? Math.round((top.amount / totalExp) * 100) : 0;
      return {
        tone: 'info' as const,
        text: `Top ${typeFilter === 'income' ? 'income' : 'expense'} category: ${top.category} (${pct}%).`,
      };
    }
    return null;
  }, [budgetRows, monthlyTrendData, categoryChartItems, typeFilter]);

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: palette.background }]}
      edges={['top']}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text
              style={[styles.screenTitle, { color: palette.accentText }]}
              numberOfLines={1}
            >
              Money
            </Text>
            <Text
              style={[styles.screenSubtitle, { color: theme.textSecondary }]}
              numberOfLines={1}
            >
              {isBS
                ? formatBSDateNepali(todayBS, false)
                : formatADDateFull(nptToday.isoDate)}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => handleOpenAdd('income')}
              style={[styles.addBtn, { backgroundColor: '#1B6B4A' }]}
            >
              <Plus size={14} color="#FFFFFF" strokeWidth={2} />
              <Text style={styles.addBtnText}>In</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleOpenAdd('expense')}
              style={[styles.addBtn, { backgroundColor: isDark ? '#8A4F48' : '#BD342D' }]}
            >
              <Plus size={14} color="#FFFFFF" strokeWidth={2} />
              <Text style={styles.addBtnText}>Out</Text>
            </TouchableOpacity>
            {accounts.length >= 2 ? (
              <TouchableOpacity
                onPress={handleOpenTransfer}
                accessibilityRole="button"
                accessibilityLabel="Transfer between wallets"
                style={[styles.addBtn, { backgroundColor: '#1C5D7A' }]}
              >
                <ArrowLeftRight size={14} color="#FFFFFF" strokeWidth={2} />
                <Text style={styles.addBtnText}>Transfer</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Balance + Period Summary Hero Card */}
        <HeroCard isDark={isDark}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroLabelRow}>
              <Text
                style={[
                  styles.heroLabel,
                  { color: theme.textMuted },
                ]}
              >
                NET AVAILABLE BALANCE
              </Text>
              <TouchableOpacity
                onPress={() => updateSettings({ privateMode: !privateMode })}
                activeOpacity={0.78}
                accessibilityRole="switch"
                accessibilityLabel="Hide balances in private mode"
                accessibilityState={{ checked: privateMode }}
                style={[
                  styles.heroEyeBtn,
                  !isDark && {
                    backgroundColor: theme.surfaceContainerHigh,
                    borderWidth: 1,
                    borderColor: theme.border,
                  },
                ]}
              >
                {privateMode ? (
                  <EyeOff size={15} color={theme.textPrimary} />
                ) : (
                  <Eye
                    size={15}
                    color={theme.textMuted}
                  />
                )}
              </TouchableOpacity>
            </View>
            <View style={styles.heroValueLine}>
              <CurrencyDisplayer
                amount={allTimeSummary.totalBalance}
                currency={settings.currency}
                isDark={isDark}
                privateMode={privateMode}
                size="xl"
                color={
                  allTimeSummary.totalBalance >= 0
                    ? theme.textPrimary
                    : theme.expense
                }
              />
              <TrendingValueChip
                percentage={savingsPct}
                afterText="saved"
                isDark={isDark}
              />
            </View>
          </View>

          <View style={styles.heroStatsRow}>
            <View
              style={[
                styles.heroStatGlass,
                !isDark && {
                  backgroundColor: theme.surfaceContainerHigh,
                  borderWidth: 1,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.heroStatTitle,
                  { color: theme.textMuted },
                ]}
              >
                INCOME ({timeRange.toUpperCase()})
              </Text>
              <CurrencyDisplayer
                amount={periodSummary.totalIncome}
                currency={settings.currency}
                isDark={isDark}
                privateMode={privateMode}
                size="md"
                color={theme.income}
              />
            </View>

            <View
              style={[
                styles.heroStatGlass,
                !isDark && {
                  backgroundColor: theme.surfaceContainerHigh,
                  borderWidth: 1,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.heroStatTitle,
                  { color: theme.textMuted },
                ]}
              >
                EXPENSES ({timeRange.toUpperCase()})
              </Text>
              <CurrencyDisplayer
                amount={periodSummary.totalExpense}
                currency={settings.currency}
                isDark={isDark}
                privateMode={privateMode}
                size="md"
                color={theme.expense}
              />
            </View>
          </View>

          <HeroPillTabs
            options={MONEY_PERIOD_TABS}
            value={timeRange}
            onChange={(next) => {
              setTimeRange(next);
              if (next !== 'monthly') setMonthOffset(0);
            }}
            isDark={isDark}
          />

          {timeRange === 'monthly' ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: 10,
                paddingHorizontal: 8,
                paddingVertical: 6,
                borderRadius: 10,
                backgroundColor: isDark
                  ? 'rgba(255,255,255,0.05)'
                  : theme.surfaceContainerHigh,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              <TouchableOpacity
                onPress={() => setMonthOffset((v) => v - 1)}
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                hitSlop={8}
                style={{ padding: 4 }}
              >
                <ChevronLeft size={16} color={theme.textPrimary} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setMonthOffset(0)}
                disabled={monthOffset === 0}
                accessibilityRole="button"
                accessibilityLabel="Jump to current month"
                style={{ alignItems: 'center' }}
              >
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: '700',
                    color: theme.textPrimary,
                  }}
                >
                  {selectedMonthMeta.label}
                </Text>
                {monthOffset !== 0 ? (
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: '600',
                      color: palette.accentText,
                    }}
                  >
                    Tap to return to current month
                  </Text>
                ) : null}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setMonthOffset((v) => Math.min(0, v + 1))}
                disabled={monthOffset >= 0}
                accessibilityRole="button"
                accessibilityLabel="Next month"
                hitSlop={8}
                style={{ padding: 4, opacity: monthOffset >= 0 ? 0.35 : 1 }}
              >
                <ChevronRight size={16} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>
          ) : null}
        </HeroCard>

        {/* Clean 2-View Switcher: Ledger (default, 0-scroll) | Insights (Wallets, Charts, Budgets) */}
        <View
          style={{
            flexDirection: 'row',
            padding: 4,
            borderRadius: 14,
            borderWidth: 1,
            backgroundColor: theme.card,
            borderColor: theme.border,
            marginBottom: LAYOUT.cardGap,
            gap: 4,
          }}
        >
          {(
            [
              { key: 'ledger', label: `Ledger (${filteredTransactions.length})` },
              { key: 'insights', label: 'Insights & Budgets' },
            ] as const
          ).map((tab) => {
            const active = moneyView === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                activeOpacity={0.78}
                onPress={() => setMoneyView(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={{
                  flex: 1,
                  paddingVertical: 9,
                  borderRadius: 10,
                  alignItems: 'center',
                  backgroundColor: active ? palette.accent : 'transparent',
                }}
              >
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: '600',
                    color: active ? palette.onAccent : theme.textSecondary,
                  }}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 1-Line Smart Financial Insight */}
        {smartInsight && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 13,
              paddingVertical: 10,
              borderRadius: 14,
              borderWidth: 1,
              marginBottom: LAYOUT.cardGap,
              backgroundColor:
                smartInsight.tone === 'danger'
                  ? isDark
                    ? 'rgba(224, 163, 154, 0.14)'
                    : '#F3E9E7'
                  : smartInsight.tone === 'warn'
                    ? isDark
                      ? 'rgba(216, 183, 126, 0.14)'
                      : '#F4F0E6'
                    : smartInsight.tone === 'good'
                      ? isDark
                        ? 'rgba(201, 227, 210, 0.14)'
                        : '#EDF2EE'
                      : theme.card,
              borderColor:
                smartInsight.tone === 'danger'
                  ? isDark
                    ? 'rgba(224, 163, 154, 0.35)'
                    : '#F3E9E7'
                  : smartInsight.tone === 'warn'
                    ? isDark
                      ? 'rgba(216, 183, 126, 0.35)'
                      : '#E6D6B0'
                    : smartInsight.tone === 'good'
                      ? isDark
                        ? 'rgba(201, 227, 210, 0.35)'
                        : '#CFE0D5'
                      : theme.border,
            }}
          >
            <Lightbulb
              size={15}
              color={
                smartInsight.tone === 'danger'
                  ? theme.expense
                  : smartInsight.tone === 'warn'
                    ? theme.warning
                    : smartInsight.tone === 'good'
                      ? theme.income
                      : palette.accent
              }
            />
            <Text
              style={{
                flex: 1,
                fontSize: 12.5,
                fontWeight: '700',
                color: theme.textPrimary,
              }}
              numberOfLines={2}
            >
              {smartInsight.text}
            </Text>
          </View>
        )}

        {moneyView === 'insights' ? (
          <MoneyInsightsSection
            isDark={isDark}
            accentColor={palette.accent}
            currency={settings.currency}
            privateMode={privateMode}
            timeRange={timeRange}
            typeFilter={typeFilter === 'transfer' ? 'all' : typeFilter}
            selectedCategory={selectedCategory}
            hasTransactions={transactions.length > 0}
            savingsGoalsSummary={savingsGoalsSummary}
            accountSummary={accountSummary}
            categoryChartItems={categoryChartItems}
            monthlyTrendData={monthlyTrendData}
            budgetRows={budgetRows}
            onPressGoals={() => router.push('/goals')}
            onPressManageWallets={() => setWalletModalVisible(true)}
            onSelectCategory={(cat) => {
              setSelectedCategory((prev) => (prev === cat ? 'All' : cat));
              setMoneyView('ledger');
            }}
            onPressSetBudget={(cat) => {
              setEditingBudgetCat(cat);
              setBudgetModalVisible(true);
            }}
          />
        ) : (
          <>
        {/* Consolidated Search + Sort Bar */}
        <View style={styles.searchSortRow}>
          <View
            style={[
              styles.searchBar,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <Search size={17} color={theme.textMuted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search title, category, payment method..."
              placeholderTextColor={theme.textMuted}
              style={[styles.searchInput, { color: theme.textPrimary }]}
              accessibilityLabel="Search transactions"
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                accessibilityRole="button"
                accessibilityLabel="Clear transaction search"
                hitSlop={8}
              >
                <X size={15} color={theme.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            onPress={cycleSort}
            activeOpacity={0.78}
            accessibilityRole="button"
            accessibilityLabel={`Sort transactions. Current sort: ${currentSortLabel}`}
            style={[
              styles.sortToggleBtn,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <ArrowUpDown size={14} color={palette.accent} />
            <Text style={[styles.sortToggleText, { color: theme.textPrimary }]}>
              {currentSortLabel}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Unified Scope + Type + Category Filter Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterChipsRow}
        >
          {(
            [
              { key: 'all', label: 'All Scopes' },
              { key: 'Personal', label: 'Personal' },
              { key: 'Family', label: 'Family' },
            ] as const
          ).map((sf) => {
            const active = scopeFilter === sf.key;
            const activeBg = palette.accent;
            return (
              <TouchableOpacity
                key={`scope_${sf.key}`}
                onPress={() => setScopeFilter(sf.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? activeBg : theme.card,
                    borderColor: active ? activeBg : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? palette.onAccent : theme.textPrimary },
                  ]}
                >
                  {sf.label}
                </Text>
              </TouchableOpacity>
            );
          })}

          {(
            [
              { key: 'all', label: 'All Types' },
              { key: 'income', label: 'Income' },
              { key: 'expense', label: 'Expenses' },
              { key: 'transfer', label: 'Transfers' },
            ] as const
          ).map((tf) => {
            const active = typeFilter === tf.key;
            const activeTypeBg = isDark ? '#D8D6CC' : '#2B2F2C';
            return (
              <TouchableOpacity
                key={`type_${tf.key}`}
                onPress={() => {
                  setTypeFilter(tf.key);
                  setSelectedCategory('All');
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? activeTypeBg : theme.card,
                    borderColor: active ? activeTypeBg : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? (isDark ? '#0E0F12' : '#FFFDF9') : theme.textSecondary },
                  ]}
                >
                  {tf.label}
                </Text>
              </TouchableOpacity>
            );
          })}

          {dynamicCategories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={`cat_${cat}`}
                onPress={() =>
                  setSelectedCategory(active ? 'All' : cat)
                }
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? palette.accent : theme.card,
                    borderColor: active ? palette.accent : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? (isDark ? '#0E0F12' : '#FFFDF9') : theme.textSecondary },
                  ]}
                >
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Date-Grouped Transaction Ledger */}
        {dateGroupedTransactions.length === 0 ? (
          (() => {
            const hasFilters =
              searchQuery.trim().length > 0 ||
              selectedCategory !== 'All' ||
              typeFilter !== 'all' ||
              scopeFilter !== 'all' ||
              timeRange !== 'all';
            return (
              <EmptyState
                isDark={isDark}
                icon={<ArrowUpRight size={22} color={palette.accent} />}
                accentColor={palette.accent}
                title={
                  hasFilters
                    ? 'No matching transactions'
                    : 'No transactions yet'
                }
                subtitle={
                  hasFilters
                    ? 'Try clearing your active search or period filters.'
                    : 'Record your first income or expense to start tracking.'
                }
                actionLabel={hasFilters ? 'Reset Filters' : undefined}
                onAction={
                  hasFilters
                    ? () => {
                        setSearchQuery('');
                        setSelectedCategory('All');
                        setTypeFilter('all');
                        setScopeFilter('all');
                        setTimeRange('all');
                      }
                    : undefined
                }
              />
            );
          })()
        ) : (
          dateGroupedTransactions.map((group) => (
            <View
              key={group.dateISO}
              style={[
                styles.dateGroupCard,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <View
                style={[
                  styles.dateGroupHeader,
                  { borderBottomColor: theme.divider },
                ]}
              >
                <View>
                  <Text
                    style={[
                      styles.dateGroupBS,
                      { color: theme.textPrimary },
                    ]}
                  >
                    {group.bsFormatted}
                  </Text>
                  <Text
                    style={[styles.dateGroupAD, { color: theme.textMuted }]}
                  >
                    {group.dateISO}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.dateGroupNet,
                    {
                      color:
                        group.dailyNet >= 0 ? theme.income : theme.expense,
                    },
                  ]}
                >
                  {group.dailyNet >= 0 ? '+' : '−'}
                  {formatCurrency(
                    Math.abs(group.dailyNet),
                    settings.currency,
                    false,
                    privateMode
                  )}
                </Text>
              </View>

              {group.items.map((t, idx) => {
                const isTransfer = isTransferTransaction(t);
                const isIncome = t.type === 'income' && !isTransfer;
                const fromWalletName = t.accountId
                  ? accountById.get(t.accountId) || 'Wallet'
                  : 'Wallet';
                const toWalletName = t.toAccountId
                  ? accountById.get(t.toAccountId) || 'Wallet'
                  : 'Wallet';
                return (
                  <View
                    key={t.id}
                    style={[
                      styles.txnRow,
                      idx < group.items.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: theme.divider,
                      },
                    ]}
                  >
                    {isTransfer ? (
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 12,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: isDark
                            ? 'rgba(94, 168, 214, 0.16)'
                            : 'rgba(28, 93, 122, 0.1)',
                        }}
                      >
                        <ArrowLeftRight
                          size={17}
                          color={theme.info}
                        />
                      </View>
                    ) : (
                      <CategoryIconBadge
                        category={t.category}
                        type={t.type}
                        isDark={isDark}
                        size="md"
                      />
                    )}

                    <TouchableOpacity
                      activeOpacity={0.76}
                      onPress={() => handleOpenEdit(t)}
                      style={{ flex: 1 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit transaction ${t.title}`}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <Text
                          style={[
                            styles.txnTitle,
                            { color: theme.textPrimary, flexShrink: 1 },
                          ]}
                          numberOfLines={1}
                        >
                          {t.title}
                        </Text>
                        <View
                          style={[
                            styles.scopeTag,
                            {
                              backgroundColor:
                                t.accountScope === 'Family'
                                  ? isDark
                                    ? 'rgba(216, 196, 221, 0.22)'
                                    : '#ECE8DE'
                                  : isDark
                                    ? 'rgba(195, 216, 233, 0.22)'
                                    : '#D3DEE9',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.scopeTagText,
                              {
                                color:
                                  t.accountScope === 'Family'
                                    ? isDark
                                      ? '#E5A94E'
                                      : '#8E520E'
                                    : isDark
                                      ? '#C3D2DF'
                                      : '#40597A',
                              },
                            ]}
                          >
                            {t.accountScope === 'Family'
                              ? 'Family'
                              : 'Personal'}
                          </Text>
                        </View>
                      </View>
                      <Text
                        style={[styles.txnMeta, { color: theme.textMuted }]}
                      >
                        {isTransfer
                          ? `${fromWalletName} → ${toWalletName}`
                          : `${t.category} • ${t.paymentMethod}`}
                        {t.recurrence && t.recurrence !== 'none'
                          ? ` • Repeats ${t.recurrence}`
                          : ''}
                        {t.imageUri ? ' • Photo' : ''}
                      </Text>
                      {t.imageUri ? (
                        <TouchableOpacity
                          onPress={() =>
                            setPreviewPhoto({
                              uri: t.imageUri!,
                              title: t.title,
                            })
                          }
                          hitSlop={6}
                          style={{
                            alignSelf: 'flex-start',
                            marginTop: 4,
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderRadius: 7,
                            backgroundColor: theme.inputBg,
                            borderWidth: 1,
                            borderColor: theme.border,
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`View photo for ${t.title}`}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '700',
                              color: theme.info,
                            }}
                          >
                            View Photo
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                      {t.description ? (
                        <Text
                          style={[
                            styles.txnNote,
                            { color: theme.textSecondary },
                          ]}
                          numberOfLines={1}
                        >
                          {t.description}
                        </Text>
                      ) : null}
                    </TouchableOpacity>

                    <View style={{ alignItems: 'flex-end' }}>
                      <Text
                        style={[
                          styles.txnAmount,
                          {
                            color: isTransfer
                              ? theme.info
                              : isIncome
                                ? theme.income
                                : theme.expense,
                          },
                        ]}
                      >
                        {isTransfer ? '⇄ ' : isIncome ? '+' : '−'}
                        {formatCurrency(
                          t.amount,
                          settings.currency,
                          false,
                          privateMode
                        )}
                      </Text>
                      <View style={styles.txnActionsRow}>
                        <TouchableOpacity
                          onPress={() => handleDelete(t)}
                          style={styles.iconActionBtn}
                          accessibilityRole="button"
                          accessibilityLabel={`Delete transaction ${t.title}`}
                          hitSlop={10}
                        >
                          <Trash2 size={14} color={theme.expense} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          ))
        )}
          </>
        )}
      </ScrollView>

      {modalVisible && (
        <TransactionFormModal
          visible={modalVisible}
          initialType={modalInitialType}
          initialTransfer={modalInitialTransfer}
          editingTransaction={editingTxn}
          onClose={() => {
            setModalVisible(false);
            setModalInitialTransfer(false);
            setEditingTxn(null);
          }}
        />
      )}

      {budgetModalVisible && (
        <BudgetEditorModal
          visible={budgetModalVisible}
          isDark={isDark}
          currency={settings.currency}
          budgets={categoryBudgets}
          initialCategory={editingBudgetCat}
          onSave={async (nextBudgets) => {
            await updateSettings({ categoryBudgets: nextBudgets });
          }}
          onClose={() => setBudgetModalVisible(false)}
        />
      )}

      {walletModalVisible && (
        <AccountManagerModal
          visible={walletModalVisible}
          isDark={isDark}
          currency={settings.currency}
          onClose={() => setWalletModalVisible(false)}
        />
      )}

      <PhotoPreviewModal
        uri={previewPhoto?.uri ?? null}
        title={previewPhoto?.title}
        onClose={() => setPreviewPhoto(null)}
      />

      <UndoSnackbar
        visible={Boolean(deletedTxnUndo)}
        message={
          deletedTxnUndo ? `Deleted "${deletedTxnUndo.title}"` : ''
        }
        isDark={isDark}
        onUndo={() => {
          void handleUndoDeleteTxn();
        }}
        onDismiss={() => setDeletedTxnUndo(null)}
      />
    </SafeAreaView>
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
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 22,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  screenSubtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 5,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  balanceHeroCard: {
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
    elevation: 4,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
  },
  heroTopRow: {
    marginBottom: 11,
  },
  heroLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  heroEyeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.9,
    color: 'rgba(248, 250, 252, 0.65)',
  },
  heroValueLine: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  heroStatsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  heroStatGlass: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 16,
    gap: 4,
  },
  heroStatTitle: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: 'rgba(248, 250, 252, 0.72)',
  },
  periodTabsBar: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  periodTabBtn: {
    flex: 1,
    paddingVertical: 6.5,
    borderRadius: 10,
    alignItems: 'center',
  },
  periodTabBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  periodTabText: {
    fontSize: 11.5,
  },
  searchSortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minHeight: 42,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
  },
  sortToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  sortToggleText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  filterChipsRow: {
    gap: 7,
    paddingBottom: 14,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 10,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  emptyCard: {
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
  },
  dateGroupCard: {
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
    overflow: 'hidden',
  },
  dateGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  dateGroupBS: {
    fontSize: 13,
    fontWeight: '600',
  },
  dateGroupAD: {
    fontSize: 11,
    marginTop: 1,
  },
  dateGroupNet: {
    fontSize: 13,
    fontWeight: '600',
  },
  txnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  txnTypeCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txnTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  txnMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  txnNote: {
    fontSize: 11,
    marginTop: 2,
    fontStyle: 'italic',
  },
  txnAmount: {
    fontSize: 14,
    fontWeight: '600',
  },
  txnActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  iconActionBtn: {
    padding: 6,
    borderRadius: 8,
  },
  scopeDetailsGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  scopeDetailCard: {
    flex: 1,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderWidth: 1,
    gap: 6,
  },
  scopeSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  scopeSubLabel: {
    fontSize: 11,
    fontWeight: '600',
    flex: 1,
  },
  scopeSubVal: {
    fontSize: 11,
    fontWeight: '600',
  },
  scopeTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  scopeTagText: {
    fontSize: 10,
    fontWeight: '600',
  },
  resetFilterBtn: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetFilterBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  goalsBannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 12,
    gap: 12,
  },
  goalsIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalsBannerTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  goalsBannerSub: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
});
