import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Alert, Linking, Platform, Vibration } from 'react-native';
import { ReminderAlertMode, ReminderItem } from '../types';
import { formatTimeString } from './nepaliDate';
import {
  buildReminderOccurrenceDates,
  computeNextOccurrenceDate,
  getNPTTargetDate,
} from './dateRecurrence';
import {
  AlertVoiceGender,
  getPreferredAlertVoiceId,
  isAlertSpeechEnabled,
  speakAlert,
} from './alertSpeech';

export { computeNextOccurrenceDate, getNPTTargetDate };

function buildCleanNotificationContent(
  reminder: Pick<
    ReminderItem,
    'id' | 'title' | 'description' | 'dateISO' | 'timeString' | 'priority' | 'alertMode'
  > & { recurrence?: ReminderItem['recurrence'] },
  alertMode: ReminderAlertMode,
  safeCount: number,
  voiceGender: AlertVoiceGender = 'female'
) {
  const time12 = formatTimeString(reminder.timeString, '12h');

  return {
    title: reminder.title,
    body: time12,
    data: {
      reminderId: reminder.id,
      priority: reminder.priority,
      alertMode,
      repeatCount: safeCount,
      voiceGender,
      speakAlerts: isAlertSpeechEnabled(),
      voiceId: getPreferredAlertVoiceId() || '',
      voiceText: [reminder.title, time12].filter(Boolean).join('. '),
      route: '/(tabs)/reminders',
    },
    sound: alertMode === 'vibrate' ? false : 'default',
    vibrate: alertMode === 'alarm' ? [] : SINGLE_BURST_VIBRATION,
    priority: Notifications.AndroidNotificationPriority.MAX,
  };
}

/**
 * Builds an Android vibration pattern with `count` strong pulses.
 * Format: [initialDelay, vibrateMs, pauseMs, vibrateMs, ...]
 */
export function buildVibrationPattern(repeatCount = 1): number[] {
  const count = Math.max(1, Math.min(10, Math.round(repeatCount)));
  const pattern: number[] = [0];
  for (let i = 0; i < count; i++) {
    pattern.push(550);
    if (i < count - 1) pattern.push(250);
  }
  return pattern;
}

const SINGLE_BURST_VIBRATION = [0, 500, 180, 500];

try {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const data = notification.request.content.data || {};
      const alertMode =
        (data.alertMode as ReminderAlertMode | undefined) || 'both';

      // In standalone Android APK builds, VaultNotificationsService handles
      // alarm vibration and voice read-aloud natively (even when locked/closed).
      // In Expo Go, trigger JS speech and vibration directly on receipt.
      if (Constants.appOwnership === 'expo') {
        if (Platform.OS === 'android' && alertMode !== 'alarm') {
          Vibration.vibrate(SINGLE_BURST_VIBRATION);
        }
        speakAlert(
          notification.request.content.title || 'VAULT reminder',
          notification.request.content.body || '',
          String(data.reminderId || '')
        );
      }

      return {
        shouldPlaySound: alertMode !== 'vibrate',
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      };
    },
  });
} catch {
  // Safe fallback for environments where native notifications are unavailable
}

export function getNotificationChannelId(
  alertMode: ReminderAlertMode = 'both',
  _repeatCount = 1
): string {
  if (alertMode === 'alarm') return 'vault-alarm-v5';
  if (alertMode === 'vibrate') return 'vault-vibrate-v5';
  return 'vault-alarm-vibrate-v5';
}

let androidChannelsReady = false;

export async function requestNotificationPermissions(
  _repeatCount = 1,
  allowPrompt = true
): Promise<boolean> {
  try {
    if (Platform.OS === 'android' && !androidChannelsReady) {
      const alarmAudioAttributes = {
        usage: Notifications.AndroidAudioUsage.ALARM,
        contentType: Notifications.AndroidAudioContentType.SONIFICATION,
        flags: {
          enforceAudibility: true,
          requestHardwareAudioVideoSynchronization: false,
        },
      };

      // Clean up older immutable channels so upgraded v5 vibration settings take effect.
      await Promise.all([
        Notifications.deleteNotificationChannelAsync('vault-alarm-v4').catch(() => {}),
        Notifications.deleteNotificationChannelAsync('vault-vibrate-v4').catch(() => {}),
        Notifications.deleteNotificationChannelAsync('vault-alarm-vibrate-v4').catch(() => {}),
      ]);

      await Promise.all([
        Notifications.setNotificationChannelAsync('vault-alarm-v5', {
          name: 'VAULT Sound Alerts',
          importance: Notifications.AndroidImportance.MAX,
          enableVibrate: false,
          lightColor: '#E48978',
          sound: 'default',
          bypassDnd: true,
          lockscreenVisibility:
            Notifications.AndroidNotificationVisibility.PUBLIC,
          audioAttributes: alarmAudioAttributes,
        }),
        Notifications.setNotificationChannelAsync('vault-vibrate-v5', {
          name: 'VAULT Vibrate Alerts',
          importance: Notifications.AndroidImportance.HIGH,
          enableVibrate: true,
          vibrationPattern: SINGLE_BURST_VIBRATION,
          lightColor: '#E48978',
          sound: null,
          bypassDnd: true,
          lockscreenVisibility:
            Notifications.AndroidNotificationVisibility.PUBLIC,
        }),
        Notifications.setNotificationChannelAsync('vault-alarm-vibrate-v5', {
          name: 'VAULT Reminders',
          importance: Notifications.AndroidImportance.MAX,
          enableVibrate: true,
          vibrationPattern: SINGLE_BURST_VIBRATION,
          lightColor: '#E48978',
          sound: 'default',
          bypassDnd: true,
          lockscreenVisibility:
            Notifications.AndroidNotificationVisibility.PUBLIC,
          audioAttributes: alarmAudioAttributes,
        }),
      ]);
      androidChannelsReady = true;
    }

    // Category actions are optional metadata. A failure here must never abort
    // the permission request or stop reminders from scheduling.
    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();
    if (existingStatus === 'granted') return true;
    if (!allowPrompt) return false;
    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

export async function getNotificationPermissionGranted(): Promise<boolean> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

/**
 * Android 12+ can schedule inexact alarms even with notification permission.
 * Android 14+ normally starts newly installed apps with exact-alarm access
 * denied, so Settings surfaces this state instead of silently drifting late.
 */
export async function getExactAlarmPermissionStatus(): Promise<
  'granted' | 'denied' | 'unavailable'
> {
  if (Platform.OS !== 'android') return 'granted';
  try {
    const result = await Notifications.getExactAlarmPermissionsAsync();
    return result.granted ? 'granted' : 'denied';
  } catch {
    return 'unavailable';
  }
}

export async function requestExactAlarmPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const result = await Notifications.requestExactAlarmPermissionsAsync();
    return Boolean(result.granted);
  } catch {
    return false;
  }
}

/**
 * Requests Android exact-alarm access and opens the Alarms & reminders settings
 * screen when the OS requires manual confirmation.
 */
export async function openExactAlarmSettings(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const granted = await requestExactAlarmPermission();
  if (granted) return;
  try {
    await Linking.sendIntent('android.settings.REQUEST_SCHEDULE_EXACT_ALARM');
  } catch {
    await Linking.openSettings();
  }
}

/**
 * Opens Android Battery Optimization settings (falling back to VAULT App Info)
 * so users can set Battery to Unrestricted for reliable background alarms.
 */
export async function openBatteryOptimizationSettings(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS');
  } catch {
    await Linking.openSettings();
  }
}

let promptedAlarmSetupThisSession = false;

/**
 * Prompts once per session when Android has exact-alarm access denied, letting
 * the user jump straight to Alarms & Reminders or Unrestricted Battery settings.
 */
export async function promptAlarmAndBatterySetupIfNeeded(): Promise<void> {
  if (Platform.OS !== 'android' || promptedAlarmSetupThisSession) return;
  const exact = await getExactAlarmPermissionStatus();
  if (exact !== 'denied') return;
  promptedAlarmSetupThisSession = true;

  Alert.alert(
    'Allow Reliable Alarms',
    'To make reminders ring on time, allow Alarms & Reminders and set Battery to Unrestricted for VAULT.',
    [
      { text: 'Later', style: 'cancel' },
      {
        text: 'Battery Settings',
        onPress: () => {
          void openBatteryOptimizationSettings();
        },
      },
      {
        text: 'Alarms & Reminders',
        onPress: () => {
          void openExactAlarmSettings();
        },
      },
    ]
  );
}

/**
 * Cancels every pending scheduled notification so stale bursts from previous
 * repeat-count settings can never fire unexpectedly.
 */
export async function cancelAllScheduledReminderNotifications(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Ignore on platforms where notifications are unavailable
  }
}

export const MAX_REMINDER_TRIGGERS = 50;

/**
 * Cancels every alarm belonging to one reminder, including legacy IDs created
 * by older app versions. Prefix matching avoids leaking alarms after an edit.
 */
export async function cancelScheduledReminderPlan(
  reminderId: string
): Promise<void> {
  const prefix = `vault-rem-${reminderId}-`;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((request) => request.identifier.startsWith(prefix))
        .map((request) =>
          Notifications.cancelScheduledNotificationAsync(request.identifier).catch(
            () => {}
          )
        )
    );
  } catch {
    // A notification API failure must never block editing the reminder.
  }
}

/**
 * Schedules a rolling window of real NPT occurrences and `repeatCount` bursts
 * for each occurrence. The window is deliberately finite because a killed
 * Android app cannot run JavaScript to extend native repeating alarms, and
 * DATE triggers let a completed occurrence be skipped safely.
 */
export async function scheduleReminderNotification(
  reminder: ReminderItem,
  enabled = true,
  repeatCount = 1,
  voiceGender: AlertVoiceGender = 'female',
  allowPrompt = true,
  maxTriggers = MAX_REMINDER_TRIGGERS,
  useLocalTime = false
): Promise<string> {
  if (!enabled || (reminder.recurrence === 'none' && reminder.isCompleted)) {
    return '';
  }

  try {
    const requestedCount = Math.max(
      1,
      Math.min(10, Math.round(repeatCount))
    );
    // The active reminder count can lower this below the user's repeat choice.
    // In that case cap bursts per occurrence instead of exceeding Android's
    // pending-alarm budget, which would make the whole plan fail.
    const budget = Math.max(
      1,
      Math.min(MAX_REMINDER_TRIGGERS, Math.floor(maxTriggers))
    );
    const safeCount = Math.min(requestedCount, budget);
    const hasPerm = await requestNotificationPermissions(
      safeCount,
      allowPrompt
    );
    if (!hasPerm) return '';
    const maxOccurrences = Math.max(1, Math.floor(budget / safeCount));
    const occurrences = buildReminderOccurrenceDates(reminder, {
      maxOccurrences,
      useLocalTime,
    });

    // Always cancel the old plan before scheduling so an edit can never leave
    // yesterday's time ringing in the background. IDs are also cancelled one by
    // one in case a device ignored a custom identifier prefix.
    await cancelReminderNotification(reminder.notificationId);
    await cancelScheduledReminderPlan(reminder.id);
    if (occurrences.length === 0) return '';

    const alertMode: ReminderAlertMode = reminder.alertMode || 'both';
    const channelId =
      Platform.OS === 'android'
        ? getNotificationChannelId(alertMode, safeCount)
        : undefined;
    const content = buildCleanNotificationContent(
      reminder,
      alertMode,
      safeCount,
      voiceGender
    );

    const scheduleTasks: Promise<string | null>[] = [];
    for (let occurrenceIndex = 0; occurrenceIndex < occurrences.length; occurrenceIndex++) {
      const occurrence = occurrences[occurrenceIndex];
      for (let burstIndex = 0; burstIndex < safeCount; burstIndex++) {
        const burstDate = new Date(occurrence.getTime() + burstIndex * 5000);
        scheduleTasks.push(
          Notifications.scheduleNotificationAsync({
            identifier: `vault-rem-${reminder.id}-o${occurrenceIndex}-b${burstIndex}`,
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: burstDate,
              channelId,
              delivery: 'alarmClock',
            },
          })
        );
      }
    }

    const results = await Promise.all(scheduleTasks);
    const scheduledIds = results.filter((id): id is string => Boolean(id));
    return scheduledIds.join(',');
  } catch {
    // A partial schedule is worse than none: clean it up before reporting
    // failure so the UI can warn that this reminder has no active alarm.
    await cancelScheduledReminderPlan(reminder.id);
    await cancelReminderNotification(reminder.notificationId);
    return '';
  }
}

/**
 * Fires an immediate test alert matching `repeatCount` exactly (1x = 1 alert, 3x = 3 alerts).
 */
export async function triggerImmediateReminderAlert(
  reminder: Pick<
    ReminderItem,
    'id' | 'title' | 'description' | 'dateISO' | 'timeString' | 'priority' | 'alertMode'
  >,
  repeatCount = 1,
  voiceGender: AlertVoiceGender = 'female'
): Promise<void> {
  const safeCount = Math.max(1, Math.min(10, Math.round(repeatCount)));
  const alertMode: ReminderAlertMode = reminder.alertMode || 'both';

  try {
    const hasPerm = await requestNotificationPermissions(safeCount);
    if (!hasPerm) return;

    const channelId =
      Platform.OS === 'android'
        ? getNotificationChannelId(alertMode, safeCount)
        : undefined;
    const content = buildCleanNotificationContent(
      reminder,
      alertMode,
      safeCount,
      voiceGender
    );

    for (let i = 0; i < safeCount; i++) {
      await Notifications.scheduleNotificationAsync({
        identifier: `vault-test-${reminder.id}-${i}`,
        content,
        trigger:
          Platform.OS === 'android'
            ? {
                type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
                seconds: 1 + i * 4,
                channelId,
              }
            : null,
      });
    }
  } catch {
    // Safe fallback
  }
}

export async function cancelReminderNotification(
  notificationId?: string
): Promise<void> {
  if (!notificationId) return;
  const ids = notificationId
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const id of ids) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // Ignore if already dismissed or expired
    }
  }
}
