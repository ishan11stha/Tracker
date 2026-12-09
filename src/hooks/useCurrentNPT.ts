import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getNowInNPT } from '../utils/nepaliDate';
import { useVaultStore } from '../store/useVaultStore';

export type CurrentNPT = ReturnType<typeof getNowInNPT>;

function getCurrentCalendarNow(useLocalTime: boolean): CurrentNPT {
  if (!useLocalTime) return getNowInNPT();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const hours = now.getHours();
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();
  const weekday = now.getDay();
  const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(
    day
  ).padStart(2, '0')}`;
  const time24 = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
    2,
    '0'
  )}`;
  return { year, month, day, hours, minutes, seconds, weekday, isoDate, time24 };
}

/**
 * Returns the active date/time (NPT UTC+05:45 in BS mode, or device-local
 * time in worldwide Gregorian AD mode) without triggering redundant re-renders
 * when switching tabs within the same minute.
 */
export function useCurrentNPT(refreshIntervalMs = 60_000): CurrentNPT {
  const preferredCalendar = useVaultStore((s) => s.settings.preferredCalendar);
  const useLocalTime = preferredCalendar === 'AD';
  const [now, setNow] = useState<CurrentNPT>(() =>
    getCurrentCalendarNow(useLocalTime)
  );

  useFocusEffect(
    useCallback(() => {
      const syncIfChanged = () => {
        const next = getCurrentCalendarNow(useLocalTime);
        setNow((prev) =>
          prev.isoDate === next.isoDate &&
          prev.hours === next.hours &&
          prev.minutes === next.minutes
            ? prev
            : next
        );
      };
      syncIfChanged();
      const interval = setInterval(syncIfChanged, refreshIntervalMs);

      return () => clearInterval(interval);
    }, [refreshIntervalMs, useLocalTime])
  );

  return now;
}
