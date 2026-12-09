import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  Activity,
  Bell,
  CalendarCheck,
  ChevronRight,
  Target,
} from 'lucide-react-native';
import Svg, { Circle as SvgCircle } from 'react-native-svg';
import { HeroCard } from '../ui/HeroCard';
import { CurrencyDisplayer } from '../finance/FinanceDisplay';
import { getThemeColors } from '../../theme/colors';
import { AppSettings } from '../../types';

export interface NextUpSpotlight {
  kind: 'reminder' | 'habit' | 'goal' | 'clear';
  tag: string;
  title: string;
  meta: string;
  accent: string;
  id: string;
}

/** Resolves the NPT hour to a distinct dawn/day/dusk/night greeting. */
function getGreetingPhase(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h < 4) return 'Still dreaming?';
  if (h < 6) return 'Good dawn';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 20) return 'Good evening';
  return 'Good night';
}

interface DailyPulseHeroProps {
  isDark: boolean;
  hour: number;
  todayTotalTasks: number;
  todayDoneTasks: number;
  dailyProgressPct: number;
  nextUp: NextUpSpotlight;
  spentToday: number;
  totalNetWorth: number;
  currency: AppSettings['currency'];
  privateMode: boolean;
  onPressRing: () => void;
  onPressNextUp: () => void;
  onPressSpent: () => void;
  onPressNetWorth: () => void;
}

const RING_RADIUS = 25;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function DailyPulseHero({
  isDark,
  hour,
  todayTotalTasks,
  todayDoneTasks,
  dailyProgressPct,
  nextUp,
  spentToday,
  totalNetWorth,
  currency,
  privateMode,
  onPressRing,
  onPressNextUp,
  onPressSpent,
  onPressNetWorth,
}: DailyPulseHeroProps) {
  const greeting = getGreetingPhase(hour);

  const statusCopy =
    todayTotalTasks === 0
      ? 'No tasks scheduled today'
      : todayDoneTasks === todayTotalTasks
        ? `All ${todayTotalTasks} daily tasks completed`
        : `${todayDoneTasks} of ${todayTotalTasks} done today`;

  const theme = getThemeColors(isDark);
  const ink = theme.textPrimary;
  const muted = theme.textMuted;
  const surfaceHigh = theme.surfaceContainerHigh;
  const border = theme.border;
  const ringTrack = isDark ? '#2A2E37' : '#DDD8CD';
  const ringStroke = isDark ? '#4CC38A' : '#1B6B4A';
  const nextUpAccent =
    nextUp.kind === 'reminder'
      ? isDark
        ? '#E87E6B'
        : '#B8432E'
      : nextUp.kind === 'habit'
        ? isDark
          ? '#E5A94E'
          : '#8E520E'
        : nextUp.kind === 'goal'
          ? isDark
            ? '#4CC38A'
            : '#1B6B4A'
          : isDark
            ? '#5EA8D6'
            : '#1C5D7A';

  return (
    <HeroCard isDark={isDark}>
      <View style={styles.pulseTopRow}>
        <View style={{ flex: 1 }}>
          <View style={styles.greetingMetaRow}>
            <Text style={[styles.heroLabel, { color: muted }]}>
              TODAY'S PULSE
            </Text>
          </View>
          <Text
            style={[styles.pulseGreeting, { color: ink }]}
            numberOfLines={2}
          >
            {greeting}
          </Text>
          <Text
            style={[styles.pulseSubtext, { color: theme.textSecondary }]}
            numberOfLines={2}
          >
            {statusCopy}
          </Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.82}
          onPress={onPressRing}
          style={styles.ringWrap}
          accessibilityRole="button"
          accessibilityLabel={`Today's completion ${dailyProgressPct} percent. Open tracker.`}
        >
          <Svg width={60} height={60} viewBox="0 0 62 62">
            <SvgCircle
              cx={31}
              cy={31}
              r={RING_RADIUS}
              stroke={ringTrack}
              strokeWidth={5}
              fill="none"
            />
            <SvgCircle
              cx={31}
              cy={31}
              r={RING_RADIUS}
              stroke={ringStroke}
              strokeWidth={5}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={RING_CIRCUMFERENCE * (1 - dailyProgressPct / 100)}
              rotation={-90}
              origin="31, 31"
            />
          </Svg>
          <View style={styles.ringCenter}>
            <Text style={[styles.ringPctText, { color: ink }]}>
              {dailyProgressPct}%
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        activeOpacity={0.82}
        onPress={onPressNextUp}
        style={[
          styles.nextUpBar,
          { backgroundColor: surfaceHigh, borderColor: border },
        ]}
      >
        <View style={[styles.nextUpIconBox, { borderColor: border }]}>
          {nextUp.kind === 'reminder' ? (
            <Bell size={15} color={nextUpAccent} strokeWidth={1.7} />
          ) : nextUp.kind === 'habit' ? (
            <Activity size={15} color={nextUpAccent} strokeWidth={1.7} />
          ) : nextUp.kind === 'goal' ? (
            <Target size={15} color={nextUpAccent} strokeWidth={1.7} />
          ) : (
            <CalendarCheck size={15} color={nextUpAccent} strokeWidth={1.7} />
          )}
        </View>

        <View style={{ flex: 1 }}>
          <Text style={[styles.nextUpTag, { color: nextUpAccent }]}>
            {nextUp.tag}
          </Text>
          <Text
            style={[styles.nextUpTitle, { color: ink }]}
            numberOfLines={1}
          >
            {nextUp.title}
          </Text>
          <Text
            style={[styles.nextUpMeta, { color: muted }]}
            numberOfLines={1}
          >
            {nextUp.meta}
          </Text>
        </View>

        <ChevronRight size={17} color={muted} />
      </TouchableOpacity>

      <View style={styles.heroFlowPair}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={onPressSpent}
          style={[
            styles.heroFlowSurface,
            { backgroundColor: surfaceHigh, borderColor: border },
          ]}
        >
          <Text style={[styles.heroFlowLabel, { color: muted }]}>SPENT TODAY</Text>
          <CurrencyDisplayer
            amount={spentToday}
            currency={currency}
            isDark={isDark}
            privateMode={privateMode}
            size="md"
            color={ink}
            compact={spentToday >= 1000000}
          />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={onPressNetWorth}
          style={[
            styles.heroFlowSurface,
            { backgroundColor: surfaceHigh, borderColor: border },
          ]}
        >
          <Text style={[styles.heroFlowLabel, { color: muted }]}>NET WORTH</Text>
          <CurrencyDisplayer
            amount={totalNetWorth}
            currency={currency}
            isDark={isDark}
            privateMode={privateMode}
            size="md"
            color={ink}
            compact={totalNetWorth >= 1000000}
          />
        </TouchableOpacity>
      </View>
    </HeroCard>
  );
}

const styles = StyleSheet.create({
  pulseTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  heroLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    flexShrink: 1,
  },
  greetingMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 7,
    rowGap: 4,
    marginBottom: 2,
  },
  pulseGreeting: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
    marginTop: 3,
  },
  pulseSubtext: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  ringWrap: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPctText: {
    fontSize: 13,
    fontWeight: '700',
  },
  nextUpBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  nextUpIconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextUpTag: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  nextUpTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    marginTop: 1,
  },
  nextUpMeta: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  heroFlowPair: {
    flexDirection: 'row',
    gap: 10,
  },
  heroFlowSurface: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  heroFlowLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
});
