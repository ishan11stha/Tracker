import {
  adToBs,
  bsToAd,
  formatADDateFull,
  formatBSDateEnglish,
  formatBSDateNepali,
  formatNPTTime,
  buildBSMonthGrid,
} from '../src/utils/nepaliDate.ts';
import {
  formatCurrency,
  formatCurrencyParts,
  getFinanceHealthMeta,
} from '../src/utils/currency.ts';
import {
  evaluateAmountExpression,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
} from '../src/utils/numberInput.ts';
import {
  parseQuickInput,
  extractAmount,
  detectPaymentAndScope,
} from '../src/utils/nlpParser.ts';
import {
  calculateAccountBalances,
} from '../src/utils/accountBalances.ts';
import type {
  Account,
  ReminderItem,
  Transaction,
} from '../src/types/index.ts';
import {
  transactionSchema,
  itemSchema,
  activitySchema,
  reminderSchema,
  savingsGoalSchema,
  vaultBackupSchema,
  isValidISODate,
  isValidTime24,
  isActivityScheduledOnDate,
  isReminderCancelledOnDate,
  isReminderScheduledOnDate,
  getReminderCancelReasonOnDate,
  parseRecurrenceWeekdays,
  formatRecurrenceLabel,
} from '../src/types/index.ts';
import {
  CATEGORY_PALETTE_DARK,
  CATEGORY_PALETTE_LIGHT,
  COLORS,
  SECTION_COLORS,
  SECTION_COLORS_DARK,
} from '../src/theme/colors.ts';
import { escapeCSV } from '../src/utils/csv.ts';
import {
  applyLocalDeviceSettings,
  toPortableBackupSettings,
} from '../src/utils/backupPrivacy.ts';
import { DEFAULT_SETTINGS } from '../src/constants/appSettings.ts';
import { existsSync, readFileSync } from 'node:fs';
import {
  buildReminderOccurrenceDates,
  compareRemindersByNextOccurrence,
  computeHabitStreak,
  computeNextOccurrenceDate,
  formatDateToNPTISO,
  getNPTTargetDate,
  getRecentDatesISO,
  isReminderOverdueOnDate,
} from '../src/utils/dateRecurrence.ts';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

console.log('=== VAULT CORE ENGINE & ARCHITECTURE VERIFICATION ===\n');

// 1. Verify exact requirement example: Friday, November 20, 2026 -> २०८३ मंसिर ४, शुक्रबार
const testDateISO = '2026-11-20';
const bs = adToBs(testDateISO);
const formattedNepali = formatBSDateNepali(bs, true);
const formattedAD = formatADDateFull(testDateISO);
const formattedRoman = formatBSDateEnglish(bs, true);

console.log('1. Testing Nepali Date Conversion (2026-11-20):');
console.log('   BS Nepali Script :', formattedNepali);
console.log('   AD Full English  :', formattedAD);
console.log('   BS Romanized     :', formattedRoman);

assert(bs.year === 2083, `Expected BS year 2083, got ${bs.year}`);
assert(bs.month === 8, `Expected BS month 8 (Mangsir), got ${bs.month}`);
assert(bs.day === 4, `Expected BS day 4, got ${bs.day}`);
assert(bs.weekday === 5, `Expected weekday 5 (Friday/शुक्रबार), got ${bs.weekday}`);
assert(
  formattedNepali === '२०८३ मंसिर ४, शुक्रबार',
  `Expected '२०८३ मंसिर ४, शुक्रबार', got '${formattedNepali}'`
);
assert(
  formattedAD === 'Friday, November 20, 2026',
  `Expected 'Friday, November 20, 2026', got '${formattedAD}'`
);

// 2. Verify BS -> AD roundtrip conversion across multiple decades & clamping
const sampleBSDates = [
  { y: 2000, m: 1, d: 1, expectedAD: '1943-04-14' },
  { y: 2080, m: 1, d: 1, expectedAD: '2023-04-14' },
  { y: 2081, m: 1, d: 1, expectedAD: '2024-04-13' },
  { y: 2082, m: 1, d: 1, expectedAD: '2025-04-14' },
  { y: 2083, m: 8, d: 4, expectedAD: '2026-11-20' },
];

for (const s of sampleBSDates) {
  const ad = bsToAd(s.y, s.m, s.d);
  assert(
    ad.isoDate === s.expectedAD,
    `BS ${s.y}-${s.m}-${s.d} expected AD ${s.expectedAD}, got ${ad.isoDate}`
  );
  const backToBS = adToBs(ad.isoDate);
  assert(
    backToBS.year === s.y && backToBS.month === s.m && backToBS.day === s.d,
    `Roundtrip failed for ${s.y}-${s.m}-${s.d}`
  );
}

// Verify boundary clamping for invalid day (e.g. day 35 in Mangsir 2083 clamps to 29)
const clampedResult = bsToAd(2083, 8, 35);
const expectedEndMangsir = bsToAd(2083, 8, 29);
assert(
  clampedResult.isoDate === expectedEndMangsir.isoDate,
  'Out-of-bounds BS day clamping failed'
);
console.log('2. BS <-> AD Multi-Decade Roundtrip & Boundary Clamping: PASSED');

// 3. Verify BS Month Calendar Grid
const grid = buildBSMonthGrid(2083, 8);
assert(grid.days.length === 29, `Expected 29 days in Mangsir 2083, got ${grid.days.length}`);
console.log('3. Nepali Calendar Month Grid Generator: PASSED');

// 4. Verify Live NPT Clock formatting
const live12 = formatNPTTime('12h', false, new Date('2026-11-20T05:21:00Z')); // 05:21 UTC + 05:45 = 11:06 AM NPT
assert(live12 === '11:06 AM NPT', `Expected '11:06 AM NPT', got '${live12}'`);
console.log('4. Nepal Standard Time (UTC+05:45) Clock Verification:', live12, '-> PASSED');

// 5. Verify NPR Currency Formatting & Financial Formula (Total Balance = Total Income - Total Expenses)
const income = 120000;
const expense = 12800;
const balance = income - expense;
assert(balance === 107200, 'Balance formula mismatch');
const formattedNPR = formatCurrency(balance, 'NPR');
assert(formattedNPR === 'NPR 1,07,200', `Expected 'NPR 1,07,200', got '${formattedNPR}'`);
console.log('5. Financial Calculation & NPR Lakh/Crore Formatting:', formattedNPR, '-> PASSED');

// 6. Verify Zod Form & Backup Validation Schemas
const validTxn = transactionSchema.safeParse({
  type: 'income',
  title: 'Salary',
  amount: 95000,
  category: 'Salary',
  dateISO: '2026-11-20',
  paymentMethod: 'Bank Transfer',
  description: 'Verified',
});
assert(validTxn.success, 'Transaction schema failed valid payload');

const validItem = itemSchema.safeParse({
  name: 'MacBook Pro',
  description: 'M3',
  category: 'Electronics',
  purchasePrice: 265000,
  purchaseDateISO: '2026-11-20',
  quantity: 1,
  imageUri: '',
  location: 'Desk',
  status: 'Owned',
});
assert(validItem.success, 'Item schema failed valid payload');

const validAct = activitySchema.safeParse({
  title: 'Morning Run',
  description: '5km',
  category: 'Fitness & Health',
  dateISO: '2026-11-20',
  timeString: '06:30',
  numericValue: 45,
  unit: 'mins',
  status: 'completed',
});
assert(validAct.success, 'Activity schema failed valid payload');

const validRem = reminderSchema.safeParse({
  title: 'Pay Electricity Bill',
  description: 'NEA online payment',
  dateISO: '2026-11-20',
  timeString: '17:00',
  priority: 'High',
  category: 'Bills & Finance',
  recurrence: 'monthly',
});
assert(validRem.success, 'Reminder schema failed valid payload');

// Verify Backup JSON schema accepts valid payload and rejects tampered payload
const validBackup = vaultBackupSchema.safeParse({
  version: 1,
  exportedAt: '2026-11-20T05:45:00.000Z',
  settings: {
    userName: 'Aarav Sharma',
    userTitle: 'Kathmandu, Nepal',
    currency: 'NPR',
    language: 'ne',
    preferredCalendar: 'BS',
    timeFormat: '12h',
    notificationsEnabled: true,
    theme: 'dark',
  },
  transactions: [],
  items: [],
  itemHistory: [],
  activities: [],
  reminders: [],
});
assert(validBackup.success, 'Valid backup payload rejected by vaultBackupSchema');

const invalidBackup = vaultBackupSchema.safeParse({
  version: 1,
  exportedAt: '2026-11-20T05:45:00.000Z',
  settings: { currency: 'INVALID_CURRENCY' },
  transactions: 'not-an-array',
});
assert(!invalidBackup.success, 'Invalid backup payload should be rejected');
console.log('6. Zod Form & Backup Security Validation Schemas: PASSED');

// 7. Verify Number Input Sanitizers (multiple decimals, negative characters, integer clamping)
const dec1 = sanitizeDecimalInput('1250.55.99');
assert(dec1.text === '1250.55' && dec1.value === 1250.55, `Expected 1250.55, got ${dec1.text}`);
const dec2 = sanitizeDecimalInput('abc-99.5');
assert(dec2.text === '99.5' && dec2.value === 99.5, `Expected 99.5, got ${dec2.text}`);
const int1 = sanitizeIntegerInput('00', 1);
assert(int1.value === 1, `Expected fallback 1 for zero quantity, got ${int1.value}`);
const int2 = sanitizeIntegerInput('15px', 1);
assert(int2.text === '15' && int2.value === 15, `Expected 15, got ${int2.value}`);
assert(evaluateAmountExpression('150+45') === 195, 'Inline addition failed');
assert(evaluateAmountExpression('1200*2+50') === 2450, 'Inline multiplication precedence failed');
assert(evaluateAmountExpression('500/4') === 125, 'Inline division failed');
assert(evaluateAmountExpression('100/0') === null, 'Divide by zero must return null');
console.log('7. Numeric & Decimal Input Sanitizers: PASSED');

// 8. Verify CurrencyDisplayer Split Parts, Private Mode Masking & FinanceHealthMeta
const parts = formatCurrencyParts(107200.5, 'NPR', false, false);
assert(
  parts.symbol === 'NPR' &&
    parts.integerPart === '1,07,200' &&
    parts.decimalPart === '.50',
  `Unexpected currency parts: ${JSON.stringify(parts)}`
);
const masked = formatCurrencyParts(107200.5, 'NPR', false, true);
assert(masked.integerPart === '••••', 'Private mode masking failed');
const healthExcel = getFinanceHealthMeta(85);
assert(healthExcel.label === 'EXCELLENT' && healthExcel.color === '#165E47', 'FinanceHealthMeta failed');
console.log('8. CurrencyDisplayer, Private Mode & Financial Health Score Engine: PASSED');

// 9. Verify Intelligent Natural Language Quick Input Parser (Exact user requirements)
// Test A: "get by mom 200, add to bank"
const parsedA = parseQuickInput('get by mom 200, add to bank');
assert(parsedA.intent === 'income', `Expected intent 'income', got ${parsedA.intent}`);
assert(parsedA.amount === 200, `Expected amount 200, got ${parsedA.amount}`);
assert(parsedA.paymentMethod === 'Bank Transfer', `Expected 'Bank Transfer', got ${parsedA.paymentMethod}`);
assert(parsedA.title.toLowerCase().includes('mom'), `Expected title containing 'mom', got ${parsedA.title}`);

// Test B: "bought notebook, 5000"
const parsedB = parseQuickInput('bought notebook, 5000');
assert(parsedB.intent === 'expense', `Expected intent 'expense', got ${parsedB.intent}`);
assert(parsedB.amount === 5000, `Expected amount 5000, got ${parsedB.amount}`);
assert(parsedB.isItemAndExpense === true, 'Expected isItemAndExpense to be true for bought item');
assert(parsedB.itemName === 'Notebook', `Expected itemName 'Notebook', got ${parsedB.itemName}`);
assert(parsedB.category === 'Shopping' || parsedB.category === 'Books & Stationery', `Unexpected category ${parsedB.category}`);

// Test C: "drank coffee 150 cash"
const parsedC = parseQuickInput('drank coffee 150 cash');
assert(parsedC.intent === 'expense', `Expected intent 'expense', got ${parsedC.intent}`);
assert(parsedC.amount === 150, `Expected amount 150, got ${parsedC.amount}`);
assert(parsedC.paymentMethod === 'Cash', `Expected paymentMethod 'Cash', got ${parsedC.paymentMethod}`);
assert(parsedC.category === 'Food & Dining', `Expected category 'Food & Dining', got ${parsedC.category}`);

// Test D: "5km run 30 mins"
const parsedD = parseQuickInput('5km run 30 mins');
assert(parsedD.intent === 'activity', `Expected intent 'activity', got ${parsedD.intent}`);
assert(parsedD.numericValue === 5, `Expected numericValue 5, got ${parsedD.numericValue}`);
assert(parsedD.unit === 'km', `Expected unit 'km', got ${parsedD.unit}`);

// Test E: "remind me tomorrow 5pm to pay wifi"
const parsedE = parseQuickInput('remind me tomorrow 5pm to pay wifi');
assert(parsedE.intent === 'reminder', `Expected intent 'reminder', got ${parsedE.intent}`);
assert(parsedE.timeString === '17:00', `Expected timeString '17:00', got ${parsedE.timeString}`);
assert(parsedE.title.toLowerCase().includes('wifi'), `Expected title with wifi, got ${parsedE.title}`);

// Test F: "family bank deposit 500"
const parsedF = parseQuickInput('family bank deposit 500');
assert(parsedF.intent === 'income', `Expected intent 'income', got ${parsedF.intent}`);
assert(parsedF.amount === 500, `Expected amount 500, got ${parsedF.amount}`);
assert(parsedF.accountScope === 'Family', `Expected accountScope 'Family', got ${parsedF.accountScope}`);

// Test G: quantity must not be mistaken for the purchase amount
const parsedG = parseQuickInput('bought 2 notebooks for 5000');
assert(parsedG.amount === 5000, `Expected amount 5000, got ${parsedG.amount}`);
assert(parsedG.isItemAndExpense === true, 'Expected linked item for purchase');

// Test H: an explicit "at 5" time must not consume a monetary amount
const parsedH = parseQuickInput('remind me tomorrow at 5 to pay wifi');
assert(parsedH.intent === 'reminder', `Expected reminder intent, got ${parsedH.intent}`);
assert(parsedH.timeString === '05:00', `Expected 05:00, got ${parsedH.timeString}`);
assert(parsedH.title.toLowerCase() === 'pay wifi', `Unexpected title: ${parsedH.title}`);

console.log('9. Intelligent NLP Intent & Entity Parser Engine: PASSED');

// 10. Multi-Account / Multi-Wallet Ownership & Scope Calculation Engine
const initialAccounts: Account[] = [
  {
    id: 'acc_personal_bank',
    name: 'Bank',
    scope: 'Personal',
    initialBalance: 0,
    paymentMethod: 'Bank Transfer',
    createdAt: '2026-11-20T00:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
  },
  {
    id: 'acc_personal_cash',
    name: 'Cash',
    scope: 'Personal',
    initialBalance: 0,
    paymentMethod: 'Cash',
    createdAt: '2026-11-20T00:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
  },
  {
    id: 'acc_family_bank',
    name: 'Bank',
    scope: 'Family',
    initialBalance: 0,
    paymentMethod: 'Bank Transfer',
    createdAt: '2026-11-20T00:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
  },
  {
    id: 'acc_family_cash',
    name: 'Cash',
    scope: 'Family',
    initialBalance: 0,
    paymentMethod: 'Cash',
    createdAt: '2026-11-20T00:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
  },
];

// Baseline test: without any transactions (Clean Zero Starting Wallets)
const baseline = calculateAccountBalances(initialAccounts, []);
assert(baseline.personalTotal === 0, `Expected Personal Total 0, got ${baseline.personalTotal}`);
assert(baseline.familyTotal === 0, `Expected Family Total 0, got ${baseline.familyTotal}`);
assert(baseline.grandTotal === 0, `Expected Grand Total 0, got ${baseline.grandTotal}`);

// Transaction test:
// 1. Mom gave 200, added to Personal Bank -> Personal Bank becomes 200 (Personal Total = 200)
// 2. Bought notebook 50 from Personal Bank -> Personal Bank becomes 150 (Personal Total = 150)
// 3. Family received 300 to Family Bank -> Family Bank becomes 300 (Family Total = 300)
const sampleTxns: Transaction[] = [
  {
    id: 't1',
    type: 'income',
    title: 'Received from Mom',
    amount: 200,
    category: 'Gift',
    dateISO: '2026-11-20',
    paymentMethod: 'Bank Transfer',
    accountId: 'acc_personal_bank',
    accountScope: 'Personal',
    description: '',
    createdAt: '2026-11-20T01:00:00Z',
    updatedAt: '2026-11-20T01:00:00Z',
  },
  {
    id: 't2',
    type: 'expense',
    title: 'Notebook',
    amount: 50,
    category: 'Shopping',
    dateISO: '2026-11-20',
    paymentMethod: 'Bank Transfer',
    accountId: 'acc_personal_bank',
    accountScope: 'Personal',
    description: '',
    createdAt: '2026-11-20T02:00:00Z',
    updatedAt: '2026-11-20T02:00:00Z',
  },
  {
    id: 't3',
    type: 'income',
    title: 'Family Contribution',
    amount: 300,
    category: 'Other Income',
    dateISO: '2026-11-20',
    paymentMethod: 'Bank Transfer',
    accountId: 'acc_family_bank',
    accountScope: 'Family',
    description: '',
    createdAt: '2026-11-20T03:00:00Z',
    updatedAt: '2026-11-20T03:00:00Z',
  },
];

const afterMovements = calculateAccountBalances(initialAccounts, sampleTxns);
const pBank = afterMovements.personalAccounts.find((a) => a.id === 'acc_personal_bank')!;
const fBank = afterMovements.familyAccounts.find((a) => a.id === 'acc_family_bank')!;

assert(pBank.currentBalance === 150, `Expected Personal Bank 150 (0 + 200 - 50), got ${pBank.currentBalance}`);
assert(fBank.currentBalance === 300, `Expected Family Bank 300 (0 + 300), got ${fBank.currentBalance}`);
assert(afterMovements.personalTotal === 150, `Expected Personal Total 150, got ${afterMovements.personalTotal}`);
assert(afterMovements.familyTotal === 300, `Expected Family Total 300, got ${afterMovements.familyTotal}`);
assert(afterMovements.grandTotal === 450, `Expected Grand Total 450, got ${afterMovements.grandTotal}`);

console.log('10. Multi-Account / Multi-Wallet Ownership & Scope Calculation: PASSED');

// 11. Fresh Start & Empty State Reset verification
const freshStartBalances = calculateAccountBalances(initialAccounts, []);
assert(freshStartBalances.personalTotal === 0, `Expected fresh Personal Total 0, got ${freshStartBalances.personalTotal}`);
assert(freshStartBalances.familyTotal === 0, `Expected fresh Family Total 0, got ${freshStartBalances.familyTotal}`);
assert(freshStartBalances.grandTotal === 0, `Expected fresh Grand Total 0, got ${freshStartBalances.grandTotal}`);
console.log('11. Fresh Start Zero-Balance Wallets (Zero Data): PASSED\n');

// 12. Security & Form Validation Boundary Tests
const invalidZeroTxn = transactionSchema.safeParse({
  type: 'expense',
  title: 'Invalid Zero',
  amount: 0,
  category: 'Shopping',
  dateISO: '2026-11-20',
  paymentMethod: 'Cash',
});
assert(!invalidZeroTxn.success, 'Expected zero amount transaction to fail validation');

const invalidTitleTxn = transactionSchema.safeParse({
  type: 'expense',
  title: '   ',
  amount: 500,
  category: 'Shopping',
  dateISO: '2026-11-20',
  paymentMethod: 'Cash',
});
assert(!invalidTitleTxn.success, 'Expected blank title transaction to fail validation');

const invalidItem = itemSchema.safeParse({
  name: '',
  category: 'Electronics',
  purchasePrice: -50,
  purchaseDateISO: '2026-11-20',
  quantity: 0,
  location: '',
  status: 'Owned',
});
assert(!invalidItem.success, 'Expected negative price / zero quantity item to fail validation');

assert(isValidISODate('2024-02-29'), 'Leap day should be a valid date');
assert(!isValidISODate('2026-02-31'), 'Impossible calendar date should be rejected');
assert(!isValidISODate('2026-13-01'), 'Invalid month should be rejected');
assert(isValidTime24('23:59'), '23:59 should be valid');
assert(!isValidTime24('24:00'), '24:00 should be invalid');

const impossibleDateTxn = transactionSchema.safeParse({
  type: 'expense',
  title: 'Invalid date',
  amount: 100,
  category: 'Shopping',
  dateISO: '2026-02-31',
  paymentMethod: 'Cash',
  description: '',
});
assert(!impossibleDateTxn.success, 'Impossible date must fail schema validation');

const invalidTimeReminder = reminderSchema.safeParse({
  title: 'Bad time',
  description: '',
  dateISO: '2026-11-20',
  timeString: '25:90',
  priority: 'Medium',
  category: 'Other',
  recurrence: 'none',
});
assert(!invalidTimeReminder.success, 'Invalid time must fail schema validation');

const emptyNameBackup = vaultBackupSchema.safeParse({
  version: 1,
  exportedAt: '2026-11-20T05:45:00.000Z',
  settings: {
    userName: '',
    userTitle: 'Kathmandu, Nepal',
    currency: 'NPR',
    language: 'en',
    preferredCalendar: 'BS',
    timeFormat: '12h',
    notificationsEnabled: true,
    theme: 'dark',
  },
  transactions: [],
  items: [],
  itemHistory: [],
  activities: [],
  reminders: [],
});
assert(
  emptyNameBackup.success,
  'Backups created before profile setup must remain restorable'
);

const futureBackup = vaultBackupSchema.safeParse({
  ...(emptyNameBackup.success ? emptyNameBackup.data : {}),
  version: 99,
});
assert(!futureBackup.success, 'Unknown future backup versions must be rejected');

assert(
  escapeCSV('=HYPERLINK("https://example.com")') ===
    '"\'=HYPERLINK(""https://example.com"")"',
  'CSV formula injection must be neutralized'
);
assert(escapeCSV('Normal note') === '"Normal note"', 'Normal CSV values must remain intact');

console.log('12. Security & Form Validation Boundaries: PASSED');

// 13. Currency Formatting & Lakh/Crore System Stress Testing
assert(formatCurrency(-5400, 'NPR') === '- NPR 5,400', `Unexpected negative format: ${formatCurrency(-5400, 'NPR')}`);
assert(formatCurrency(10000000, 'NPR') === 'NPR 1,00,00,000', `Expected 1 Crore format, got ${formatCurrency(10000000, 'NPR')}`);
assert(formatCurrency(0, 'NPR') === 'NPR 0', `Expected zero format, got ${formatCurrency(0, 'NPR')}`);
console.log('13. Currency Formatting & Lakh/Crore Stress Tests: PASSED');

// 14. Quick Action NLP Example Prompts Verification
const p1 = parseQuickInput('get by mom 200, add to bank');
assert(p1.intent === 'income' && p1.amount === 200 && p1.paymentMethod === 'Bank Transfer', 'Failed parsing "get by mom 200, add to bank"');

const p2 = parseQuickInput('bought notebook, 5000');
assert(p2.intent === 'expense' && p2.amount === 5000 && p2.isItemAndExpense === true, 'Failed parsing "bought notebook, 5000"');

const p3 = parseQuickInput('drank coffee 150 cash');
assert(p3.intent === 'expense' && p3.amount === 150 && p3.paymentMethod === 'Cash', 'Failed parsing "drank coffee 150 cash"');

const p4 = parseQuickInput('5km run 30 mins');
assert(p4.intent === 'activity' && p4.numericValue === 5 && p4.unit === 'km', 'Failed parsing "5km run 30 mins"');

const p5 = parseQuickInput('remind me tomorrow 5pm to pay wifi');
assert(p5.intent === 'reminder' && p5.timeString === '17:00' && p5.title.toLowerCase().includes('wifi'), 'Failed parsing "remind me tomorrow 5pm to pay wifi"');

const p6 = parseQuickInput('family bank deposit 500');
assert(p6.intent === 'income' && p6.amount === 500 && p6.accountScope === 'Family', 'Failed parsing "family bank deposit 500"');
console.log('14. NLP Quick Action All Example Prompts: PASSED');

// 15. Reminder Recurrence & Notification Scheduling Math
const futureBase = computeNextOccurrenceDate('2027-01-01', '09:00', 'none', new Date('2026-11-20T00:00:00Z'));
assert(futureBase !== null, 'Future reminder should have valid trigger date');

const pastDaily = computeNextOccurrenceDate('2026-11-19', '09:00', 'daily', new Date('2026-11-20T10:00:00Z'));
assert(pastDaily !== null && pastDaily.getTime() > new Date('2026-11-20T10:00:00Z').getTime(), 'Past daily reminder should advance to next future trigger');

const pastWeekly = computeNextOccurrenceDate('2026-11-01', '09:00', 'weekly', new Date('2026-11-20T10:00:00Z'));
assert(pastWeekly !== null && pastWeekly.getTime() > new Date('2026-11-20T10:00:00Z').getTime(), 'Past weekly reminder should advance to next week');

// Weekday recurrence names verification (e.g. 'sunday', 'monday,wednesday,friday')
assert(
  JSON.stringify(parseRecurrenceWeekdays('monday,wednesday,friday')) ===
    JSON.stringify(['monday', 'wednesday', 'friday']),
  'Failed parsing comma-separated weekday recurrence'
);
assert(
  formatRecurrenceLabel('sunday') === 'Sunday',
  `Expected 'Sunday', got '${formatRecurrenceLabel('sunday')}'`
);
assert(
  formatRecurrenceLabel('monday,wednesday,friday') === 'Mon, Wed, Fri',
  `Expected 'Mon, Wed, Fri', got '${formatRecurrenceLabel('monday,wednesday,friday')}'`
);
const weekdayReminderParse = reminderSchema.safeParse({
  title: 'Team Sync',
  description: 'Weekly check-in',
  dateISO: '2026-11-20',
  timeString: '10:00',
  priority: 'Medium',
  category: 'Work & Deadlines',
  recurrence: 'sunday,monday',
  alertMode: 'vibrate',
});
assert(
  weekdayReminderParse.success &&
    weekdayReminderParse.data.alertMode === 'vibrate',
  'Weekday recurrence and vibrate alertMode must pass reminderSchema validation'
);
const alarmReminderParse = reminderSchema.safeParse({
  title: 'Morning Wakeup',
  description: 'Alarm ring',
  dateISO: '2026-11-20',
  timeString: '06:00',
  priority: 'High',
  category: 'Personal & Family',
  recurrence: 'monday,tuesday,wednesday,thursday,friday',
  alertMode: 'alarm',
});
assert(
  alarmReminderParse.success && alarmReminderParse.data.alertMode === 'alarm',
  'Alarm alertMode must pass reminderSchema validation'
);

const nextSundayTrigger = computeNextOccurrenceDate(
  '2026-11-20', // Friday
  '09:00',
  'sunday',
  new Date('2026-11-20T10:00:00Z')
);
assert(
  nextSundayTrigger !== null &&
    nextSundayTrigger.getTime() > new Date('2026-11-20T10:00:00Z').getTime(),
  'Weekday recurrence should schedule for the next matching weekday'
);

// Same-minute ("Now" preset) trigger test: 09:00 NPT = 03:15:00 UTC, checked at 03:15:25 UTC
const sameMinuteNowTrigger = computeNextOccurrenceDate(
  '2026-11-20',
  '09:00',
  'none',
  new Date('2026-11-20T03:15:25Z')
);
assert(
  sameMinuteNowTrigger !== null &&
    sameMinuteNowTrigger.getTime() > new Date('2026-11-20T03:15:25Z').getTime(),
  'Same-minute ("Now" preset) reminder must schedule 2s ahead instead of returning null'
);
console.log('15. Notification Recurrence & Scheduling Engine (including Weekday Names): PASSED');

// 16. Full Backup Payload & Restoration Roundtrip Schema Check
const fullPayload = {
  version: 1,
  exportedAt: new Date().toISOString(),
  settings: {
    userName: 'Ishan Shrestha',
    userTitle: 'Kathmandu, Nepal',
    currency: 'NPR',
    language: 'en',
    preferredCalendar: 'BS',
    timeFormat: '12h',
    notificationsEnabled: true,
    theme: 'dark',
    privateMode: false,
  },
  accounts: [
    {
      id: 'acc-1',
      name: 'Personal Bank',
      scope: 'Personal',
      initialBalance: 0,
      paymentMethod: 'Bank Transfer',
      color: '#1E40AF',
      createdAt: '2026-11-20T00:00:00.000Z',
      updatedAt: '2026-11-20T00:00:00.000Z',
    },
  ],
  transactions: [
    {
      id: 'txn-1',
      type: 'income',
      title: 'Salary Deposit',
      amount: 100000,
      category: 'Salary',
      dateISO: '2026-11-20',
      paymentMethod: 'Bank Transfer',
      accountId: 'acc-1',
      accountScope: 'Personal',
      description: 'Monthly pay',
      createdAt: '2026-11-20T00:00:00.000Z',
      updatedAt: '2026-11-20T00:00:00.000Z',
    },
  ],
  items: [],
  itemHistory: [],
  activities: [],
  reminders: [],
};
const parsedBackup = vaultBackupSchema.safeParse(fullPayload);
assert(parsedBackup.success, 'Full backup payload must pass schema validation');

const validGoal = savingsGoalSchema.safeParse({
  title: 'Emergency Fund',
  targetAmount: 50000,
  savedAmount: 28000,
  targetDateISO: '2026-12-31',
  icon: 'shield',
  color: '#10B981',
});
assert(validGoal.success, 'Valid savings goal must pass schema validation');

const invalidGoal = savingsGoalSchema.safeParse({
  title: 'Bad Goal',
  targetAmount: 0,
  savedAmount: -10,
  icon: 'shield',
  color: '#10B981',
});
assert(!invalidGoal.success, 'Zero target or negative saved amount must fail savingsGoalSchema');
console.log('16. Backup Payload & Savings Goal Schema Integrity: PASSED');

// 17. Multi-Currency Global Formatting (International vs South Asian)
assert(formatCurrency(1250000, 'USD') === '$1,250,000', 'USD international grouping');
assert(formatCurrency(1250000, 'USD', true) === '$1.25M', 'USD compact M formatting');
assert(formatCurrency(1250000, 'EUR') === '€1,250,000', 'EUR formatting');
assert(formatCurrency(1250000, 'NPR', true) === 'NPR 12.50 L', 'NPR South Asian compact L formatting');
assert(formatCurrency(1500, 'JPY') === '¥1,500', 'JPY whole-unit formatting');
console.log('17. Global Multi-Currency Formatting Engine: PASSED');

// 18. Next-Occurrence Chronological Reminder Sorting & Habit Streak Engine
const refNow = getNPTTargetDate('2026-11-29', '10:30');
const weeklyPastBase = { dateISO: '2026-11-22', timeString: '07:00', recurrence: 'weekly' as const };
const todayAfternoon = { dateISO: '2026-11-29', timeString: '14:00', recurrence: 'none' as const };
const tomorrowMorning = { dateISO: '2026-11-30', timeString: '08:00', recurrence: 'none' as const };
const sortedRems = [weeklyPastBase, tomorrowMorning, todayAfternoon].sort((a, b) =>
  compareRemindersByNextOccurrence(a, b, refNow)
);
assert(
  sortedRems[0] === todayAfternoon &&
    sortedRems[1] === tomorrowMorning &&
    sortedRems[2] === weeklyPastBase,
  'Next Alert must sort strictly by effective next occurrence Date then Time'
);

const streak = computeHabitStreak(['2026-11-27', '2026-11-28', '2026-11-29'], '2026-11-29');
assert(streak === 3, `Expected 3-day streak, got ${streak}`);
const recent7 = getRecentDatesISO('2026-11-29', 7);
assert(recent7.length === 7 && recent7[0] === '2026-11-23' && recent7[6] === '2026-11-29', '7-day recent dates strip');
console.log('18. Chronological Next-Occurrence Sorting & Habit Streak Engine: PASSED\n');

// 19. Backup Privacy: credentials and lock state never leave the device
const deviceSettings = {
  ...DEFAULT_SETTINGS,
  appLockEnabled: true,
  appLockPin: '4821',
  appLockPinHash: 'hashed-pin',
  appLockPinSalt: 'salt-value',
  appLockFailedAttempts: 3,
  appLockLockedUntil: '2026-11-29T10:00:00.000Z',
  notificationPlanVersion: 2,
  notificationPlanUpdatedAt: '2026-11-29T09:00:00.000Z',
  hasCompletedOnboarding: true,
};
const portableSettings = toPortableBackupSettings(deviceSettings);
assert(
  portableSettings.appLockPin === '' &&
    portableSettings.appLockPinHash === '' &&
    portableSettings.appLockPinSalt === '' &&
    portableSettings.appLockFailedAttempts === 0 &&
    portableSettings.appLockLockedUntil === '',
  'Exported backup settings must never contain lock credentials or counters'
);
assert(
  portableSettings.notificationPlanVersion === 0 &&
    portableSettings.notificationPlanUpdatedAt === '',
  'Alarm-plan metadata must be rebuilt by the target device'
);
assert(
  deviceSettings.appLockPinHash === 'hashed-pin' &&
    deviceSettings.appLockPin === '4821',
  'Sanitizing a backup must not mutate the live in-memory settings'
);
assert(
  vaultBackupSchema.shape.settings.safeParse(portableSettings).success,
  'Sanitized backup settings must still satisfy the settings schema'
);

const fromAnotherPhone = { ...DEFAULT_SETTINGS, appLockPin: '' };
const localLock = {
  appLockEnabled: true,
  appLockPin: '',
  appLockPinHash: 'local-hash',
  appLockPinSalt: 'local-salt',
  appLockFailedAttempts: 2,
  appLockLockedUntil: '2026-11-29T11:00:00.000Z',
};
const afterRestore = applyLocalDeviceSettings(fromAnotherPhone, localLock);
assert(
  afterRestore.appLockPinHash === 'local-hash' &&
    afterRestore.appLockPinSalt === 'local-salt' &&
    afterRestore.appLockEnabled === true,
  'Restoring a backup must keep this device’s own app lock'
);
assert(
  afterRestore.appLockFailedAttempts === 2 &&
    afterRestore.appLockLockedUntil === localLock.appLockLockedUntil,
  'Restoring a backup must preserve the local lockout state'
);
assert(
  afterRestore.hasCompletedOnboarding === true,
  'Restoring a backup must not send the user back to onboarding'
);
console.log('19. Backup Privacy & Device-Local Lock Preservation: PASSED\n');

// 20. Android-Only Guard: no web or desktop target can sneak back in
const appConfig = JSON.parse(
  readFileSync(new URL('../app.json', import.meta.url), 'utf8')
) as { expo?: { platforms?: string[] } };
assert(
  Array.isArray(appConfig.expo?.platforms) &&
    appConfig.expo.platforms.length === 1 &&
    appConfig.expo.platforms[0] === 'android',
  'app.json must declare Android as the only platform'
);

const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
for (const webDep of ['react-dom', 'react-native-web', 'expo-router/web']) {
  assert(!(webDep in allDeps), `Web/desktop dependency must not be installed: ${webDep}`);
}
assert(
  !existsSync(new URL('../src/app/+html.tsx', import.meta.url)),
  'Expo web HTML entry point must not exist'
);
console.log('20. Android-Only Target Guard: PASSED\n');

// 21. Palette Contrast & Future-Schedule Boundaries
function hexLuminance(hex: string): number {
  const value = hex.replace('#', '');
  const channels = [0, 2, 4].map((i) => {
    const c = parseInt(value.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(foreground: string, background: string): number {
  const a = hexLuminance(foreground);
  const b = hexLuminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const sectionKeys = Object.keys(SECTION_COLORS) as (keyof typeof SECTION_COLORS)[];
for (const key of sectionKeys) {
  const light = SECTION_COLORS[key];
  const dark = SECTION_COLORS_DARK[key];
  assert(
    contrastRatio(light.accent, light.background) >= 4.5,
    `Light ${key} accent needs 4.5:1 contrast`
  );
  assert(
    contrastRatio(light.accentText, light.surface) >= 4.5,
    `Light ${key} accent text needs 4.5:1 contrast`
  );
  assert(
    contrastRatio(light.onAccent, light.accent) >= 4.5,
    `Light ${key} button text needs 4.5:1 contrast`
  );
  assert(
    contrastRatio(dark.accent, dark.background) >= 4.5,
    `Dark ${key} accent needs 4.5:1 contrast`
  );
  assert(
    contrastRatio(dark.accentText, dark.surface) >= 4.5,
    `Dark ${key} accent text needs 4.5:1 contrast`
  );
  assert(
    contrastRatio(dark.onAccent, dark.accent) >= 4.5,
    `Dark ${key} button text needs 4.5:1 contrast`
  );
}
assert(
  contrastRatio(COLORS.light.textMuted, SECTION_COLORS.dashboard.background) >= 4.5,
  'Light muted text needs 4.5:1 contrast'
);
assert(
  contrastRatio(COLORS.dark.textMuted, SECTION_COLORS_DARK.dashboard.background) >= 4.5,
  'Dark muted text needs 4.5:1 contrast'
);
for (const color of CATEGORY_PALETTE_LIGHT) {
  assert(
    contrastRatio(color, SECTION_COLORS.dashboard.background) >= 4.5,
    `Light category color ${color} needs 4.5:1 contrast`
  );
}
for (const color of CATEGORY_PALETTE_DARK) {
  assert(
    contrastRatio(color, SECTION_COLORS_DARK.dashboard.background) >= 4.5,
    `Dark category color ${color} needs 4.5:1 contrast`
  );
}

const baseReminder: ReminderItem = {
  id: 'boundary-reminder',
  title: 'Boundary test',
  description: '',
  dateISO: '2026-11-29',
  timeString: '08:00',
  priority: 'Low',
  category: 'General',
  recurrence: 'daily',
  isCompleted: false,
  completedDates: [],
  createdAt: '2026-11-29T00:00:00.000Z',
  updatedAt: '2026-11-29T00:00:00.000Z',
};
assert(
  !isReminderScheduledOnDate(
    { ...baseReminder, dateISO: '2026-12-01', recurrence: 'daily' },
    '2026-11-29'
  ),
  'A future-started daily series must not appear before its start date'
);
assert(
  isReminderScheduledOnDate(
    { ...baseReminder, recurrence: 'weekdays' },
    '2026-11-29'
  ),
  'Weekdays must include Sunday in VAULT'
);
assert(
  !isReminderScheduledOnDate(
    { ...baseReminder, recurrence: 'weekdays' },
    '2026-12-05'
  ),
  'Weekdays must exclude Saturday in VAULT'
);
assert(
  isReminderScheduledOnDate(
    { ...baseReminder, recurrence: 'weekly' },
    '2026-12-06'
  ),
  'Weekly reminders must match the start weekday'
);
assert(
  !isReminderScheduledOnDate(
    { ...baseReminder, recurrence: 'weekly' },
    '2026-11-30'
  ),
  'Weekly reminders must not match every weekday'
);
assert(
  isReminderScheduledOnDate(
    { ...baseReminder, recurrence: 'monthly' },
    '2026-12-29'
  ),
  'Monthly reminders must match the start day of month'
);
assert(
  isReminderScheduledOnDate(
    { ...baseReminder, recurrence: 'yearly' },
    '2027-11-29'
  ),
  'Yearly reminders must match the start month and day'
);
assert(
  !isReminderScheduledOnDate(
    { ...baseReminder, recurrence: 'monday' },
    '2026-11-29'
  ),
  'A weekday-specific reminder must not appear on another weekday'
);
assert(
  !isActivityScheduledOnDate(
    { repeat: 'everyday', dateISO: '2026-12-01' },
    '2026-11-29'
  ),
  'A future-started habit must not appear before its start date'
);
console.log('21. Palette Contrast & Future-Schedule Boundaries: PASSED\n');

// 22. Rolling occurrence plans and shared overdue parity
const dailySeries: ReminderItem = {
  ...baseReminder,
  dateISO: '2026-11-27',
  recurrence: 'daily',
  completedDates: ['2026-11-29'],
};
const dailyPlan = buildReminderOccurrenceDates(dailySeries, {
  now: getNPTTargetDate('2026-11-29', '06:00'),
  maxOccurrences: 2,
});
assert(
  dailyPlan.length === 2 &&
    formatDateToNPTISO(dailyPlan[0]) === '2026-11-30' &&
    formatDateToNPTISO(dailyPlan[1]) === '2026-12-01',
  'Daily plan must skip a completed date and continue rolling forward'
);

const sundaySeries: ReminderItem = {
  ...baseReminder,
  dateISO: '2026-11-29',
  recurrence: 'sunday',
};
const sundayPlan = buildReminderOccurrenceDates(sundaySeries, {
  now: getNPTTargetDate('2026-11-29', '06:00'),
  maxOccurrences: 2,
});
assert(
  sundayPlan.length === 2 &&
    formatDateToNPTISO(sundayPlan[0]) === '2026-11-29' &&
    formatDateToNPTISO(sundayPlan[1]) === '2026-12-06',
  'Weekday plan must repeat on the selected weekday only'
);

const monthlySeries: ReminderItem = {
  ...baseReminder,
  dateISO: '2026-01-31',
  recurrence: 'monthly',
};
const monthlyPlan = buildReminderOccurrenceDates(monthlySeries, {
  now: getNPTTargetDate('2026-02-01', '00:00'),
  maxOccurrences: 2,
});
assert(
  monthlyPlan.length === 2 &&
    formatDateToNPTISO(monthlyPlan[0]) === '2026-02-28' &&
    formatDateToNPTISO(monthlyPlan[1]) === '2026-03-31',
  'Monthly plan must clamp day 31 to short months, then recover'
);

const overdueNow = getNPTTargetDate('2026-11-29', '09:00');
assert(
  isReminderOverdueOnDate(
    {
      ...baseReminder,
      dateISO: '2026-11-28',
      recurrence: 'none',
      timeString: '08:00',
    },
    overdueNow
  ),
  'A past one-time reminder must be overdue'
);
assert(
  !isReminderOverdueOnDate(
    { ...baseReminder, recurrence: 'none', dateISO: '2026-11-30' },
    overdueNow
  ),
  'A future one-time reminder must not be overdue'
);
assert(
  isReminderOverdueOnDate(
    { ...baseReminder, dateISO: '2026-11-27', recurrence: 'daily' },
    overdueNow
  ),
  'A repeating reminder whose time passed today must be overdue'
);
assert(
  !isReminderOverdueOnDate(
    {
      ...baseReminder,
      dateISO: '2026-11-27',
      recurrence: 'daily',
      completedDates: ['2026-11-29'],
    },
    overdueNow
  ),
  'A repeating reminder completed today must not be overdue'
);
assert(
  !isReminderOverdueOnDate(
    { ...baseReminder, dateISO: '2026-11-29', recurrence: 'daily' },
    getNPTTargetDate('2026-11-29', '07:00')
  ),
  'A repeating reminder later today must not be overdue'
);
console.log('22. Rolling Recurring Alarms & Shared Overdue Parity: PASSED\n');

// 23. Wallet-to-Wallet Transfer Balance Parity
const transferAccounts: Account[] = [
  {
    id: 'w_bank',
    name: 'Bank',
    scope: 'Personal',
    initialBalance: 1000,
    paymentMethod: 'Bank Transfer',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'w_cash',
    name: 'Cash',
    scope: 'Personal',
    initialBalance: 200,
    paymentMethod: 'Cash',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];
const transferTxns: Transaction[] = [
  {
    id: 'tx_transfer_1',
    type: 'expense',
    title: 'ATM Withdrawal',
    amount: 300,
    category: 'Transfer',
    dateISO: '2026-12-01',
    paymentMethod: 'Bank Transfer',
    accountId: 'w_bank',
    toAccountId: 'w_cash',
    accountScope: 'Personal',
    recurrence: 'none',
    description: '',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];
const transferBalances = calculateAccountBalances(transferAccounts, transferTxns);
const bankAfter = transferBalances.personalAccounts.find((a) => a.id === 'w_bank')!;
const cashAfter = transferBalances.personalAccounts.find((a) => a.id === 'w_cash')!;
assert(bankAfter.currentBalance === 700, `Expected Bank=700 after transfer, got ${bankAfter.currentBalance}`);
assert(cashAfter.currentBalance === 500, `Expected Cash=500 after transfer, got ${cashAfter.currentBalance}`);
assert(transferBalances.grandTotal === 1200, `Transfer must preserve grandTotal=1200, got ${transferBalances.grandTotal}`);
console.log('23. Wallet-to-Wallet Transfer Balance Parity: PASSED\n');

// 24. Per-Date Reminder Cancellation & Custom Category/Payment/Status/Unit Schemas
const campusSeries: ReminderItem = {
  id: 'rem_campus',
  title: 'Campus',
  description: '',
  dateISO: '2026-12-01',
  timeString: '08:00',
  priority: 'Medium',
  category: 'Education',
  recurrence: 'daily',
  alertMode: 'both',
  isCompleted: false,
  completedDates: [],
  isCancelled: false,
  cancelReason: '',
  cancelledDates: { '2026-12-09': 'Holiday' },
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-09T00:00:00.000Z',
};
assert(
  isReminderCancelledOnDate(campusSeries, '2026-12-09') &&
    getReminderCancelReasonOnDate(campusSeries, '2026-12-09') === 'Holiday',
  'Repeating reminder must expose per-date cancellation reason'
);
assert(
  !isReminderCancelledOnDate(campusSeries, '2026-12-10'),
  'Per-date cancellation must not cancel future days of a repeating reminder'
);
assert(
  !isReminderOverdueOnDate(campusSeries, getNPTTargetDate('2026-12-09', '10:00')),
  'Cancelled date of repeating reminder must not be marked overdue'
);
const campusPlan = buildReminderOccurrenceDates(campusSeries, {
  now: getNPTTargetDate('2026-12-09', '06:00'),
  maxOccurrences: 3,
});
assert(
  campusPlan.length === 3 && formatDateToNPTISO(campusPlan[0]) === '2026-12-10',
  `Expected first alarm after Dec 9 Holiday cancel to be 2026-12-10, got ${
    campusPlan[0] ? formatDateToNPTISO(campusPlan[0]) : 'none'
  }`
);
const customTxn = transactionSchema.safeParse({
  type: 'expense',
  title: 'Books',
  amount: 500,
  category: 'Stationery',
  dateISO: '2026-12-09',
  paymentMethod: 'Fonepay',
  accountScope: 'Personal',
  description: '',
});
const customItem = itemSchema.safeParse({
  name: 'Camera',
  description: '',
  category: 'Photography',
  purchasePrice: 50000,
  purchaseDateISO: '2026-12-09',
  quantity: 1,
  imageUri: '',
  location: 'Home',
  status: 'Under Warranty',
});
assert(
  customTxn.success && customItem.success,
  'Custom category, payment method, and item status must validate cleanly'
);
const backupRoundtrip = vaultBackupSchema.safeParse({
  version: 1,
  exportedAt: '2026-12-09T00:00:00.000Z',
  settings: {
    userName: 'Test',
    userTitle: '',
    currency: 'NPR',
    language: 'en',
    preferredCalendar: 'BS',
    timeFormat: '12h',
    notificationsEnabled: true,
    theme: 'light',
    customPaymentMethods: ['Cash', 'Fonepay'],
    customItemStatuses: ['Owned', 'Under Warranty'],
    customActivityUnits: ['mins', 'pages'],
  },
  transactions: [],
  items: [],
  itemHistory: [
    {
      id: 'ih_1',
      itemId: 'item_1',
      action: 'Updated',
      previousStatus: 'Owned',
      newStatus: 'Under Warranty',
      note: '',
      timestamp: '2026-12-09T00:00:00.000Z',
    },
  ],
  activities: [],
  reminders: [
    {
      ...campusSeries,
      completedDates: ['2026-12-08'],
    },
  ],
});
assert(
  backupRoundtrip.success &&
    backupRoundtrip.data.reminders[0].completedDates?.[0] === '2026-12-08' &&
    backupRoundtrip.data.reminders[0].cancelledDates?.['2026-12-09'] === 'Holiday',
  'Backup schema must preserve reminder completedDates, cancelledDates, and custom statuses'
);

// Verify no CREATE TABLE block in src/db/database.ts contains duplicate column names
const dbSource = readFileSync(
  new URL('../src/db/database.ts', import.meta.url),
  'utf8'
);
for (const match of dbSource.matchAll(
  /CREATE TABLE IF NOT EXISTS\s+(\w+)\s*\(([\s\S]*?)\);/g
)) {
  const table = match[1];
  const cols = match[2]
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('--') && !/^(FOREIGN|PRIMARY|UNIQUE|CHECK)\b/i.test(l))
    .map((l) => l.split(/\s+/)[0]);
  const dup = cols.find((c, i) => cols.indexOf(c) !== i);
  assert(!dup, `Duplicate column "${dup}" found in CREATE TABLE ${table}`);
}
console.log('24. Per-Date Reminder Cancellation & Custom Field Schema Parity: PASSED\n');

console.log('✅ ALL VAULT CORE & ARCHITECTURAL CHECKS PASSED!');
