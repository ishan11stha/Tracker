import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useShallow } from 'zustand/react/shallow';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  MoreVertical,
  Pencil,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
  Vibrate,
  Volume2,
  X,
  XCircle,
} from 'lucide-react-native';
import { useVaultStore } from '../../store/useVaultStore';
import { getSectionPalette, getThemeColors } from '../../theme/colors';
import { LAYOUT } from '../../theme/layout';
import {
  AD_MONTHS_EN,
  BS_MONTHS_EN,
  BS_MONTHS_NE,
  WEEKDAYS_SHORT_EN,
  WEEKDAYS_SHORT_NE,
  adToBs,
  buildADMonthGrid,
  buildBSMonthGrid,
  formatADDateFull,
  formatBSDateNepali,
  formatTimeString,
  toNepaliDigits,
} from '../../utils/nepaliDate';
import { useCurrentNPT } from '../../hooks/useCurrentNPT';
import {
  ReminderItem,
  formatRecurrenceLabel,
  getReminderCancelReasonOnDate,
  isReminderCancelledOnDate,
  isReminderCompletedOnDate,
  isReminderScheduledOnDate,
} from '../../types';
import { ReminderFormModal } from '../../components/modals/ReminderFormModal';
import {
  getExactAlarmPermissionStatus,
  openBatteryOptimizationSettings,
  openExactAlarmSettings,
  triggerImmediateReminderAlert,
} from '../../utils/notifications';
import {
  compareRemindersByNextOccurrence,
  isReminderOverdueOnDate,
} from '../../utils/dateRecurrence';
import {
  HeroCard,
  HeroPillTabs,
} from '../../components/ui/HeroCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { UndoSnackbar } from '../../components/ui/UndoSnackbar';

type ReminderTabKey = 'upcoming' | 'overdue' | 'completed' | 'calendar';

const REMINDER_TABS: readonly { key: ReminderTabKey; label: string }[] = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'completed', label: 'Done' },
  { key: 'calendar', label: 'Calendar' },
];

export default function RemindersScreen() {
  const {
    settings,
    reminders,
    addReminder,
    toggleReminderCompleted,
    cancelReminder,
    restoreCancelledReminder,
    removeReminder,
  } = useVaultStore(
    useShallow((s) => ({
      settings: s.settings,
      reminders: s.reminders,
      addReminder: s.addReminder,
      toggleReminderCompleted: s.toggleReminderCompleted,
      cancelReminder: s.cancelReminder,
      restoreCancelledReminder: s.restoreCancelledReminder,
      removeReminder: s.removeReminder,
    }))
  );
  const isDark = settings.theme === 'dark';
  const theme = getThemeColors(isDark);
  const palette = getSectionPalette('reminders', isDark);

  const nptNow = useCurrentNPT();
  const nowAnchor = useMemo(
    () => new Date(),
    [nptNow.isoDate, nptNow.hours, nptNow.minutes]
  );
  const todayBS = useMemo(() => adToBs(nptNow.isoDate), [nptNow.isoDate]);

  const [activeTab, setActiveTab] = useState<ReminderTabKey>('upcoming');
  const [formVisible, setFormVisible] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<ReminderItem | null>(null);
  const [cancelTargetDateISO, setCancelTargetDateISO] = useState<string>(
    nptNow.isoDate
  );
  const [cancelReason, setCancelReason] = useState('');
  const [menuTarget, setMenuTarget] = useState<{
    rem: ReminderItem;
    activeDateISO: string;
    checkedOnDate: boolean;
    cancelReasonOnDate: string | null;
  } | null>(null);
  const [exactAlarmDenied, setExactAlarmDenied] = useState(false);

  const refreshExactAlarmStatus = useCallback(() => {
    void getExactAlarmPermissionStatus().then((status) => {
      setExactAlarmDenied(status === 'denied');
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshExactAlarmStatus();
    }, [refreshExactAlarmStatus])
  );
  const [editingReminder, setEditingReminder] =
    useState<ReminderItem | null>(null);

  // Calendar view state
  const isBS = settings.preferredCalendar === 'BS';
  const [calBSYear, setCalBSYear] = useState(todayBS.year);
  const [calBSMonth, setCalBSMonth] = useState(todayBS.month);
  const [calADYear, setCalADYear] = useState(nptNow.year);
  const [calADMonth, setCalADMonth] = useState(nptNow.month);
  const [selectedCalDateISO, setSelectedCalDateISO] = useState(nptNow.isoDate);

  const isReminderOverdue = (r: ReminderItem) =>
    isReminderOverdueOnDate(r, nowAnchor);

  const categorized = useMemo(() => {
    const upcoming: ReminderItem[] = [];
    const overdue: ReminderItem[] = [];
    const completed: ReminderItem[] = [];

    for (const r of reminders) {
      if (
        isReminderCancelledOnDate(r, nptNow.isoDate) ||
        isReminderCompletedOnDate(r, nptNow.isoDate)
      ) {
        completed.push(r);
      } else if (isReminderOverdue(r)) {
        overdue.push(r);
      } else {
        upcoming.push(r);
      }
    }
    upcoming.sort((a, b) => compareRemindersByNextOccurrence(a, b, nowAnchor));
    overdue.sort((a, b) => compareRemindersByNextOccurrence(a, b, nowAnchor));
    completed.sort((a, b) =>
      `${b.dateISO}T${b.timeString}`.localeCompare(`${a.dateISO}T${a.timeString}`)
    );
    return { upcoming, overdue, completed };
  }, [reminders, nptNow.isoDate, nowAnchor]);

  const displayedList = useMemo(() => {
    if (activeTab === 'upcoming') return categorized.upcoming;
    if (activeTab === 'overdue') return categorized.overdue;
    if (activeTab === 'completed') return categorized.completed;
    return reminders
      .filter((r) => isReminderScheduledOnDate(r, selectedCalDateISO))
      .sort((a, b) => a.timeString.localeCompare(b.timeString));
  }, [activeTab, categorized, reminders, selectedCalDateISO]);

  // Only build the calendar grid when the Calendar tab is active
  const calendarGrid = useMemo(
    () =>
      activeTab === 'calendar'
        ? isBS
          ? buildBSMonthGrid(calBSYear, calBSMonth)
          : buildADMonthGrid(calADYear, calADMonth)
        : { leadingEmptyDays: 0, days: [] },
    [activeTab, isBS, calBSYear, calBSMonth, calADYear, calADMonth]
  );

  const remindersByDate = useMemo(() => {
    const map: Record<string, number> = {};
    if (activeTab !== 'calendar') return map;
    for (const day of calendarGrid.days) {
      let count = 0;
      for (const r of reminders) {
        if (isReminderScheduledOnDate(r, day.isoDate)) count += 1;
      }
      if (count > 0) map[day.isoDate] = count;
    }
    return map;
  }, [activeTab, calendarGrid.days, reminders]);

  const handlePrevMonth = () => {
    if (isBS) {
      if (calBSMonth === 1) {
        setCalBSYear((y) => Math.max(2000, y - 1));
        setCalBSMonth(12);
      } else {
        setCalBSMonth((m) => m - 1);
      }
    } else {
      if (calADMonth === 1) {
        setCalADYear((y) => y - 1);
        setCalADMonth(12);
      } else {
        setCalADMonth((m) => m - 1);
      }
    }
  };

  const handleNextMonth = () => {
    if (isBS) {
      if (calBSMonth === 12) {
        setCalBSYear((y) => Math.min(2099, y + 1));
        setCalBSMonth(1);
      } else {
        setCalBSMonth((m) => m + 1);
      }
    } else {
      if (calADMonth === 12) {
        setCalADYear((y) => y + 1);
        setCalADMonth(1);
      } else {
        setCalADMonth((m) => m + 1);
      }
    }
  };

  const [deletedRemUndo, setDeletedRemUndo] = useState<ReminderItem | null>(
    null
  );

  const handleDelete = (r: ReminderItem) => {
    setDeletedRemUndo(r);
    void removeReminder(r.id);
  };

  const handleUndoDeleteRem = async () => {
    const r = deletedRemUndo;
    if (!r) return;
    setDeletedRemUndo(null);
    await addReminder({
      title: r.title,
      description: r.description,
      dateISO: r.dateISO,
      timeString: r.timeString,
      category: r.category,
      priority: r.priority,
      recurrence: r.recurrence,
      alertMode: r.alertMode,
      completedDates: r.completedDates,
    });
  };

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
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={[styles.screenTitle, { color: palette.accentText }]}>
              Reminders
            </Text>
            <Text
              style={[styles.screenSubtitle, { color: theme.textSecondary }]}
              numberOfLines={1}
            >
              {settings.preferredCalendar === 'BS'
                ? 'Alarms & schedules (NPT)'
                : 'Alarms & schedules'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              setEditingReminder(null);
              setFormVisible(true);
            }}
            style={[styles.addBtn, { backgroundColor: palette.accent }]}
          >
            <Plus size={15} color={palette.onAccent} strokeWidth={1.8} />
            <Text style={[styles.addBtnText, { color: palette.onAccent }]}>
              Add
            </Text>
          </TouchableOpacity>
        </View>

        {/* Alert Summary + Tab Bar Hero Card */}
        <HeroCard isDark={isDark} style={{ padding: 14 }}>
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
                  styles.heroStatNum,
                  { color: isDark ? '#E87E6B' : '#B8432E' },
                ]}
              >
                {categorized.upcoming.length}
              </Text>
              <Text
                style={[
                  styles.heroStatLabel,
                  { color: theme.textMuted },
                ]}
              >
                Upcoming
              </Text>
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
                  styles.heroStatNum,
                  { color: theme.expense },
                ]}
              >
                {categorized.overdue.length}
              </Text>
              <Text
                style={[
                  styles.heroStatLabel,
                  { color: theme.textMuted },
                ]}
              >
                Overdue
              </Text>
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
                  styles.heroStatNum,
                  { color: theme.income },
                ]}
              >
                {categorized.completed.length}
              </Text>
              <Text
                style={[
                  styles.heroStatLabel,
                  { color: theme.textMuted },
                ]}
              >
                Done
              </Text>
            </View>
          </View>

          <HeroPillTabs
            options={REMINDER_TABS}
            value={activeTab}
            onChange={setActiveTab}
            isDark={isDark}
          />
        </HeroCard>

        {settings.notificationsEnabled && exactAlarmDenied && (
          <View
            style={[
              styles.reminderCard,
              {
                backgroundColor: theme.card,
                borderColor: theme.warning,
                marginBottom: 12,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 12.5,
                fontWeight: '700',
                color: theme.textPrimary,
                marginBottom: 4,
              }}
            >
              Allow Alarms &amp; Unrestricted Battery
            </Text>
            <Text
              style={{
                fontSize: 11.5,
                color: theme.textSecondary,
                marginBottom: 10,
              }}
            >
              Android currently restricts exact alarms. Grant access so reminders fire on time.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <TouchableOpacity
                onPress={() => {
                  void openExactAlarmSettings().then(() =>
                    refreshExactAlarmStatus()
                  );
                }}
                style={{
                  paddingHorizontal: 11,
                  paddingVertical: 7,
                  borderRadius: 10,
                  backgroundColor: palette.accent,
                }}
              >
                <Text
                  style={{
                    color: palette.onAccent,
                    fontSize: 11.5,
                    fontWeight: '700',
                  }}
                >
                  Allow Alarms &amp; Reminders
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  void openBatteryOptimizationSettings();
                }}
                style={{
                  paddingHorizontal: 11,
                  paddingVertical: 7,
                  borderRadius: 10,
                  backgroundColor: theme.inputBg,
                  borderWidth: 1,
                  borderColor: theme.border,
                }}
              >
                <Text
                  style={{
                    color: theme.textSecondary,
                    fontSize: 11.5,
                    fontWeight: '700',
                  }}
                >
                  Battery Settings
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Interactive Embedded Nepali Calendar View when "Calendar" tab is active */}
        {activeTab === 'calendar' && (
          <View
            style={[
              styles.calendarCard,
              {
                backgroundColor: theme.card,
                borderColor: palette.accentBorder,
              },
            ]}
          >
            <View style={styles.calHeaderRow}>
              <TouchableOpacity
                onPress={handlePrevMonth}
                style={[styles.calNavBtn, { borderColor: theme.border }]}
                accessibilityRole="button"
                accessibilityLabel="Previous Nepali month"
              >
                <ChevronLeft size={18} color={theme.textPrimary} />
              </TouchableOpacity>

              <View style={{ alignItems: 'center' }}>
                <Text
                  style={[styles.calMonthTitle, { color: theme.textPrimary }]}
                >
                  {isBS
                    ? `${BS_MONTHS_NE[calBSMonth - 1]} ${toNepaliDigits(calBSYear)}`
                    : `${AD_MONTHS_EN[calADMonth - 1]} ${calADYear}`}
                </Text>
                <Text
                  style={[styles.calMonthSub, { color: theme.textSecondary }]}
                >
                  {isBS
                    ? `${BS_MONTHS_EN[calBSMonth - 1]} ${calBSYear} BS`
                    : 'Gregorian Calendar'}
                </Text>
              </View>

              <TouchableOpacity
                onPress={handleNextMonth}
                style={[styles.calNavBtn, { borderColor: theme.border }]}
                accessibilityRole="button"
                accessibilityLabel="Next month"
              >
                <ChevronRight size={18} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={styles.weekRow}>
              {(isBS ? WEEKDAYS_SHORT_NE : WEEKDAYS_SHORT_EN).map((w, idx) => (
                <Text
                  key={w}
                  style={[
                    styles.weekLabel,
                    {
                      color:
                        isBS && idx === 6 ? theme.expense : theme.textSecondary,
                    },
                  ]}
                >
                  {w}
                </Text>
              ))}
            </View>

            <View style={styles.calGrid}>
              {Array.from({ length: calendarGrid.leadingEmptyDays }).map(
                (_, i) => (
                  <View key={`empty_${i}`} style={styles.calCell} />
                )
              )}

              {calendarGrid.days.map((cell) => {
                const isSelected = cell.isoDate === selectedCalDateISO;
                const isToday = cell.isoDate === nptNow.isoDate;
                const count = remindersByDate[cell.isoDate] || 0;

                return (
                  <TouchableOpacity
                    key={cell.isoDate}
                    onPress={() => setSelectedCalDateISO(cell.isoDate)}
                    style={styles.calCell}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`${
                      isBS
                        ? formatBSDateNepali(adToBs(cell.isoDate), true)
                        : formatADDateFull(cell.isoDate)
                    }${count > 0 ? `, ${count} reminders` : ''}`}
                  >
                    <View
                      style={[
                        styles.calDayBox,
                        isToday && {
                          borderWidth: 1.5,
                          borderColor: palette.accent,
                        },
                        isSelected && {
                          backgroundColor: palette.accent,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.calDayText,
                          {
                            color: isSelected
                              ? palette.onAccent
                              : isBS && cell.weekday === 6
                                ? theme.expense
                                : theme.textPrimary,
                          },
                        ]}
                      >
                        {isBS ? toNepaliDigits(cell.bsDay) : String(cell.adDay)}
                      </Text>
                      {count > 0 && (
                        <View
                          style={[
                            styles.calDot,
                            {
                              backgroundColor: isSelected
                                ? palette.onAccent
                                : palette.accent,
                            },
                          ]}
                        />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View
              style={[
                styles.calSelectedBar,
                { borderTopColor: theme.divider },
              ]}
            >
              <Text
                style={[
                  styles.calSelectedText,
                  { color: theme.textPrimary },
                ]}
              >
                {isBS
                  ? formatBSDateNepali(adToBs(selectedCalDateISO), true)
                  : formatADDateFull(selectedCalDateISO)}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setEditingReminder(null);
                  setFormVisible(true);
                }}
              >
                <Text
                  style={[styles.addOnDateLink, { color: palette.accentText }]}
                >
                  + Add on this date
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Reminders List */}
        {displayedList.length === 0 ? (
          <EmptyState
            isDark={isDark}
            icon={<Bell size={22} color={palette.accent} />}
            accentColor={palette.accent}
            title="No reminders in this view"
            subtitle="Set an NPT alarm or repeating schedule so you never miss a beat."
            actionLabel="Add Reminder"
            onAction={() => {
              setEditingReminder(null);
              setFormVisible(true);
            }}
          />
        ) : (
          displayedList.map((rem) => {
            const bs = adToBs(rem.dateISO);
            const activeDateISO =
              activeTab === 'calendar' ? selectedCalDateISO : nptNow.isoDate;
            const checkedOnDate = isReminderCompletedOnDate(rem, activeDateISO);
            const cancelReasonOnDate = getReminderCancelReasonOnDate(
              rem,
              activeDateISO
            );
            const overdue =
              activeTab === 'calendar'
                ? selectedCalDateISO < nptNow.isoDate &&
                  !checkedOnDate &&
                  !cancelReasonOnDate
                : isReminderOverdue(rem);
            const isRepeating = Boolean(
              rem.recurrence && rem.recurrence !== 'none'
            );
            const priorityColor =
              rem.priority === 'High'
                ? theme.expense
                : rem.priority === 'Medium'
                ? theme.warning
                : theme.info;

            return (
              <View
                key={rem.id}
                style={[
                  styles.reminderCard,
                  {
                    backgroundColor: theme.card,
                    borderColor: overdue ? theme.expense : theme.border,
                  },
                ]}
              >
                <View style={styles.remTopRow}>
                  <TouchableOpacity
                    onPress={() =>
                      toggleReminderCompleted(rem.id, activeDateISO)
                    }
                    style={styles.checkWrap}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: checkedOnDate }}
                    accessibilityLabel={`Mark ${rem.title} as ${
                      checkedOnDate ? 'not completed' : 'completed'
                    }`}
                  >
                    {checkedOnDate ? (
                      <CheckCircle2 size={24} color={theme.income} />
                    ) : (
                      <Circle size={24} color={palette.accent} />
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.78}
                    onPress={() => {
                      setEditingReminder(rem);
                      setFormVisible(true);
                    }}
                    style={{ flex: 1 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit reminder ${rem.title}`}
                  >
                    <View style={styles.titlePriorityRow}>
                      <Text
                        style={[
                          styles.remTitle,
                          {
                            color: theme.textPrimary,
                            textDecorationLine: checkedOnDate
                              ? 'line-through'
                              : 'none',
                            opacity: checkedOnDate ? 0.65 : 1,
                          },
                        ]}
                      >
                        {rem.title}
                      </Text>

                      <View
                        style={[
                          styles.priorityBadge,
                          {
                            backgroundColor: `${priorityColor}${isDark ? '26' : '18'}`,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.priorityBadgeText,
                            { color: priorityColor },
                          ]}
                        >
                          {rem.priority}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={[
                        styles.remCategory,
                        { color: theme.textSecondary },
                      ]}
                    >
                      {rem.category}
                    </Text>

                    <View style={styles.dateTimeRow}>
                      {rem.recurrence === 'none' && (
                        <>
                          <Calendar size={12} color={palette.accent} />
                          <Text
                            style={[
                              styles.dateTimeText,
                              { color: theme.textPrimary },
                            ]}
                          >
                            {isBS
                              ? formatBSDateNepali(bs, false)
                              : formatADDateFull(rem.dateISO)}
                          </Text>
                        </>
                      )}
                      <Clock size={12} color={theme.textMuted} />
                      <Text
                        style={[
                          styles.dateTimeText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {formatTimeString(rem.timeString, settings.timeFormat)}
                        {settings.preferredCalendar === 'BS' ? ' NPT' : ''}
                      </Text>
                      {rem.recurrence !== 'none' && (
                        <View
                          style={[
                            styles.recurBadge,
                            { backgroundColor: palette.accentSoft },
                          ]}
                        >
                          <Repeat size={11} color={palette.accentText} />
                          <Text
                            style={[
                              styles.recurText,
                              { color: palette.accentText },
                            ]}
                          >
                            {formatRecurrenceLabel(rem.recurrence)}
                          </Text>
                        </View>
                      )}
                      <TouchableOpacity
                        onPress={() => {
                          void triggerImmediateReminderAlert(
                            rem,
                            settings.alarmRepeatCount || 1,
                            settings.alertVoice
                          );
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Test ${
                          rem.alertMode === 'alarm'
                            ? 'Alarm'
                            : rem.alertMode === 'vibrate'
                              ? 'Vibrate'
                              : 'Alarm and Vibrate'
                        } alert for ${rem.title}`}
                        style={[styles.recurBadge, { backgroundColor: palette.accentSoft }]}
                      >
                        {rem.alertMode === 'alarm' ? (
                          <Volume2 size={11} color={palette.accentText} />
                        ) : rem.alertMode === 'vibrate' ? (
                          <Vibrate size={11} color={palette.accentText} />
                        ) : (
                          <Bell size={11} color={palette.accentText} />
                        )}
                        <Text
                          style={[
                            styles.recurText,
                            { color: palette.accentText },
                          ]}
                        >
                          {rem.alertMode === 'alarm'
                            ? 'Alarm'
                            : rem.alertMode === 'vibrate'
                              ? 'Vibrate'
                              : 'Alarm & Vibrate'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {isRepeating && checkedOnDate && (
                      <View
                        style={[
                          styles.overdueBanner,
                          {
                            backgroundColor: theme.incomeBg,
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            borderRadius: 8,
                          },
                        ]}
                      >
                        <CheckCircle2 size={12} color={theme.income} />
                        <Text
                          style={[styles.overdueText, { color: theme.income }]}
                        >
                          Done for today • Returns to Upcoming next schedule
                        </Text>
                      </View>
                    )}

                    {cancelReasonOnDate && (
                      <View
                        style={[
                          styles.overdueBanner,
                          {
                            backgroundColor: isDark
                              ? 'rgba(230, 122, 115, 0.14)'
                              : 'rgba(169, 50, 44, 0.09)',
                            paddingHorizontal: 8,
                            paddingVertical: 5,
                            borderRadius: 8,
                          },
                        ]}
                      >
                        <XCircle size={12} color={theme.expense} />
                        <Text
                          style={[styles.overdueText, { color: theme.expense, flex: 1 }]}
                        >
                          {isRepeating ? 'Cancelled for this date' : 'Cancelled'} • Reason: {cancelReasonOnDate}
                        </Text>
                      </View>
                    )}

                    {overdue && !cancelReasonOnDate && (
                      <View style={styles.overdueBanner}>
                        <AlertTriangle size={12} color={theme.expense} />
                        <Text style={[styles.overdueText, { color: theme.expense }]}>
                          {isBS ? 'Overdue in Nepal Standard Time' : 'Overdue'}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() =>
                      setMenuTarget({
                        rem,
                        activeDateISO,
                        checkedOnDate,
                        cancelReasonOnDate,
                      })
                    }
                    style={[styles.iconBtn, { padding: 6 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Actions for reminder ${rem.title}`}
                    hitSlop={10}
                  >
                    <MoreVertical size={17} color={theme.textSecondary} />
                  </TouchableOpacity>
                </View>

                {rem.description ? (
                  <Text
                    style={[
                      styles.remDesc,
                      {
                        color: theme.textSecondary,
                        borderTopColor: theme.divider,
                      },
                    ]}
                  >
                    {rem.description}
                  </Text>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>

      {formVisible && (
        <ReminderFormModal
          visible={formVisible}
          editingReminder={editingReminder}
          initialDateISO={
            activeTab === 'calendar' ? selectedCalDateISO : nptNow.isoDate
          }
          onClose={() => {
            setFormVisible(false);
            setEditingReminder(null);
          }}
        />
      )}

      <Modal
        visible={Boolean(menuTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuTarget(null)}
      >
        <View style={[styles.cancelOverlay, { backgroundColor: theme.modalOverlay }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setMenuTarget(null)}
          />
          <View
            style={[
              styles.cancelDialog,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <View style={styles.cancelHeaderRow}>
              <Text
                style={[styles.cancelTitle, { color: theme.textPrimary, flex: 1 }]}
                numberOfLines={1}
              >
                {menuTarget?.rem.title}
              </Text>
              <TouchableOpacity
                onPress={() => setMenuTarget(null)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close actions"
              >
                <X size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={{ gap: 8, marginTop: 8 }}>
              <TouchableOpacity
                onPress={() => {
                  const target = menuTarget?.rem;
                  setMenuTarget(null);
                  if (target) {
                    setEditingReminder(target);
                    setFormVisible(true);
                  }
                }}
                style={[
                  styles.menuActionRow,
                  { backgroundColor: theme.inputBg, borderColor: theme.border },
                ]}
              >
                <Pencil size={15} color={theme.textPrimary} />
                <Text style={[styles.menuActionText, { color: theme.textPrimary }]}>
                  Edit Reminder
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  const target = menuTarget?.rem;
                  setMenuTarget(null);
                  if (target) {
                    void triggerImmediateReminderAlert(
                      target,
                      settings.alarmRepeatCount || 1,
                      settings.alertVoice
                    );
                  }
                }}
                style={[
                  styles.menuActionRow,
                  { backgroundColor: theme.inputBg, borderColor: theme.border },
                ]}
              >
                <Bell size={15} color={palette.accentText} />
                <Text style={[styles.menuActionText, { color: theme.textPrimary }]}>
                  Test Alert Sound
                </Text>
              </TouchableOpacity>

              {menuTarget?.cancelReasonOnDate ? (
                <TouchableOpacity
                  onPress={() => {
                    const m = menuTarget;
                    setMenuTarget(null);
                    if (m) {
                      void restoreCancelledReminder(m.rem.id, m.activeDateISO);
                    }
                  }}
                  style={[
                    styles.menuActionRow,
                    { backgroundColor: theme.incomeBg, borderColor: theme.income },
                  ]}
                >
                  <RotateCcw size={15} color={theme.income} />
                  <Text style={[styles.menuActionText, { color: theme.income }]}>
                    Restore Reminder
                  </Text>
                </TouchableOpacity>
              ) : !menuTarget?.checkedOnDate ? (
                <TouchableOpacity
                  onPress={() => {
                    const m = menuTarget;
                    setMenuTarget(null);
                    if (m) {
                      setCancelTarget(m.rem);
                      setCancelTargetDateISO(m.activeDateISO);
                      setCancelReason('');
                    }
                  }}
                  style={[
                    styles.menuActionRow,
                    { backgroundColor: theme.expenseBg, borderColor: theme.expense },
                  ]}
                >
                  <XCircle size={15} color={theme.expense} />
                  <Text style={[styles.menuActionText, { color: theme.expense }]}>
                    Cancel with Reason
                  </Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                onPress={() => {
                  const target = menuTarget?.rem;
                  setMenuTarget(null);
                  if (target) handleDelete(target);
                }}
                style={[
                  styles.menuActionRow,
                  { backgroundColor: theme.inputBg, borderColor: theme.border },
                ]}
              >
                <Trash2 size={15} color={theme.expense} />
                <Text style={[styles.menuActionText, { color: theme.expense }]}>
                  Delete Reminder
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(cancelTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setCancelTarget(null);
          setCancelReason('');
        }}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={[styles.cancelOverlay, { backgroundColor: theme.modalOverlay }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              setCancelTarget(null);
              setCancelReason('');
            }}
          />
          <View
            style={[
              styles.cancelDialog,
              {
                backgroundColor: theme.card,
                borderColor: theme.border,
              },
            ]}
          >
            <View style={styles.cancelHeaderRow}>
              <Text style={[styles.cancelTitle, { color: theme.textPrimary }]}>
                Reason
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setCancelTarget(null);
                  setCancelReason('');
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close reason dialog"
              >
                <X size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            {cancelTarget && (
              <Text
                style={[styles.cancelSub, { color: theme.textSecondary }]}
                numberOfLines={2}
              >
                Enter a reason to cancel &ldquo;{cancelTarget.title}&rdquo;.
              </Text>
            )}

            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <TextInput
                value={cancelReason}
                onChangeText={setCancelReason}
                placeholder="Write your reason..."
                placeholderTextColor={theme.textMuted}
                multiline
                maxLength={300}
                autoFocus
                style={[
                  styles.cancelInput,
                  {
                    backgroundColor: theme.inputBg,
                    borderColor: cancelReason.trim()
                      ? palette.accent
                      : theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />

              <View style={styles.cancelBtnsRow}>
                <TouchableOpacity
                  onPress={() => {
                    setCancelTarget(null);
                    setCancelReason('');
                  }}
                  style={[
                    styles.cancelSecondaryBtn,
                    {
                      backgroundColor: theme.inputBg,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[styles.cancelBtnText, { color: theme.textPrimary }]}
                  >
                    Back
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={!cancelReason.trim()}
                  onPress={() => {
                    if (!cancelTarget || !cancelReason.trim()) return;
                    const targetId = cancelTarget.id;
                    const targetDate = cancelTargetDateISO;
                    const reasonText = cancelReason.trim();
                    setCancelTarget(null);
                    setCancelReason('');
                    void cancelReminder(targetId, reasonText, targetDate);
                  }}
                  style={[
                    styles.cancelPrimaryBtn,
                    {
                      backgroundColor: theme.expense,
                      opacity: cancelReason.trim() ? 1 : 0.45,
                    },
                  ]}
                >
                  <Text style={[styles.cancelBtnText, { color: '#FFFFFF' }]}>
                    Cancel Reminder
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <UndoSnackbar
        visible={Boolean(deletedRemUndo)}
        message={deletedRemUndo ? `Deleted "${deletedRemUndo.title}"` : ''}
        isDark={isDark}
        onUndo={() => {
          void handleUndoDeleteRem();
        }}
        onDismiss={() => setDeletedRemUndo(null)}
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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  heroTabsCard: {
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    marginBottom: 12,
    elevation: 4,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
  },
  heroStatsRow: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 11,
  },
  heroStatGlass: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
  heroStatNum: {
    fontSize: 19,
    fontWeight: '700',
  },
  heroStatLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    color: 'rgba(248, 250, 252, 0.7)',
  },
  calendarCard: {
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  calHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calNavBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calMonthTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  calMonthSub: {
    fontSize: 11,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekLabel: {
    width: '14.285%',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calCell: {
    width: '14.285%',
    aspectRatio: 1,
    padding: 2,
  },
  calDayBox: {
    flex: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDayText: {
    fontSize: 13,
    fontWeight: '700',
  },
  calDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginTop: 2,
  },
  calSelectedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  calSelectedText: {
    fontSize: 13,
    fontWeight: '700',
  },
  addOnDateLink: {
    fontSize: 12,
    fontWeight: '600',
  },
  reminderCard: {
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    marginBottom: 10,
  },
  remTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  checkWrap: {
    marginTop: 2,
  },
  titlePriorityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  remTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  priorityBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  remCategory: {
    fontSize: 12,
    marginTop: 2,
  },
  dateTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  dateTimeText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  recurBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  recurText: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  overdueBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  overdueText: {
    fontSize: 11,
    fontWeight: '700',
  },
  actionsCol: {
    gap: 8,
    alignItems: 'flex-end',
  },
  cancelChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  cancelChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  menuActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  menuActionText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  cancelOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  cancelDialog: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  cancelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  cancelTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  cancelSub: {
    fontSize: 13,
    marginBottom: 12,
    lineHeight: 18,
  },
  cancelInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    minHeight: 84,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  cancelBtnsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  cancelSecondaryBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  cancelPrimaryBtn: {
    flex: 1.4,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  iconBtn: {
    padding: 3,
  },
  remDesc: {
    fontSize: 12,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
  },
});
