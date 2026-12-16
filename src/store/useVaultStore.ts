import { create } from 'zustand';
import {
  VaultBackupPayload,
  dbDeleteAccount,
  dbDeleteActivity,
  dbDeleteItem,
  dbDeleteReminder,
  dbDeleteSavingsGoal,
  dbDeleteTransaction,
  dbGetAllAccounts,
  dbGetAllActivities,
  dbGetAllItems,
  dbGetAllReminders,
  dbGetAllSavingsGoals,
  dbGetAllTransactions,
  dbGetItemHistory,
  dbGetSettings,
  dbInsertAccount,
  dbInsertActivity,
  dbInsertItem,
  dbInsertReminder,
  dbInsertSavingsGoal,
  dbInsertTransaction,
  dbResetAllUserData,
  dbRestoreBackup,
  dbSaveSettings,
  dbUpdateAccount,
  dbUpdateActivity,
  dbUpdateItem,
  dbUpdateReminder,
  dbUpdateReminderNotificationId,
  dbUpdateSavingsGoal,
  dbUpdateTransaction,
} from '../db/database';
import {
  Account,
  ActivityRecord,
  AppSettings,
  ItemHistoryLog,
  ParsedQuickInput,
  PersonalItem,
  ReminderItem,
  SavingsGoal,
  Transaction,
  accountSchema,
  activitySchema,
  itemSchema,
  reminderSchema,
  savingsGoalSchema,
  transactionSchema,
} from '../types';
import {
  MAX_REMINDER_TRIGGERS,
  cancelAllScheduledReminderNotifications,
  cancelReminderNotification,
  cancelScheduledReminderPlan,
  getNotificationPermissionGranted,
  requestNotificationPermissions,
  scheduleReminderNotification,
} from '../utils/notifications';
import { parseQuickInput } from '../utils/nlpParser';
import { getNowInNPT } from '../utils/nepaliDate';
import {
  AccountSummaryGrouping,
  AccountWithBalance,
  calculateAccountBalances,
} from '../utils/accountBalances';
import { DEFAULT_SETTINGS } from '../constants/appSettings';
import {
  deletePersistedItemImage,
  restorePersistedItemImage,
} from '../utils/itemImages';
import {
  applyLocalDeviceSettings,
  toPortableBackupSettings,
} from '../utils/backupPrivacy';
import { triggerLightHaptic } from '../utils/haptics';
import { configureAlertSpeech } from '../utils/alertSpeech';
import { createPinSalt, hashPin } from '../utils/appLock';

export {
  AccountSummaryGrouping,
  AccountWithBalance,
  calculateAccountBalances,
};

interface VaultState {
  isHydrated: boolean;
  isSubmitting: boolean;
  error: string | null;

  settings: AppSettings;
  accounts: Account[];
  transactions: Transaction[];
  items: PersonalItem[];
  itemHistory: ItemHistoryLog[];
  activities: ActivityRecord[];
  reminders: ReminderItem[];
  savingsGoals: SavingsGoal[];

  // Actions
  hydrateFromDB: () => Promise<void>;
  clearError: () => void;
  updateSettings: (partial: Partial<AppSettings>) => Promise<boolean>;

  // Accounts / Wallets
  addAccount: (
    data: Omit<Account, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<Account | null>;
  updateAccount: (
    id: string,
    partial: Partial<Omit<Account, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  removeAccount: (id: string) => Promise<void>;

  // Transactions
  addTransaction: (
    data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<Transaction | null>;
  editTransaction: (
    id: string,
    data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  removeTransaction: (id: string) => Promise<void>;

  // Items
  addItem: (
    data: Omit<PersonalItem, 'id' | 'createdAt' | 'updatedAt'>,
    note?: string
  ) => Promise<PersonalItem | null>;
  editItem: (
    id: string,
    data: Omit<PersonalItem, 'id' | 'createdAt' | 'updatedAt'>,
    note?: string
  ) => Promise<void>;
  removeItem: (id: string) => Promise<void>;

  // Activities
  addActivity: (
    data: Omit<ActivityRecord, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<ActivityRecord | null>;
  editActivity: (
    id: string,
    data: Omit<ActivityRecord, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  toggleActivityStatus: (id: string, dateISO?: string) => Promise<void>;
  removeActivity: (id: string) => Promise<void>;

  // Reminders
  addReminder: (
    data: Omit<ReminderItem, 'id' | 'isCompleted' | 'notificationId' | 'createdAt' | 'updatedAt'>
  ) => Promise<ReminderItem | null>;
  editReminder: (
    id: string,
    data: Omit<ReminderItem, 'id' | 'isCompleted' | 'notificationId' | 'createdAt' | 'updatedAt'>
  ) => Promise<ReminderItem | null>;
  toggleReminderCompleted: (id: string, targetDateISO?: string) => Promise<void>;
  cancelReminder: (id: string, reason: string, targetDateISO?: string) => Promise<void>;
  restoreCancelledReminder: (id: string, targetDateISO?: string) => Promise<void>;
  removeReminder: (id: string) => Promise<void>;

  // Savings Goals
  addSavingsGoal: (
    data: Omit<SavingsGoal, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<SavingsGoal | null>;
  editSavingsGoal: (
    id: string,
    data: Omit<SavingsGoal, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  contributeToSavingsGoal: (id: string, deltaAmount: number) => Promise<void>;
  removeSavingsGoal: (id: string) => Promise<void>;

  // Intelligent Quick Message Box Command Processor
  processQuickCommand: (rawText: string) => Promise<{
    success: boolean;
    message: string;
    parsed: ParsedQuickInput;
    undoAction?: () => Promise<void>;
  }>;

  // Backup & Restore & Reset
  getFullBackupPayload: () => VaultBackupPayload;
  restoreFromBackup: (payload: VaultBackupPayload) => Promise<void>;
  resetAllData: () => Promise<void>;
}

const NOTIFICATION_PLAN_VERSION = 3;
const NOTIFICATION_REFRESH_MS = 7 * 24 * 60 * 60 * 1000;
const NOTIFICATION_TRIGGER_BUDGET = 400;

function reminderNeedsAlarm(reminder: ReminderItem): boolean {
  if (reminder.isCancelled) return false;
  return !(reminder.recurrence === 'none' && reminder.isCompleted);
}

/**
 * Keeps the total number of pending Android alarms bounded. A per-reminder
 * share is safer than letting twenty recurring reminders create hundreds of
 * exact alarms and hit an OEM/AlarmManager limit.
 */
function getReminderTriggerBudget(activeCount: number): number {
  // Never reserve a 10-alarm minimum per reminder: with 50+ active reminders
  // that would exceed the global budget and make Android reject the tail.
  return Math.max(
    1,
    Math.min(
      MAX_REMINDER_TRIGGERS,
      Math.floor(NOTIFICATION_TRIGGER_BUDGET / Math.max(1, activeCount))
    )
  );
}

async function rebuildReminderNotifications(
  settings: AppSettings,
  reminders: ReminderItem[],
  allowPrompt: boolean
): Promise<ReminderItem[]> {
  await cancelAllScheduledReminderNotifications();
  const activeCount = reminders.filter(reminderNeedsAlarm).length;
  const budget = getReminderTriggerBudget(activeCount);
  const repeatCount = settings.alarmRepeatCount || 1;
  const updated: ReminderItem[] = [];

  for (const reminder of reminders) {
    if (!reminderNeedsAlarm(reminder)) {
      if (reminder.notificationId) {
        await dbUpdateReminderNotificationId(reminder.id, '');
      }
      updated.push({ ...reminder, notificationId: '' });
      continue;
    }

    const notificationId = await scheduleReminderNotification(
      { ...reminder, notificationId: '' },
      settings.notificationsEnabled,
      repeatCount,
      settings.alertVoice,
      allowPrompt,
      budget,
      settings.preferredCalendar === 'AD'
    );
    if (notificationId !== (reminder.notificationId || '')) {
      await dbUpdateReminderNotificationId(reminder.id, notificationId);
    }
    updated.push({ ...reminder, notificationId });
  }

  return updated;
}

function notificationPlanIsDue(settings: AppSettings): boolean {
  if (!settings.notificationsEnabled) return false;
  if ((settings.notificationPlanVersion ?? 0) < NOTIFICATION_PLAN_VERSION) {
    return true;
  }
  const refreshedAt = Date.parse(settings.notificationPlanUpdatedAt || '');
  return (
    !Number.isFinite(refreshedAt) ||
    Date.now() - refreshedAt > NOTIFICATION_REFRESH_MS
  );
}

async function migrateLegacyAppLock(settings: AppSettings): Promise<AppSettings> {
  try {
    let hash = settings.appLockPinHash || '';
    let salt = settings.appLockPinSalt || '';
    const legacyPin = /^\d{4}$/.test(settings.appLockPin || '')
      ? settings.appLockPin || ''
      : '';

    if (!hash && legacyPin) {
      salt = salt || createPinSalt();
      hash = await hashPin(legacyPin, salt);
    }

    const enabled = Boolean(settings.appLockEnabled && hash && salt);
    if (
      hash !== (settings.appLockPinHash || '') ||
      salt !== (settings.appLockPinSalt || '') ||
      (legacyPin && settings.appLockPin) ||
      enabled !== Boolean(settings.appLockEnabled)
    ) {
      const migrated: AppSettings = {
        ...settings,
        appLockPin: '',
        appLockPinHash: hash,
        appLockPinSalt: salt,
        appLockEnabled: enabled,
        appLockFailedAttempts: settings.appLockFailedAttempts || 0,
        appLockLockedUntil: settings.appLockLockedUntil || '',
      };
      await dbSaveSettings(migrated);
      return migrated;
    }
    return settings;
  } catch {
    // If hashing is unavailable, never keep a plaintext PIN or claim the app
    // is locked with no usable credential.
    return {
      ...settings,
      appLockPin: '',
      appLockEnabled: false,
      appLockFailedAttempts: 0,
      appLockLockedUntil: '',
    };
  }
}

export const useVaultStore = create<VaultState>((set, get) => ({
  isHydrated: false,
  isSubmitting: false,
  error: null,

  settings: DEFAULT_SETTINGS,
  accounts: [],
  transactions: [],
  items: [],
  itemHistory: [],
  activities: [],
  reminders: [],
  savingsGoals: [],

  hydrateFromDB: async () => {
    try {
      const [
        storedSettings,
        accounts,
        transactions,
        items,
        itemHistory,
        activities,
        storedReminders,
        savingsGoals,
      ] = await Promise.all([
        dbGetSettings(),
        dbGetAllAccounts(),
        dbGetAllTransactions(),
        dbGetAllItems(),
        dbGetItemHistory(),
        dbGetAllActivities(),
        dbGetAllReminders(),
        dbGetAllSavingsGoals(),
      ]);

      let settings = await migrateLegacyAppLock(storedSettings);
      let reminders = storedReminders;
      let nextTransactions = transactions;
      let hydrationWarning: string | null = null;

      // Materialize due weekly/monthly recurring transactions (capped at 12 per item)
      try {
        const todayISO = getNowInNPT().isoDate;
        const recurringDue = nextTransactions.filter(
          (t) =>
            (t.recurrence === 'weekly' || t.recurrence === 'monthly') &&
            t.dateISO < todayISO
        );
        if (recurringDue.length > 0) {
          const advanceDate = (iso: string, mode: 'weekly' | 'monthly'): string => {
            const [y, m, d] = iso.split('-').map(Number);
            const dt = new Date(Date.UTC(y, m - 1, d));
            if (mode === 'weekly') {
              dt.setUTCDate(dt.getUTCDate() + 7);
            } else {
              const targetMonth = dt.getUTCMonth() + 1;
              dt.setUTCMonth(targetMonth);
              // Clamp end-of-month rollover (e.g. Jan 31 -> Feb 28)
              if (dt.getUTCMonth() !== targetMonth % 12) {
                dt.setUTCDate(0);
              }
            }
            return dt.toISOString().slice(0, 10);
          };

          const created: Transaction[] = [];
          const updatedIds = new Set<string>();
          for (const seed of recurringDue) {
            const mode = seed.recurrence as 'weekly' | 'monthly';
            let cursor = advanceDate(seed.dateISO, mode);
            let steps = 0;
            const chain: string[] = [];
            while (cursor <= todayISO && steps < 12) {
              chain.push(cursor);
              cursor = advanceDate(cursor, mode);
              steps += 1;
            }
            if (chain.length === 0) continue;

            const nowStamp = new Date().toISOString();
            const retiredSeed: Transaction = {
              ...seed,
              recurrence: 'none',
              updatedAt: nowStamp,
            };
            await dbUpdateTransaction(retiredSeed);
            updatedIds.add(seed.id);

            for (let i = 0; i < chain.length; i += 1) {
              const isLatest = i === chain.length - 1;
              const spawned: Transaction = {
                ...seed,
                id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${i}`,
                dateISO: chain[i],
                recurrence: isLatest ? mode : 'none',
                createdAt: nowStamp,
                updatedAt: nowStamp,
              };
              await dbInsertTransaction(spawned);
              created.push(spawned);
            }
          }

          if (created.length > 0) {
            nextTransactions = [
              ...created,
              ...nextTransactions.map((t) =>
                updatedIds.has(t.id) ? { ...t, recurrence: 'none' as const } : t
              ),
            ].sort((a, b) => b.dateISO.localeCompare(a.dateISO));
          }
        }
      } catch {
        // Non-blocking: never fail startup if recurring catch-up hits an edge case.
      }

      // Keep the splash visible until a one-time plan migration finishes. This
      // prevents a user edit from racing the async notification rebuild.
      set({
        isHydrated: false,
        settings,
        accounts,
        transactions: nextTransactions,
        items,
        itemHistory,
        activities,
        reminders,
        savingsGoals,
        error: null,
      });

      configureAlertSpeech(
        Boolean(settings.speakAlerts),
        settings.alertVoice,
        settings.alertVoiceId
      );

      if (
        settings.notificationsEnabled &&
        reminders.some(reminderNeedsAlarm) &&
        notificationPlanIsDue(settings)
      ) {
        const permissionGranted = await getNotificationPermissionGranted();
        if (permissionGranted) {
          try {
            reminders = await rebuildReminderNotifications(
              settings,
              reminders,
              false
            );
            settings = {
              ...settings,
              notificationPlanVersion: NOTIFICATION_PLAN_VERSION,
              notificationPlanUpdatedAt: new Date().toISOString(),
            };
            await dbSaveSettings(settings);
          } catch (err) {
            hydrationWarning =
              err instanceof Error
                ? err.message
                : 'Could not rebuild reminder alarms';
          }
        }
      }

      set({
        isHydrated: true,
        settings,
        reminders,
        error: hydrationWarning,
      });
    } catch (err) {
      set({
        isHydrated: true,
        error: err instanceof Error ? err.message : 'Failed to load database',
      });
    }
  },

  clearError: () => set({ error: null }),

  updateSettings: async (partial) => {
    const prevSettings = get().settings;
    const nextSettings: AppSettings = {
      ...prevSettings,
      ...partial,
    };
    set({ settings: nextSettings, error: null });

    try {
      await dbSaveSettings(nextSettings);
    } catch (err) {
      set({
        settings: prevSettings,
        error:
          err instanceof Error ? err.message : 'Failed to save settings',
      });
      return false;
    }

    if (
      partial.speakAlerts !== undefined ||
      partial.alertVoice !== undefined ||
      partial.alertVoiceId !== undefined
    ) {
      configureAlertSpeech(
        Boolean(nextSettings.speakAlerts),
        nextSettings.alertVoice,
        nextSettings.alertVoiceId
      );
    }

    // If notificationsEnabled or alarmRepeatCount changed, sync all pending reminder notifications.
    const notifToggled =
      partial.notificationsEnabled !== undefined &&
      partial.notificationsEnabled !== prevSettings.notificationsEnabled;
    const repeatChanged =
      partial.alarmRepeatCount !== undefined &&
      partial.alarmRepeatCount !== prevSettings.alarmRepeatCount;
    const calendarChanged =
      partial.preferredCalendar !== undefined &&
      partial.preferredCalendar !== prevSettings.preferredCalendar;
    const speechChanged =
      (partial.speakAlerts !== undefined &&
        partial.speakAlerts !== prevSettings.speakAlerts) ||
      (partial.alertVoiceId !== undefined &&
        partial.alertVoiceId !== prevSettings.alertVoiceId);

    if (
      notifToggled ||
      ((repeatChanged || calendarChanged || speechChanged) &&
        nextSettings.notificationsEnabled)
    ) {
      try {
        const currentReminders = get().reminders;
        if (!nextSettings.notificationsEnabled) {
          await cancelAllScheduledReminderNotifications();
          const cleared: ReminderItem[] = [];
          for (const reminder of currentReminders) {
            if (reminder.notificationId) {
              await dbUpdateReminderNotificationId(reminder.id, '');
            }
            cleared.push({ ...reminder, notificationId: '' });
          }
          set({ reminders: cleared });
        } else {
          const granted = await requestNotificationPermissions(
            nextSettings.alarmRepeatCount || 1
          );
          if (!granted) {
            const disabled = {
              ...nextSettings,
              notificationsEnabled: false,
            };
            await dbSaveSettings(disabled);
            set({
              settings: disabled,
              error:
                'Android blocked notification permission, so reminders were disabled.',
            });
            return false;
          }
          const rebuilt = await rebuildReminderNotifications(
            nextSettings,
            currentReminders,
            false
          );
          const syncedSettings: AppSettings = {
            ...nextSettings,
            notificationPlanVersion: NOTIFICATION_PLAN_VERSION,
            notificationPlanUpdatedAt: new Date().toISOString(),
          };
          await dbSaveSettings(syncedSettings);
          set({ reminders: rebuilt, settings: syncedSettings });
        }
      } catch (err) {
        set({
          error:
            err instanceof Error
              ? err.message
              : 'Could not update reminder notifications',
        });
      }
    }

    return true;
  },

  // Accounts / Wallets
  addAccount: async (data) => {
    try {
      const validated = accountSchema.parse(data);
      const now = new Date().toISOString();
      const account: Account = {
        ...validated,
        id: `acc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      await dbInsertAccount(account);
      set((state) => ({ accounts: [...state.accounts, account], error: null }));
      return account;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to add wallet' });
      return null;
    }
  },

  updateAccount: async (id, partial) => {
    try {
      const existing = get().accounts.find((a) => a.id === id);
      if (!existing) return;
      const validated = accountSchema.parse({
        name: partial.name ?? existing.name,
        scope: partial.scope ?? existing.scope,
        initialBalance: partial.initialBalance ?? existing.initialBalance,
        paymentMethod: partial.paymentMethod ?? existing.paymentMethod,
        color: partial.color ?? existing.color,
      });
      const updated: Account = {
        ...existing,
        ...validated,
        updatedAt: new Date().toISOString(),
      };
      await dbUpdateAccount(updated);
      set((state) => ({
        accounts: state.accounts.map((a) => (a.id === id ? updated : a)),
        error: null,
      }));
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to update wallet' });
    }
  },

  removeAccount: async (id) => {
    try {
      const state = get();
      const target = state.accounts.find((a) => a.id === id);
      const remaining = state.accounts.filter((a) => a.id !== id);
      const fallback =
        remaining.find((a) => target && a.scope === target.scope) ||
        remaining[0];
      await dbDeleteAccount(id, fallback?.id);
      set((s) => ({
        accounts: s.accounts.filter((a) => a.id !== id),
        transactions: fallback
          ? s.transactions.map((t) => ({
              ...t,
              accountId: t.accountId === id ? fallback.id : t.accountId,
              toAccountId: t.toAccountId === id ? fallback.id : t.toAccountId,
              accountScope:
                t.accountId === id ? fallback.scope : t.accountScope,
            }))
          : s.transactions,
        error: null,
      }));
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to delete wallet' });
    }
  },

  addTransaction: async (data) => {
    if (get().isSubmitting) return null;
    set({ isSubmitting: true, error: null });
    try {
      const validated = transactionSchema.parse(data);
      const now = new Date().toISOString();
      const accounts = get().accounts;
      let accountId = validated.accountId;
      if (!accountId && accounts.length > 0) {
        const scope = validated.accountScope || 'Personal';
        const matched = accounts.find((a) => {
          if (a.scope !== scope) return false;
          if (validated.paymentMethod === 'Bank Transfer' && a.paymentMethod === 'Bank Transfer') return true;
          if (validated.paymentMethod === 'Cash' && a.paymentMethod === 'Cash') return true;
          return a.paymentMethod === validated.paymentMethod;
        });
        accountId = matched ? matched.id : accounts.find((a) => a.scope === scope)?.id || accounts[0]?.id;
      }

      const newTxn: Transaction = {
        ...validated,
        accountId,
        id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAt: now,
        updatedAt: now,
      };
      await dbInsertTransaction(newTxn);
      set((state) => ({
        transactions: [newTxn, ...state.transactions].sort(
          (a, b) => b.dateISO.localeCompare(a.dateISO) || b.createdAt.localeCompare(a.createdAt)
        ),
        isSubmitting: false,
      }));
      return newTxn;
    } catch (err) {
      set({
        isSubmitting: false,
        error: err instanceof Error ? err.message : 'Failed to save transaction',
      });
      throw err;
    }
  },

  editTransaction: async (id, data) => {
    if (get().isSubmitting) return;
    set({ isSubmitting: true, error: null });
    try {
      const existing = get().transactions.find((t) => t.id === id);
      if (!existing) {
        set({ isSubmitting: false });
        return;
      }

      const validated = transactionSchema.parse(data);
      const accounts = get().accounts;
      let accountId = validated.accountId || existing.accountId;
      if (!validated.toAccountId && accounts.length > 0) {
        const scope =
          validated.accountScope || existing.accountScope || 'Personal';
        const payment = validated.paymentMethod || existing.paymentMethod;
        const matched = accounts.find((a) => {
          if (a.scope !== scope) return false;
          if (payment === 'Bank Transfer' && a.paymentMethod === 'Bank Transfer') return true;
          if (payment === 'Cash' && a.paymentMethod === 'Cash') return true;
          return a.paymentMethod === payment;
        });
        if (matched) accountId = matched.id;
      }

      const updated: Transaction = {
        ...existing,
        ...validated,
        accountId,
        toAccountId: validated.toAccountId,
        updatedAt: new Date().toISOString(),
      };
      await dbUpdateTransaction(updated);
      set((state) => ({
        transactions: state.transactions
          .map((t) => (t.id === id ? updated : t))
          .sort(
            (a, b) => b.dateISO.localeCompare(a.dateISO) || b.createdAt.localeCompare(a.createdAt)
          ),
        isSubmitting: false,
      }));
    } catch (err) {
      set({
        isSubmitting: false,
        error: err instanceof Error ? err.message : 'Failed to update transaction',
      });
      throw err;
    }
  },

  removeTransaction: async (id) => {
    const prev = get().transactions;
    set({
      transactions: prev.filter((t) => t.id !== id),
      error: null,
    });
    try {
      await dbDeleteTransaction(id);
    } catch (err) {
      set({
        transactions: prev,
        error:
          err instanceof Error ? err.message : 'Failed to delete transaction',
      });
    }
  },

  // Items
  addItem: async (data, note) => {
    if (get().isSubmitting) return null;
    set({ isSubmitting: true, error: null });
    try {
      const validated = itemSchema.parse(data);
      const now = new Date().toISOString();
      const newItem: PersonalItem = {
        ...validated,
        id: `itm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAt: now,
        updatedAt: now,
      };
      await dbInsertItem(newItem, note);
      const itemHistory = await dbGetItemHistory();
      set((state) => ({
        items: [newItem, ...state.items],
        itemHistory,
        isSubmitting: false,
      }));
      return newItem;
    } catch (err) {
      set({
        isSubmitting: false,
        error: err instanceof Error ? err.message : 'Failed to save item',
      });
      throw err;
    }
  },

  editItem: async (id, data, note) => {
    if (get().isSubmitting) return;
    set({ isSubmitting: true, error: null });
    try {
      const existing = get().items.find((i) => i.id === id);
      if (!existing) {
        set({ isSubmitting: false });
        return;
      }
      const validated = itemSchema.parse(data);
      const updated: PersonalItem = {
        ...existing,
        ...validated,
        updatedAt: new Date().toISOString(),
      };
      await dbUpdateItem(updated, existing.status, note);
      if (existing.imageUri && existing.imageUri !== updated.imageUri) {
        deletePersistedItemImage(existing.imageUri);
      }
      const itemHistory = await dbGetItemHistory();
      set((state) => ({
        items: state.items.map((i) => (i.id === id ? updated : i)),
        itemHistory,
        isSubmitting: false,
      }));
    } catch (err) {
      set({
        isSubmitting: false,
        error: err instanceof Error ? err.message : 'Failed to update item',
      });
      throw err;
    }
  },

  removeItem: async (id) => {
    const prevItems = get().items;
    const prevHistory = get().itemHistory;
    const existing = prevItems.find((item) => item.id === id);
    set({
      items: prevItems.filter((i) => i.id !== id),
      itemHistory: prevHistory.filter((h) => h.itemId !== id),
      error: null,
    });
    try {
      await dbDeleteItem(id);
      if (existing?.imageUri) deletePersistedItemImage(existing.imageUri);
    } catch (err) {
      set({
        items: prevItems,
        itemHistory: prevHistory,
        error: err instanceof Error ? err.message : 'Failed to delete item',
      });
    }
  },

  // Activities
  addActivity: async (data) => {
    if (get().isSubmitting) return null;
    set({ isSubmitting: true, error: null });
    try {
      const validated = activitySchema.parse(data);
      const now = new Date().toISOString();
      const newActivity: ActivityRecord = {
        ...validated,
        id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAt: now,
        updatedAt: now,
      };
      await dbInsertActivity(newActivity);
      set((state) => ({
        activities: [newActivity, ...state.activities],
        isSubmitting: false,
      }));
      return newActivity;
    } catch (err) {
      set({
        isSubmitting: false,
        error: err instanceof Error ? err.message : 'Failed to save activity',
      });
      throw err;
    }
  },

  editActivity: async (id, data) => {
    if (get().isSubmitting) return;
    set({ isSubmitting: true, error: null });
    try {
      const existing = get().activities.find((a) => a.id === id);
      if (!existing) {
        set({ isSubmitting: false });
        return;
      }
      const validated = activitySchema.parse(data);
      const updated: ActivityRecord = {
        ...existing,
        ...validated,
        updatedAt: new Date().toISOString(),
      };
      await dbUpdateActivity(updated);
      set((state) => ({
        activities: state.activities.map((a) => (a.id === id ? updated : a)),
        isSubmitting: false,
      }));
    } catch (err) {
      set({
        isSubmitting: false,
        error: err instanceof Error ? err.message : 'Failed to update activity',
      });
      throw err;
    }
  },

  toggleActivityStatus: async (id, dateISO) => {
    const existing = get().activities.find((a) => a.id === id);
    if (!existing) return;
    const targetDate = dateISO || getNowInNPT().isoDate;
    const isRecurring =
      existing.repeat === 'everyday' || existing.repeat === 'weekdays';

    let updated: ActivityRecord;
    if (isRecurring) {
      const prevDates = existing.completedDates || [];
      const alreadyDone = prevDates.includes(targetDate);
      const nextDates = alreadyDone
        ? prevDates.filter((d) => d !== targetDate)
        : [...prevDates, targetDate];
      const todayISO = getNowInNPT().isoDate;
      updated = {
        ...existing,
        completedDates: nextDates,
        status: nextDates.includes(todayISO) ? 'completed' : 'pending',
        updatedAt: new Date().toISOString(),
      };
    } else {
      updated = {
        ...existing,
        status: existing.status === 'completed' ? 'pending' : 'completed',
        updatedAt: new Date().toISOString(),
      };
    }

    // Optimistic UI update + crisp tactile tick so tapping a habit feels instant (0ms)
    triggerLightHaptic();
    set((state) => ({
      activities: state.activities.map((a) => (a.id === id ? updated : a)),
      error: null,
    }));

    try {
      await dbUpdateActivity(updated);
    } catch (err) {
      set((state) => ({
        activities: state.activities.map((a) => (a.id === id ? existing : a)),
        error:
          err instanceof Error ? err.message : 'Failed to update activity',
      }));
    }
  },

  removeActivity: async (id) => {
    const prev = get().activities;
    set({
      activities: prev.filter((a) => a.id !== id),
      error: null,
    });
    try {
      await dbDeleteActivity(id);
    } catch (err) {
      set({
        activities: prev,
        error:
          err instanceof Error ? err.message : 'Failed to delete activity',
      });
    }
  },

  // Reminders
  addReminder: async (data) => {
    if (get().isSubmitting) return null;
    set({ isSubmitting: true, error: null });
    try {
      const validated = reminderSchema.parse(data);
      const now = new Date().toISOString();
      const draft: ReminderItem = {
        ...validated,
        id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        isCompleted: false,
        notificationId: '',
        createdAt: now,
        updatedAt: now,
      };
      await dbInsertReminder(draft);
      set((state) => ({
        reminders: [...state.reminders, draft].sort((a, b) =>
          `${a.dateISO}T${a.timeString}`.localeCompare(`${b.dateISO}T${b.timeString}`)
        ),
        isSubmitting: false,
      }));

      // Schedule Android alarms asynchronously so saving/closing never blocks UI.
      const settings = get().settings;
      const activeCount = get().reminders.filter(reminderNeedsAlarm).length;
      void scheduleReminderNotification(
        draft,
        settings.notificationsEnabled,
        settings.alarmRepeatCount || 1,
        settings.alertVoice,
        true,
        getReminderTriggerBudget(activeCount),
        settings.preferredCalendar === 'AD'
      ).then(async (notifId) => {
        if (!notifId) return;
        await dbUpdateReminderNotificationId(draft.id, notifId);
        set((state) => ({
          reminders: state.reminders.map((r) =>
            r.id === draft.id ? { ...r, notificationId: notifId } : r
          ),
        }));
      });

      return draft;
    } catch (err) {
      set({
        isSubmitting: false,
        error: err instanceof Error ? err.message : 'Failed to create reminder',
      });
      throw err;
    }
  },

  editReminder: async (id, data) => {
    if (get().isSubmitting) return null;
    set({ isSubmitting: true, error: null });
    try {
      const existing = get().reminders.find((r) => r.id === id);
      if (!existing) {
        set({ isSubmitting: false });
        return null;
      }
      const validated = reminderSchema.parse(data);
      const draft: ReminderItem = {
        ...existing,
        ...validated,
        updatedAt: new Date().toISOString(),
      };
      await dbUpdateReminder(draft);
      set((state) => ({
        reminders: state.reminders.map((r) => (r.id === id ? draft : r)),
        isSubmitting: false,
      }));

      // Rebuild Android alarms in the background so edits close immediately.
      const settings = get().settings;
      const activeCount = get().reminders.filter(reminderNeedsAlarm).length;
      void scheduleReminderNotification(
        draft,
        settings.notificationsEnabled,
        settings.alarmRepeatCount || 1,
        settings.alertVoice,
        true,
        getReminderTriggerBudget(activeCount),
        settings.preferredCalendar === 'AD'
      ).then(async (notifId) => {
        if (notifId === (draft.notificationId || '')) return;
        await dbUpdateReminderNotificationId(id, notifId);
        set((state) => ({
          reminders: state.reminders.map((r) =>
            r.id === id ? { ...r, notificationId: notifId } : r
          ),
        }));
      });

      return draft;
    } catch (err) {
      set({
        isSubmitting: false,
        error: err instanceof Error ? err.message : 'Failed to update reminder',
      });
      throw err;
    }
  },

  toggleReminderCompleted: async (id, targetDateISO) => {
    const existing = get().reminders.find((r) => r.id === id);
    if (!existing) return;

    const isRepeating = Boolean(existing.recurrence && existing.recurrence !== 'none');

    try {
      if (isRepeating) {
        // Repeating reminders (Daily / Weekdays / Weekly / Monthly) stay active in Upcoming
        // and only record today's check-off in `completedDates` instead of moving to Done forever.
        const dateKey = targetDateISO || getNowInNPT().isoDate;
        const currentDates = Array.isArray(existing.completedDates)
          ? existing.completedDates
          : [];
        const alreadyDoneToday = currentDates.includes(dateKey);
        const nextDates = alreadyDoneToday
          ? currentDates.filter((d) => d !== dateKey)
          : [...currentDates, dateKey];

        const updated: ReminderItem = {
          ...existing,
          isCompleted: false,
          completedDates: nextDates,
          updatedAt: new Date().toISOString(),
        };
        // Optimistic UI update + crisp tactile tick so tapping a repeating reminder feels instant
        triggerLightHaptic();
        set((state) => ({
          reminders: state.reminders.map((r) => (r.id === id ? updated : r)),
          error: null,
        }));
        await dbUpdateReminder(updated);

        // Rebuild the rolling plan in the background so tapping stays instant (0ms).
        const settings = get().settings;
        const activeCount = get().reminders.filter(reminderNeedsAlarm).length;
        void scheduleReminderNotification(
          updated,
          settings.notificationsEnabled,
          settings.alarmRepeatCount || 1,
          settings.alertVoice,
          false,
          getReminderTriggerBudget(activeCount),
          settings.preferredCalendar === 'AD'
        ).then(async (notifId) => {
          if (notifId === (updated.notificationId || '')) return;
          await dbUpdateReminderNotificationId(id, notifId);
          set((state) => ({
            reminders: state.reminders.map((r) =>
              r.id === id ? { ...updated, notificationId: notifId } : r
            ),
          }));
        });
        return;
      }

      const nextCompleted = !existing.isCompleted;
      const optimistic: ReminderItem = {
        ...existing,
        isCompleted: nextCompleted,
        updatedAt: new Date().toISOString(),
      };
      // Optimistic UI update before awaiting notification/DB work
      set((state) => ({
        reminders: state.reminders.map((r) => (r.id === id ? optimistic : r)),
        error: null,
      }));

      let notifId = existing.notificationId || '';

      if (nextCompleted) {
        await cancelScheduledReminderPlan(id);
        notifId = '';
      } else {
        const settings = get().settings;
        notifId = await scheduleReminderNotification(
          { ...existing, isCompleted: false },
          settings.notificationsEnabled,
          settings.alarmRepeatCount || 1,
          settings.alertVoice,
          false,
          getReminderTriggerBudget(
            get().reminders.filter(reminderNeedsAlarm).length
          ),
          settings.preferredCalendar === 'AD'
        );
      }

      const updated: ReminderItem = {
        ...optimistic,
        notificationId: notifId,
      };
      await dbUpdateReminder(updated);
      set((state) => ({
        reminders: state.reminders.map((r) => (r.id === id ? updated : r)),
        error: null,
      }));
    } catch (err) {
      set((state) => ({
        reminders: state.reminders.map((r) => (r.id === id ? existing : r)),
        error:
          err instanceof Error ? err.message : 'Failed to update reminder',
      }));
    }
  },

  cancelReminder: async (id, reason, targetDateISO) => {
    const trimmed = reason.trim();
    if (!trimmed) return;
    const existing = get().reminders.find((r) => r.id === id);
    if (!existing) return;

    const isRepeating = Boolean(
      existing.recurrence && existing.recurrence !== 'none'
    );

    if (isRepeating) {
      const dateKey = targetDateISO || getNowInNPT().isoDate;
      const updated: ReminderItem = {
        ...existing,
        isCancelled: false,
        cancelledDates: {
          ...(existing.cancelledDates || {}),
          [dateKey]: trimmed,
        },
        updatedAt: new Date().toISOString(),
      };
      triggerLightHaptic();
      set((state) => ({
        reminders: state.reminders.map((r) => (r.id === id ? updated : r)),
        error: null,
      }));
      try {
        await dbUpdateReminder(updated);
        const settings = get().settings;
        const activeCount = get().reminders.filter(reminderNeedsAlarm).length;
        void scheduleReminderNotification(
          updated,
          settings.notificationsEnabled,
          settings.alarmRepeatCount || 1,
          settings.alertVoice,
          false,
          getReminderTriggerBudget(activeCount),
          settings.preferredCalendar === 'AD'
        ).then(async (notifId) => {
          if (notifId === (updated.notificationId || '')) return;
          await dbUpdateReminderNotificationId(id, notifId);
          set((state) => ({
            reminders: state.reminders.map((r) =>
              r.id === id ? { ...updated, notificationId: notifId } : r
            ),
          }));
        });
      } catch (err) {
        set((state) => ({
          reminders: state.reminders.map((r) => (r.id === id ? existing : r)),
          error:
            err instanceof Error ? err.message : 'Failed to cancel reminder',
        }));
      }
      return;
    }

    const updated: ReminderItem = {
      ...existing,
      isCancelled: true,
      cancelReason: trimmed,
      isCompleted: false,
      notificationId: '',
      updatedAt: new Date().toISOString(),
    };
    triggerLightHaptic();
    set((state) => ({
      reminders: state.reminders.map((r) => (r.id === id ? updated : r)),
      error: null,
    }));

    try {
      await dbUpdateReminder(updated);
      void cancelReminderNotification(existing.notificationId);
      void cancelScheduledReminderPlan(id);
    } catch (err) {
      set((state) => ({
        reminders: state.reminders.map((r) => (r.id === id ? existing : r)),
        error:
          err instanceof Error ? err.message : 'Failed to cancel reminder',
      }));
    }
  },

  restoreCancelledReminder: async (id, targetDateISO) => {
    const existing = get().reminders.find((r) => r.id === id);
    if (!existing) return;

    const isRepeating = Boolean(
      existing.recurrence && existing.recurrence !== 'none'
    );

    let updated: ReminderItem;
    if (isRepeating) {
      const dateKey = targetDateISO || getNowInNPT().isoDate;
      const nextMap = { ...(existing.cancelledDates || {}) };
      delete nextMap[dateKey];
      updated = {
        ...existing,
        isCancelled: false,
        cancelledDates: nextMap,
        updatedAt: new Date().toISOString(),
      };
    } else {
      updated = {
        ...existing,
        isCancelled: false,
        cancelReason: '',
        updatedAt: new Date().toISOString(),
      };
    }

    triggerLightHaptic();
    set((state) => ({
      reminders: state.reminders.map((r) => (r.id === id ? updated : r)),
      error: null,
    }));

    try {
      await dbUpdateReminder(updated);
      const settings = get().settings;
      const notifId = await scheduleReminderNotification(
        updated,
        settings.notificationsEnabled,
        settings.alarmRepeatCount || 1,
        settings.alertVoice,
        false,
        getReminderTriggerBudget(
          get().reminders.filter(reminderNeedsAlarm).length
        ),
        settings.preferredCalendar === 'AD'
      );
      if (notifId !== (updated.notificationId || '')) {
        await dbUpdateReminderNotificationId(id, notifId);
      }
      set((state) => ({
        reminders: state.reminders.map((r) =>
          r.id === id ? { ...updated, notificationId: notifId } : r
        ),
        error: null,
      }));
    } catch (err) {
      set((state) => ({
        reminders: state.reminders.map((r) => (r.id === id ? existing : r)),
        error:
          err instanceof Error ? err.message : 'Failed to restore reminder',
      }));
    }
  },

  removeReminder: async (id) => {
    const prev = get().reminders;
    const existing = prev.find((r) => r.id === id);
    set({
      reminders: prev.filter((r) => r.id !== id),
      error: null,
    });
    try {
      await cancelReminderNotification(existing?.notificationId);
      await cancelScheduledReminderPlan(id);
      await dbDeleteReminder(id);
    } catch (err) {
      set({
        reminders: prev,
        error:
          err instanceof Error ? err.message : 'Failed to delete reminder',
      });
    }
  },

  // Savings Goals
  addSavingsGoal: async (data) => {
    if (get().isSubmitting) return null;
    set({ isSubmitting: true, error: null });
    try {
      const validated = savingsGoalSchema.parse(data);
      const now = new Date().toISOString();
      const newGoal: SavingsGoal = {
        ...validated,
        id: `goal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAt: now,
        updatedAt: now,
      };
      await dbInsertSavingsGoal(newGoal);
      set((state) => ({
        savingsGoals: [...state.savingsGoals, newGoal],
        isSubmitting: false,
      }));
      return newGoal;
    } catch (err) {
      set({
        isSubmitting: false,
        error:
          err instanceof Error ? err.message : 'Failed to create savings goal',
      });
      throw err;
    }
  },

  editSavingsGoal: async (id, data) => {
    if (get().isSubmitting) return;
    set({ isSubmitting: true, error: null });
    try {
      const existing = get().savingsGoals.find((g) => g.id === id);
      if (!existing) {
        set({ isSubmitting: false });
        return;
      }
      const validated = savingsGoalSchema.parse(data);
      const updated: SavingsGoal = {
        ...existing,
        ...validated,
        updatedAt: new Date().toISOString(),
      };
      await dbUpdateSavingsGoal(updated);
      set((state) => ({
        savingsGoals: state.savingsGoals.map((g) => (g.id === id ? updated : g)),
        isSubmitting: false,
      }));
    } catch (err) {
      set({
        isSubmitting: false,
        error:
          err instanceof Error ? err.message : 'Failed to update savings goal',
      });
      throw err;
    }
  },

  contributeToSavingsGoal: async (id, deltaAmount) => {
    const existing = get().savingsGoals.find((g) => g.id === id);
    if (!existing || !Number.isFinite(deltaAmount) || deltaAmount === 0) return;
    const nextSaved = Math.max(0, existing.savedAmount + deltaAmount);
    const updated: SavingsGoal = {
      ...existing,
      savedAmount: nextSaved,
      updatedAt: new Date().toISOString(),
    };
    try {
      await dbUpdateSavingsGoal(updated);
      set((state) => ({
        savingsGoals: state.savingsGoals.map((g) =>
          g.id === id ? updated : g
        ),
        error: null,
      }));
    } catch (err) {
      set({
        error:
          err instanceof Error ? err.message : 'Failed to update savings goal',
      });
    }
  },

  removeSavingsGoal: async (id) => {
    const prev = get().savingsGoals;
    set({
      savingsGoals: prev.filter((g) => g.id !== id),
      error: null,
    });
    try {
      await dbDeleteSavingsGoal(id);
    } catch (err) {
      set({
        savingsGoals: prev,
        error:
          err instanceof Error ? err.message : 'Failed to delete savings goal',
      });
    }
  },

  processQuickCommand: async (rawText: string) => {
    const parsed = parseQuickInput(rawText);
    const npt = getNowInNPT();
    const createdIds: {
      transactionId?: string;
      itemId?: string;
      activityId?: string;
      reminderId?: string;
    } = {};

    try {
      if (parsed.intent === 'reminder') {
        const title = parsed.title;
        const dateISO = parsed.dateISO || npt.isoDate;
        const timeString = parsed.timeString || '09:00';
        const created = await get().addReminder({
          title,
          description: '',
          dateISO,
          timeString,
          priority: 'Medium',
          category: parsed.category || 'Bills & Finance',
          recurrence: parsed.recurrence || 'none',
          alertMode: 'both',
        });
        if (!created) {
          throw new Error('Could not save the reminder. Please try again.');
        }
        createdIds.reminderId = created.id;

        return {
          success: true,
          message: parsed.humanSummary,
          parsed,
          undoAction: async () => {
            if (createdIds.reminderId) {
              await get().removeReminder(createdIds.reminderId);
            }
          },
        };
      }

      if (parsed.intent === 'activity') {
        const created = await get().addActivity({
          title: parsed.title,
          description: `Logged via Quick Input: "${rawText}"`,
          category: parsed.category || 'Health',
          dateISO: npt.isoDate,
          timeString: parsed.timeString || npt.time24,
          numericValue: parsed.numericValue || 1,
          unit: parsed.unit || 'mins',
          status: 'completed',
        });
        if (!created) {
          throw new Error('Could not save the activity. Please try again.');
        }
        createdIds.activityId = created.id;

        return {
          success: true,
          message: parsed.humanSummary,
          parsed,
          undoAction: async () => {
            if (createdIds.activityId) {
              await get().removeActivity(createdIds.activityId);
            }
          },
        };
      }

      // Financial transaction (Income or Expense)
      const accounts = get().accounts;
      let matchedAccount = accounts.find((a) => {
        if (parsed.accountScope && a.scope !== parsed.accountScope) return false;
        if (parsed.paymentMethod === 'Bank Transfer' && a.paymentMethod === 'Bank Transfer') return true;
        if (parsed.paymentMethod === 'Cash' && a.paymentMethod === 'Cash') return true;
        return a.paymentMethod === parsed.paymentMethod;
      });

      if (!matchedAccount && accounts.length > 0) {
        matchedAccount = accounts.find((a) => a.scope === (parsed.accountScope || 'Personal')) || accounts[0];
      }

      const txnAmount = parsed.amount || 0;
      if (txnAmount <= 0) {
        return {
          success: false,
          message:
            'Please include a positive amount, for example “coffee 150 cash”.',
          parsed,
        };
      }

      const createdTxn = await get().addTransaction({
        type: parsed.intent === 'income' ? 'income' : 'expense',
        title: parsed.title,
        amount: txnAmount,
        category: parsed.category || (parsed.intent === 'income' ? 'Other Income' : 'Shopping'),
        dateISO: npt.isoDate,
        paymentMethod: parsed.paymentMethod || matchedAccount?.paymentMethod || 'Cash',
        accountId: matchedAccount?.id,
        accountScope: parsed.accountScope || matchedAccount?.scope || 'Personal',
        description: `Added via Quick Input: "${rawText}"`,
      });
      if (!createdTxn) {
        throw new Error('Could not save the transaction. Please try again.');
      }
      createdIds.transactionId = createdTxn.id;

      // If user bought an item (e.g. "bought notebook, 5000"), also catalog into items inventory!
      if (parsed.isItemAndExpense) {
        const createdItem = await get().addItem(
          {
            name: parsed.itemName || parsed.title,
            description: `Auto-cataloged via Quick Input: "${rawText}"`,
            category: parsed.itemCategory || 'Books',
            purchasePrice: txnAmount,
            purchaseDateISO: npt.isoDate,
            quantity: 1,
            imageUri: '',
            location: parsed.itemLocation || 'Home / Study',
            status: 'Owned',
          },
          'Auto-cataloged from Quick Input message'
        );
        if (createdItem) createdIds.itemId = createdItem.id;
      }

      return {
        success: true,
        message: parsed.humanSummary,
        parsed,
        undoAction: async () => {
          if (createdIds.transactionId) {
            await get().removeTransaction(createdIds.transactionId);
          }
          if (createdIds.itemId) {
            await get().removeItem(createdIds.itemId);
          }
        },
      };
    } catch (err) {
      // Avoid leaving a partial multi-record command behind (for example, a
      // transaction saved before its linked item failed to save).
      const rollbackActions = [
        createdIds.itemId ? () => get().removeItem(createdIds.itemId!) : null,
        createdIds.transactionId
          ? () => get().removeTransaction(createdIds.transactionId!)
          : null,
        createdIds.activityId
          ? () => get().removeActivity(createdIds.activityId!)
          : null,
        createdIds.reminderId
          ? () => get().removeReminder(createdIds.reminderId!)
          : null,
      ].filter((action): action is () => Promise<void> => action !== null);

      for (const rollback of rollbackActions) {
        try {
          await rollback();
        } catch {
          // Best-effort cleanup; preserve the original error below.
        }
      }

      return {
        success: false,
        message: err instanceof Error ? err.message : 'Failed to process command',
        parsed,
      };
    }
  },

  getFullBackupPayload: () => {
    const state = get();
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      // The app-lock PIN is a device-local credential. It must never travel in a
      // shareable backup file, so exports always contain an empty PIN.
      settings: toPortableBackupSettings(state.settings),
      accounts: state.accounts,
      transactions: state.transactions,
      items: state.items,
      itemHistory: state.itemHistory,
      activities: state.activities,
      reminders: state.reminders,
      savingsGoals: state.savingsGoals,
    };
  },

  restoreFromBackup: async (payload) => {
    // The app lock belongs to this device, not to the backup file. Capture it
    // before restored settings overwrite it and re-apply it after hydration.
    const localLock = {
      appLockEnabled: get().settings.appLockEnabled,
      appLockPin: get().settings.appLockPin,
      appLockPinHash: get().settings.appLockPinHash,
      appLockPinSalt: get().settings.appLockPinSalt,
      appLockFailedAttempts: get().settings.appLockFailedAttempts,
      appLockLockedUntil: get().settings.appLockLockedUntil,
    };

    // Materialize inline item & transaction photos before SQLite starts pointing at them.
    const materializeImages = async <
      T extends { imageUri?: string; imageBase64?: string; imageExtension?: string }
    >(
      records: T[]
    ): Promise<T[]> => {
      const out: T[] = [];
      for (const rec of records) {
        let imageUri = rec.imageUri || '';
        if (rec.imageBase64) {
          const restoredUri = await restorePersistedItemImage(
            rec.imageBase64,
            rec.imageExtension
          );
          imageUri = restoredUri || '';
        }
        out.push({
          ...rec,
          imageUri,
          imageBase64: undefined,
          imageExtension: undefined,
        });
      }
      return out;
    };

    const restoredItems = await materializeImages(payload.items);
    const restoredTransactions = await materializeImages(payload.transactions);

    // Cancel any existing scheduled notifications before overwriting database
    for (const existing of get().reminders) {
      await cancelReminderNotification(existing.notificationId);
      await cancelScheduledReminderPlan(existing.id);
    }
    await dbRestoreBackup({
      ...payload,
      items: restoredItems,
      transactions: restoredTransactions,
    });
    await get().hydrateFromDB();

    // Backups never carry credentials, so re-apply this device's lock state.
    const reconciledSettings = applyLocalDeviceSettings(
      get().settings,
      localLock
    );
    set({ settings: reconciledSettings });
    await dbSaveSettings(reconciledSettings);
    configureAlertSpeech(
      Boolean(reconciledSettings.speakAlerts),
      reconciledSettings.alertVoice,
      reconciledSettings.alertVoiceId
    );

    // Reminder notifications are already cancelled above and rescheduled by
    // hydrateFromDB(), which cancels every pending notification first. Skipping
    // a second pass here avoids two concurrent scheduling runs on one restore.
  },

  resetAllData: async () => {
    // Cancel any active scheduled notifications before resetting
    for (const existing of get().reminders) {
      await cancelReminderNotification(existing.notificationId);
      await cancelScheduledReminderPlan(existing.id);
    }
    await dbResetAllUserData();
    await get().hydrateFromDB();
  },
}));

/**
 * Financial selector utility:
 * Total Balance = Total Income − Total Expenses
 */
export function calculateFinancialSummary(transactions: Transaction[]): {
  totalIncome: number;
  totalExpense: number;
  totalBalance: number;
} {
  let totalIncome = 0;
  let totalExpense = 0;

  for (const t of transactions) {
    if (t.toAccountId) continue; // Wallet transfers do not affect income/expense totals
    const amt = Number(t.amount) || 0;
    if (t.type === 'income') {
      totalIncome += amt;
    } else {
      totalExpense += amt;
    }
  }

  return {
    totalIncome,
    totalExpense,
    totalBalance: totalIncome - totalExpense,
  };
}
