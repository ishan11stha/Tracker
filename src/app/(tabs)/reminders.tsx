import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  ScrollView,
  StyleSheet,
  Text,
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
  Plus,
  Repeat,
  Trash2,
  Vibrate,
  Volume2,
} from 'lucide-react-native';
import { useVaultStore } from '../../store/useVaultStore';
import { getSectionPalette, getThemeColors } from '../../theme/colors';
import { LAYOUT } from '../../theme/layout';
import {
  BS_MONTHS_EN,
  BS_MONTHS_NE,
  WEEKDAYS_SHORT_NE,
  adToBs,
  buildBSMonthGrid,
  formatBSDateNepali,
  formatTimeString,
  toNepaliDigits,
} from '../../utils/nepaliDate';
import { useCurrentNPT } from '../../hooks/useCurrentNPT';
import {
  ReminderItem,
  formatRecurrenceLabel,
  isReminderCompletedOnDate,
  isReminderScheduledOnDate,
} from '../../types';
import { ReminderFormModal } from '../../components/modals/ReminderFormModal';
import { triggerImmediateReminderAlert } from '../../utils/notifications';
import { compareRemindersByNextOccurrence } from '../../utils/dateRecurrence';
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
    removeReminder,
  } = useVaultStore(
    useShallow((s) => ({
      settings: s.settings,
      reminders: s.reminders,
      addReminder: s.addReminder,
      toggleReminderCompleted: s.toggleReminderCompleted,
      removeReminder: s.removeReminder,
    }))
  );
  const isDark = settings.theme === 'dark';
  const theme = getThemeColors(isDark);
  const palette = getSectionPalette('reminders', isDark);

  const nptNow = useCurrentNPT();
  const currentTime24 = `${String(nptNow.hours).padStart(2, '0')}:${String(
    nptNow.minutes
  ).padStart(2, '0')}`;
  const nowAnchor = useMemo(
    () => new Date(),
    [nptNow.isoDate, nptNow.hours, nptNow.minutes]
  );
  const todayBS = useMemo(() => adToBs(nptNow.isoDate), [nptNow.isoDate]);

  const [activeTab, setActiveTab] = useState<ReminderTabKey>('upcoming');
  const [formVisible, setFormVisible] = useState(false);
  const [editingReminder, setEditingReminder] =
    useState<ReminderItem | null>(null);

  // Calendar view state
  const [calBSYear, setCalBSYear] = useState(todayBS.year);
  const [calBSMonth, setCalBSMonth] = useState(todayBS.month);
  const [selectedCalDateISO, setSelectedCalDateISO] = useState(nptNow.isoDate);

  const isReminderOverdue = (r: ReminderItem) => {
    if (r.isCompleted) return false;
    // Repeating alarms (Everyday / Weekdays) roll forward automatically and are never overdue
    if (r.recurrence && r.recurrence !== 'none') return false;
    if (r.dateISO < nptNow.isoDate) return true;
    if (r.dateISO === nptNow.isoDate && r.timeString < currentTime24)
      return true;
    return false;
  };

  const categorized = useMemo(() => {
    const upcoming: ReminderItem[] = [];
    const overdue: ReminderItem[] = [];
    const completed: ReminderItem[] = [];

    for (const r of reminders) {
      if (isReminderCompletedOnDate(r, nptNow.isoDate)) {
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
  }, [reminders, nptNow.isoDate, currentTime24, nowAnchor]);

  const displayedList = useMemo(() => {
    if (activeTab === 'upcoming') return categorized.upcoming;
    if (activeTab === 'overdue') return categorized.overdue;
    if (activeTab === 'completed') return categorized.completed;
    return reminders
      .filter((r) => isReminderScheduledOnDate(r, selectedCalDateISO))
      .sort((a, b) => a.timeString.localeCompare(b.timeString));
  }, [activeTab, categorized, reminders, selectedCalDateISO]);

  // BS Calendar grid for Calendar View tab
  const calendarGrid = useMemo(
    () => buildBSMonthGrid(calBSYear, calBSMonth),
    [calBSYear, calBSMonth]
  );

  const remindersByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of reminders) {
      map[r.dateISO] = (map[r.dateISO] || 0) + 1;
    }
    return map;
  }, [reminders]);

  const handlePrevMonth = () => {
    if (calBSMonth === 1) {
      setCalBSYear((y) => Math.max(2000, y - 1));
      setCalBSMonth(12);
    } else {
      setCalBSMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calBSMonth === 12) {
      setCalBSYear((y) => Math.min(2099, y + 1));
      setCalBSMonth(1);
    } else {
      setCalBSMonth((m) => m + 1);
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
            <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>
              Reminders
            </Text>
            <Text
              style={[styles.screenSubtitle, { color: theme.textMuted }]}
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
            <Plus size={15} color={palette.onAccent} strokeWidth={2.5} />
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
                  backgroundColor: '#F8FAFC',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                },
              ]}
            >
              <Text
                style={[
                  styles.heroStatNum,
                  { color: isDark ? '#FB923C' : '#EA580C' },
                ]}
              >
                {categorized.upcoming.length}
              </Text>
              <Text
                style={[
                  styles.heroStatLabel,
                  { color: isDark ? 'rgba(248, 250, 252, 0.68)' : '#475569' },
                ]}
              >
                Upcoming
              </Text>
            </View>
            <View
              style={[
                styles.heroStatGlass,
                !isDark && {
                  backgroundColor: '#F8FAFC',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                },
              ]}
            >
              <Text
                style={[
                  styles.heroStatNum,
                  { color: isDark ? '#FB7185' : '#DC2626' },
                ]}
              >
                {categorized.overdue.length}
              </Text>
              <Text
                style={[
                  styles.heroStatLabel,
                  { color: isDark ? 'rgba(248, 250, 252, 0.68)' : '#475569' },
                ]}
              >
                Overdue
              </Text>
            </View>
            <View
              style={[
                styles.heroStatGlass,
                !isDark && {
                  backgroundColor: '#F8FAFC',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                },
              ]}
            >
              <Text
                style={[
                  styles.heroStatNum,
                  { color: isDark ? '#34D399' : '#059669' },
                ]}
              >
                {categorized.completed.length}
              </Text>
              <Text
                style={[
                  styles.heroStatLabel,
                  { color: isDark ? 'rgba(248, 250, 252, 0.68)' : '#475569' },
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
                  {BS_MONTHS_NE[calBSMonth - 1]} {toNepaliDigits(calBSYear)}
                </Text>
                <Text
                  style={[styles.calMonthSub, { color: theme.textSecondary }]}
                >
                  {BS_MONTHS_EN[calBSMonth - 1]} {calBSYear} BS
                </Text>
              </View>

              <TouchableOpacity
                onPress={handleNextMonth}
                style={[styles.calNavBtn, { borderColor: theme.border }]}
                accessibilityRole="button"
                accessibilityLabel="Next Nepali month"
              >
                <ChevronRight size={18} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>

            <View style={styles.weekRow}>
              {WEEKDAYS_SHORT_NE.map((w, idx) => (
                <Text
                  key={w}
                  style={[
                    styles.weekLabel,
                    { color: idx === 6 ? '#DC2626' : theme.textSecondary },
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
                    accessibilityLabel={`${formatBSDateNepali(
                      adToBs(cell.isoDate),
                      true
                    )}${count > 0 ? `, ${count} reminders` : ''}`}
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
                              : cell.weekday === 6
                              ? isDark
                                ? '#F87171'
                                : '#DC2626'
                              : theme.textPrimary,
                          },
                        ]}
                      >
                        {toNepaliDigits(cell.bsDay)}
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
                {formatBSDateNepali(adToBs(selectedCalDateISO), true)}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setEditingReminder(null);
                  setFormVisible(true);
                }}
              >
                <Text
                  style={[styles.addOnDateLink, { color: palette.accent }]}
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
            const overdue = isReminderOverdue(rem);
            const isRepeating = Boolean(
              rem.recurrence && rem.recurrence !== 'none'
            );
            const checkedToday = isReminderCompletedOnDate(rem, nptNow.isoDate);
            const priorityColor =
              rem.priority === 'High'
                ? isDark
                  ? '#F87171'
                  : '#DC2626'
                : rem.priority === 'Medium'
                ? isDark
                  ? '#FBBF24'
                  : '#B45309'
                : isDark
                ? '#60A5FA'
                : '#1D4ED8';

            return (
              <View
                key={rem.id}
                style={[
                  styles.reminderCard,
                  {
                    backgroundColor: theme.card,
                    borderColor: overdue
                      ? isDark
                        ? '#EF4444'
                        : '#FCA5A5'
                      : theme.border,
                  },
                ]}
              >
                <View style={styles.remTopRow}>
                  <TouchableOpacity
                    onPress={() =>
                      toggleReminderCompleted(rem.id, nptNow.isoDate)
                    }
                    style={styles.checkWrap}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: checkedToday }}
                    accessibilityLabel={`Mark ${rem.title} as ${
                      checkedToday ? 'not completed' : 'completed'
                    }`}
                  >
                    {checkedToday ? (
                      <CheckCircle2 size={24} color="#16A34A" />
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
                            textDecorationLine: checkedToday
                              ? 'line-through'
                              : 'none',
                            opacity: checkedToday ? 0.65 : 1,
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
                            {formatBSDateNepali(bs, false)}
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
                        <View style={styles.recurBadge}>
                          <Repeat size={11} color={palette.accent} />
                          <Text
                            style={[
                              styles.recurText,
                              { color: palette.accent },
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
                            settings.alarmRepeatCount || 1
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
                        style={styles.recurBadge}
                      >
                        {rem.alertMode === 'alarm' ? (
                          <Volume2 size={11} color={palette.accent} />
                        ) : rem.alertMode === 'vibrate' ? (
                          <Vibrate size={11} color={palette.accent} />
                        ) : (
                          <Bell size={11} color={palette.accent} />
                        )}
                        <Text
                          style={[
                            styles.recurText,
                            { color: palette.accent },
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

                    {isRepeating && checkedToday && (
                      <View
                        style={[
                          styles.overdueBanner,
                          {
                            backgroundColor: isDark
                              ? 'rgba(16, 185, 129, 0.14)'
                              : '#ECFDF5',
                          },
                        ]}
                      >
                        <CheckCircle2 size={12} color="#16A34A" />
                        <Text
                          style={[styles.overdueText, { color: '#16A34A' }]}
                        >
                          Done for today • Returns to Upcoming next schedule
                        </Text>
                      </View>
                    )}

                    {overdue && (
                      <View style={styles.overdueBanner}>
                        <AlertTriangle size={12} color="#DC2626" />
                        <Text style={styles.overdueText}>
                          Overdue in Nepal Standard Time
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>

                  <View style={styles.actionsCol}>
                    <TouchableOpacity
                      onPress={() => handleDelete(rem)}
                      style={styles.iconBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete reminder ${rem.title}`}
                      hitSlop={10}
                    >
                      <Trash2 size={15} color="#DC2626" />
                    </TouchableOpacity>
                  </View>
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
    fontWeight: '900',
  },
  screenSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  heroTabsCard: {
    borderRadius: 22,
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
    fontWeight: '900',
  },
  heroStatLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    color: 'rgba(248, 250, 252, 0.7)',
  },
  tabsContainer: {
    flexDirection: 'row',
    borderRadius: 999,
    padding: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    gap: 2,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabButtonActive: {
    backgroundColor: '#FFFFFF',
  },
  tabButtonText: {
    fontSize: 11.5,
    fontWeight: '800',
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
    fontWeight: '800',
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
    fontWeight: '800',
  },
  emptyCard: {
    borderRadius: 18,
    padding: 26,
    borderWidth: 1,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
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
    fontWeight: '800',
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  priorityBadgeText: {
    fontSize: 11,
    fontWeight: '800',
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
  },
  recurBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#FFEDD5',
  },
  recurText: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'capitalize',
  },
  overdueBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  overdueText: {
    color: '#DC2626',
    fontSize: 11,
    fontWeight: '700',
  },
  actionsCol: {
    gap: 10,
    alignItems: 'center',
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
