import React, { useCallback, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Activity,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  Calendar,
  CheckCircle2,
  Circle,
  Moon,
  Package,
  Search,
  Settings,
  Sun,
  Target,
  Wallet,
} from 'lucide-react-native';
import {
  calculateAccountBalances,
  useVaultStore,
} from '../../store/useVaultStore';
import { getSectionPalette, getThemeColors } from '../../theme/colors';
import {
  formatDisplayDate,
  formatTimeString,
} from '../../utils/nepaliDate';
import {
  addDaysToISO,
  compareRemindersByNextOccurrence,
  getNPTTargetDate,
  getReminderNextScheduleInfo,
  isReminderOverdueOnDate,
} from '../../utils/dateRecurrence';
import { formatCurrency } from '../../utils/currency';
import { useCurrentNPT } from '../../hooks/useCurrentNPT';
import { useNepalClock } from '../../hooks/useNepalClock';
import { QuickActionMessageBox } from '../../components/home/QuickActionMessageBox';
import { TransactionFormModal } from '../../components/modals/TransactionFormModal';
import { ItemFormModal } from '../../components/modals/ItemFormModal';
import { ActivityFormModal } from '../../components/modals/ActivityFormModal';
import { DailyHabitsCard } from '../../components/tracker/DailyHabitsCard';
import { ReminderFormModal } from '../../components/modals/ReminderFormModal';
import { NepaliCalendarModal } from '../../components/modals/NepaliCalendarModal';
import { GlobalSearchModal } from '../../components/modals/GlobalSearchModal';
import { AccountManagerModal } from '../../components/modals/AccountManagerModal';
import { useShallow } from 'zustand/react/shallow';
import { ScreenShell } from '../../components/ui/HeroCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { DailyPulseHero } from '../../components/home/DailyPulseHero';
import { CategoryIconBadge } from '../../components/finance/CategoryIconBadge';
import {
  ActivityRecord,
  TransactionType,
  isActivityCompletedOnDate,
  isActivityScheduledOnDate,
  isReminderCancelledOnDate,
  isReminderCompletedOnDate,
  isReminderScheduledOnDate,
} from '../../types';

/**
 * Isolated slim live BS date + NPT clock pill so Home does not re-render every second.
 */
const LiveNepaliDatePill = React.memo(
  ({
    timeFormat,
    preferredCalendar,
    language,
    isDark,
    onPress,
  }: {
    timeFormat: '12h' | '24h';
    preferredCalendar: 'BS' | 'AD';
    language: 'ne' | 'en';
    isDark: boolean;
    onPress: (iso: string) => void;
  }) => {
    const theme = getThemeColors(isDark);
    const clock = useNepalClock(timeFormat, true, preferredCalendar === 'AD');
    const dateLabel =
      preferredCalendar === 'BS'
        ? clock.bsNepaliText
        : formatDisplayDate(clock.isoDate, 'AD', language);
    return (
      <TouchableOpacity
        activeOpacity={0.78}
        onPress={() => onPress(clock.isoDate)}
        style={styles.dateStripTouch}
        accessibilityRole="button"
        accessibilityLabel={`Open calendar. ${dateLabel}. ${clock.liveTimeText}`}
      >
        <Calendar size={13} color={theme.income} />
        <Text
          style={[
            styles.dateStripText,
            { color: theme.income },
          ]}
          numberOfLines={1}
        >
          {dateLabel}
        </Text>
        <View style={styles.liveClockBadge}>
          <Text
            style={[
              styles.liveClockText,
              { color: theme.textPrimary, fontVariant: ['tabular-nums'] },
            ]}
            numberOfLines={1}
          >
            {clock.liveTimeText}
          </Text>
        </View>
      </TouchableOpacity>
    );
  }
);
LiveNepaliDatePill.displayName = 'LiveNepaliDatePill';

export default function DashboardScreen() {
  const router = useRouter();
  const {
    settings,
    updateSettings,
    accounts,
    transactions,
    items,
    activities,
    reminders,
    savingsGoals,
    toggleReminderCompleted,
    toggleActivityStatus,
    removeActivity,
  } = useVaultStore(
    useShallow((s) => ({
      settings: s.settings,
      updateSettings: s.updateSettings,
      accounts: s.accounts,
      transactions: s.transactions,
      items: s.items,
      activities: s.activities,
      reminders: s.reminders,
      savingsGoals: s.savingsGoals,
      toggleReminderCompleted: s.toggleReminderCompleted,
      toggleActivityStatus: s.toggleActivityStatus,
      removeActivity: s.removeActivity,
    }))
  );

  const isDark = settings.theme === 'dark';
  const privateMode = Boolean(settings.privateMode);
  const theme = getThemeColors(isDark);
  const palette = getSectionPalette('dashboard', isDark);

  const [backupNudgeDismissed, setBackupNudgeDismissed] = useState(false);

  const showBackupNudge = useMemo(() => {
    if (backupNudgeDismissed) return false;
    const totalRecords =
      transactions.length + items.length + activities.length + reminders.length;
    if (totalRecords < 5) return false;
    if (!settings.lastBackupAt) return true;
    const lastMs = Date.parse(settings.lastBackupAt);
    if (!Number.isFinite(lastMs)) return true;
    const ageDays = (Date.now() - lastMs) / 86_400_000;
    return ageDays >= 30;
  }, [
    backupNudgeDismissed,
    transactions.length,
    items.length,
    activities.length,
    reminders.length,
    settings.lastBackupAt,
  ]);

  const nowNPT = useCurrentNPT();
  const todayISO = nowNPT.isoDate;
  const tomorrowISO = useMemo(() => addDaysToISO(todayISO, 1), [todayISO]);
  const nowAnchor = useMemo(
    () => new Date(),
    [nowNPT.isoDate, nowNPT.hours, nowNPT.minutes]
  );

  const formatReminderScheduleMeta = useCallback(
    (effectiveDateISO: string, timeString: string, isOverdue: boolean) => {
      const dateLabel =
        effectiveDateISO === todayISO
          ? 'Today'
          : effectiveDateISO === tomorrowISO
            ? 'Tomorrow'
            : formatDisplayDate(
                effectiveDateISO,
                settings.preferredCalendar,
                settings.language
              );
      const timeLabel = formatTimeString(timeString, settings.timeFormat);
      return isOverdue
        ? `${dateLabel} • ${timeLabel} • Overdue`
        : `${dateLabel} • ${timeLabel}`;
    },
    [
      todayISO,
      tomorrowISO,
      settings.preferredCalendar,
      settings.language,
      settings.timeFormat,
    ]
  );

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

  const spentToday = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            !t.toAccountId && t.type === 'expense' && t.dateISO === todayISO
        )
        .reduce((acc, t) => acc + t.amount, 0),
    [transactions, todayISO]
  );

  const totalAssetValue = useMemo(
    () =>
      items
        .filter((i) => i.status === 'Owned' || i.status === 'Lent')
        .reduce((acc, i) => acc + i.purchasePrice * (i.quantity || 1), 0),
    [items]
  );

  const totalNetWorth = accountSummary.grandTotal + totalAssetValue;

  const recentTransactions = useMemo(() => {
    return [...transactions]
      .sort((a, b) => b.dateISO.localeCompare(a.dateISO))
      .slice(0, 5);
  }, [transactions]);

  const pendingReminders = useMemo(
    () =>
      reminders
        .filter(
          (r) =>
            !isReminderCancelledOnDate(r, todayISO) &&
            !isReminderCompletedOnDate(r, todayISO)
        )
        .sort((a, b) => compareRemindersByNextOccurrence(a, b, nowAnchor)),
    [reminders, todayISO, nowAnchor]
  );

  /**
   * Today's Schedule is not the same as the global Next Alert list. It contains
   * today's reminders plus older overdue items, but never a future-dated
   * reminder that merely happens to be the next pending one. It also catches a
   * repeating reminder whose time already passed today, which the generic
   * next-occurrence helper would otherwise report as tomorrow.
   */
  const getHomeScheduleInfo = useCallback(
    (reminder: (typeof pendingReminders)[number]) => {
      const info = getReminderNextScheduleInfo(reminder, nowAnchor);
      const recurrence = reminder.recurrence || 'none';
      if (!isReminderOverdueOnDate(reminder, nowAnchor)) return info;
      if (recurrence === 'none') return info;

      // A repeating reminder whose time already passed today is overdue for
      // today, even if its generic next occurrence is tomorrow.
      const todayTarget = getNPTTargetDate(todayISO, reminder.timeString);
      return {
        effectiveDateISO: todayISO,
        timestamp: todayTarget.getTime(),
        isOverdue: true,
      };
    },
    [nowAnchor, todayISO]
  );

  const scheduleReminders = useMemo(() => {
    // Overdue items belong at the top of Today's Schedule so they are never
    // hidden behind the six-row limit. Future dates are deliberately excluded:
    // they belong to Next Alert, not Today's Schedule.
    return pendingReminders
      .filter((reminder) => {
        const info = getHomeScheduleInfo(reminder);
        if (info.isOverdue) return true;
        return (
          reminder.dateISO <= todayISO &&
          isReminderScheduledOnDate(reminder, todayISO)
        );
      })
      .sort((a, b) => {
        const aInfo = getHomeScheduleInfo(a);
        const bInfo = getHomeScheduleInfo(b);
        if (aInfo.isOverdue !== bInfo.isOverdue) return aInfo.isOverdue ? -1 : 1;
        return (
          aInfo.timestamp - bInfo.timestamp ||
          a.timeString.localeCompare(b.timeString)
        );
      });
  }, [pendingReminders, getHomeScheduleInfo, todayISO]);

  const todayReminders = useMemo(
    () => reminders.filter((r) => isReminderScheduledOnDate(r, todayISO)),
    [reminders, todayISO]
  );

  const scheduledHabits = useMemo(
    () => activities.filter((a) => isActivityScheduledOnDate(a, todayISO)),
    [activities, todayISO]
  );

  // Completed habits leave Today's Schedule just like completed reminders, so
  // the two lists behave consistently. The daily pulse still uses the full
  // scheduled set to report "4 of 6 done".
  const todayHabits = useMemo(
    () =>
      scheduledHabits.filter(
        (a) => !isActivityCompletedOnDate(a, todayISO)
      ),
    [scheduledHabits, todayISO]
  );

  const completedTodayCount = useMemo(
    () =>
      scheduledHabits.filter((a) => isActivityCompletedOnDate(a, todayISO))
        .length,
    [scheduledHabits, todayISO]
  );

  const overdueReminders = useMemo(
    () =>
      pendingReminders.filter(
        (r) =>
          getHomeScheduleInfo(r).isOverdue &&
          !todayReminders.some((today) => today.id === r.id)
      ),
    [pendingReminders, getHomeScheduleInfo, todayReminders]
  );

  const todayTotalTasks =
    scheduledHabits.length + todayReminders.length + overdueReminders.length;
  const todayDoneTasks =
    completedTodayCount +
    todayReminders.filter((r) => isReminderCompletedOnDate(r, todayISO)).length;
  const dailyProgressPct =
    todayTotalTasks > 0
      ? Math.round((todayDoneTasks / todayTotalTasks) * 100)
      : 100;

  const nextUp = useMemo(() => {
    // Surface an overdue item before a future one: it is the most urgent thing
    // the user has not dealt with yet.
    const nextReminder =
      pendingReminders.find((reminder) => getHomeScheduleInfo(reminder).isOverdue) ??
      pendingReminders[0];
    if (nextReminder) {
      const nextInfo = getHomeScheduleInfo(nextReminder);
      return {
        kind: 'reminder' as const,
        tag: nextInfo.isOverdue ? 'OVERDUE' : 'NEXT ALERT',
        title: nextReminder.title,
        meta: formatReminderScheduleMeta(
          nextInfo.effectiveDateISO,
          nextReminder.timeString,
          nextInfo.isOverdue
        ),
        accent: isDark ? '#E87E6B' : '#B8432E',
        id: nextReminder.id,
      };
    }

    const nextHabit = todayHabits.find(
      (a) => !isActivityCompletedOnDate(a, todayISO)
    );
    if (nextHabit) {
      return {
        kind: 'habit' as const,
        tag: 'NEXT HABIT',
        title: nextHabit.title,
        meta: `${nextHabit.numericValue} ${nextHabit.unit} • Tap to check off`,
        accent: isDark ? '#E5A94E' : '#8E520E',
        id: nextHabit.id,
      };
    }

    const activeGoal = savingsGoals.find(
      (g) => g.targetAmount > 0 && g.savedAmount < g.targetAmount
    );
    if (activeGoal) {
      const pct = Math.min(
        100,
        Math.round((activeGoal.savedAmount / activeGoal.targetAmount) * 100)
      );
      return {
        kind: 'goal' as const,
        tag: 'TOP GOAL',
        title: activeGoal.title,
        meta: `${pct}% saved toward target`,
        accent: isDark ? '#4CC38A' : '#1B6B4A',
        id: activeGoal.id,
      };
    }

    return {
      kind: 'clear' as const,
      tag: 'STATUS',
      title: 'All clear for today',
      meta: 'Tap to add a habit or plan your day',
      accent: isDark ? '#5EA8D6' : '#1C5D7A',
      id: 'clear',
    };
  }, [
    pendingReminders,
    nowAnchor,
    formatReminderScheduleMeta,
    getHomeScheduleInfo,
    todayHabits,
    todayISO,
    savingsGoals,
  ]);

  const handleNextUpPress = useCallback(() => {
    if (nextUp.kind === 'reminder') {
      router.push('/(tabs)/reminders');
    } else if (nextUp.kind === 'habit') {
      toggleActivityStatus(nextUp.id, todayISO);
    } else if (nextUp.kind === 'goal') {
      router.push('/goals');
    } else {
      router.push('/(tabs)/tracker');
    }
  }, [nextUp, router, toggleActivityStatus, todayISO]);

  const totalItemUnits = useMemo(
    () => items.reduce((acc, i) => acc + (i.quantity || 1), 0),
    [items]
  );

  // Modal states
  const [txnModalVisible, setTxnModalVisible] = useState(false);
  const [txnModalType, setTxnModalType] = useState<TransactionType>('income');
  const [txnModalTransfer, setTxnModalTransfer] = useState(false);
  const [walletsModalVisible, setWalletsModalVisible] = useState(false);
  const [itemModalVisible, setItemModalVisible] = useState(false);
  const [activityModalVisible, setActivityModalVisible] = useState(false);
  const [editingActivity, setEditingActivity] = useState<ActivityRecord | null>(
    null
  );
  const [habitDateISO, setHabitDateISO] = useState(todayISO);
  const [reminderModalVisible, setReminderModalVisible] = useState(false);
  const [calendarModalVisible, setCalendarModalVisible] = useState(false);
  const [searchModalVisible, setSearchModalVisible] = useState(false);
  const [inspectedDateISO, setInspectedDateISO] = useState(todayISO);
  const showDockLabels = settings.showQuickDockLabels !== false;

  const homeDayHabits = useMemo(
    () =>
      activities.filter((act) => isActivityScheduledOnDate(act, habitDateISO)),
    [activities, habitDateISO]
  );

  const openQuickTxn = useCallback((type: TransactionType) => {
    setTxnModalType(type);
    setTxnModalTransfer(false);
    setTxnModalVisible(true);
  }, []);

  const openQuickTransfer = useCallback(() => {
    if (accounts.length < 2) {
      setWalletsModalVisible(true);
      return;
    }
    setTxnModalType('expense');
    setTxnModalTransfer(true);
    setTxnModalVisible(true);
  }, [accounts.length]);

  const handleOpenCalendar = useCallback((iso: string) => {
    setInspectedDateISO(iso);
    setCalendarModalVisible(true);
  }, []);

  const toggleTheme = useCallback(() => {
    updateSettings({ theme: isDark ? 'light' : 'dark' });
  }, [isDark, updateSettings]);

  const upcomingScheduleCount = scheduleReminders.slice(0, 4).length;

  return (
    <ScreenShell
      backgroundColor={palette.background}
      modals={
        <>
          {txnModalVisible && (
            <TransactionFormModal
              visible={txnModalVisible}
              initialType={txnModalType}
              initialTransfer={txnModalTransfer}
              onClose={() => {
                setTxnModalVisible(false);
                setTxnModalTransfer(false);
              }}
            />
          )}
          {walletsModalVisible && (
            <AccountManagerModal
              visible={walletsModalVisible}
              isDark={isDark}
              currency={settings.currency}
              onClose={() => setWalletsModalVisible(false)}
            />
          )}
          {itemModalVisible && (
            <ItemFormModal
              visible={itemModalVisible}
              onClose={() => setItemModalVisible(false)}
            />
          )}
          {activityModalVisible && (
            <ActivityFormModal
              visible={activityModalVisible}
              editingActivity={editingActivity}
              onClose={() => {
                setActivityModalVisible(false);
                setEditingActivity(null);
              }}
            />
          )}
          {reminderModalVisible && (
            <ReminderFormModal
              visible={reminderModalVisible}
              onClose={() => setReminderModalVisible(false)}
            />
          )}
          {calendarModalVisible && (
            <NepaliCalendarModal
              visible={calendarModalVisible}
              selectedDateISO={inspectedDateISO}
              onSelectDate={(iso) => setInspectedDateISO(iso)}
              onClose={() => setCalendarModalVisible(false)}
              accentColor={palette.accent}
              title={
                settings.preferredCalendar === 'BS'
                  ? 'Nepali Calendar (पात्रो)'
                  : 'Calendar'
              }
            />
          )}
          {searchModalVisible && (
            <GlobalSearchModal
              visible={searchModalVisible}
              isDark={isDark}
              onClose={() => setSearchModalVisible(false)}
            />
          )}
        </>
      }
    >
        {/* 1. CLEAN TOP HEADER */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text
              style={[styles.userNameText, { color: theme.textPrimary }]}
              numberOfLines={1}
            >
              {settings.userName || 'My Vault'}
            </Text>
            <LiveNepaliDatePill
              timeFormat={settings.timeFormat}
              preferredCalendar={settings.preferredCalendar}
              language={settings.language}
              isDark={isDark}
              onPress={handleOpenCalendar}
            />
          </View>

          <View style={styles.headerBtnsGroup}>
            <TouchableOpacity
              onPress={() => setSearchModalVisible(true)}
              style={[
                styles.circleIconBtn,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Search across VAULT"
            >
              <Search size={17} color={isDark ? '#4CC38A' : '#1B6B4A'} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={toggleTheme}
              style={[
                styles.circleIconBtn,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
              accessibilityRole="switch"
              accessibilityLabel={`Switch to ${isDark ? 'light' : 'dark'} theme`}
              accessibilityState={{ checked: isDark }}
            >
              {isDark ? (
                <Sun size={18} color={isDark ? '#D8B77E' : '#A5763B'} />
              ) : (
                <Moon size={18} color="#A5763B" />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push('/settings')}
              style={[
                styles.circleIconBtn,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Open settings"
            >
              <Settings size={18} color={isDark ? '#4CC38A' : '#1B6B4A'} />
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. DAILY PULSE COMMAND HERO CARD */}
        <DailyPulseHero
          isDark={isDark}
          hour={nowNPT.hours}
          todayTotalTasks={todayTotalTasks}
          todayDoneTasks={todayDoneTasks}
          dailyProgressPct={dailyProgressPct}
          nextUp={nextUp}
          spentToday={spentToday}
          totalNetWorth={totalNetWorth}
          currency={settings.currency}
          privateMode={privateMode}
          onPressRing={() => router.push('/(tabs)/tracker')}
          onPressNextUp={handleNextUpPress}
          onPressSpent={() => router.push('/(tabs)/money')}
          onPressNetWorth={() => router.push('/(tabs)/items')}
        />

        {showBackupNudge ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              paddingHorizontal: 12,
              paddingVertical: 9,
              borderRadius: 12,
              borderWidth: 1,
              marginBottom: 10,
              backgroundColor: isDark
                ? 'rgba(94, 168, 214, 0.1)'
                : 'rgba(28, 93, 122, 0.06)',
              borderColor: isDark
                ? 'rgba(94, 168, 214, 0.28)'
                : 'rgba(28, 93, 122, 0.2)',
            }}
          >
            <TouchableOpacity
              onPress={() => router.push('/settings')}
              style={{ flex: 1 }}
              accessibilityRole="button"
              accessibilityLabel="Open settings to back up VAULT"
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '700',
                  color: isDark ? '#5EA8D6' : '#1C5D7A',
                }}
              >
                {settings.lastBackupAt
                  ? 'Backup due — export a local copy in Settings'
                  : 'Protect your offline data — save a local backup'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setBackupNudgeDismissed(true)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Dismiss backup reminder"
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: theme.textMuted,
                }}
              >
                Later
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* 3. SCROLLABLE QUICK ACTIONS BAR */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          nestedScrollEnabled
          decelerationRate="fast"
          style={styles.quickDockScroll}
          contentContainerStyle={styles.quickDockRow}
        >
          {[
            {
              key: 'income',
              label: 'Income',
              a11y: 'Add income',
              Icon: ArrowDownLeft,
              color: isDark ? '#4CC38A' : '#1B6B4A',
              onPress: () => openQuickTxn('income'),
            },
            {
              key: 'expense',
              label: 'Expense',
              a11y: 'Add expense',
              Icon: ArrowUpRight,
              color: isDark ? '#EB6F6A' : '#BD342D',
              onPress: () => openQuickTxn('expense'),
            },
            {
              key: 'transfer',
              label: 'Transfer',
              a11y: 'Transfer between wallets',
              Icon: ArrowLeftRight,
              color: isDark ? '#5EA8D6' : '#1C5D7A',
              onPress: openQuickTransfer,
            },
            {
              key: 'item',
              label: 'Item',
              a11y: 'Add item',
              Icon: Package,
              color: isDark ? '#5EA8D6' : '#1C5D7A',
              onPress: () => setItemModalVisible(true),
            },
            {
              key: 'habit',
              label: 'Habit',
              a11y: 'Log habit or activity',
              Icon: Activity,
              color: isDark ? '#E5A94E' : '#8E520E',
              onPress: () => setActivityModalVisible(true),
            },
            {
              key: 'alert',
              label: 'Alert',
              a11y: 'Create reminder alert',
              Icon: Bell,
              color: isDark ? '#E87E6B' : '#B8432E',
              onPress: () => setReminderModalVisible(true),
            },
            {
              key: 'goals',
              label: 'Goals',
              a11y: 'Open savings goals',
              Icon: Target,
              color: isDark ? '#4CC38A' : '#1B6B4A',
              onPress: () => router.push('/goals'),
            },
            {
              key: 'wallets',
              label: 'Wallets',
              a11y: 'Manage wallets',
              Icon: Wallet,
              color: isDark ? '#5EA8D6' : '#1C5D7A',
              onPress: () => setWalletsModalVisible(true),
            },
          ].map(({ key, label, a11y, Icon, color, onPress }) => (
            <TouchableOpacity
              key={key}
              activeOpacity={0.78}
              onPress={onPress}
              accessibilityRole="button"
              accessibilityLabel={a11y}
              style={[
                styles.quickDockBtn,
                {
                  height: showDockLabels ? 56 : 44,
                  width: showDockLabels ? 68 : 54,
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                },
              ]}
            >
              <Icon size={19} color={color} strokeWidth={1.8} />
              {showDockLabels && (
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                  style={{
                    fontSize: 10,
                    fontWeight: '600',
                    marginTop: 3,
                    color: theme.textSecondary,
                  }}
                >
                  {label}
                </Text>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* 4. SINGLE-LINE SMART COMMAND BAR */}
        <QuickActionMessageBox isDark={isDark} />

        {/* 5. COMPACT 4-MODULE PULSE BAR (Icon + Count only) */}
        <View
          style={[
            styles.statsStrip,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => router.push('/goals')}
            accessibilityRole="button"
            accessibilityLabel={`${savingsGoals.length} savings goals`}
            style={styles.stripCell}
          >
            <Target size={17} color={isDark ? '#4CC38A' : '#1B6B4A'} />
            <Text style={[styles.stripNum, { color: theme.textPrimary }]}>
              {savingsGoals.length}
            </Text>
          </TouchableOpacity>

          <View
            style={[styles.stripDivider, { backgroundColor: theme.divider }]}
          />

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => router.push('/(tabs)/items')}
            accessibilityRole="button"
            accessibilityLabel={`${totalItemUnits} items`}
            style={styles.stripCell}
          >
            <Package size={17} color={isDark ? '#5EA8D6' : '#1C5D7A'} />
            <Text style={[styles.stripNum, { color: theme.textPrimary }]}>
              {totalItemUnits}
            </Text>
          </TouchableOpacity>

          <View
            style={[styles.stripDivider, { backgroundColor: theme.divider }]}
          />

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => router.push('/(tabs)/tracker')}
            accessibilityRole="button"
            accessibilityLabel={`${completedTodayCount} of ${scheduledHabits.length} habits completed today`}
            style={styles.stripCell}
          >
            <Activity size={17} color={isDark ? '#E5A94E' : '#8E520E'} />
            <Text style={[styles.stripNum, { color: theme.textPrimary }]}>
              {completedTodayCount}/{scheduledHabits.length}
            </Text>
          </TouchableOpacity>

          <View
            style={[styles.stripDivider, { backgroundColor: theme.divider }]}
          />

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => router.push('/(tabs)/reminders')}
            accessibilityRole="button"
            accessibilityLabel={`${pendingReminders.length} pending alerts`}
            style={styles.stripCell}
          >
            <Bell size={17} color={isDark ? '#E87E6B' : '#B8432E'} />
            <Text style={[styles.stripNum, { color: theme.textPrimary }]}>
              {pendingReminders.length}
            </Text>
          </TouchableOpacity>
        </View>

        {/* 5.5. INTERACTIVE DAILY HABITS CARD (above Recent & Schedule) */}
        <DailyHabitsCard
          allActivities={activities}
          dayActivities={homeDayHabits}
          selectedDateISO={habitDateISO}
          todayISO={todayISO}
          preferredCalendar={settings.preferredCalendar}
          isDark={isDark}
          onSelectDate={setHabitDateISO}
          onToggleHabit={(id, dateISO) => toggleActivityStatus(id, dateISO)}
          onEditHabit={(act) => {
            setEditingActivity(act);
            setActivityModalVisible(true);
          }}
          onDeleteHabit={(act) => {
            void removeActivity(act.id);
          }}
          onAddHabit={() => {
            setEditingActivity(null);
            setActivityModalVisible(true);
          }}
        />

        {/* 6A. RECENT MOVEMENTS CARD (Separate Container) */}
        <View
          style={[
            styles.feedCard,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
              marginBottom: 12,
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
          ]}
        >
          <View style={styles.feedHeaderRow}>
            <Text style={[styles.sectionCardTitle, { color: theme.textPrimary }]}>
              Recent Movements
            </Text>

            <TouchableOpacity
              onPress={() => router.push('/(tabs)/money')}
              hitSlop={8}
            >
              <Text
                style={[
                  styles.feedSeeAll,
                  { color: theme.income },
                ]}
              >
                See all
              </Text>
            </TouchableOpacity>
          </View>

          {recentTransactions.length === 0 ? (
            <EmptyState
              isDark={isDark}
              compact
              icon={<ArrowUpRight size={20} color={theme.expense} />}
              accentColor={isDark ? '#EB6F6A' : '#BD342D'}
              title="No movements yet"
              subtitle="Use the quick icons or command bar above to log one."
            />
          ) : (
            recentTransactions.map((t, idx) => {
              const isTransfer = Boolean(t.toAccountId);
              const isIncome = t.type === 'income' && !isTransfer;
              const fromName = t.accountId
                ? accountById.get(t.accountId) || 'Wallet'
                : 'Wallet';
              const toName = t.toAccountId
                ? accountById.get(t.toAccountId) || 'Wallet'
                : 'Wallet';
              return (
                <View
                  key={t.id}
                  style={[
                    styles.listItemRow,
                    idx < recentTransactions.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: theme.divider,
                    },
                  ]}
                >
                  {isTransfer ? (
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: isDark
                          ? 'rgba(94, 168, 214, 0.16)'
                          : 'rgba(28, 93, 122, 0.1)',
                        borderWidth: 1,
                        borderColor: isDark
                          ? 'rgba(94, 168, 214, 0.32)'
                          : 'rgba(28, 93, 122, 0.2)',
                      }}
                    >
                      <ArrowLeftRight
                        size={15}
                        color={isDark ? '#5EA8D6' : '#1C5D7A'}
                      />
                    </View>
                  ) : (
                    <CategoryIconBadge
                      category={t.category}
                      type={t.type}
                      isDark={isDark}
                      size="sm"
                    />
                  )}

                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.itemTitle, { color: theme.textPrimary }]}
                      numberOfLines={1}
                    >
                      {t.title}
                    </Text>
                    <Text
                      style={[styles.itemSubtitle, { color: theme.textMuted }]}
                      numberOfLines={1}
                    >
                      {isTransfer ? `${fromName} → ${toName}` : t.category} •{' '}
                      {formatDisplayDate(
                        t.dateISO,
                        settings.preferredCalendar,
                        settings.language
                      )}
                    </Text>
                  </View>

                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.2}
                    style={[
                      styles.amountBadgeText,
                      {
                        color: isTransfer
                          ? isDark
                            ? '#5EA8D6'
                            : '#1C5D7A'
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
                </View>
              );
            })
          )}
        </View>

        {/* 6B. TODAY'S SCHEDULE CARD (Separate Container) */}
        <View
          style={[
            styles.feedCard,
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
          ]}
        >
          <View style={styles.feedHeaderRow}>
            <Text style={[styles.sectionCardTitle, { color: theme.textPrimary }]}>
              Today&apos;s Schedule
            </Text>

            <TouchableOpacity
              onPress={() => router.push('/(tabs)/reminders')}
              hitSlop={8}
            >
              <Text
                style={[
                  styles.feedSeeAll,
                  { color: isDark ? '#E48978' : '#9E4234' },
                ]}
              >
                See all
              </Text>
            </TouchableOpacity>
          </View>

          {upcomingScheduleCount === 0 ? (
            <EmptyState
              isDark={isDark}
              compact
              icon={<Bell size={20} color={isDark ? '#E48978' : '#9E4234'} />}
              accentColor={isDark ? '#E48978' : '#9E4234'}
              title="All caught up for today"
              subtitle="Add a reminder to keep your day on track."
              actionLabel="Add Reminder"
              onAction={() => setReminderModalVisible(true)}
            />
          ) : (
            <>
              {scheduleReminders.slice(0, 4).map((rem, idx) => {
                const remInfo = getHomeScheduleInfo(rem);
                const isOverdue = remInfo.isOverdue;
                return (
                  <TouchableOpacity
                    key={rem.id}
                    onPress={() => toggleReminderCompleted(rem.id, todayISO)}
                    accessibilityRole="checkbox"
                    accessibilityState={{
                      checked: isReminderCompletedOnDate(rem, todayISO),
                    }}
                    style={[
                      styles.listItemRow,
                      idx < Math.min(4, scheduleReminders.length) - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: theme.divider,
                      },
                    ]}
                  >
                    {isReminderCompletedOnDate(rem, todayISO) ? (
                      <CheckCircle2
                        size={20}
                        color={theme.income}
                      />
                    ) : (
                      <Circle
                        size={20}
                        color={
                          isOverdue
                            ? isDark
                              ? '#E48978'
                              : '#9E4234'
                            : theme.textMuted
                        }
                      />
                    )}
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.itemTitle, { color: theme.textPrimary }]}
                        numberOfLines={1}
                      >
                        {rem.title}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.itemSubtitle, { color: theme.textMuted }]}
                      >
                        {formatReminderScheduleMeta(
                          remInfo.effectiveDateISO,
                          rem.timeString,
                          remInfo.isOverdue
                        )}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.scheduleStatusPill,
                        {
                          backgroundColor: isOverdue
                            ? isDark
                              ? 'rgba(232, 200, 178, 0.12)'
                              : '#F7E6DC'
                            : isDark
                              ? 'rgba(201, 227, 210, 0.12)'
                              : '#E8F2EA',
                          borderColor: isOverdue
                            ? isDark
                              ? '#4A3A30'
                              : '#E3C6B4'
                            : isDark
                              ? '#334A3C'
                              : '#CFE0D4',
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.2}
                        style={[
                          styles.scheduleStatusText,
                          {
                            color: isOverdue
                              ? isDark
                                ? '#E48978'
                                : '#823428'
                              : theme.income,
                          },
                        ]}
                      >
                        {isOverdue ? 'OVERDUE' : 'UPCOMING'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </>
          )}
        </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 10,
  },
  userNameText: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  dateStripTouch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '100%',
  },
  dateStripText: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  liveClockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  liveClockText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  headerBtnsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  circleIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickDockScroll: {
    marginBottom: 12,
  },
  quickDockRow: {
    flexDirection: 'row',
    gap: 10,
    paddingRight: 4,
  },
  quickDockBtn: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 11,
    marginBottom: 12,
  },
  stripCell: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  stripDivider: {
    width: 1,
    height: 24,
  },
  stripNum: {
    fontSize: 15,
    fontWeight: '700',
  },
  feedCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  feedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  feedSeeAll: {
    fontSize: 12,
    fontWeight: '700',
  },
  listItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    gap: 11,
  },
  scheduleStatusPill: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 64,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 9,
    borderWidth: 1,
  },
  scheduleStatusText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.35,
  },
  txnIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  itemSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  amountBadgeText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
});
