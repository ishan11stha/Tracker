import { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import {
  ArrowLeft,
  Bell,
  Calendar,
  Check,
  Clock,
  Download,
  EyeOff,
  FileSpreadsheet,
  Globe,
  Info,
  Lock,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  User,
  Volume2,
  Wallet,
} from 'lucide-react-native';
import { useShallow } from 'zustand/react/shallow';
import { useVaultStore } from '../store/useVaultStore';
import { getThemeColors } from '../theme/colors';
import { LAYOUT } from '../theme/layout';
import {
  exportVaultBackupJSON,
  exportVaultDataToCSV,
  parseAndValidateBackupJSON,
} from '../utils/exportBackup';
import { triggerImmediateReminderAlert } from '../utils/notifications';
import { getNowInNPT } from '../utils/nepaliDate';
import { CURRENCY_META, SUPPORTED_CURRENCIES } from '../utils/currency';

export default function SettingsScreen() {
  const router = useRouter();
  const {
    settings,
    updateSettings,
    getFullBackupPayload,
    restoreFromBackup,
    resetAllData,
    txnCount,
    itemCount,
    activityCount,
    reminderCount,
    goalCount,
  } = useVaultStore(
    useShallow((s) => ({
      settings: s.settings,
      updateSettings: s.updateSettings,
      getFullBackupPayload: s.getFullBackupPayload,
      restoreFromBackup: s.restoreFromBackup,
      resetAllData: s.resetAllData,
      txnCount: s.transactions.length,
      itemCount: s.items.length,
      activityCount: s.activities.length,
      reminderCount: s.reminders.length,
      goalCount: s.savingsGoals.length,
    }))
  );

  const isDark = settings.theme === 'dark';
  const theme = getThemeColors(isDark);

  const [nameInput, setNameInput] = useState(settings.userName);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [pinInput, setPinInput] = useState(settings.appLockPin || '');
  const [pinSaved, setPinSaved] = useState(false);

  useEffect(() => {
    setNameInput(settings.userName);
  }, [settings.userName]);

  const activeControlFill = isDark ? '#2563EB' : '#0F172A';

  const handleSaveProfile = async () => {
    if (!nameInput.trim()) {
      setProfileError('Enter your name before saving the profile.');
      return;
    }
    setProfileError('');
    const saved = await updateSettings({
      userName: nameInput.trim(),
    });
    if (!saved) return;
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2000);
  };

  const handleExportCSV = async () => {
    try {
      const payload = getFullBackupPayload();
      const uri = await exportVaultDataToCSV(payload);
      await updateSettings({ lastBackupAt: new Date().toISOString() });
      Alert.alert(
        'CSV Export Complete',
        `Your VAULT records have been exported to:\n${uri}`
      );
    } catch (err) {
      Alert.alert(
        'Export Failed',
        err instanceof Error ? err.message : 'Unable to export CSV'
      );
    }
  };

  const handleBackupJSON = async () => {
    try {
      const payload = getFullBackupPayload();
      const uri = await exportVaultBackupJSON(payload);
      await updateSettings({ lastBackupAt: new Date().toISOString() });
      Alert.alert(
        'Backup Created',
        `Full SQLite JSON backup saved:\n${uri}`
      );
    } catch (err) {
      Alert.alert(
        'Backup Failed',
        err instanceof Error ? err.message : 'Unable to export backup'
      );
    }
  };

  const lastBackupMeta = (() => {
    if (!settings.lastBackupAt) {
      return { label: 'Not backed up yet', isStale: true };
    }
    const ts = Date.parse(settings.lastBackupAt);
    if (Number.isNaN(ts)) {
      return { label: 'Not backed up yet', isStale: true };
    }
    const diffDays = Math.max(0, Math.floor((Date.now() - ts) / 86_400_000));
    if (diffDays === 0) return { label: 'Last backup: Today', isStale: false };
    if (diffDays === 1)
      return { label: 'Last backup: Yesterday', isStale: false };
    return {
      label: `Last backup: ${diffDays} days ago`,
      isStale: diffDays >= 14,
    };
  })();

  const handleRestoreJSON = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]?.uri) return;

      const pickedFile = new File(res.assets[0].uri);
      if (pickedFile.size > 25 * 1024 * 1024) {
        throw new Error('Backup files larger than 25 MB are not supported.');
      }
      const content = await pickedFile.text();
      const validatedPayload = parseAndValidateBackupJSON(content);

      Alert.alert(
        'Restore VAULT Backup?',
        `This will restore ${validatedPayload.transactions.length} transactions, ${validatedPayload.items.length
        } items, ${validatedPayload.activities.length} activities, and ${validatedPayload.reminders.length
        } reminders.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Restore Now',
            style: 'default',
            onPress: async () => {
              try {
                await restoreFromBackup(validatedPayload);
                setNameInput(validatedPayload.settings.userName);
                Alert.alert(
                  'Restore Complete',
                  'All records restored to SQLite.'
                );
              } catch (err) {
                Alert.alert(
                  'Restore Failed',
                  err instanceof Error
                    ? err.message
                    : 'Could not restore the backup.'
                );
              }
            },
          },
        ]
      );
    } catch (err) {
      Alert.alert(
        'Restore Error',
        err instanceof Error ? err.message : 'Could not read backup file'
      );
    }
  };

  const handleResetAllData = () => {
    Alert.alert(
      'Reset All Sections & Start Fresh?',
      'This will remove all transactions, inventory items, habit tracker logs, and reminders, and reset all 4 wallets (Personal Bank, Personal Cash, Family Bank, Family Cash) to 0.00 so you can start completely fresh with your own details.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset Everything',
          style: 'destructive',
          onPress: async () => {
            try {
              await resetAllData();
              Alert.alert(
                'Fresh Start Ready',
                'All sections have been reset. You are ready to enter your own personal details!'
              );
            } catch (err) {
              Alert.alert('Error', 'Failed to reset data');
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView
      style={[
        styles.safeArea,
        { backgroundColor: isDark ? '#0B0F19' : '#F8FAFC' },
      ]}
      edges={['top']}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        {/* Top Bar */}
        <View style={styles.headerRow}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={[
              styles.backBtn,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <ArrowLeft size={20} color={theme.textPrimary} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>
              Settings & Data Control
            </Text>
            <Text
              style={[styles.screenSubtitle, { color: theme.textSecondary }]}
            >
              सेटिङ्स, भाषा, पात्रो र डाटा ब्याकअप
            </Text>
          </View>
        </View>

        {/* 1. Profile Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.cardTitleRow}>
            <User size={18} color={theme.textPrimary} />
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              Personal Profile
            </Text>
          </View>

          <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
            Full Name
          </Text>
          <TextInput
            value={nameInput}
            onChangeText={(value) => {
              setNameInput(value);
              if (profileError) setProfileError('');
            }}
            placeholder="Your Name"
            placeholderTextColor={theme.textMuted}
            accessibilityLabel="Full name"
            style={[
              styles.input,
              {
                backgroundColor: theme.inputBg,
                color: theme.textPrimary,
                borderColor: profileError ? '#DC2626' : theme.border,
              },
            ]}
          />
          {profileError ? (
            <Text style={styles.profileError}>{profileError}</Text>
          ) : null}

          <TouchableOpacity
            onPress={handleSaveProfile}
            accessibilityRole="button"
            accessibilityLabel="Save profile"
            style={[
              styles.saveProfileBtn,
              {
                backgroundColor: profileSaved ? '#16A34A' : activeControlFill,
              },
            ]}
          >
            <Check size={16} color="#FFFFFF" />
            <Text style={styles.saveProfileBtnText}>
              {profileSaved ? 'Profile Saved!' : 'Save Profile'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* 2. Nepali Calendar, Time & Language Preferences */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.cardTitleRow}>
            <Calendar size={18} color="#DC2626" />
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              Nepali Date, Time & Language
            </Text>
          </View>

          {/* Primary Currency */}
          <View style={styles.settingBlock}>
            <View style={styles.inlineIconLabel}>
              <Wallet size={15} color={theme.textSecondary} />
              <Text style={[styles.settingLabel, { color: theme.textPrimary }]}>
                Primary Currency
              </Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {SUPPORTED_CURRENCIES.map((code) => {
                const active = settings.currency === code;
                return (
                  <TouchableOpacity
                    key={code}
                    onPress={() => updateSettings({ currency: code })}
                    style={[
                      styles.segmentBtn,
                      {
                        flex: 0,
                        paddingHorizontal: 11,
                        backgroundColor: active
                          ? activeControlFill
                          : theme.inputBg,
                        borderColor: active ? activeControlFill : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentBtnText,
                        { color: active ? '#FFFFFF' : theme.textPrimary },
                      ]}
                    >
                      {CURRENCY_META[code].label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Primary Calendar Display: BS / AD */}
          <View style={styles.settingBlock}>
            <Text style={[styles.settingLabel, { color: theme.textPrimary }]}>
              Preferred Date System (पात्रो प्रणाली)
            </Text>
            <View style={styles.SegmentRow}>
              <TouchableOpacity
                onPress={() => updateSettings({ preferredCalendar: 'BS' })}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor:
                      settings.preferredCalendar === 'BS'
                        ? activeControlFill
                        : theme.inputBg,
                    borderColor:
                      settings.preferredCalendar === 'BS'
                        ? activeControlFill
                        : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segmentBtnText,
                    {
                      color:
                        settings.preferredCalendar === 'BS'
                          ? '#FFFFFF'
                          : theme.textPrimary,
                    },
                  ]}
                >
                  बिक्रम सम्बत् (BS)
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => updateSettings({ preferredCalendar: 'AD' })}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor:
                      settings.preferredCalendar === 'AD'
                        ? activeControlFill
                        : theme.inputBg,
                    borderColor:
                      settings.preferredCalendar === 'AD'
                        ? activeControlFill
                        : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segmentBtnText,
                    {
                      color:
                        settings.preferredCalendar === 'AD'
                          ? '#FFFFFF'
                          : theme.textPrimary,
                    },
                  ]}
                >
                  Gregorian (AD)
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Language Preference: Nepali / English */}
          <View style={styles.settingBlock}>
            <View style={styles.inlineIconLabel}>
              <Globe size={15} color={theme.textSecondary} />
              <Text style={[styles.settingLabel, { color: theme.textPrimary }]}>
                Language Preference (भाषा)
              </Text>
            </View>
            <View style={styles.SegmentRow}>
              <TouchableOpacity
                onPress={() => updateSettings({ language: 'ne' })}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor:
                      settings.language === 'ne'
                        ? activeControlFill
                        : theme.inputBg,
                    borderColor:
                      settings.language === 'ne'
                        ? activeControlFill
                        : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segmentBtnText,
                    {
                      color:
                        settings.language === 'ne'
                          ? '#FFFFFF'
                          : theme.textPrimary,
                    },
                  ]}
                >
                  नेपाली (Nepali)
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => updateSettings({ language: 'en' })}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor:
                      settings.language === 'en'
                        ? activeControlFill
                        : theme.inputBg,
                    borderColor:
                      settings.language === 'en'
                        ? activeControlFill
                        : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segmentBtnText,
                    {
                      color:
                        settings.language === 'en'
                          ? '#FFFFFF'
                          : theme.textPrimary,
                    },
                  ]}
                >
                  English
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Time Format: 12-hour / 24-hour NPT */}
          <View style={styles.settingBlock}>
            <View style={styles.inlineIconLabel}>
              <Clock size={15} color={theme.textSecondary} />
              <Text style={[styles.settingLabel, { color: theme.textPrimary }]}>
                Nepal Standard Time Format (Asia/Kathmandu)
              </Text>
            </View>
            <View style={styles.SegmentRow}>
              <TouchableOpacity
                onPress={() => updateSettings({ timeFormat: '12h' })}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor:
                      settings.timeFormat === '12h'
                        ? activeControlFill
                        : theme.inputBg,
                    borderColor:
                      settings.timeFormat === '12h'
                        ? activeControlFill
                        : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segmentBtnText,
                    {
                      color:
                        settings.timeFormat === '12h'
                          ? '#FFFFFF'
                          : theme.textPrimary,
                    },
                  ]}
                >
                  12-Hour (11:06 AM NPT)
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => updateSettings({ timeFormat: '24h' })}
                style={[
                  styles.segmentBtn,
                  {
                    backgroundColor:
                      settings.timeFormat === '24h'
                        ? activeControlFill
                        : theme.inputBg,
                    borderColor:
                      settings.timeFormat === '24h'
                        ? activeControlFill
                        : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segmentBtnText,
                    {
                      color:
                        settings.timeFormat === '24h'
                          ? '#FFFFFF'
                          : theme.textPrimary,
                    },
                  ]}
                >
                  24-Hour (23:06 NPT)
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* 3. Appearance, Privacy & Notifications */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.cardTitleRow}>
            <Wallet size={18} color="#16A34A" />
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              Appearance & Alerts
            </Text>
          </View>

          {/* Theme Switcher */}
          <View
            style={[
              styles.switchRow,
              { borderTopWidth: 0, marginTop: 0, paddingTop: 0 },
            ]}
          >
            <View style={styles.inlineIconLabel}>
              {isDark ? (
                <Moon size={18} color="#A78BFA" />
              ) : (
                <Sun size={18} color="#D97706" />
              )}
              <View>
                <Text
                  style={[styles.settingLabel, { color: theme.textPrimary }]}
                >
                  Dark Mode Theme
                </Text>
                <Text
                  style={[styles.settingHint, { color: theme.textSecondary }]}
                >
                  Switch between light and dark themes
                </Text>
              </View>
            </View>
            <Switch
              value={isDark}
              onValueChange={(val) => {
                void updateSettings({ theme: val ? 'dark' : 'light' });
              }}
              trackColor={{ false: '#CBD5E1', true: '#16A34A' }}
            />
          </View>

          {/* Private Mode Toggle */}
          <View
            style={[
              styles.switchRow,
              { borderTopColor: theme.divider },
            ]}
          >
            <View style={styles.inlineIconLabel}>
              <EyeOff size={18} color="#0F3375" />
              <View>
                <Text
                  style={[styles.settingLabel, { color: theme.textPrimary }]}
                >
                  Private Mode (Hide Balances)
                </Text>
                <Text
                  style={[styles.settingHint, { color: theme.textSecondary }]}
                >
                  Mask currency amounts as •••••• across all screens
                </Text>
              </View>
            </View>
            <Switch
              value={Boolean(settings.privateMode)}
              onValueChange={(val) => {
                void updateSettings({ privateMode: val });
              }}
              trackColor={{ false: '#CBD5E1', true: '#0F3375' }}
            />
          </View>

          {/* Notifications Toggle */}
          <View
            style={[
              styles.switchRow,
              { borderTopColor: theme.divider },
            ]}
          >
            <View style={styles.inlineIconLabel}>
              <Bell size={18} color="#EA580C" />
              <View>
                <Text
                  style={[styles.settingLabel, { color: theme.textPrimary }]}
                >
                  Android Local Notifications
                </Text>
                <Text
                  style={[styles.settingHint, { color: theme.textSecondary }]}
                >
                  Trigger reminders according to Nepal Time (NPT)
                </Text>
              </View>
            </View>
            <Switch
              value={settings.notificationsEnabled}
              onValueChange={(val) => {
                void updateSettings({ notificationsEnabled: val });
              }}
              trackColor={{ false: '#CBD5E1', true: '#EA580C' }}
            />
          </View>

          {/* Alarm Sound & Vibrate Repeat Count (How Many Times) */}
          <View
            style={[
              styles.settingBlock,
              {
                borderTopWidth: 1,
                borderTopColor: theme.divider,
                paddingTop: 14,
                marginTop: 12,
                marginBottom: 0,
              },
            ]}
          >
            <View style={styles.inlineIconLabel}>
              <Volume2 size={15} color="#EA580C" />
              <Text style={[styles.settingLabel, { color: theme.textPrimary, marginBottom: 0 }]}>
                Alarm Sound & Vibrate Repeat (How Many Times)
              </Text>
            </View>
            <Text
              style={[
                styles.settingHint,
                { color: theme.textSecondary, marginBottom: 10 },
              ]}
            >
              Choose how many times the alarm rings & vibrates when a reminder fires
            </Text>

            <View style={styles.SegmentRow}>
              {([1, 2, 3, 5] as const).map((cnt) => {
                const active = (settings.alarmRepeatCount || 1) === cnt;
                return (
                  <TouchableOpacity
                    key={cnt}
                    onPress={() => updateSettings({ alarmRepeatCount: cnt })}
                    style={[
                      styles.segmentBtn,
                      {
                        backgroundColor: active ? '#EA580C' : theme.inputBg,
                        borderColor: active ? '#EA580C' : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentBtnText,
                        { color: active ? '#FFFFFF' : theme.textPrimary },
                      ]}
                    >
                      {cnt}x
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              onPress={() => {
                const now = getNowInNPT();
                const repeatCount = settings.alarmRepeatCount || 1;
                void triggerImmediateReminderAlert(
                  {
                    id: 'test_alert',
                    title: `Test Alarm (${repeatCount}x)`,
                    description: 'Testing Android alarm sound & vibration',
                    dateISO: now.isoDate,
                    timeString: now.time24,
                    priority: 'High',
                    alertMode: 'both',
                  },
                  repeatCount
                );
              }}
              style={[
                styles.testAlertBtn,
                {
                  backgroundColor: isDark
                    ? 'rgba(234, 88, 12, 0.16)'
                    : '#FFF7ED',
                  borderColor: isDark ? 'rgba(234, 88, 12, 0.4)' : '#FED7AA',
                },
              ]}
            >
              <Volume2 size={15} color="#EA580C" />
              <Text style={styles.testAlertBtnText}>
                Test Alarm & Vibrate ({settings.alarmRepeatCount || 1}x)
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 4. Data Export (CSV) & SQLite Backup / Restore */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.cardTitleRow}>
            <ShieldCheck size={18} color="#2563EB" />
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              SQLite Database, CSV Export & Backup
            </Text>
          </View>

          <Text style={[styles.dbStatsText, { color: theme.textSecondary }]}>
            Stored locally in SQLite: {txnCount} transactions •{' '}
            {goalCount} goals • {itemCount} items •{' '}
            {activityCount} habits • {reminderCount} reminders
          </Text>

          <View
            style={[
              styles.backupStatusPill,
              {
                backgroundColor: lastBackupMeta.isStale
                  ? isDark
                    ? 'rgba(245, 158, 11, 0.14)'
                    : '#FFFBEB'
                  : isDark
                    ? 'rgba(16, 185, 129, 0.14)'
                    : '#ECFDF5',
                borderColor: lastBackupMeta.isStale
                  ? isDark
                    ? 'rgba(245, 158, 11, 0.35)'
                    : '#FDE68A'
                  : isDark
                    ? 'rgba(16, 185, 129, 0.35)'
                    : '#A7F3D0',
              },
            ]}
          >
            <Text
              style={[
                styles.backupStatusText,
                {
                  color: lastBackupMeta.isStale
                    ? isDark
                      ? '#FBBF24'
                      : '#B45309'
                    : isDark
                      ? '#34D399'
                      : '#047857',
                },
              ]}
            >
              {lastBackupMeta.label}
            </Text>
          </View>

          <TouchableOpacity
            onPress={handleExportCSV}
            style={[
              styles.dataActionBtn,
              {
                backgroundColor: isDark
                  ? 'rgba(22, 163, 74, 0.16)'
                  : '#E8F5E9',
                borderColor: isDark ? 'rgba(22, 163, 74, 0.4)' : '#BBF7D0',
              },
            ]}
          >
            <FileSpreadsheet
              size={18}
              color={isDark ? '#4ADE80' : '#16A34A'}
            />
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.dataActionTitle,
                  { color: isDark ? '#86EFAC' : '#14532D' },
                ]}
              >
                Export All Records to CSV
              </Text>
              <Text
                style={[
                  styles.dataActionSub,
                  { color: isDark ? '#A7F3D0' : '#166534' },
                ]}
              >
                Includes both Bikram Sambat (BS) and Gregorian (AD) dates
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleBackupJSON}
            style={[
              styles.dataActionBtn,
              {
                backgroundColor: isDark
                  ? 'rgba(37, 99, 235, 0.16)'
                  : '#E8F1FC',
                borderColor: isDark ? 'rgba(37, 99, 235, 0.4)' : '#BFDBFE',
              },
            ]}
          >
            <Download size={18} color={isDark ? '#60A5FA' : '#2563EB'} />
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.dataActionTitle,
                  { color: isDark ? '#93C5FD' : '#1E3A8A' },
                ]}
              >
                Create Full Database Backup (JSON)
              </Text>
              <Text
                style={[
                  styles.dataActionSub,
                  { color: isDark ? '#BFDBFE' : '#1D4ED8' },
                ]}
              >
                Save or share your complete offline VAULT snapshot
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleRestoreJSON}
            style={[
              styles.dataActionBtn,
              {
                backgroundColor: isDark
                  ? 'rgba(234, 88, 12, 0.16)'
                  : '#FFF0E6',
                borderColor: isDark ? 'rgba(234, 88, 12, 0.4)' : '#FED7AA',
              },
            ]}
          >
            <Upload size={18} color={isDark ? '#FB923C' : '#EA580C'} />
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.dataActionTitle,
                  { color: isDark ? '#FDBA74' : '#7C2D12' },
                ]}
              >
                Restore from Backup File
              </Text>
              <Text
                style={[
                  styles.dataActionSub,
                  { color: isDark ? '#FED7AA' : '#9A3412' },
                ]}
              >
                Import a previously exported VAULT JSON backup
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* 5. Security & Home Dock Preferences */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.cardTitleRow}>
            <Lock size={18} color={isDark ? '#60A5FA' : '#1D4ED8'} />
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              Security & Interface
            </Text>
          </View>

          <View style={styles.settingBlock}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
              }}
            >
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text
                  style={[styles.settingLabel, { color: theme.textPrimary }]}
                >
                  4-Digit PIN App Lock
                </Text>
                <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                  Require PIN when opening or resuming VAULT
                </Text>
              </View>
              <Switch
                value={Boolean(settings.appLockEnabled)}
                onValueChange={(val) => {
                  if (val && !/^\d{4}$/.test(pinInput)) {
                    Alert.alert(
                      'Set a 4-Digit PIN First',
                      'Enter a 4-digit PIN below and tap Save PIN before enabling App Lock.'
                    );
                    return;
                  }
                  updateSettings({
                    appLockEnabled: val,
                    appLockPin: pinInput,
                  });
                }}
              />
            </View>

            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                value={pinInput}
                onChangeText={(txt) =>
                  setPinInput(txt.replace(/[^0-9]/g, '').slice(0, 4))
                }
                placeholder="4-digit PIN (e.g. 1234)"
                placeholderTextColor={theme.textMuted}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
                style={{
                  flex: 1,
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 14,
                  fontWeight: '700',
                  backgroundColor: theme.inputBg,
                  borderColor: theme.border,
                  color: theme.textPrimary,
                }}
              />
              <TouchableOpacity
                onPress={async () => {
                  if (!/^\d{4}$/.test(pinInput)) {
                    Alert.alert('Invalid PIN', 'PIN must be exactly 4 digits.');
                    return;
                  }
                  await updateSettings({
                    appLockPin: pinInput,
                    appLockEnabled: true,
                  });
                  setPinSaved(true);
                  setTimeout(() => setPinSaved(false), 2000);
                }}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: 12,
                  backgroundColor: activeControlFill,
                }}
              >
                <Text
                  style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}
                >
                  {pinSaved ? 'Saved' : 'Save PIN'}
                </Text>
              </TouchableOpacity>
            </View>
            <Text
              style={{
                fontSize: 11,
                color: theme.textMuted,
                marginTop: 7,
                lineHeight: 15,
              }}
            >
              100% offline PIN cannot be recovered by email — remember your PIN
              and keep a JSON backup.
            </Text>
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: theme.divider,
            }}
          >
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={[styles.settingLabel, { color: theme.textPrimary }]}>
                Show Home Quick Dock Labels
              </Text>
              <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                Display short labels under the 5 Home action icons
              </Text>
            </View>
            <Switch
              value={settings.showQuickDockLabels !== false}
              onValueChange={(val) => {
                void updateSettings({ showQuickDockLabels: val });
              }}
            />
          </View>
        </View>

        {/* 6. Danger Zone: Reset All Sections & Start Fresh */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: isDark ? '#261214' : '#FEF2F2',
              borderColor: isDark ? '#7F1D1D' : '#FECACA',
            },
          ]}
        >
          <View style={styles.cardTitleRow}>
            <RotateCcw size={18} color="#DC2626" />
            <Text style={[styles.cardTitle, { color: '#DC2626' }]}>
              Fresh Start & Reset All Sections
            </Text>
          </View>

          <Text
            style={[
              styles.dbStatsText,
              { color: isDark ? '#FCA5A5' : '#991B1B', marginBottom: 14 },
            ]}
          >
            Clear all dummy or old items, transactions, habits, and tasks across
            all sections to begin completely fresh with your own details.
          </Text>

          <TouchableOpacity
            onPress={handleResetAllData}
            style={[
              styles.dataActionBtn,
              { backgroundColor: '#DC2626', borderColor: '#B91C1C' },
            ]}
          >
            <Trash2 size={18} color="#FFFFFF" />
            <View style={{ flex: 1 }}>
              <Text style={[styles.dataActionTitle, { color: '#FFFFFF' }]}>
                Reset All Sections & Start Fresh
              </Text>
              <Text style={[styles.dataActionSub, { color: '#FEE2E2' }]}>
                Wipes all sections; resets Personal & Family wallets to fresh start
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* 7. About VAULT & Offline Privacy Trust Badge */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.cardTitleRow}>
            <Info size={18} color={isDark ? '#38BDF8' : '#0F172A'} />
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              About VAULT
            </Text>
          </View>
          <Text
            style={{
              fontSize: 13,
              fontWeight: '700',
              color: theme.textPrimary,
              marginBottom: 4,
            }}
          >
            VAULT v1.0.0
          </Text>
          <Text
            style={{
              fontSize: 12,
              lineHeight: 18,
              color: theme.textMuted,
              marginBottom: 10,
            }}
          >
            100% offline-first personal finance, items, habits, and smart
            reminders vault. Zero cloud accounts, zero ads — your records stay
            exclusively on your device.
          </Text>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 10,
              paddingVertical: 7,
              borderRadius: 10,
              backgroundColor: isDark
                ? 'rgba(52, 211, 153, 0.14)'
                : '#ECFDF5',
            }}
          >
            <ShieldCheck size={14} color={isDark ? '#34D399' : '#059669'} />
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '800',
                color: isDark ? '#34D399' : '#065F46',
              }}
            >
              Private Offline Storage Active
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    maxWidth: LAYOUT.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 26,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenTitle: {
    fontSize: 20,
    fontWeight: '900',
  },
  screenSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  card: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    marginBottom: 16,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 46,
    fontSize: 14,
    marginBottom: 12,
  },
  profileError: {
    color: '#DC2626',
    fontSize: 11,
    fontWeight: '700',
    marginTop: -6,
    marginBottom: 10,
  },
  saveProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    marginTop: 4,
  },
  saveProfileBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  settingBlock: {
    marginBottom: 14,
  },
  inlineIconLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  settingLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
  },
  settingHint: {
    fontSize: 11,
  },
  SegmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  segmentBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    marginTop: 8,
    borderTopWidth: 1,
  },
  dbStatsText: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  backupStatusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 12,
  },
  backupStatusText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  dataActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
  },
  dataActionTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  dataActionSub: {
    fontSize: 11,
    marginTop: 2,
  },
  testAlertBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  testAlertBtnText: {
    color: '#EA580C',
    fontSize: 12.5,
    fontWeight: '800',
  },
});
