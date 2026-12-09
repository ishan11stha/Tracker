import React, { useMemo } from 'react';
import {
  LayoutAnimation,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import {
  Activity,
  BookOpen,
  Briefcase,
  Check,
  Droplets,
  Flame,
  Footprints,
  Heart,
  Moon,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import {
  ActivityRecord,
  isActivityCompletedOnDate,
  isActivityScheduledOnDate,
} from '../../types';
import { getThemeColors } from '../../theme/colors';
import {
  AD_MONTHS_SHORT,
  WEEKDAYS_SHORT_EN,
  adToBs,
  formatBSDateNepali,
} from '../../utils/nepaliDate';
import { addDaysToISO } from '../../utils/dateRecurrence';
import { triggerLightHaptic } from '../../utils/haptics';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface DailyHabitsCardProps {
  allActivities: ActivityRecord[];
  dayActivities: ActivityRecord[];
  selectedDateISO: string;
  todayISO: string;
  preferredCalendar: 'BS' | 'AD';
  isDark: boolean;
  onSelectDate: (iso: string) => void;
  onToggleHabit: (id: string, dateISO: string) => void;
  onEditHabit: (act: ActivityRecord) => void;
  onDeleteHabit: (act: ActivityRecord) => void;
  onAddHabit?: () => void;
}

const WEEK_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

/** Picks a crisp contextual icon based on habit title or category. */
function renderHabitIcon(
  act: ActivityRecord,
  color: string,
  size = 18
): React.ReactNode {
  const text = `${act.title} ${act.category}`.toLowerCase();
  if (/water|hydrat|drink|glass/.test(text)) {
    return <Droplets size={size} color={color} strokeWidth={2} />;
  }
  if (/read|book|study|learn|course/.test(text)) {
    return <BookOpen size={size} color={color} strokeWidth={2} />;
  }
  if (/walk|step|run|jog|gym|workout|fitness|exercise/.test(text)) {
    return <Footprints size={size} color={color} strokeWidth={2} />;
  }
  if (/sleep|phone|night|bed|meditat|mindful|rest/.test(text)) {
    return <Moon size={size} color={color} strokeWidth={2} />;
  }
  if (/health|med|vitamin|doctor|yoga/.test(text)) {
    return <Heart size={size} color={color} strokeWidth={2} />;
  }
  if (/work|code|office|project|meet|focus/.test(text)) {
    return <Briefcase size={size} color={color} strokeWidth={2} />;
  }
  if (/personal|journal|clean|plan/.test(text)) {
    return <Sparkles size={size} color={color} strokeWidth={2} />;
  }
  return <Activity size={size} color={color} strokeWidth={2} />;
}

/** Builds an SVG pie-wedge path from startDeg to endDeg (0 = 12 o'clock, clockwise). */
function describePieSlice(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(toRad(startDeg));
  const y1 = cy + r * Math.sin(toRad(startDeg));
  const x2 = cx + r * Math.cos(toRad(endDeg));
  const y2 = cy + r * Math.sin(toRad(endDeg));
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

/**
 * Renders the animated-feel SVG pie-slice progress circle for the active day:
 * - 0/N done: outlined circle with subtle N-slice divider lines
 * - k/N done: fills k pie slices in emerald with crisp divider hairlines
 * - N/N done: solid emerald circle with white checkmark inside an outer ring
 */
function DayProgressCircle({
  total,
  completed,
  isSelected,
  isFuture,
  isDark,
}: {
  total: number;
  completed: number;
  isSelected: boolean;
  isFuture: boolean;
  isDark: boolean;
}) {
  const size = 34;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 15.5;
  const innerR = isSelected ? 12.2 : 14;
  const green = isDark ? '#4CC38A' : '#1B6B4A';
  const onGreen = isDark ? '#082016' : '#FFFFFF';
  const emptyFill = isDark ? '#232832' : '#ECEEF1';
  const dividerColor = isDark ? '#16181D' : '#FFFFFF';
  const ringStroke = isDark ? '#E5E7EB' : '#1C1E1C';
  const spokeColor = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(28,30,28,0.14)';

  const allDone = total > 0 && completed >= total;

  if (allDone) {
    return (
      <View style={styles.dayCircleWrap}>
        <Svg width={size} height={size}>
          {isSelected ? (
            <Circle
              cx={cx}
              cy={cy}
              r={outerR}
              fill="none"
              stroke={ringStroke}
              strokeWidth={1.6}
            />
          ) : null}
          <Circle cx={cx} cy={cy} r={innerR} fill={green} />
        </Svg>
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <View style={styles.centerCheck}>
            <Check size={14} color={onGreen} strokeWidth={3} />
          </View>
        </View>
      </View>
    );
  }

  if (!isSelected) {
    return (
      <View style={styles.dayCircleWrap}>
        <Svg width={size} height={size}>
          <Circle
            cx={cx}
            cy={cy}
            r={innerR}
            fill={emptyFill}
            opacity={isFuture ? 0.55 : 0.9}
          />
          {!isFuture && total > 0 && completed > 0 ? (
            <Path
              d={describePieSlice(
                cx,
                cy,
                innerR,
                0,
                Math.min(359.9, (completed / total) * 360)
              )}
              fill={green}
              opacity={0.75}
            />
          ) : null}
        </Svg>
      </View>
    );
  }

  // Selected day (incomplete): outer dark ring + N pie slices
  const slices = Math.max(1, Math.min(total, 8));
  const filledSlices =
    total > 0 ? Math.round((completed / total) * slices) : 0;
  const stepDeg = 360 / slices;

  return (
    <View style={styles.dayCircleWrap}>
      <Svg width={size} height={size}>
        <Circle
          cx={cx}
          cy={cy}
          r={outerR}
          fill="none"
          stroke={ringStroke}
          strokeWidth={1.6}
        />
        <Circle cx={cx} cy={cy} r={innerR} fill={emptyFill} />
        {filledSlices > 0 && filledSlices < slices ? (
          <Path
            d={describePieSlice(cx, cy, innerR, 0, filledSlices * stepDeg)}
            fill={green}
          />
        ) : null}
        {slices > 1
          ? Array.from({ length: slices }).map((_, idx) => {
              const rad = ((idx * stepDeg - 90) * Math.PI) / 180;
              const x2 = cx + innerR * Math.cos(rad);
              const y2 = cy + innerR * Math.sin(rad);
              return (
                <Line
                  key={idx}
                  x1={cx}
                  y1={cy}
                  x2={x2}
                  y2={y2}
                  stroke={filledSlices > 0 ? dividerColor : spokeColor}
                  strokeWidth={1.4}
                />
              );
            })
          : null}
      </Svg>
    </View>
  );
}

/** Computes Monday–Sunday ISO dates for the week containing `anchorISO`. */
function getMondayWeekDates(anchorISO: string): string[] {
  const [y, m, d] = anchorISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun, 1=Mon...6=Sat
  const offsetToMon = day === 0 ? -6 : 1 - day;
  const monISO = addDaysToISO(anchorISO, offsetToMon);
  return Array.from({ length: 7 }, (_, i) => addDaysToISO(monISO, i));
}

function formatCompactHeaderDate(
  iso: string,
  preferredCalendar: 'BS' | 'AD'
): string {
  if (preferredCalendar === 'BS') {
    return formatBSDateNepali(adToBs(iso), false);
  }
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const wk = WEEKDAYS_SHORT_EN[dt.getUTCDay()];
  const mon = AD_MONTHS_SHORT[m - 1];
  return `${wk}, ${mon} ${d}`;
}

export const DailyHabitsCard: React.FC<DailyHabitsCardProps> = ({
  allActivities,
  dayActivities,
  selectedDateISO,
  todayISO,
  preferredCalendar,
  isDark,
  onSelectDate,
  onToggleHabit,
  onEditHabit,
  onDeleteHabit,
  onAddHabit,
}) => {
  const theme = getThemeColors(isDark);
  const green = isDark ? '#4CC38A' : '#1B6B4A';
  const onGreen = isDark ? '#082016' : '#FFFFFF';
  const flameLit = isDark ? '#FB923C' : '#EA580C';

  const pendingHabits = useMemo(
    () =>
      dayActivities.filter(
        (act) => !isActivityCompletedOnDate(act, selectedDateISO)
      ),
    [dayActivities, selectedDateISO]
  );

  const doneHabits = useMemo(
    () =>
      dayActivities.filter((act) =>
        isActivityCompletedOnDate(act, selectedDateISO)
      ),
    [dayActivities, selectedDateISO]
  );

  const totalCount = dayActivities.length;
  const doneCount = doneHabits.length;
  const allDone = totalCount > 0 && doneCount === totalCount;

  // Weekly M T W T F S S completion states
  const weekDays = useMemo(() => {
    const dates = getMondayWeekDates(selectedDateISO);
    return dates.map((iso, idx) => {
      const scheduled = allActivities.filter((a) =>
        isActivityScheduledOnDate(a, iso)
      );
      const completed = scheduled.filter((a) =>
        isActivityCompletedOnDate(a, iso)
      ).length;
      return {
        iso,
        letter: WEEK_LETTERS[idx],
        total: scheduled.length,
        completed,
        isSelected: iso === selectedDateISO,
        isFuture: iso > todayISO,
      };
    });
  }, [allActivities, selectedDateISO, todayISO]);

  // Overall consecutive perfect-day streak up through todayISO
  const overallStreak = useMemo(() => {
    if (allActivities.length === 0) return 0;
    const isDayComplete = (iso: string): boolean => {
      const scheduled = allActivities.filter((a) =>
        isActivityScheduledOnDate(a, iso)
      );
      if (scheduled.length === 0) return false;
      return scheduled.every((a) => isActivityCompletedOnDate(a, iso));
    };

    let streak = 0;
    let cursor = addDaysToISO(todayISO, -1);
    for (let i = 0; i < 90; i += 1) {
      if (isDayComplete(cursor)) {
        streak += 1;
        cursor = addDaysToISO(cursor, -1);
      } else {
        break;
      }
    }
    if (isDayComplete(todayISO)) {
      streak += 1;
    }
    return streak;
  }, [allActivities, todayISO]);

  const handleToggleWithAnimation = (id: string) => {
    triggerLightHaptic();
    LayoutAnimation.configureNext({
      duration: 240,
      update: { type: LayoutAnimation.Types.easeInEaseOut },
      create: {
        type: LayoutAnimation.Types.easeInEaseOut,
        property: LayoutAnimation.Properties.opacity,
      },
      delete: {
        type: LayoutAnimation.Types.easeInEaseOut,
        property: LayoutAnimation.Properties.opacity,
      },
    });
    onToggleHabit(id, selectedDateISO);
  };

  const titleLabel = allDone
    ? 'All done'
    : selectedDateISO === todayISO
      ? 'Today'
      : formatCompactHeaderDate(selectedDateISO, preferredCalendar);

  const subtitleLabel = `${formatCompactHeaderDate(
    selectedDateISO,
    preferredCalendar
  )} · ${doneCount} of ${totalCount} done`;

  const formatHabitSub = (act: ActivityRecord): string => {
    if (act.description && act.description.trim()) {
      return act.description.trim();
    }
    if (act.numericValue > 0 && act.unit) {
      return `${act.numericValue} ${act.unit}`;
    }
    return act.category;
  };

  return (
    <View
      style={[
        styles.card,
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
      {/* Top Header: Title/Count + Flame Streak */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.textPrimary }]}>
            {titleLabel}
          </Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>
            {subtitleLabel}
          </Text>
        </View>

        <View style={styles.streakBox}>
          <View style={styles.streakTopRow}>
            <Flame
              size={15}
              color={allDone || overallStreak > 0 ? flameLit : theme.textMuted}
              fill={allDone ? flameLit : 'transparent'}
              strokeWidth={2}
            />
            <Text style={[styles.streakNum, { color: theme.textPrimary }]}>
              {overallStreak} {overallStreak === 1 ? 'day' : 'days'}
            </Text>
          </View>
          <Text style={[styles.streakCaption, { color: theme.textMuted }]}>
            Streak
          </Text>
        </View>
      </View>

      {/* 7-Day Weekly Progress Strip (M T W T F S S) */}
      <View style={styles.weekStripRow}>
        {weekDays.map((day) => (
          <TouchableOpacity
            key={day.iso}
            onPress={() => onSelectDate(day.iso)}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`${day.iso}, ${day.completed} of ${day.total} habits done`}
            accessibilityState={{ selected: day.isSelected }}
            style={styles.weekDayCol}
          >
            <Text
              style={[
                styles.weekLetter,
                {
                  color: day.isSelected ? theme.textPrimary : theme.textMuted,
                  fontWeight: day.isSelected ? '800' : '600',
                },
              ]}
            >
              {day.letter}
            </Text>
            <DayProgressCircle
              total={day.total}
              completed={day.completed}
              isSelected={day.isSelected}
              isFuture={day.isFuture}
              isDark={isDark}
            />
          </TouchableOpacity>
        ))}
      </View>

      {/* Empty Day / Filter Inline State (keeps 7-day week strip accessible) */}
      {totalCount === 0 ? (
        <View style={styles.emptyInlineWrap}>
          <Text style={[styles.emptyInlineText, { color: theme.textMuted }]}>
            No habits scheduled for this day.
          </Text>
          {onAddHabit ? (
            <TouchableOpacity
              onPress={onAddHabit}
              activeOpacity={0.78}
              style={[
                styles.emptyInlineBtn,
                {
                  borderColor: green,
                  backgroundColor: isDark
                    ? 'rgba(76, 195, 138, 0.12)'
                    : 'rgba(27, 107, 74, 0.08)',
                },
              ]}
            >
              <Text style={[styles.emptyInlineBtnText, { color: green }]}>
                + Add Habit
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {/* Active / Pending Habits */}
      {pendingHabits.length > 0 ? (
        <View style={styles.listSection}>
          {pendingHabits.map((act, index) => {
            const isHighlighted = index === 0;
            return (
              <View key={act.id} style={styles.habitRow}>
                <TouchableOpacity
                  onPress={() => onEditHabit(act)}
                  activeOpacity={0.75}
                  style={styles.habitMainTouch}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit habit ${act.title}`}
                >
                  <View
                    style={[
                      styles.iconCircle,
                      {
                        backgroundColor: isHighlighted
                          ? green
                          : isDark
                            ? '#232832'
                            : '#F2F4F7',
                      },
                    ]}
                  >
                    {renderHabitIcon(
                      act,
                      isHighlighted ? onGreen : theme.textPrimary
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.habitTitle, { color: theme.textPrimary }]}
                      numberOfLines={1}
                    >
                      {act.title}
                    </Text>
                    <Text
                      style={[styles.habitSub, { color: theme.textMuted }]}
                      numberOfLines={1}
                    >
                      {formatHabitSub(act)}
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => onDeleteHabit(act)}
                  hitSlop={8}
                  style={styles.deleteBtn}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete habit ${act.title}`}
                >
                  <Trash2 size={14} color={theme.textMuted} />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleToggleWithAnimation(act.id)}
                  activeOpacity={0.7}
                  hitSlop={8}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: false }}
                  accessibilityLabel={`Mark ${act.title} done`}
                  style={[
                    styles.checkCircleBtn,
                    {
                      borderColor: isDark ? '#4B5563' : '#CBD5E1',
                      backgroundColor: 'transparent',
                    },
                  ]}
                />
              </View>
            );
          })}
        </View>
      ) : null}

      {/* Completed / Done (k) Section */}
      {doneHabits.length > 0 ? (
        <View
          style={[
            styles.doneSection,
            {
              borderTopColor: theme.divider,
              borderTopWidth: pendingHabits.length > 0 ? 1 : 0,
              paddingTop: pendingHabits.length > 0 ? 12 : 4,
              marginTop: pendingHabits.length > 0 ? 6 : 0,
            },
          ]}
        >
          <Text style={[styles.doneSectionLabel, { color: theme.textMuted }]}>
            Done ({doneHabits.length})
          </Text>
          {doneHabits.map((act) => (
            <View key={act.id} style={styles.habitRow}>
              <TouchableOpacity
                onPress={() => onEditHabit(act)}
                activeOpacity={0.75}
                style={styles.habitMainTouch}
                accessibilityRole="button"
                accessibilityLabel={`Edit completed habit ${act.title}`}
              >
                <View
                  style={[
                    styles.iconCircle,
                    {
                      backgroundColor: isDark
                        ? 'rgba(76, 195, 138, 0.14)'
                        : 'rgba(27, 107, 74, 0.1)',
                    },
                  ]}
                >
                  {renderHabitIcon(act, green)}
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.habitTitle,
                      { color: theme.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {act.title}
                  </Text>
                  <Text
                    style={[styles.habitSub, { color: theme.textMuted }]}
                    numberOfLines={1}
                  >
                    {formatHabitSub(act)}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => onDeleteHabit(act)}
                hitSlop={8}
                style={styles.deleteBtn}
                accessibilityRole="button"
                accessibilityLabel={`Delete habit ${act.title}`}
              >
                <Trash2 size={14} color={theme.textMuted} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => handleToggleWithAnimation(act.id)}
                activeOpacity={0.7}
                hitSlop={8}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: true }}
                accessibilityLabel={`Mark ${act.title} not done`}
                style={[
                  styles.checkCircleBtn,
                  {
                    borderColor: green,
                    backgroundColor: green,
                  },
                ]}
              >
                <Check size={14} color={onGreen} strokeWidth={3} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 2,
  },
  streakBox: {
    alignItems: 'flex-end',
  },
  streakTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  streakNum: {
    fontSize: 15,
    fontWeight: '700',
  },
  streakCaption: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  weekStripRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  weekDayCol: {
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  weekLetter: {
    fontSize: 11.5,
  },
  dayCircleWrap: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerCheck: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listSection: {
    gap: 12,
  },
  doneSection: {
    gap: 12,
  },
  doneSectionLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    marginBottom: 2,
  },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  habitMainTouch: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  habitSub: {
    fontSize: 12,
    marginTop: 1,
  },
  deleteBtn: {
    padding: 6,
    opacity: 0.65,
  },
  checkCircleBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyInlineWrap: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 10,
  },
  emptyInlineText: {
    fontSize: 13,
    fontWeight: '500',
  },
  emptyInlineBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  emptyInlineBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
