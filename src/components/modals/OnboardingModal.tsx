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
  Sparkles,
  Sun,
  Wallet,
} from 'lucide-react-native';
import { useVaultStore } from '../../store/useVaultStore';
import { getThemeColors } from '../../theme/colors';
import { CURRENCY_META, SUPPORTED_CURRENCIES } from '../../utils/currency';
import { SupportedCurrency } from '../../types';

interface OnboardingModalProps {
  visible: boolean;
  onComplete: () => void;
}

export function OnboardingModal({ visible, onComplete }: OnboardingModalProps) {
  const settings = useVaultStore((s) => s.settings);
  const updateSettings = useVaultStore((s) => s.updateSettings);

  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [name, setName] = useState(settings.userName || '');
  const [currency, setCurrency] = useState<SupportedCurrency>(
    settings.currency || 'USD'
  );
  const [calendar, setCalendar] = useState<'AD' | 'BS'>(
    settings.preferredCalendar || 'AD'
  );
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>(
    settings.theme || 'dark'
  );

  const isDark = themeMode === 'dark';
  const theme = getThemeColors(isDark);
  const bg = isDark ? '#0B0F19' : '#F8FAFC';
  const accent = isDark ? '#38BDF8' : '#0F172A';
  const onAccent = isDark ? '#0B0F19' : '#FFFFFF';

  const handleFinish = async () => {
    await updateSettings({
      userName: name.trim(),
      currency,
      preferredCalendar: calendar,
      theme: themeMode,
      hasCompletedOnboarding: true,
    });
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
                      step === idx ? accent : isDark ? '#334155' : '#CBD5E1',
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
                  { backgroundColor: isDark ? '#151F32' : '#0F172A' },
                ]}
              >
                <ShieldCheck size={34} color="#38BDF8" />
              </View>
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                Welcome to VAULT
              </Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                Your private, 100% offline command center for money, personal
                items, daily habits, and smart reminders.
              </Text>

              <View style={styles.featureList}>
                {[
                  {
                    icon: <Wallet size={18} color="#34D399" />,
                    title: 'Money & Monthly Budgets',
                    desc: 'Track wallets, category splits, trends, and savings goals.',
                  },
                  {
                    icon: <Package size={18} color="#60A5FA" />,
                    title: 'Personal Items & Lending',
                    desc: 'Know what you own, what you lent, and its total value.',
                  },
                  {
                    icon: <Bell size={18} color="#FB923C" />,
                    title: 'Habits & Smart Alerts',
                    desc: 'Build daily streaks and get clean, reliable alarms.',
                  },
                  {
                    icon: <ShieldCheck size={18} color="#A78BFA" />,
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
                  { backgroundColor: isDark ? '#151F32' : '#0F172A' },
                ]}
              >
                <Mic size={32} color="#34D399" />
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
                    color: '#F87171',
                    example: '"Paid 12 for coffee"',
                  },
                  {
                    tag: 'INCOME',
                    color: '#34D399',
                    example: '"Received 2500 salary"',
                  },
                  {
                    tag: 'REMINDER',
                    color: '#FB923C',
                    example: '"Remind me gym 7am daily"',
                  },
                  {
                    tag: 'HABIT',
                    color: '#A78BFA',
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
                    <Sparkles size={15} color={ex.color} />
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
    fontWeight: '900',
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
  featureTitle: { fontSize: 14, fontWeight: '800' },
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
  chipText: { fontSize: 12.5, fontWeight: '800' },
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
  exampleTag: { fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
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
  backText: { fontSize: 14, fontWeight: '800' },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 16,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '900' },
});
