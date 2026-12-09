import type { AppSettings } from '../types';

/**
 * Canonical first-run settings shared by the database and UI store.
 * Keeping one source of truth prevents the persisted defaults and the
 * in-memory defaults from drifting apart.
 */
export const DEFAULT_SETTINGS: AppSettings = {
  userName: '',
  userTitle: 'Personal Vault',
  currency: 'NPR',
  language: 'en',
  preferredCalendar: 'BS',
  timeFormat: '12h',
  notificationsEnabled: true,
  alarmRepeatCount: 1,
  theme: 'dark',
  privateMode: false,
  hasCompletedOnboarding: false,
  appLockEnabled: false,
  appLockPin: '',
  appLockPinHash: '',
  appLockPinSalt: '',
  appLockFailedAttempts: 0,
  appLockLockedUntil: '',
  notificationPlanVersion: 0,
  notificationPlanUpdatedAt: '',
  categoryBudgets: {},
  showQuickDockLabels: true,
  speakAlerts: false,
  alertVoice: 'female',
};
