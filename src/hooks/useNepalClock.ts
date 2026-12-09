import { useCallback, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  BSDate,
  adToBs,
  formatADDateFull,
  formatBSDateEnglish,
  formatBSDateNepali,
  formatNPTTime,
  getNowInNPT,
} from '../utils/nepaliDate';

export interface NepalClockState {
  isoDate: string;
  hours: number;
  minutes: number;
  seconds: number;
  bsDate: BSDate;
  bsNepaliText: string;
  bsEnglishText: string;
  adFullText: string;
  liveTimeText: string;
}

/**
 * Isolated live clock hook supporting Nepal Standard Time (UTC+05:45) for BS mode
 * and device-local time for worldwide Gregorian (AD) mode.
 */
export function useNepalClock(
  timeFormat: '12h' | '24h' = '12h',
  includeSeconds = true,
  useLocalTime = false
): NepalClockState {
  const [now, setNow] = useState<Date>(() => new Date());

  useFocusEffect(
    useCallback(() => {
      let interval: ReturnType<typeof setInterval> | null = null;
      const tickMs = includeSeconds ? 1_000 : 30_000;

      const start = () => {
        if (interval !== null) clearInterval(interval);
        interval = setInterval(() => setNow(new Date()), tickMs);
      };

      setNow(new Date());
      start();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          setNow(new Date());
          start();
        } else if (interval !== null) {
          clearInterval(interval);
          interval = null;
        }
      });

      return () => {
        if (interval !== null) clearInterval(interval);
        subscription.remove();
      };
    }, [includeSeconds])
  );

  const timeParts = useMemo(() => {
    if (!useLocalTime) {
      return getNowInNPT(now);
    }
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const day = now.getDate();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const seconds = now.getSeconds();
    const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(
      day
    ).padStart(2, '0')}`;
    return { isoDate, hours, minutes, seconds };
  }, [now, useLocalTime]);

  const bsDate = useMemo(() => adToBs(timeParts.isoDate), [timeParts.isoDate]);
  const bsNepaliText = useMemo(() => formatBSDateNepali(bsDate, true), [bsDate]);
  const bsEnglishText = useMemo(
    () => formatBSDateEnglish(bsDate, false),
    [bsDate]
  );
  const adFullText = useMemo(
    () => formatADDateFull(timeParts.isoDate),
    [timeParts.isoDate]
  );
  const liveTimeText = useMemo(() => {
    if (!useLocalTime) {
      return formatNPTTime(timeFormat, includeSeconds, now);
    }
    const mm = String(timeParts.minutes).padStart(2, '0');
    const ss = String(timeParts.seconds).padStart(2, '0');
    if (timeFormat === '24h') {
      const hh = String(timeParts.hours).padStart(2, '0');
      return includeSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
    }
    const suffix = timeParts.hours >= 12 ? 'PM' : 'AM';
    const h12 = timeParts.hours % 12 || 12;
    return includeSeconds
      ? `${h12}:${mm}:${ss} ${suffix}`
      : `${h12}:${mm} ${suffix}`;
  }, [timeFormat, includeSeconds, now, useLocalTime, timeParts]);

  return {
    isoDate: timeParts.isoDate,
    hours: timeParts.hours,
    minutes: timeParts.minutes,
    seconds: timeParts.seconds,
    bsDate,
    bsNepaliText,
    bsEnglishText,
    adFullText,
    liveTimeText,
  };
}
