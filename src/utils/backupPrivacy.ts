import type { AppSettings } from '../types';

/**
 * Settings that describe this device rather than the tracked data. The app-lock
 * PIN, its hash, and lockout counters are credentials/security state: exporting
 * them would leak the lock into any file the user shares, and importing them
 * would silently change another phone's lock. Backups therefore always carry
 * empty lock fields and ask the target device to rebuild its alarm plan.
 */
export function toPortableBackupSettings(settings: AppSettings): AppSettings {
  return {
    ...settings,
    appLockEnabled: false,
    appLockPin: '',
    appLockPinHash: '',
    appLockPinSalt: '',
    appLockFailedAttempts: 0,
    appLockLockedUntil: '',
    notificationPlanVersion: 0,
    notificationPlanUpdatedAt: '',
  };
}

/**
 * Re-applies the local device's security preferences after a backup restore so
 * importing a file can never unlock, re-lock, or reset onboarding by surprise.
 */
export function applyLocalDeviceSettings(
  restored: AppSettings,
  local: Pick<
    AppSettings,
    | 'appLockEnabled'
    | 'appLockPin'
    | 'appLockPinHash'
    | 'appLockPinSalt'
    | 'appLockFailedAttempts'
    | 'appLockLockedUntil'
  >
): AppSettings {
  return {
    ...restored,
    appLockEnabled: Boolean(local.appLockEnabled),
    appLockPin: local.appLockPin ?? '',
    appLockPinHash: local.appLockPinHash ?? '',
    appLockPinSalt: local.appLockPinSalt ?? '',
    appLockFailedAttempts: local.appLockFailedAttempts || 0,
    appLockLockedUntil: local.appLockLockedUntil || '',
    hasCompletedOnboarding: true,
  };
}
