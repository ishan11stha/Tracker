import type {
  ReminderItem,
  ReminderRecurrence,
  WeekdayRecurrenceKey,
} from '../types';

const WEEKDAY_INDEX_MAP: Record<WeekdayRecurrenceKey, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

const ORDERED_WEEKDAYS: WeekdayRecurrenceKey[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

function extractWeekdays(recurrence: string): WeekdayRecurrenceKey[] {
  if (!recurrence || recurrence === 'none') return [];
  const lower = recurrence.trim().toLowerCase();
  if (lower === 'daily') return [];
  if (lower === 'weekdays') {
    return ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
  }
  const parts = lower
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return ORDERED_WEEKDAYS.filter((day) => parts.includes(day));
}

/**
 * Converts a Nepal Standard Time (UTC+05:45) YYYY-MM-DD and HH:mm into an exact Date object.
 */
export function getNPTTargetDate(dateISO: string, timeString: string): Date {
  const [year, month, day] = dateISO.split('-').map(Number);
  const [hours, minutes] = timeString.split(':').map(Number);
  // NPT is UTC + 5h 45m (345 mins)
  const utcMillis =
    Date.UTC(year, month - 1, day, hours || 0, minutes || 0, 0) -
    345 * 60 * 1000;
  return new Date(utcMillis);
}

/**
 * Computes the next future trigger Date for a reminder according to its recurrence rule.
 * Supports specific weekday names ('sunday'..'saturday' or comma-separated weekdays)
 * as well as legacy interval keys ('none', 'daily', 'weekly', 'monthly', 'yearly').
 * If a reminder is set for the current minute (within 60s of `now`), schedules 2s ahead
 * so "Now" reminders fire immediately instead of being dropped.
 */
export function computeNextOccurrenceDate(
  dateISO: string,
  timeString: string,
  recurrence: ReminderRecurrence,
  now: Date = new Date()
): Date | null {
  const baseDate = getNPTTargetDate(dateISO, timeString);
  const normalizedRecurrence = (recurrence || 'none').trim().toLowerCase();
  const nowMs = now.getTime();

  // Check if recurrence specifies one or more weekday names (e.g. 'sunday', 'monday,wednesday')
  const selectedWeekdayKeys = extractWeekdays(normalizedRecurrence);

  if (selectedWeekdayKeys.length > 0) {
    const allowedIndices = new Set<number>(
      selectedWeekdayKeys.map((k) => WEEKDAY_INDEX_MAP[k])
    );
    const [hours, minutes] = timeString.split(':').map(Number);
    const startReferenceMs = Math.max(baseDate.getTime(), nowMs);
    const nptRef = new Date(startReferenceMs + 345 * 60 * 1000);
    const refYear = nptRef.getUTCFullYear();
    const refMonth = nptRef.getUTCMonth();
    const refDay = nptRef.getUTCDate();

    for (let offset = 0; offset <= 14; offset++) {
      const candidateNPTMidnightUTC = Date.UTC(refYear, refMonth, refDay + offset);
      const weekday = new Date(candidateNPTMidnightUTC).getUTCDay();
      if (!allowedIndices.has(weekday)) continue;

      const candidateTriggerUTC =
        Date.UTC(refYear, refMonth, refDay + offset, hours || 0, minutes || 0, 0) -
        345 * 60 * 1000;
      if (candidateTriggerUTC > nowMs) {
        return new Date(candidateTriggerUTC);
      }
      // If set for the current minute on a matching weekday, fire 2 seconds from now
      if (nowMs - candidateTriggerUTC >= 0 && nowMs - candidateTriggerUTC < 60000) {
        return new Date(nowMs + 2000);
      }
    }
    return null;
  }

  if (baseDate.getTime() > nowMs) {
    return baseDate;
  }

  // If the user selected the current minute (e.g. via "Now" preset), trigger 2 seconds from now
  if (nowMs - baseDate.getTime() >= 0 && nowMs - baseDate.getTime() < 60000) {
    return new Date(nowMs + 2000);
  }

  const dayMs = 86400000;

  if (normalizedRecurrence === 'none') {
    // If the user picked today's date in NPT but an earlier hour, roll to tomorrow at that time
    // so a newly created reminder on today's date never silently fails to schedule.
    const nptNow = new Date(nowMs + 345 * 60 * 1000);
    const todayNPTISO = `${nptNow.getUTCFullYear()}-${String(
      nptNow.getUTCMonth() + 1
    ).padStart(2, '0')}-${String(nptNow.getUTCDate()).padStart(2, '0')}`;
    if (dateISO === todayNPTISO && baseDate.getTime() + dayMs > nowMs) {
      return new Date(baseDate.getTime() + dayMs);
    }
    return null;
  }

  const elapsedMs = nowMs - baseDate.getTime();

  if (normalizedRecurrence === 'daily') {
    const daysToAdd = Math.floor(elapsedMs / dayMs) + 1;
    return new Date(baseDate.getTime() + daysToAdd * dayMs);
  }

  if (normalizedRecurrence === 'weekly') {
    const weekMs = 7 * dayMs;
    const weeksToAdd = Math.floor(elapsedMs / weekMs) + 1;
    return new Date(baseDate.getTime() + weeksToAdd * weekMs);
  }

  const [year, month, day] = dateISO.split('-').map(Number);
  const [hours, minutes] = timeString.split(':').map(Number);

  if (normalizedRecurrence === 'monthly') {
    let candidateYear = year;
    let candidateMonth = month;
    for (let i = 0; i < 240; i++) {
      candidateMonth += 1;
      if (candidateMonth > 12) {
        candidateMonth = 1;
        candidateYear += 1;
      }
      const maxDays = new Date(
        Date.UTC(candidateYear, candidateMonth, 0)
      ).getUTCDate();
      const clampedDay = Math.min(day, maxDays);
      const candidateUTC =
        Date.UTC(
          candidateYear,
          candidateMonth - 1,
          clampedDay,
          hours || 0,
          minutes || 0,
          0
        ) -
        345 * 60 * 1000;
      if (candidateUTC > nowMs) {
        return new Date(candidateUTC);
      }
    }
  }

  if (normalizedRecurrence === 'yearly') {
    let candidateYear = year;
    for (let i = 0; i < 50; i++) {
      candidateYear += 1;
      const maxDays = new Date(
        Date.UTC(candidateYear, month, 0)
      ).getUTCDate();
      const clampedDay = Math.min(day, maxDays);
      const candidateUTC =
        Date.UTC(
          candidateYear,
          month - 1,
          clampedDay,
          hours || 0,
          minutes || 0,
          0
        ) -
        345 * 60 * 1000;
      if (candidateUTC > nowMs) {
        return new Date(candidateUTC);
      }
    }
  }

  return null;
}

/**
 * Formats a JS Date into YYYY-MM-DD in Nepal Standard Time (UTC+05:45).
 */
export function formatDateToNPTISO(date: Date): string {
  const npt = new Date(date.getTime() + 345 * 60 * 1000);
  const year = npt.getUTCFullYear();
  const month = String(npt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(npt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Adds `days` to a YYYY-MM-DD ISO string and returns the resulting YYYY-MM-DD string.
 */
export function addDaysToISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(
    2,
    '0'
  )}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export interface ReminderNextScheduleInfo {
  effectiveDateISO: string;
  timestamp: number;
  isOverdue: boolean;
}

/**
 * Resolves the real next scheduled NPT date & timestamp for a reminder.
 * - Repeating reminders use their actual next occurrence date (not the original creation dateISO).
 * - One-time reminders use their exact dateISO + timeString and flag overdue if in the past.
 */
export function getReminderNextScheduleInfo(
  reminder: Pick<ReminderItem, 'dateISO' | 'timeString' | 'recurrence'>,
  now: Date = new Date()
): ReminderNextScheduleInfo {
  const hasRecurrence =
    Boolean(reminder.recurrence) && reminder.recurrence !== 'none';

  if (hasRecurrence) {
    const nextDate = computeNextOccurrenceDate(
      reminder.dateISO,
      reminder.timeString,
      reminder.recurrence,
      now
    );
    if (nextDate) {
      return {
        effectiveDateISO: formatDateToNPTISO(nextDate),
        timestamp: nextDate.getTime(),
        isOverdue: false,
      };
    }
  }

  const targetDate = getNPTTargetDate(reminder.dateISO, reminder.timeString);
  const isOverdue = targetDate.getTime() < now.getTime() - 60_000;
  return {
    effectiveDateISO: reminder.dateISO,
    timestamp: targetDate.getTime(),
    isOverdue,
  };
}

/**
 * Sorts reminders chronologically by Date first, then Time (in NPT).
 * Upcoming alerts always sort before overdue one-time alerts so "Next Alert"
 * picks the nearest future alert rather than a stale past item or a 1-week-away repeat.
 */
export function compareRemindersByNextOccurrence(
  a: Pick<ReminderItem, 'dateISO' | 'timeString' | 'recurrence'>,
  b: Pick<ReminderItem, 'dateISO' | 'timeString' | 'recurrence'>,
  now: Date = new Date()
): number {
  const infoA = getReminderNextScheduleInfo(a, now);
  const infoB = getReminderNextScheduleInfo(b, now);

  if (infoA.isOverdue !== infoB.isOverdue) {
    return infoA.isOverdue ? 1 : -1;
  }

  const dateCmp = infoA.effectiveDateISO.localeCompare(infoB.effectiveDateISO);
  if (dateCmp !== 0) return dateCmp;

  const timeCmp = a.timeString.localeCompare(b.timeString);
  if (timeCmp !== 0) return timeCmp;

  return infoA.timestamp - infoB.timestamp;
}

/**
 * Returns the last `count` ISO dates (YYYY-MM-DD) ending at `endDateISO` (inclusive),
 * ordered oldest -> newest.
 */
export function getRecentDatesISO(endDateISO: string, count = 7): string[] {
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    result.push(addDaysToISO(endDateISO, -i));
  }
  return result;
}

/**
 * Computes the consecutive-day completion streak for a habit ending at `referenceDateISO`
 * (or yesterday if today hasn't been checked off yet).
 */
export function computeHabitStreak(
  completedDates: string[] | undefined,
  referenceDateISO: string
): number {
  if (!completedDates || completedDates.length === 0) return 0;
  const set = new Set(completedDates);
  let cursor = referenceDateISO;
  if (!set.has(cursor)) {
    const yesterday = addDaysToISO(referenceDateISO, -1);
    if (!set.has(yesterday)) return 0;
    cursor = yesterday;
  }
  let streak = 0;
  while (set.has(cursor) && streak < 3650) {
    streak += 1;
    cursor = addDaysToISO(cursor, -1);
  }
  return streak;
}
