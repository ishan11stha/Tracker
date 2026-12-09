import { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowRight,
  Bell,
  Check,
  Mic,
  Moon,
  Package,
  ShieldCheck,
  Sun,
  Wallet,
} from 'lucide-react-native';
import { useVaultStore } from '../../store/useVaultStore';
import { getThemeColors } from '../../theme/colors';
import { CURRENCY_META, SUPPORTED_CURRENCIES } from '../../utils/currency';
import { getNowInNPT } from '../../utils/nepaliDate';
import { SupportedCurrency } from '../../types';

interface OnboardingModalProps {
  visible: boolean;
  onComplete: () => void;
}

function detectInitialRegion(): {
  currency: SupportedCurrency;
  calendar: 'AD' | 'BS';
} {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.toLowerCase().includes('kathmandu')) {
      return { currency: 'NPR', calendar: 'BS' };
    }
  } catch {
    // Fallback to international defaults
  }
  return { currency: 'USD', calendar: 'AD' };
}

export function OnboardingModal({ visible, onComplete }: OnboardingModalProps) {
  const settings = useVaultStore((s) => s.settings);
  const updateSettings = useVaultStore((s) => s.updateSettings);
  const addTransaction = useVaultStore((s) => s.addTransaction);
  const addItem = useVaultStore((s) => s.addItem);
  const addActivity = useVaultStore((s) => s.addActivity);
  const addReminder = useVaultStore((s) => s.addReminder);

  const initialRegion = detectInitialRegion();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [name, setName] = useState(settings.userName || '');
  const [currency, setCurrency] = useState<SupportedCurrency>(
    settings.hasCompletedOnboarding ? settings.currency : initialRegion.currency
  );
  const [calendar, setCalendar] = useState<'AD' | 'BS'>(
    settings.hasCompletedOnboarding
      ? settings.preferredCalendar
      : initialRegion.calendar
  );
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>(
    settings.theme || 'dark'
  );
  const [includeSampleData, setIncludeSampleData] = useState(false);

  const isDark = themeMode === 'dark';
  const theme = getThemeColors(isDark);
  const bg = isDark ? '#0E0F12' : '#F5F3EE';
  const accent = isDark ? '#5EA8D6' : '#1C5D7A';
  const onAccent = isDark ? '#0D1A21' : '#FFFFFF';

  const handleFinish = async () => {
    await updateSettings({
      userName: name.trim(),
      currency,
      preferredCalendar: calendar,
      theme: themeMode,
      hasCompletedOnboarding: true,
    });
    if (includeSampleData) {
      const todayISO = getNowInNPT().isoDate;
      const scale = currency === 'NPR' || currency === 'INR' || currency === 'JPY' ? 100 : 1;
      await addTransaction({
        type: 'income',
        title: 'Monthly Salary',
        amount: 3200 * scale,
        category: 'Salary',
        dateISO: todayISO,
        paymentMethod: 'Bank Transfer',
        accountScope: 'Personal',
        recurrence: 'monthly',
        description: 'Sample recurring income — edit or reset anytime in Settings',
      });
      await addTransaction({
        type: 'expense',
        title: 'Groceries & Coffee',
        amount: 45 * scale,
        category: 'Food & Dining',
        dateISO: todayISO,
        paymentMethod: 'Card',
        accountScope: 'Personal',
        recurrence: 'none',
        description: 'Sample expense',
      });
      await addItem({
        name: 'Laptop',
        description: 'Work & personal laptop',
        category: 'Electronics',
        purchasePrice: 1200 * scale,
        purchaseDateISO: todayISO,
        quantity: 1,
        imageUri: '',
        location: 'Home Desk',
        status: 'Owned',
      });
      await addActivity({
        title: 'Morning Walk',
        description: 'Daily 20-minute walk',
        category: 'Fitness',
        dateISO: todayISO,
        timeString: '07:00',
        numericValue: 20,
        unit: 'mins',
        status: 'pending',
        repeat: 'everyday',
      });
      await addReminder({
        title: 'Review Weekly Budget',
        description: 'Check spending & savings progress in VAULT',
        dateISO: todayISO,
        timeString: '19:00',
        priority: 'Medium',
        category: 'Finance',
        recurrence: 'weekly',
        alertMode: 'both',
      });
    }
    onComplete();
  };

  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent>
      <SafeAreaView style={[styles.safe, { backgroundColor: bg }]}>
        <View style={styles.topRow}>
          <View style={styles.dotsRow}>
            {[0, 1, 2].map((idx) => (
              <View
                key={idx}
                style={[
                  styles.dot,
                  {
                    width: step === idx ? 22 : 7,
                    backgroundColor:
                      step === idx ? accent : isDark ? '#2A2E37' : '#D7D8D0',
                  },
                ]}
              />
            ))}
          </View>
          <TouchableOpacity onPress={handleFinish} hitSlop={10}>
            <Text style={[styles.skipText, { color: theme.textMuted }]}>
              Skip
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {step === 0 && (
            <View style={styles.stepWrap}>
              <View
                style={[
                  styles.heroBadge,
                  {
                    backgroundColor: isDark ? '#252A25' : '#1C1E1C',
                    borderWidth: isDark ? 1 : 0,
                    borderColor: '#2A2E37',
                  }
                ]}
              >
                <ShieldCheck size={34} color="#A9C0D4" />
              </View>
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                Welcome to VAULT
              </Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                Your private, 100% offline command center for money, personal
                items, daily habits, and smart reminders.
              </Text>
              <View
                style={{
                  alignSelf: 'center',
                  marginTop: 10,
                  marginBottom: 4,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: theme.incomeBg,
                  borderWidth: 1,
                  borderColor: theme.income,
                }}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '700',
                    color: theme.income,
                  }}
                >
                  100% Offline · Zero Accounts · Zero Tracking
                </Text>
              </View>

              <View style={styles.featureList}>
                {[
                  {
                    icon: (
                      <Wallet
                        size={18}
                        color={theme.income}
                      />
                    ),
                    title: 'Money & Monthly Budgets',
                    desc: 'Track wallets, category splits, trends, and savings goals.',
                  },
                  {
                    icon: (
                      <Package
                        size={18}
                        color={isDark ? '#5EA8D6' : '#1C5D7A'}
                      />
                    ),
                    title: 'Personal Items & Lending',
                    desc: 'Know what you own, what you lent, and its total value.',
                  },
                  {
                    icon: (
                      <Bell
                        size={18}
                        color={isDark ? '#E87E6B' : '#B8432E'}
                      />
                    ),
                    title: 'Habits & Smart Alerts',
                    desc: 'Build daily streaks and get clean, reliable alarms.',
                  },
                  {
                    icon: (
                      <ShieldCheck
                        size={18}
                        color={isDark ? '#E5A94E' : '#8E520E'}
                      />
                    ),
                    title: '100% Offline & Private',
                    desc: 'Zero cloud accounts, zero ads. Your data stays on your phone.',
                  },
                ].map((f) => (
                  <View
                    key={f.title}
                    style={[
                      styles.featureCard,
                      { backgroundColor: theme.card, borderColor: theme.border },
                    ]}
                  >
                    <View
                      style={[
                        styles.featureIcon,
                        { backgroundColor: theme.surfaceContainerHigh },
                      ]}
                    >
                      {f.icon}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.featureTitle,
                          { color: theme.textPrimary },
                        ]}
                      >
                        {f.title}
                      </Text>
                      <Text
                        style={[styles.featureDesc, { color: theme.textMuted }]}
                      >
                        {f.desc}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}

          {step === 1 && (
            <View style={styles.stepWrap}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                Personalize Your Vault
              </Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                Choose your currency, calendar, and theme. You can change these
                anytime in Settings.
              </Text>

              <View style={styles.fieldBlock}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Your Name (optional)
                </Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Alex"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.card,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />
              </View>

              <View style={styles.fieldBlock}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Primary Currency
                </Text>
                <View style={styles.chipGrid}>
                  {SUPPORTED_CURRENCIES.map((code) => {
                    const active = currency === code;
                    return (
                      <TouchableOpacity
                        key={code}
                        onPress={() => setCurrency(code)}
                        style={[
                          styles.chipBtn,
                          {
                            backgroundColor: active ? accent : theme.card,
                            borderColor: active ? accent : theme.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: active ? onAccent : theme.textPrimary },
                          ]}
                        >
                          {CURRENCY_META[code].label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldBlock}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Calendar System
                </Text>
                <View style={styles.pairRow}>
                  {(
                    [
                      { key: 'AD', label: 'Gregorian (AD)' },
                      { key: 'BS', label: 'Nepali (BS)' },
                    ] as const
                  ).map((opt) => {
                    const active = calendar === opt.key;
                    return (
                      <TouchableOpacity
                        key={opt.key}
                        onPress={() => setCalendar(opt.key)}
                        style={[
                          styles.pairBtn,
                          {
                            backgroundColor: active ? accent : theme.card,
                            borderColor: active ? accent : theme.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: active ? onAccent : theme.textPrimary },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldBlock}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Appearance
                </Text>
                <View style={styles.pairRow}>
                  <TouchableOpacity
                    onPress={() => setThemeMode('dark')}
                    style={[
                      styles.pairBtn,
                      {
                        backgroundColor:
                          themeMode === 'dark' ? accent : theme.card,
                        borderColor:
                          themeMode === 'dark' ? accent : theme.border,
                      },
                    ]}
                  >
                    <Moon
                      size={15}
                      color={
                        themeMode === 'dark' ? onAccent : theme.textPrimary
                      }
                    />
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color:
                            themeMode === 'dark' ? onAccent : theme.textPrimary,
                        },
                      ]}
                    >
                      Dark
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setThemeMode('light')}
                    style={[
                      styles.pairBtn,
                      {
                        backgroundColor:
                          themeMode === 'light' ? accent : theme.card,
                        borderColor:
                          themeMode === 'light' ? accent : theme.border,
                      },
                    ]}
                  >
                    <Sun
                      size={15}
                      color={
                        themeMode === 'light' ? onAccent : theme.textPrimary
                      }
                    />
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color:
                            themeMode === 'light'
                              ? onAccent
                              : theme.textPrimary,
                        },
                      ]}
                    >
                      Light
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}

          {step === 2 && (
            <View style={styles.stepWrap}>
              <View
                style={[
                  styles.heroBadge,
                  {
                    backgroundColor: isDark ? '#252A25' : '#1C1E1C',
                    borderWidth: isDark ? 1 : 0,
                    borderColor: '#2A2E37',
                  }
                ]}
              >
                <Mic size={32} color="#4CC38A" />
              </View>
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                Log Anything in Seconds
              </Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                Use the Smart Command Bar on Home to type or speak naturally in
                any language. VAULT automatically extracts title, amount, and
                schedule.
              </Text>

              <View style={styles.featureList}>
                {[
                  {
                    tag: 'EXPENSE',
                    color: isDark ? '#EB6F6A' : '#BD342D',
                    example: '"Paid 12 for coffee"',
                  },
                  {
                    tag: 'INCOME',
                    color: isDark ? '#4CC38A' : '#1B6B4A',
                    example: '"Received 2500 salary"',
                  },
                  {
                    tag: 'REMINDER',
                    color: isDark ? '#E87E6B' : '#B8432E',
                    example: '"Remind me gym 7am daily"',
                  },
                  {
                    tag: 'HABIT',
                    color: theme.warning,
                    example: '"Run 30 mins"',
                  },
                ].map((ex) => (
                  <View
                    key={ex.tag}
                    style={[
                      styles.exampleCard,
                      { backgroundColor: theme.card, borderColor: theme.border },
                    ]}
                  >
                    <ArrowRight size={15} color={ex.color} strokeWidth={1.7} />
                    <Text
                      style={[styles.exampleText, { color: theme.textPrimary }]}
                    >
                      {ex.example}
                    </Text>
                    <Text style={[styles.exampleTag, { color: ex.color }]}>
                      {ex.tag}
                    </Text>
                  </View>
                ))}
              </View>

              <TouchableOpacity
                onPress={() => setIncludeSampleData((v) => !v)}
                activeOpacity={0.8}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: includeSampleData }}
                style={{
                  marginTop: 16,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: 12,
                  borderRadius: 14,
                  borderWidth: 1,
                  backgroundColor: theme.card,
                  borderColor: includeSampleData ? accent : theme.border,
                }}
              >
                <View
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 6,
                    borderWidth: 1.5,
                    borderColor: includeSampleData ? accent : theme.textMuted,
                    backgroundColor: includeSampleData ? accent : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {includeSampleData ? (
                    <Check size={13} color={onAccent} strokeWidth={3} />
                  ) : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '700',
                      color: theme.textPrimary,
                    }}
                  >
                    Explore with sample data
                  </Text>
                  <Text style={{ fontSize: 11.5, color: theme.textSecondary }}>
                    Adds a few starter entries so you can preview charts & habits
                    (clear anytime in Settings)
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          {step > 0 ? (
            <TouchableOpacity
              onPress={() => setStep((s) => (s === 2 ? 1 : 0))}
              style={[
                styles.backBtn,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.backText, { color: theme.textPrimary }]}>
                Back
              </Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            onPress={() => {
              if (step < 2) {
                setStep((s) => (s === 0 ? 1 : 2));
              } else {
                void handleFinish();
              }
            }}
            style={[styles.primaryBtn, { backgroundColor: accent }]}
          >
            <Text style={[styles.primaryBtnText, { color: onAccent }]}>
              {step === 2 ? 'Start Using VAULT' : 'Continue'}
            </Text>
            {step === 2 ? (
              <Check size={17} color={onAccent} strokeWidth={2.8} />
            ) : (
              <ArrowRight size={17} color={onAccent} strokeWidth={2.6} />
            )}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { height: 7, borderRadius: 4 },
  skipText: { fontSize: 13, fontWeight: '700' },
  body: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
  },
  stepWrap: { alignItems: 'center' },
  heroBadge: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 22,
    maxWidth: 320,
  },
  featureList: { width: '100%', gap: 10 },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  featureIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureTitle: { fontSize: 14, fontWeight: '600' },
  featureDesc: { fontSize: 12, marginTop: 2, lineHeight: 16 },
  fieldBlock: { width: '100%', marginBottom: 16 },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '600',
  },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  chipText: { fontSize: 12.5, fontWeight: '600' },
  pairRow: { flexDirection: 'row', gap: 10 },
  pairBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  exampleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  exampleText: { flex: 1, fontSize: 13.5, fontWeight: '700' },
  exampleTag: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 16,
    paddingTop: 8,
  },
  backBtn: {
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: { fontSize: 14, fontWeight: '600' },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 16,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '700' },
});
