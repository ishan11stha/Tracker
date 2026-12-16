import * as SQLite from 'expo-sqlite';
import {
  Account,
  ActivityRecord,
  AppSettings,
  ItemHistoryLog,
  PersonalItem,
  ReminderItem,
  SavingsGoal,
  Transaction,
  appSettingsSchema,
} from '../types';
import { DEFAULT_SETTINGS } from '../constants/appSettings';

function getDefaultAccountsList(): Account[] {
  const nowStamp = new Date().toISOString();
  return [
    {
      id: 'acc_personal_bank',
      name: 'Bank',
      scope: 'Personal',
      initialBalance: 0,
      paymentMethod: 'Bank Transfer',
      color: '#38495A',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
    {
      id: 'acc_personal_cash',
      name: 'Cash',
      scope: 'Personal',
      initialBalance: 0,
      paymentMethod: 'Cash',
      color: '#165E47',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
    {
      id: 'acc_family_bank',
      name: 'Bank',
      scope: 'Family',
      initialBalance: 0,
      paymentMethod: 'Bank Transfer',
      color: '#854F1A',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
    {
      id: 'acc_family_cash',
      name: 'Cash',
      scope: 'Family',
      initialBalance: 0,
      paymentMethod: 'Cash',
      color: '#80603A',
      createdAt: nowStamp,
      updatedAt: nowStamp,
    },
  ];
}

let dbInstance: SQLite.SQLiteDatabase | null = null;
let dbInitPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Thread/concurrency-safe singleton database accessor.
 * Ensures concurrent callers on app startup share one initialization transaction.
 */
export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }
  if (dbInitPromise) {
    return dbInitPromise;
  }
  dbInitPromise = (async () => {
    const db = await SQLite.openDatabaseAsync('vault_app.db');
    await initializeSchema(db);
    dbInstance = db;
    return db;
  })();

  try {
    return await dbInitPromise;
  } catch (err) {
    dbInitPromise = null;
    throw err;
  }
}

async function initializeSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
      title TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      category TEXT NOT NULL,
      dateISO TEXT NOT NULL,
      paymentMethod TEXT NOT NULL,
      recurrence TEXT DEFAULT 'none',
      imageUri TEXT DEFAULT '',
      description TEXT DEFAULT '',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(dateISO DESC);
    CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);

    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      recurrence TEXT DEFAULT 'none',
      imageUri TEXT DEFAULT '',
      description TEXT DEFAULT '',
      category TEXT NOT NULL,
      purchasePrice REAL NOT NULL DEFAULT 0,
      purchaseDateISO TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      imageUri TEXT DEFAULT '',
      location TEXT NOT NULL,
      status TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS item_history (
      id TEXT PRIMARY KEY NOT NULL,
      itemId TEXT NOT NULL,
      action TEXT NOT NULL,
      previousStatus TEXT,
      newStatus TEXT NOT NULL,
      note TEXT DEFAULT '',
      timestamp TEXT NOT NULL,
      FOREIGN KEY (itemId) REFERENCES items(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_item_history_item ON item_history(itemId);

    CREATE TABLE IF NOT EXISTS activities (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      recurrence TEXT DEFAULT 'none',
      imageUri TEXT DEFAULT '',
      description TEXT DEFAULT '',
      category TEXT NOT NULL,
      dateISO TEXT NOT NULL,
      timeString TEXT NOT NULL,
      numericValue REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'mins',
      status TEXT NOT NULL CHECK(status IN ('completed', 'pending')),
      repeat TEXT NOT NULL DEFAULT 'once',
      completedDates TEXT NOT NULL DEFAULT '[]',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_activities_date ON activities(dateISO DESC);

    CREATE TABLE IF NOT EXISTS reminders (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      recurrence TEXT DEFAULT 'none',
      imageUri TEXT DEFAULT '',
      description TEXT DEFAULT '',
      dateISO TEXT NOT NULL,
      timeString TEXT NOT NULL,
      priority TEXT NOT NULL CHECK(priority IN ('Low', 'Medium', 'High')),
      category TEXT NOT NULL,
      recurrence TEXT NOT NULL DEFAULT 'none',
      alertMode TEXT NOT NULL DEFAULT 'both',
      isCompleted INTEGER NOT NULL DEFAULT 0,
      completedDates TEXT DEFAULT '[]',
      isCancelled INTEGER NOT NULL DEFAULT 0,
      cancelReason TEXT DEFAULT '',
      cancelledDates TEXT DEFAULT '{}',
      notificationId TEXT DEFAULT '',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_reminders_date ON reminders(dateISO ASC);

    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      scope TEXT NOT NULL CHECK(scope IN ('Personal', 'Family')),
      initialBalance REAL NOT NULL DEFAULT 0,
      paymentMethod TEXT NOT NULL,
      color TEXT DEFAULT '#38495A',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS savings_goals (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      targetAmount REAL NOT NULL CHECK(targetAmount > 0),
      savedAmount REAL NOT NULL DEFAULT 0,
      targetDateISO TEXT DEFAULT '',
      icon TEXT NOT NULL DEFAULT 'target',
      color TEXT NOT NULL DEFAULT '#165E47',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
  `);

  // Run non-destructive column migrations for existing databases
  try {
    await db.execAsync(`ALTER TABLE transactions ADD COLUMN accountId TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.execAsync(`ALTER TABLE transactions ADD COLUMN accountScope TEXT DEFAULT 'Personal';`);
  } catch {
    // Column already exists
  }
  try {
    await db.execAsync(`ALTER TABLE transactions ADD COLUMN toAccountId TEXT;`);
  } catch {
    // Column already exists
  }
  try {
    await db.execAsync(`ALTER TABLE transactions ADD COLUMN recurrence TEXT DEFAULT 'none';`);
  } catch {
    // Column already exists
  }
  try {
    await db.execAsync(`ALTER TABLE transactions ADD COLUMN imageUri TEXT DEFAULT '';`);
  } catch {
    // Column already exists
  }
  try {
    await db.execAsync(`ALTER TABLE reminders ADD COLUMN alertMode TEXT DEFAULT 'both';`);
  } catch {
    // Column already exists
  }
  try {
    await db.execAsync(`ALTER TABLE reminders ADD COLUMN completedDates TEXT DEFAULT '[]';`);
  } catch {
    // Column already exists
  }
  try {
    await db.execAsync(`ALTER TABLE reminders ADD COLUMN isCancelled INTEGER NOT NULL DEFAULT 0;`);
  } catch {
    // Column already exists
  }
  try {
    await db.execAsync(`ALTER TABLE reminders ADD COLUMN cancelReason TEXT DEFAULT '';`);
  } catch {
    // Column already exists
  }
  try {
    await db.execAsync(`ALTER TABLE reminders ADD COLUMN cancelledDates TEXT DEFAULT '{}';`);
  } catch {
    // Column already exists
  }
  try {
    await db.execAsync(`ALTER TABLE activities ADD COLUMN repeat TEXT DEFAULT 'once';`);
  } catch {
    // Column already exists
  }
  try {
    await db.execAsync(`ALTER TABLE activities ADD COLUMN completedDates TEXT DEFAULT '[]';`);
  } catch {
    // Column already exists
  }

  // Ensure the four foundational wallets exist at zero balance on first run.
  const existingAccounts = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) as count FROM accounts`
  );
  if (!existingAccounts || existingAccounts.count === 0) {
    await seedDefaultAccounts(db);
  }

  // Ensure default app_settings exist on first run without overwriting user preferences.
  const existingSettingsRow = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM settings WHERE key = 'app_settings'`
  );
  if (!existingSettingsRow?.value) {
    await db.runAsync(
      `INSERT OR REPLACE INTO settings (key, value) VALUES ('app_settings', ?)`,
      [JSON.stringify(DEFAULT_SETTINGS)]
    );
  }
}

export async function seedDefaultAccounts(db: SQLite.SQLiteDatabase): Promise<void> {
  const defaultAccounts = getDefaultAccountsList();

  for (const acc of defaultAccounts) {
    await db.runAsync(
      `INSERT OR REPLACE INTO accounts (id, name, scope, initialBalance, paymentMethod, color, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        acc.id,
        acc.name,
        acc.scope,
        acc.initialBalance,
        acc.paymentMethod,
        acc.color || '#38495A',
        acc.createdAt,
        acc.updatedAt,
      ]
    );
  }
}

/**
 * Resets all user-entered data across all sections (transactions, items, history,
 * activities, reminders) so the user has a fresh start with their own details.
 * Re-seeds the four foundational accounts (Personal/Family Bank and Cash) at zero.
 */
export async function dbResetAllUserData(): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM item_history`);
    await db.runAsync(`DELETE FROM items`);
    await db.runAsync(`DELETE FROM transactions`);
    await db.runAsync(`DELETE FROM activities`);
    await db.runAsync(`DELETE FROM reminders`);
    await db.runAsync(`DELETE FROM savings_goals`);
    await db.runAsync(`DELETE FROM accounts`);
    await seedDefaultAccounts(db);
    await db.runAsync(
      `INSERT OR REPLACE INTO settings (key, value) VALUES ('has_fresh_cleaned_seeds', 'true')`
    );
  });
}

// CRUD Operations

export async function dbGetSettings(): Promise<AppSettings> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM settings WHERE key = 'app_settings'`
  );
  if (row?.value) {
    try {
      const parsed = JSON.parse(row.value) as Partial<AppSettings>;
      const validated = appSettingsSchema.safeParse({
        ...DEFAULT_SETTINGS,
        ...parsed,
      });
      if (validated.success) {
        return validated.data;
      }
    } catch {
      // Corrupt or partial JSON falls back to safe defaults below.
    }
  }
  return { ...DEFAULT_SETTINGS };
}

export async function dbSaveSettings(settings: AppSettings): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO settings (key, value) VALUES ('app_settings', ?)`,
    [JSON.stringify(settings)]
  );
}

// Transactions CRUD
export async function dbGetAllTransactions(): Promise<Transaction[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<Transaction>(
    `SELECT * FROM transactions ORDER BY dateISO DESC, createdAt DESC`
  );
  return rows.map((row) => ({
    ...row,
    accountId: row.accountId || undefined,
    toAccountId: row.toAccountId || undefined,
    recurrence: row.recurrence || 'none',
    imageUri: row.imageUri || '',
    description: row.description || '',
  }));
}

export async function dbInsertTransaction(txn: Transaction): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO transactions (id, type, title, amount, category, dateISO, paymentMethod, accountId, toAccountId, accountScope, recurrence, imageUri, description, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        txn.id,
        txn.type,
        txn.title,
        txn.amount,
        txn.category,
        txn.dateISO,
        txn.paymentMethod,
        txn.accountId || null,
        txn.toAccountId || null,
        txn.accountScope || 'Personal',
        txn.recurrence || 'none',
        txn.imageUri || '',
        txn.description,
        txn.createdAt,
        txn.updatedAt,
      ]
    );
  });
}

export async function dbUpdateTransaction(txn: Transaction): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE transactions
       SET type = ?, title = ?, amount = ?, category = ?, dateISO = ?, paymentMethod = ?, accountId = ?, toAccountId = ?, accountScope = ?, recurrence = ?, imageUri = ?, description = ?, updatedAt = ?
       WHERE id = ?`,
      [
        txn.type,
        txn.title,
        txn.amount,
        txn.category,
        txn.dateISO,
        txn.paymentMethod,
        txn.accountId || null,
        txn.toAccountId || null,
        txn.accountScope || 'Personal',
        txn.recurrence || 'none',
        txn.imageUri || '',
        txn.description,
        txn.updatedAt,
        txn.id,
      ]
    );
  });
}

export async function dbDeleteTransaction(id: string): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM transactions WHERE id = ?`, [id]);
  });
}

// Accounts CRUD (Multi-wallet & Scope tracking)
export async function dbGetAllAccounts(): Promise<Account[]> {
  const db = await getDatabase();
  return await db.getAllAsync<Account>(
    `SELECT * FROM accounts ORDER BY scope ASC, createdAt ASC`
  );
}

export async function dbInsertAccount(account: Account): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO accounts (id, name, scope, initialBalance, paymentMethod, color, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      account.id,
      account.name,
      account.scope,
      account.initialBalance,
      account.paymentMethod,
      account.color || '#24536E',
      account.createdAt,
      account.updatedAt,
    ]
  );
}

export async function dbUpdateAccount(account: Account): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE accounts
     SET name = ?, scope = ?, initialBalance = ?, paymentMethod = ?, color = ?, updatedAt = ?
     WHERE id = ?`,
    [
      account.name,
      account.scope,
      account.initialBalance,
      account.paymentMethod,
      account.color || '#24536E',
      account.updatedAt,
      account.id,
    ]
  );
}

export async function dbDeleteAccount(
  id: string,
  fallbackAccountId?: string
): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    if (fallbackAccountId) {
      await db.runAsync(
        `UPDATE transactions SET accountId = ? WHERE accountId = ?`,
        [fallbackAccountId, id]
      );
      await db.runAsync(
        `UPDATE transactions SET toAccountId = ? WHERE toAccountId = ?`,
        [fallbackAccountId, id]
      );
    }
    await db.runAsync(`DELETE FROM accounts WHERE id = ?`, [id]);
  });
}

// Items CRUD & History
export async function dbGetAllItems(): Promise<PersonalItem[]> {
  const db = await getDatabase();
  return await db.getAllAsync<PersonalItem>(
    `SELECT * FROM items ORDER BY updatedAt DESC`
  );
}

export async function dbGetItemHistory(itemId?: string): Promise<ItemHistoryLog[]> {
  const db = await getDatabase();
  if (itemId) {
    return await db.getAllAsync<ItemHistoryLog>(
      `SELECT * FROM item_history WHERE itemId = ? ORDER BY timestamp DESC`,
      [itemId]
    );
  }
  return await db.getAllAsync<ItemHistoryLog>(
    `SELECT * FROM item_history ORDER BY timestamp DESC`
  );
}

export async function dbInsertItem(item: PersonalItem, note?: string): Promise<void> {
  const historyId = `hist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO items (id, name, description, category, purchasePrice, purchaseDateISO, quantity, imageUri, location, status, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.name,
        item.description,
        item.category,
        item.purchasePrice,
        item.purchaseDateISO,
        item.quantity,
        item.imageUri,
        item.location,
        item.status,
        item.createdAt,
        item.updatedAt,
      ]
    );

    await db.runAsync(
      `INSERT INTO item_history (id, itemId, action, previousStatus, newStatus, note, timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        historyId,
        item.id,
        'Added Item',
        null,
        item.status,
        note || `Added ${item.name} (${item.status}) at ${item.location}`,
        item.createdAt,
      ]
    );
  });
}

export async function dbUpdateItem(
  item: PersonalItem,
  previousStatus?: PersonalItem['status'],
  note?: string
): Promise<void> {
  const historyId = `hist_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const actionLabel =
    previousStatus && previousStatus !== item.status
      ? `Status: ${previousStatus} → ${item.status}`
      : 'Updated Details';
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE items
       SET name = ?, description = ?, category = ?, purchasePrice = ?, purchaseDateISO = ?, quantity = ?, imageUri = ?, location = ?, status = ?, updatedAt = ?
       WHERE id = ?`,
      [
        item.name,
        item.description,
        item.category,
        item.purchasePrice,
        item.purchaseDateISO,
        item.quantity,
        item.imageUri,
        item.location,
        item.status,
        item.updatedAt,
        item.id,
      ]
    );

    await db.runAsync(
      `INSERT INTO item_history (id, itemId, action, previousStatus, newStatus, note, timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        historyId,
        item.id,
        actionLabel,
        previousStatus || item.status,
        item.status,
        note || `Location: ${item.location}, Qty: ${item.quantity}`,
        item.updatedAt,
      ]
    );
  });
}

export async function dbDeleteItem(id: string): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM item_history WHERE itemId = ?`, [id]);
    await db.runAsync(`DELETE FROM items WHERE id = ?`, [id]);
  });
}

// Activities CRUD
interface ActivityRow extends Omit<ActivityRecord, 'completedDates'> {
  completedDates?: string;
}

export async function dbGetAllActivities(): Promise<ActivityRecord[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<ActivityRow>(
    `SELECT * FROM activities ORDER BY dateISO DESC, timeString DESC`
  );
  return rows.map((r) => {
    let parsedDates: string[] = [];
    if (r.completedDates) {
      try {
        const arr = JSON.parse(r.completedDates);
        if (Array.isArray(arr)) parsedDates = arr;
      } catch {
        parsedDates = [];
      }
    }
    return {
      ...r,
      repeat: r.repeat || 'once',
      completedDates: parsedDates,
    };
  });
}

export async function dbInsertActivity(activity: ActivityRecord): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO activities (id, title, description, category, dateISO, timeString, numericValue, unit, status, repeat, completedDates, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        activity.id,
        activity.title,
        activity.description,
        activity.category,
        activity.dateISO,
        activity.timeString,
        activity.numericValue,
        activity.unit,
        activity.status,
        activity.repeat || 'once',
        JSON.stringify(activity.completedDates || []),
        activity.createdAt,
        activity.updatedAt,
      ]
    );
  });
}

export async function dbUpdateActivity(activity: ActivityRecord): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE activities
       SET title = ?, description = ?, category = ?, dateISO = ?, timeString = ?, numericValue = ?, unit = ?, status = ?, repeat = ?, completedDates = ?, updatedAt = ?
       WHERE id = ?`,
      [
        activity.title,
        activity.description,
        activity.category,
        activity.dateISO,
        activity.timeString,
        activity.numericValue,
        activity.unit,
        activity.status,
        activity.repeat || 'once',
        JSON.stringify(activity.completedDates || []),
        activity.updatedAt,
        activity.id,
      ]
    );
  });
}

export async function dbDeleteActivity(id: string): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM activities WHERE id = ?`, [id]);
  });
}

// Reminders CRUD
interface ReminderRow extends Omit<ReminderItem, 'isCompleted' | 'isCancelled' | 'completedDates' | 'cancelledDates'> {
  isCompleted: number;
  isCancelled?: number;
  completedDates?: string;
  cancelledDates?: string;
}

export async function dbGetAllReminders(): Promise<ReminderItem[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<ReminderRow>(
    `SELECT * FROM reminders ORDER BY dateISO ASC, timeString ASC`
  );
  return rows.map((r) => {
    let parsedDates: string[] = [];
    if (r.completedDates) {
      try {
        const arr = JSON.parse(r.completedDates);
        if (Array.isArray(arr)) parsedDates = arr.filter((d) => typeof d === 'string');
      } catch {
        parsedDates = [];
      }
    }
    let parsedCancelledDates: Record<string, string> = {};
    if (r.cancelledDates) {
      try {
        const obj = JSON.parse(r.cancelledDates);
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          for (const [k, v] of Object.entries(obj)) {
            if (typeof k === 'string' && typeof v === 'string') {
              parsedCancelledDates[k] = v;
            }
          }
        }
      } catch {
        parsedCancelledDates = {};
      }
    }
    return {
      ...r,
      alertMode: r.alertMode || 'both',
      isCompleted: Boolean(r.isCompleted),
      isCancelled: Boolean(r.isCancelled),
      cancelReason: r.cancelReason || '',
      completedDates: parsedDates,
      cancelledDates: parsedCancelledDates,
    };
  });
}

export async function dbInsertReminder(reminder: ReminderItem): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO reminders (id, title, description, dateISO, timeString, priority, category, recurrence, alertMode, isCompleted, completedDates, isCancelled, cancelReason, cancelledDates, notificationId, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        reminder.id,
        reminder.title,
        reminder.description,
        reminder.dateISO,
        reminder.timeString,
        reminder.priority,
        reminder.category,
        reminder.recurrence,
        reminder.alertMode || 'both',
        reminder.isCompleted ? 1 : 0,
        JSON.stringify(reminder.completedDates || []),
        reminder.isCancelled ? 1 : 0,
        reminder.cancelReason || '',
        JSON.stringify(reminder.cancelledDates || {}),
        reminder.notificationId || '',
        reminder.createdAt,
        reminder.updatedAt,
      ]
    );
  });
}

export async function dbUpdateReminder(reminder: ReminderItem): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE reminders
       SET title = ?, description = ?, dateISO = ?, timeString = ?, priority = ?, category = ?, recurrence = ?, alertMode = ?, isCompleted = ?, completedDates = ?, isCancelled = ?, cancelReason = ?, cancelledDates = ?, notificationId = ?, updatedAt = ?
       WHERE id = ?`,
      [
        reminder.title,
        reminder.description,
        reminder.dateISO,
        reminder.timeString,
        reminder.priority,
        reminder.category,
        reminder.recurrence,
        reminder.alertMode || 'both',
        reminder.isCompleted ? 1 : 0,
        JSON.stringify(reminder.completedDates || []),
        reminder.isCancelled ? 1 : 0,
        reminder.cancelReason || '',
        JSON.stringify(reminder.cancelledDates || {}),
        reminder.notificationId || '',
        reminder.updatedAt,
        reminder.id,
      ]
    );
  });
}

/** Updates only the notification plan IDs, leaving user-edited fields intact. */
export async function dbUpdateReminderNotificationId(
  id: string,
  notificationId: string
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE reminders SET notificationId = ? WHERE id = ?`,
    [notificationId, id]
  );
}

export async function dbDeleteReminder(id: string): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM reminders WHERE id = ?`, [id]);
  });
}

// Savings Goals CRUD
export async function dbGetAllSavingsGoals(): Promise<SavingsGoal[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<SavingsGoal>(
    `SELECT * FROM savings_goals ORDER BY createdAt DESC`
  );
  return rows.map((r) => ({
    ...r,
    targetDateISO: r.targetDateISO || undefined,
  }));
}

export async function dbInsertSavingsGoal(goal: SavingsGoal): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO savings_goals (id, title, targetAmount, savedAmount, targetDateISO, icon, color, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        goal.id,
        goal.title,
        goal.targetAmount,
        goal.savedAmount,
        goal.targetDateISO || '',
        goal.icon,
        goal.color,
        goal.createdAt,
        goal.updatedAt,
      ]
    );
  });
}

export async function dbUpdateSavingsGoal(goal: SavingsGoal): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE savings_goals
       SET title = ?, targetAmount = ?, savedAmount = ?, targetDateISO = ?, icon = ?, color = ?, updatedAt = ?
       WHERE id = ?`,
      [
        goal.title,
        goal.targetAmount,
        goal.savedAmount,
        goal.targetDateISO || '',
        goal.icon,
        goal.color,
        goal.updatedAt,
        goal.id,
      ]
    );
  });
}

export async function dbDeleteSavingsGoal(id: string): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM savings_goals WHERE id = ?`, [id]);
  });
}

// Full Backup & Restore
/** Item photo bytes stored inline so a backup remains portable across reinstalls. */
export interface BackupTransaction extends Transaction {
  imageBase64?: string;
  imageExtension?: string;
}

export interface BackupItem extends PersonalItem {
  imageBase64?: string;
  imageExtension?: string;
}

export interface VaultBackupPayload {
  version: number;
  exportedAt: string;
  settings: AppSettings;
  transactions: BackupTransaction[];
  items: BackupItem[];
  itemHistory: ItemHistoryLog[];
  activities: ActivityRecord[];
  reminders: ReminderItem[];
  accounts?: Account[];
  savingsGoals?: SavingsGoal[];
}

export async function dbRestoreBackup(payload: VaultBackupPayload): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    if (payload.settings) {
      await db.runAsync(
        `INSERT OR REPLACE INTO settings (key, value) VALUES ('app_settings', ?)`,
        [JSON.stringify(payload.settings)]
      );
    }

    await db.runAsync(`DELETE FROM item_history`);
    await db.runAsync(`DELETE FROM items`);
    await db.runAsync(`DELETE FROM transactions`);
    await db.runAsync(`DELETE FROM activities`);
    await db.runAsync(`DELETE FROM reminders`);
    await db.runAsync(`DELETE FROM savings_goals`);

    // Accounts must always mirror the restored dataset. Older backups did not
    // include accounts, so reseed the four foundational wallets in that case
    // rather than leaving stale accounts that do not match the transactions.
    await db.runAsync(`DELETE FROM accounts`);
    if (payload.accounts && payload.accounts.length > 0) {
      for (const a of payload.accounts) {
        await db.runAsync(
          `INSERT INTO accounts (id, name, scope, initialBalance, paymentMethod, color, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            a.id,
            a.name,
            a.scope,
            a.initialBalance,
            a.paymentMethod,
            a.color || '#38495A',
            a.createdAt,
            a.updatedAt,
          ]
        );
      }
    } else {
      await seedDefaultAccounts(db);
    }

    for (const t of payload.transactions || []) {
      await db.runAsync(
        `INSERT INTO transactions (id, type, title, amount, category, dateISO, paymentMethod, accountId, toAccountId, accountScope, recurrence, imageUri, description, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          t.id,
          t.type,
          t.title,
          t.amount,
          t.category,
          t.dateISO,
          t.paymentMethod,
          t.accountId || null,
          t.toAccountId || null,
          t.accountScope || 'Personal',
          t.recurrence || 'none',
          t.imageUri || '',
          t.description || '',
          t.createdAt,
          t.updatedAt,
        ]
      );
    }

    for (const item of payload.items || []) {
      await db.runAsync(
        `INSERT INTO items (id, name, description, category, purchasePrice, purchaseDateISO, quantity, imageUri, location, status, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          item.name,
          item.description || '',
          item.category,
          item.purchasePrice,
          item.purchaseDateISO,
          item.quantity,
          item.imageUri || '',
          item.location,
          item.status,
          item.createdAt,
          item.updatedAt,
        ]
      );
    }

    for (const h of payload.itemHistory || []) {
      await db.runAsync(
        `INSERT INTO item_history (id, itemId, action, previousStatus, newStatus, note, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          h.id,
          h.itemId,
          h.action,
          h.previousStatus || null,
          h.newStatus,
          h.note || '',
          h.timestamp,
        ]
      );
    }

    for (const act of payload.activities || []) {
      await db.runAsync(
        `INSERT INTO activities (id, title, description, category, dateISO, timeString, numericValue, unit, status, repeat, completedDates, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          act.id,
          act.title,
          act.description || '',
          act.category,
          act.dateISO,
          act.timeString,
          act.numericValue,
          act.unit || 'mins',
          act.status,
          act.repeat || 'once',
          JSON.stringify(act.completedDates || []),
          act.createdAt,
          act.updatedAt,
        ]
      );
    }

    for (const rem of payload.reminders || []) {
      const isRepeating = Boolean(rem.recurrence && rem.recurrence !== 'none');
      await db.runAsync(
        `INSERT INTO reminders (id, title, description, dateISO, timeString, priority, category, recurrence, alertMode, isCompleted, completedDates, isCancelled, cancelReason, cancelledDates, notificationId, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          rem.id,
          rem.title,
          rem.description || '',
          rem.dateISO,
          rem.timeString,
          rem.priority,
          rem.category,
          rem.recurrence || 'none',
          rem.alertMode || 'both',
          isRepeating ? 0 : rem.isCompleted ? 1 : 0,
          JSON.stringify(rem.completedDates || []),
          isRepeating ? 0 : rem.isCancelled ? 1 : 0,
          rem.cancelReason || '',
          JSON.stringify(rem.cancelledDates || {}),
          rem.notificationId || '',
          rem.createdAt,
          rem.updatedAt,
        ]
      );
    }

    for (const g of payload.savingsGoals || []) {
      await db.runAsync(
        `INSERT INTO savings_goals (id, title, targetAmount, savedAmount, targetDateISO, icon, color, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          g.id,
          g.title,
          g.targetAmount,
          g.savedAmount,
          g.targetDateISO || '',
          g.icon || 'target',
          g.color || '#165E47',
          g.createdAt,
          g.updatedAt,
        ]
      );
    }
  });
}
