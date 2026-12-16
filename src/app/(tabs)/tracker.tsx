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
  Activity,
  Calendar,
  CheckCircle2,
  Circle,
  Flame,
  Plus,
  Trash2,
} from 'lucide-react-native';
import { useVaultStore } from '../../store/useVaultStore';
import { getSectionPalette, getThemeColors } from '../../theme/colors';
import { LAYOUT } from '../../theme/layout';
import {
  AD_MONTHS_EN,
  BS_MONTHS_NE,
  adToBs,
  formatADDateFull,
  formatBSDateNepali,
  toNepaliDigits,
} from '../../utils/nepaliDate';
import { useCurrentNPT } from '../../hooks/useCurrentNPT';
import {
  ACTIVITY_CATEGORIES,
  ActivityRecord,
  isActivityCompletedOnDate,
  isActivityScheduledOnDate,
} from '../../types';
import {
  computeHabitStreak,
  getRecentDatesISO,
} from '../../utils/dateRecurrence';
import { ActivityFormModal } from '../../components/modals/ActivityFormModal';
import { NepaliCalendarModal } from '../../components/modals/NepaliCalendarModal';
import {
  HeroCard,
  HeroPillTabs,
} from '../../components/ui/HeroCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { UndoSnackbar } from '../../components/ui/UndoSnackbar';

const TRACKER_VIEW_TABS = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
] as const;

export default function ActivityTrackerScreen() {
  const {
    settings,
    activities,
    addActivity,
    toggleActivityStatus,
    removeActivity,
  } = useVaultStore(
    useShallow((s) => ({
      settings: s.settings,
      activities: s.activities,
      addActivity: s.addActivity,
      toggleActivityStatus: s.toggleActivityStatus,
      removeActivity: s.removeActivity,
    }))
  );
  const isDark = settings.theme === 'dark';
  const theme = getThemeColors(isDark);
  const palette = getSectionPalette('tracker', isDark);

  const nptToday = useCurrentNPT();
  const [viewMode, setViewMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [selectedDateISO, setSelectedDateISO] = useState(nptToday.isoDate);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [showCalendar, setShowCalendar] = useState(false);

  const [formVisible, setFormVisible] = useState(false);
  const [editingActivity, setEditingActivity] =
    useState<ActivityRecord | null>(null);

  const selectedBS = useMemo(() => adToBs(selectedDateISO), [selectedDateISO]);

  // Compute Sunday–Saturday week bounds containing selectedDateISO
  const weekBounds = useMemo(() => {
    const [y, m, d] = selectedDateISO.split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d));
    const weekday = utcDate.getUTCDay(); // 0 = Sunday
    const startUTC = new Date(utcDate.getTime() - weekday * 86400000);
    const endUTC = new Date(startUTC.getTime() + 6 * 86400000);
    const fmt = (dt: Date) =>
      `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
        dt.getUTCDate()
      ).padStart(2, '0')}`;
    return { startISO: fmt(startUTC), endISO: fmt(endUTC) };
  }, [selectedDateISO]);

  const filteredActivities = useMemo(() => {
    return activities.filter((act) => {
      if (selectedCategory !== 'All' && act.category !== selectedCategory) {
        return false;
      }
      if (viewMode === 'daily') {
        return isActivityScheduledOnDate(act, selectedDateISO);
      }
      if (act.repeat === 'everyday' || act.repeat === 'weekdays') {
        return true;
      }
      if (viewMode === 'weekly') {
        return (
          act.dateISO >= weekBounds.startISO && act.dateISO <= weekBounds.endISO
        );
      }
      if (settings.preferredCalendar === 'BS') {
        const bs = adToBs(act.dateISO);
        return bs.year === selectedBS.year && bs.month === selectedBS.month;
      }
      return act.dateISO.slice(0, 7) === selectedDateISO.slice(0, 7);
    });
  }, [
    activities,
    viewMode,
    selectedDateISO,
    weekBounds,
    selectedBS,
    selectedCategory,
    settings.preferredCalendar,
  ]);

  const summary = useMemo(() => {
    const total = filteredActivities.length;
    const completed = filteredActivities.filter((a) =>
      isActivityCompletedOnDate(a, selectedDateISO)
    ).length;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, rate };
  }, [filteredActivities, selectedDateISO]);

  const markedDates = useMemo(() => {
    const map: Record<string, { count: number; color: string }> = {};
    for (const a of activities) {
      const dates = new Set<string>([a.dateISO, ...(a.completedDates || [])]);
      for (const iso of dates) {
        if (!map[iso]) {
          map[iso] = { count: 0, color: palette.accent };
        }
        map[iso].count += 1;
      }
    }
    return map;
  }, [activities, palette.accent]);

  const [deletedActUndo, setDeletedActUndo] = useState<ActivityRecord | null>(
    null
  );

  const handleDelete = (act: ActivityRecord) => {
    setDeletedActUndo(act);
    void removeActivity(act.id);
  };

  const handleUndoDeleteAct = async () => {
    const a = deletedActUndo;
    if (!a) return;
    setDeletedActUndo(null);
    await addActivity({
      title: a.title,
      description: a.description,
      category: a.category,
      dateISO: a.dateISO,
      timeString: a.timeString,
      numericValue: a.numericValue,
      unit: a.unit,
      status: a.status,
      repeat: a.repeat,
      completedDates: a.completedDates,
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
              Tracker
            </Text>
            <Text
              style={[styles.screenSubtitle, { color: theme.textSecondary }]}
              numberOfLines={1}
            >
              Daily habits & progress
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              setEditingActivity(null);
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

        {/* Overview Hero Card: Daily/Weekly/Monthly + Date + Progress Bar */}
        <HeroCard isDark={isDark}>
          <HeroPillTabs
            options={TRACKER_VIEW_TABS}
            value={viewMode}
            onChange={setViewMode}
            isDark={isDark}
            style={styles.viewModeToggle}
          />

          <TouchableOpacity
            onPress={() => setShowCalendar(true)}
            style={styles.dateTapArea}
            accessibilityRole="button"
            accessibilityLabel="Select date"
          >
            <Calendar size={16} color={theme.warning} />
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.activeDateMain,
                  { color: theme.textPrimary },
                ]}
                numberOfLines={1}
              >
                {viewMode === 'daily'
                  ? settings.preferredCalendar === 'BS'
                    ? formatBSDateNepali(selectedBS, false)
                    : formatADDateFull(selectedDateISO)
                  : viewMode === 'weekly'
                    ? settings.preferredCalendar === 'BS'
                      ? `${formatBSDateNepali(adToBs(weekBounds.startISO), false)} – ${formatBSDateNepali(
                          adToBs(weekBounds.endISO),
                          false
                        )}`
                      : `${weekBounds.startISO} – ${weekBounds.endISO}`
                    : settings.preferredCalendar === 'BS'
                      ? `${BS_MONTHS_NE[selectedBS.month - 1]} ${toNepaliDigits(
                          selectedBS.year
                        )}`
                      : `${AD_MONTHS_EN[Number(selectedDateISO.slice(5, 7)) - 1]} ${selectedDateISO.slice(0, 4)}`}
              </Text>
              <Text
                style={[
                  styles.activeDateSub,
                  { color: theme.textMuted },
                ]}
                numberOfLines={1}
              >
                {viewMode === 'weekly'
                  ? `${weekBounds.startISO} to ${weekBounds.endISO}`
                  : formatADDateFull(selectedDateISO)}
              </Text>
            </View>
          </TouchableOpacity>

          {/* Progress Bar */}
          <View style={styles.progressSection}>
            <View style={styles.progressHeader}>
              <Text
                style={[
                  styles.progressLabel,
                  { color: theme.textMuted },
                ]}
              >
                {summary.completed} of {summary.total} done
                {summary.total > 0 && summary.completed < summary.total && summary.completed > 0
                  ? ' • Back on track'
                  : ''}
              </Text>
              <Text
                style={[
                  styles.progressPct,
                  { color: theme.warning, fontVariant: ['tabular-nums'] },
                ]}
              >
                {summary.rate}%
              </Text>
            </View>
            <View
              style={[
                styles.progressTrack,
                { backgroundColor: theme.surfaceContainerHigh },
              ]}
            >
              <View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: isDark ? '#E5A94E' : '#8E520E',
                    width: `${summary.rate}%`,
                  },
                ]}
              />
            </View>
          </View>
        </HeroCard>

        {/* Simple 5-Option Category Filter Row */}
        <View style={styles.filterRow}>
          {['All', ...ACTIVITY_CATEGORIES].map((cat) => {
            const active = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                onPress={() => setSelectedCategory(cat)}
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
                    { color: active ? palette.onAccent : theme.textSecondary },
                  ]}
                >
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Activity List */}
        {filteredActivities.length === 0 ? (
          <EmptyState
            isDark={isDark}
            icon={<Activity size={22} color={palette.accent} />}
            accentColor={palette.accent}
            title="No habits logged"
            subtitle="Create a daily habit or log an activity to track your consistency."
            actionLabel="Add Habit"
            onAction={() => {
              setEditingActivity(null);
              setFormVisible(true);
            }}
          />
        ) : (
          (() => {
            const last7Days = getRecentDatesISO(selectedDateISO, 7);
            return filteredActivities.map((act) => {
              const isCompleted = isActivityCompletedOnDate(
                act,
                selectedDateISO
              );
              const isRepeating = act.repeat === 'everyday' || act.repeat === 'weekdays';
              const repeatTag =
                act.repeat === 'everyday'
                  ? 'Everyday'
                  : act.repeat === 'weekdays'
                    ? 'Sun–Fri'
                    : null;
              const streak = isRepeating
                ? computeHabitStreak(act.completedDates, selectedDateISO)
                : 0;
              return (
                <View
                  key={act.id}
                  style={[
                    styles.activityCard,
                    { backgroundColor: theme.card, borderColor: theme.border },
                  ]}
                >
                  <TouchableOpacity
                    onPress={() => toggleActivityStatus(act.id, selectedDateISO)}
                    style={styles.checkBtn}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isCompleted }}
                  >
                    {isCompleted ? (
                      <CheckCircle2 size={22} color={palette.accent} />
                    ) : (
                      <Circle size={22} color={theme.textMuted} />
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => {
                      setEditingActivity(act);
                      setFormVisible(true);
                    }}
                    style={{ flex: 1 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${act.title}`}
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
                          styles.activityTitle,
                          {
                            color: theme.textPrimary,
                            flexShrink: 1,
                            textDecorationLine: isCompleted
                              ? 'line-through'
                              : 'none',
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {act.title}
                      </Text>
                      {streak > 0 && (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 2,
                            paddingHorizontal: 6,
                            paddingVertical: 1.5,
                            borderRadius: 10,
                            backgroundColor: isDark
                              ? 'rgba(232, 200, 178, 0.14)'
                              : '#F1E9E3',
                          }}
                        >
                          <Flame
                            size={11}
                            color={isDark ? '#E87E6B' : '#B8432E'}
                          />
                          <Text
                            style={{
                              fontSize: 10.5,
                              fontWeight: '600',
                              color: isDark ? '#E87E6B' : '#B8432E',
                              fontVariant: ['tabular-nums'],
                            }}
                          >
                            {streak}d
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text
                      style={[styles.activityMeta, { color: theme.textMuted }]}
                    >
                      {act.category} • {act.numericValue} {act.unit}
                      {repeatTag ? ` • ${repeatTag}` : ''}
                    </Text>
                    {isRepeating && (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          marginTop: 6,
                        }}
                      >
                        {last7Days.map((dayISO) => {
                          const doneDay = isActivityCompletedOnDate(act, dayISO);
                          return (
                            <View
                              key={dayISO}
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: 4,
                                backgroundColor: doneDay
                                  ? palette.accent
                                  : isDark
                                    ? '#2A2E37'
                                    : theme.surfaceContainerHigh,
                              }}
                            />
                          );
                        })}
                      </View>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleDelete(act)}
                    style={styles.iconBtn}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${act.title}`}
                  >
                    <Trash2 size={15} color={theme.expense} />
                  </TouchableOpacity>
                </View>
              );
            });
          })()
        )}
      </ScrollView>

      {formVisible && (
        <ActivityFormModal
          visible={formVisible}
          editingActivity={editingActivity}
          initialDateISO={selectedDateISO}
          onClose={() => {
            setFormVisible(false);
            setEditingActivity(null);
          }}
        />
      )}

      {showCalendar && (
        <NepaliCalendarModal
          visible={showCalendar}
          selectedDateISO={selectedDateISO}
          onSelectDate={(iso) => setSelectedDateISO(iso)}
          onClose={() => setShowCalendar(false)}
          accentColor={palette.accent}
          title="Select Date"
          markedDates={markedDates}
        />
      )}

      <UndoSnackbar
        visible={Boolean(deletedActUndo)}
        message={deletedActUndo ? `Deleted "${deletedActUndo.title}"` : ''}
        isDark={isDark}
        onUndo={() => {
          void handleUndoDeleteAct();
        }}
        onDismiss={() => setDeletedActUndo(null)}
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
  overviewCard: {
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
  dateTapArea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 11,
  },
  activeDateMain: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  activeDateSub: {
    fontSize: 11.5,
    marginTop: 1,
    color: 'rgba(248, 250, 252, 0.65)',
  },
  viewModeToggle: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 10,
    marginBottom: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  viewModeBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    alignItems: 'center',
  },
  viewModeBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  viewModeText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  progressSection: {
    gap: 7,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(248, 250, 252, 0.72)',
  },
  progressPct: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#8E520E',
  },
  progressTrack: {
    height: 8,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  progressFill: {
    height: '100%',
    borderRadius: 10,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 6.5,
    borderRadius: 10,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyCard: {
    borderRadius: 18,
    padding: 24,
    borderWidth: 1,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
  },
  activityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    marginBottom: 10,
    gap: 11,
  },
  checkBtn: {
    padding: 2,
  },
  activityTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  activityMeta: {
    fontSize: 11.5,
    marginTop: 2,
  },
  actionsGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  iconBtn: {
    padding: 6,
    borderRadius: 8,
  },
});
