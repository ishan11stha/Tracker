import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  AppState,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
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
  Fingerprint,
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
  attachItemImagesToBackup,
  exportVaultBackupJSON,
  exportVaultDataToCSV,
  parseAndValidateBackupJSON,
  writePreRestoreSnapshot,
} from '../utils/exportBackup';
import {
  getExactAlarmPermissionStatus,
  getNotificationPermissionGranted,
  openBatteryOptimizationSettings,
  openExactAlarmSettings,
  requestExactAlarmPermission,
  requestNotificationPermissions,
  triggerImmediateReminderAlert,
} from '../utils/notifications';
import {
  cycleAlertVoice,
  getActiveAlertVoiceLabel,
  previewAlertSpeech,
} from '../utils/alertSpeech';
import { createPinSalt, hashPin } from '../utils/appLock';
import {
  isBiometricAvailable,
  promptBiometricUnlock,
} from '../utils/biometricAuth';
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
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  const [nameInput, setNameInput] = useState(settings.userName);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinSaved, setPinSaved] = useState(false);
  const [pinSaving, setPinSaving] = useState(false);
  const [notifGranted, setNotifGranted] = useState<boolean | null>(null);
  const [exactStatus, setExactStatus] = useState<
    'granted' | 'denied' | 'unavailable'
  >('unavailable');
  const [activeVoiceLabel, setActiveVoiceLabel] = useState('Loading voice…');
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    void isBiometricAvailable().then((ok) => {
      if (active) setBiometricAvailable(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!settings.speakAlerts) return;
    let active = true;
    void getActiveAlertVoiceLabel().then((label) => {
      if (active) setActiveVoiceLabel(label);
    });
    return () => {
      active = false;
    };
  }, [settings.speakAlerts]);

  const refreshPermissions = useCallback(async () => {
    const [granted, exact] = await Promise.all([
      getNotificationPermissionGranted(),
      getExactAlarmPermissionStatus(),
    ]);
    setNotifGranted(granted);
    setExactStatus(exact);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshPermissions();
    }, [refreshPermissions])
  );

  // Returning from Android system settings does not re-focus the screen, so
  // refresh the two permission badges when the app becomes active again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refreshPermissions();
    });
    return () => sub.remove();
  }, [refreshPermissions]);

  useEffect(() => {
    setNameInput(settings.userName);
  }, [settings.userName]);

  const activeControlFill = isDark ? '#24536E' : '#24536E';
  const switchTrack = (onColor: string) => ({
    false: isDark ? '#3A3F39' : '#D7D8D0',
    true: onColor,
  });
  const switchThumb = (isOn: boolean) =>
    isDark && isOn ? '#101211' : '#FFFFFF';

  const hasSavedPin = Boolean(settings.appLockPinHash && settings.appLockPinSalt);

  const handleRemovePin = () => {
    Alert.alert(
      'Remove 4-Digit PIN',
      'This will disable App Lock and remove your saved PIN from this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove PIN',
          style: 'destructive',
          onPress: () => {
            setPinInput('');
            setPinConfirm('');
            void updateSettings({
              appLockEnabled: false,
              appLockPin: '',
              appLockPinHash: '',
              appLockPinSalt: '',
              appLockFailedAttempts: 0,
              appLockLockedUntil: '',
            });
          },
        },
      ]
    );
  };

  const saveAppLockPin = async (enableLock = true): Promise<boolean> => {
    if (!/^\d{4}$/.test(pinInput)) {
      Alert.alert('Invalid PIN', 'PIN must be exactly 4 digits.');
      return false;
    }
    if (pinInput !== pinConfirm) {
      Alert.alert(
        'PINs Do Not Match',
        'Re-enter the same 4-digit PIN in both fields before saving.'
      );
      return false;
    }
    setPinSaving(true);
    try {
      const salt = createPinSalt();
      const hash = await hashPin(pinInput, salt);
      const saved = await updateSettings({
        appLockPin: '',
        appLockPinHash: hash,
        appLockPinSalt: salt,
        appLockFailedAttempts: 0,
        appLockLockedUntil: '',
        appLockEnabled: enableLock,
      });
      if (!saved) return false;
      setPinInput('');
      setPinConfirm('');
      setPinSaved(true);
      setTimeout(() => setPinSaved(false), 2000);
      return true;
    } catch {
      Alert.alert(
        'Could Not Secure PIN',
        'VAULT could not hash the PIN on this device. The lock was not changed.'
      );
      return false;
    } finally {
      setPinSaving(false);
    }
  };

  const handleNotificationsToggle = async (enabled: boolean) => {
    if (!enabled) {
      await updateSettings({ notificationsEnabled: false });
      return;
    }

    const granted = await requestNotificationPermissions(
      settings.alarmRepeatCount || 1
    );
    setNotifGranted(granted);
    if (!granted) {
      Alert.alert(
        'Notifications are blocked',
        'Android is blocking VAULT alerts, so reminders will not ring. Allow notifications and “Alarms & reminders” in system settings, then try again.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open settings', onPress: () => void Linking.openSettings() },
        ]
      );
      return;
    }

    const saved = await updateSettings({ notificationsEnabled: true });
    if (!saved) return;
    const exact = await getExactAlarmPermissionStatus();
    setExactStatus(exact);
    if (exact === 'denied') {
      Alert.alert(
        'Allow exact alarms for on-time reminders',
        'Android 14+ blocks exact alarms until you allow “Alarms & reminders”. Without it, reminders can arrive late.',
        [
          { text: 'Later', style: 'cancel' },
          {
            text: 'Allow',
            onPress: () => {
              void requestExactAlarmPermission().then(() =>
                refreshPermissions()
              );
            },
          },
        ]
      );
    }
  };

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
      const withImages = await attachItemImagesToBackup(
        getFullBackupPayload()
      );
      const uri = await exportVaultBackupJSON(withImages.payload);
      await updateSettings({ lastBackupAt: new Date().toISOString() });
      const { included, skipped } = withImages.stats;
      const photoNote =
        included > 0 || skipped > 0
          ? '\n\nPhotos included: ' +
            included +
            (skipped > 0
              ? ' · skipped (too large or unreadable): ' + skipped
              : '')
          : '';
      Alert.alert(
        'Backup Created',
        'Full JSON backup saved:\n' + uri + photoNote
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
      return { label: 'No backup or export yet', isStale: true };
    }
    const ts = Date.parse(settings.lastBackupAt);
    if (Number.isNaN(ts)) {
      return { label: 'No backup or export yet', isStale: true };
    }
    const diffDays = Math.max(0, Math.floor((Date.now() - ts) / 86_400_000));
    if (diffDays === 0) return { label: 'Last backup/export: Today', isStale: false };
    if (diffDays === 1)
      return { label: 'Last backup/export: Yesterday', isStale: false };
    return {
      label: `Last backup/export: ${diffDays} days ago`,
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
      if (
        typeof pickedFile.size === 'number' &&
        pickedFile.size > 25 * 1024 * 1024
      ) {
        throw new Error('Backup files larger than 25 MB are not supported.');
      }
      const content = await pickedFile.text();
      if (content.length > 25 * 1024 * 1024) {
        throw new Error('Backup files larger than 25 MB are not supported.');
      }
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
                // Snapshot the current data first so an accidental restore can
                // still be recovered by sharing the safety copy.
                let safetyUri = '';
                try {
                  safetyUri = await writePreRestoreSnapshot(
                    getFullBackupPayload()
                  );
                } catch {
                  safetyUri = '';
                }

                await restoreFromBackup(validatedPayload);
                setNameInput(validatedPayload.settings.userName);
                Alert.alert(
                  'Restore Complete',
                  safetyUri
                    ? 'All records restored. A safety copy of your previous data was saved before restoring.'
                    : 'All records restored to SQLite.',
                  safetyUri
                    ? [
                        { text: 'Done', style: 'cancel' },
                        {
                          text: 'Save Safety Copy',
                          onPress: () => {
                            void Sharing.shareAsync(safetyUri, {
                              mimeType: 'application/json',
                              dialogTitle: 'Save pre-restore VAULT snapshot',
                            }).catch(() => {});
                          },
                        },
                      ]
                    : undefined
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
        { backgroundColor: isDark ? '#101211' : '#F3F1EA' },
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
            <ArrowLeft size={20} color={isDark ? '#63C29B' : '#165E47'} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>
              Settings & Data Control
            </Text>
            <Text
              style={[
                styles.screenSubtitle,
                { color: isDark ? '#63C29B' : '#165E47' },
              ]}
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
                borderColor: profileError ? '#A9322C' : theme.border,
              },
            ]}
          />
          {profileError ? (
            <Text style={[styles.profileError, { color: theme.expense }]}>
            {profileError}
          </Text>
          ) : null}

          <TouchableOpacity
            onPress={handleSaveProfile}
            accessibilityRole="button"
            accessibilityLabel="Save profile"
            style={[
              styles.saveProfileBtn,
              {
                backgroundColor: profileSaved ? '#165E47' : activeControlFill,
              },
            ]}
          >
            <Check size={16} color="#FFFFFF" />
            <Text style={styles.saveProfileBtnText}>
              {profileSaved ? 'Profile Saved!' : 'Save Profile'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* 2. Region, Calendar & Time Preferences */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.cardTitleRow}>
            <Calendar size={18} color={isDark ? '#74B0D1' : '#24536E'} />
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              Region, Calendar & Time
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

          {/* Primary Calendar Display: AD / BS */}
          <View style={styles.settingBlock}>
            <Text style={[styles.settingLabel, { color: theme.textPrimary }]}>
              Calendar System
            </Text>
            <View style={styles.SegmentRow}>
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
                  Bikram Sambat (BS)
                </Text>
              </TouchableOpacity>
            </View>
            <Text
              style={{
                fontSize: 11,
                lineHeight: 15,
                color: theme.textMuted,
                marginTop: 7,
              }}
            >
              {settings.preferredCalendar === 'BS'
                ? 'Active timezone: Nepal Standard Time (UTC+05:45).'
                : 'Active timezone: Device local time.'}
            </Text>
          </View>

          {/* Date Format Language: English / Nepali */}
          <View style={styles.settingBlock}>
            <View style={styles.inlineIconLabel}>
              <Globe size={15} color={theme.textSecondary} />
              <Text style={[styles.settingLabel, { color: theme.textPrimary }]}>
                Date Format Language
              </Text>
            </View>
            <View style={styles.SegmentRow}>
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
            </View>
            <Text
              style={{
                fontSize: 11,
                lineHeight: 15,
                color: theme.textMuted,
                marginTop: 7,
              }}
            >
              Sets script for calendar and date labels. App menus stay in English.
            </Text>
          </View>

          {/* Clock Format: 12-hour / 24-hour */}
          <View style={styles.settingBlock}>
            <View style={styles.inlineIconLabel}>
              <Clock size={15} color={theme.textSecondary} />
              <Text style={[styles.settingLabel, { color: theme.textPrimary }]}>
                Clock Format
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
                  12-Hour (AM/PM)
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
                  24-Hour (00:00)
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
            <Wallet size={18} color={isDark ? '#63C29B' : '#165E47'} />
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
                <Moon size={18} color="#E0A967" />
              ) : (
                <Sun size={18} color="#80603A" />
              )}
              <View style={{ flex: 1 }}>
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
              trackColor={switchTrack(isDark ? '#63C29B' : '#165E47')}
              thumbColor={switchThumb(isDark)}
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
              <EyeOff size={18} color={isDark ? '#74B0D1' : '#24536E'} />
              <View style={{ flex: 1 }}>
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
              trackColor={switchTrack(
                isDark ? '#74B0D1' : '#24536E'
              )}
              thumbColor={switchThumb(Boolean(settings.privateMode))}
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
              <Bell size={18} color={isDark ? '#E48978' : '#9E4234'} />
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.settingLabel, { color: theme.textPrimary }]}
                >
                  Android Local Notifications
                </Text>
                <Text
                  style={[styles.settingHint, { color: theme.textSecondary }]}
                >
                  Trigger reminders according to{' '}
                  {settings.preferredCalendar === 'BS'
                    ? 'Nepal Time (NPT)'
                    : 'your local device time'}
                  . Android 14+: allow “Alarms & reminders” for on-time alerts.
                </Text>
              </View>
            </View>
            <Switch
              value={settings.notificationsEnabled}
              onValueChange={(val) => {
                void handleNotificationsToggle(val);
              }}
              trackColor={switchTrack(
                isDark ? '#E48978' : '#9E4234'
              )}
              thumbColor={switchThumb(settings.notificationsEnabled)}
            />
          </View>

          {settings.notificationsEnabled ? (
            <View
              style={{
                paddingLeft: 30,
                paddingRight: 4,
                paddingBottom: 8,
                gap: 6,
              }}
            >
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: '600',
                  color:
                    notifGranted === false || exactStatus === 'denied'
                      ? isDark
                        ? '#E48978'
                        : '#8A4B2A'
                      : theme.textMuted,
                }}
              >
                {notifGranted === false
                  ? 'Notification permission is blocked in Android settings.'
                  : exactStatus === 'denied'
                    ? 'Exact alarms are off. Reminders may arrive a few minutes late.'
                    : exactStatus === 'granted'
                      ? 'Notifications and exact alarms are allowed.'
                      : 'Notification permission is allowed.'}
              </Text>
              {notifGranted === false ? (
                <TouchableOpacity
                  onPress={() => void Linking.openSettings()}
                  style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: activeControlFill,
                      textDecorationLine: 'underline',
                    }}
                  >
                    Open Android notification settings
                  </Text>
                </TouchableOpacity>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
                {exactStatus === 'denied' ? (
                  <TouchableOpacity
                    onPress={() => {
                      void openExactAlarmSettings().then(() =>
                        refreshPermissions()
                      );
                    }}
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 7,
                      borderRadius: 10,
                      backgroundColor: activeControlFill,
                    }}
                  >
                    <Text
                      style={{
                        color: '#FFFFFF',
                        fontSize: 11.5,
                        fontWeight: '700',
                      }}
                    >
                      Allow Alarms &amp; Reminders
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={() => {
                      void openExactAlarmSettings().then(() =>
                        refreshPermissions()
                      );
                    }}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 10,
                      backgroundColor: theme.inputBg,
                      borderWidth: 1,
                      borderColor: theme.border,
                    }}
                  >
                    <Text
                      style={{
                        color: theme.textSecondary,
                        fontSize: 11.5,
                        fontWeight: '700',
                      }}
                    >
                      Alarms &amp; Reminders Settings
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  onPress={() => {
                    void openBatteryOptimizationSettings();
                  }}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 10,
                    backgroundColor: theme.inputBg,
                    borderWidth: 1,
                    borderColor: theme.border,
                  }}
                >
                  <Text
                    style={{
                      color: theme.textSecondary,
                      fontSize: 11.5,
                      fontWeight: '700',
                    }}
                  >
                    Unrestricted Battery Settings
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {/* Speak Alerts Aloud */}
          <View
            style={[styles.switchRow, { borderTopColor: theme.divider }]}
          >
            <View style={styles.inlineIconLabel}>
              <Volume2 size={18} color={isDark ? '#E0A967' : '#854F1A'} />
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.settingLabel, { color: theme.textPrimary }]}
                >
                  Read Alerts Aloud (Voice)
                </Text>
                <Text
                  style={[styles.settingHint, { color: theme.textSecondary }]}
                >
                  Automatically reads reminders aloud when they fire — even when your phone is locked or VAULT is closed.
                </Text>
              </View>
            </View>
            <Switch
              value={Boolean(settings.speakAlerts)}
              onValueChange={(val) => {
                void updateSettings({ speakAlerts: val });
              }}
              trackColor={switchTrack(
                isDark ? '#E0A967' : '#854F1A'
              )}
              thumbColor={switchThumb(Boolean(settings.speakAlerts))}
            />
          </View>
          {settings.speakAlerts ? (
            <View
              style={{
                marginBottom: 8,
                paddingLeft: 30,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <Text style={[styles.settingHint, { color: theme.textMuted }]}>
                {activeVoiceLabel}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TouchableOpacity
                  onPress={() => {
                    void cycleAlertVoice(
                      'VAULT reminder. It is time for your scheduled task.'
                    ).then(({ label, voiceId }) => {
                      setActiveVoiceLabel(label);
                      if (voiceId) {
                        void updateSettings({ alertVoiceId: voiceId });
                      }
                    });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Switch alert voice"
                  style={{
                    paddingVertical: 8,
                    paddingHorizontal: 10,
                    minHeight: 36,
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: theme.textSecondary,
                    }}
                  >
                    Switch
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() =>
                    void previewAlertSpeech(
                      'VAULT reminder. It is time for your scheduled task.'
                    )
                  }
                  accessibilityRole="button"
                  accessibilityLabel="Preview alert voice"
                  style={{
                    paddingVertical: 8,
                    paddingHorizontal: 10,
                    minHeight: 36,
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: isDark ? '#E0A967' : '#854F1A',
                    }}
                  >
                    Preview
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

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
              <Volume2 size={15} color={isDark ? '#E48978' : '#9E4234'} />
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
                    accessibilityRole="button"
                    accessibilityLabel={`${cnt} ${cnt === 1 ? 'time' : 'times'}`}
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.segmentBtn,
                      {
                        backgroundColor: active
                          ? isDark
                            ? '#E48978'
                            : '#9E4234'
                          : theme.inputBg,
                        borderColor: active
                          ? isDark
                            ? '#E48978'
                            : '#9E4234'
                          : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentBtnText,
                        {
                          color: active
                            ? isDark
                              ? '#1C1E1C'
                              : '#FFFFFF'
                            : theme.textPrimary,
                        },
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
                  repeatCount,
                  settings.alertVoice
                );
              }}
              style={[
                styles.testAlertBtn,
                {
                  backgroundColor: isDark
                    ? 'rgba(232, 200, 178, 0.16)'
                    : '#F2E4D9',
                  borderColor: isDark ? 'rgba(232, 200, 178, 0.4)' : '#E2C8B7',
                },
              ]}
            >
              <Volume2 size={15} color={isDark ? '#E48978' : '#9E4234'} />
              <Text
                style={[
                  styles.testAlertBtnText,
                  { color: isDark ? '#E48978' : '#9E4234' },
                ]}
              >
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
            <ShieldCheck size={18} color={isDark ? '#74B0D1' : '#24536E'} />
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
                    : '#F4F0E6'
                  : isDark
                    ? 'rgba(201, 227, 210, 0.14)'
                    : '#EDF2EE',
                borderColor: lastBackupMeta.isStale
                  ? isDark
                    ? 'rgba(245, 158, 11, 0.35)'
                    : '#E6D6B0'
                  : isDark
                    ? 'rgba(201, 227, 210, 0.35)'
                    : '#CFE0D5',
              },
            ]}
          >
            <Text
              style={[
                styles.backupStatusText,
                {
                  color: lastBackupMeta.isStale
                    ? isDark
                      ? '#C4A46E'
                      : '#7A5C38'
                    : isDark
                      ? '#63C29B'
                      : '#3F664F',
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
                  : '#EDF1EC',
                borderColor: isDark ? 'rgba(22, 163, 74, 0.4)' : '#CFE0D5',
              },
            ]}
          >
            <FileSpreadsheet
              size={18}
              color={isDark ? '#A3C9B1' : '#165E47'}
            />
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.dataActionTitle,
                  { color: isDark ? '#CFE0D5' : '#2F4A3B' },
                ]}
              >
                Export All Records to CSV
              </Text>
              <Text
                style={[
                  styles.dataActionSub,
                  { color: isDark ? '#CFE0D5' : '#2F4A3B' },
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
                  ? 'rgba(195, 216, 233, 0.16)'
                  : '#ECF0F4',
                borderColor: isDark ? 'rgba(195, 216, 233, 0.4)' : '#D3DEE9',
              },
            ]}
          >
            <Download size={18} color={isDark ? '#74B0D1' : '#24536E'} />
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.dataActionTitle,
                  { color: isDark ? '#C3D2DF' : '#24536E' },
                ]}
              >
                Create Full Database Backup (JSON)
              </Text>
              <Text
                style={[
                  styles.dataActionSub,
                  { color: isDark ? '#D3DEE9' : '#40597A' },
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
                  ? 'rgba(232, 200, 178, 0.16)'
                  : '#F2EAE4',
                borderColor: isDark ? 'rgba(232, 200, 178, 0.4)' : '#E4D2C5',
              },
            ]}
          >
            <Upload size={18} color={isDark ? '#E48978' : '#9E4234'} />
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.dataActionTitle,
                  { color: isDark ? '#E4D2C5' : '#68432F' },
                ]}
              >
                Restore from Backup File
              </Text>
              <Text
                style={[
                  styles.dataActionSub,
                  { color: isDark ? '#E4D2C5' : '#68432F' },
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
          <View
            style={[
              styles.cardTitleRow,
              { justifyContent: 'space-between' },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Lock size={18} color={isDark ? '#74B0D1' : '#24536E'} />
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                Security & Interface
              </Text>
            </View>
            <View
              style={{
                paddingHorizontal: 9,
                paddingVertical: 3,
                borderRadius: 999,
                backgroundColor:
                  settings.appLockEnabled && hasSavedPin
                    ? theme.incomeBg
                    : theme.surfaceContainerHigh,
              }}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color:
                    settings.appLockEnabled && hasSavedPin
                      ? theme.income
                      : theme.textMuted,
                }}
              >
                {settings.appLockEnabled && hasSavedPin
                  ? 'PIN Active'
                  : hasSavedPin
                    ? 'PIN Paused'
                    : 'No PIN'}
              </Text>
            </View>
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
                  Locks on launch & after 15s in background
                </Text>
              </View>
              <Switch
                value={Boolean(settings.appLockEnabled)}
                onValueChange={(val) => {
                  if (!val) {
                    void updateSettings({
                      appLockEnabled: false,
                      appLockFailedAttempts: 0,
                      appLockLockedUntil: '',
                    });
                    return;
                  }
                  if (hasSavedPin) {
                    void updateSettings({ appLockEnabled: true });
                    return;
                  }
                  if (!/^\d{4}$/.test(pinInput)) {
                    Alert.alert(
                      'Set a 4-Digit PIN First',
                      'Enter a new 4-digit PIN below, confirm it, and tap Save PIN.'
                    );
                    return;
                  }
                  void saveAppLockPin(true);
                }}
                trackColor={switchTrack(isDark ? '#63C29B' : '#165E47')}
                thumbColor={switchThumb(Boolean(settings.appLockEnabled))}
              />
            </View>

            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                value={pinInput}
                onChangeText={(txt) =>
                  setPinInput(txt.replace(/[^0-9]/g, '').slice(0, 4))
                }
                placeholder={
                  hasSavedPin
                    ? 'New 4-digit PIN (to change)'
                    : '4-digit PIN (e.g. 1234)'
                }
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
                disabled={pinSaving}
                onPress={() => {
                  void saveAppLockPin(true);
                }}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: 12,
                  backgroundColor: pinSaved ? '#165E47' : activeControlFill,
                }}
              >
                <Text
                  style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' }}
                >
                  {pinSaving ? 'Saving…' : pinSaved ? 'Saved' : 'Save PIN'}
                </Text>
              </TouchableOpacity>
            </View>

            {pinInput.length > 0 && (
              <TextInput
                value={pinConfirm}
                onChangeText={(txt) =>
                  setPinConfirm(txt.replace(/[^0-9]/g, '').slice(0, 4))
                }
                placeholder="Re-enter 4-digit PIN to confirm"
                placeholderTextColor={theme.textMuted}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
                style={{
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  marginTop: 8,
                  fontSize: 14,
                  fontWeight: '700',
                  backgroundColor: theme.inputBg,
                  borderColor: theme.border,
                  color: theme.textPrimary,
                }}
              />
            )}

            {hasSavedPin && biometricAvailable ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: 12,
                  paddingTop: 10,
                  borderTopWidth: 1,
                  borderTopColor: theme.divider,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, marginRight: 10 }}>
                  <Fingerprint size={18} color={isDark ? '#74B0D1' : '#24536E'} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.settingLabel, { color: theme.textPrimary }]}>
                      Fingerprint / Face Unlock
                    </Text>
                    <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                      Unlock VAULT with your device biometrics (PIN stays as fallback)
                    </Text>
                  </View>
                </View>
                <Switch
                  value={Boolean(settings.biometricLockEnabled)}
                  onValueChange={(val) => {
                    if (val) {
                      void promptBiometricUnlock('Enable Biometric Unlock').then((ok) => {
                        if (ok) void updateSettings({ biometricLockEnabled: true });
                      });
                    } else {
                      void updateSettings({ biometricLockEnabled: false });
                    }
                  }}
                  trackColor={switchTrack(isDark ? '#74B0D1' : '#24536E')}
                  thumbColor={switchThumb(Boolean(settings.biometricLockEnabled))}
                />
              </View>
            ) : null}

            {hasSavedPin && (
              <TouchableOpacity
                onPress={handleRemovePin}
                style={{ alignSelf: 'flex-start', marginTop: 8 }}
                hitSlop={6}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '600',
                    color: theme.expense,
                  }}
                >
                  Remove saved PIN
                </Text>
              </TouchableOpacity>
            )}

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
              trackColor={switchTrack(isDark ? '#74B0D1' : '#24536E')}
              thumbColor={switchThumb(settings.showQuickDockLabels !== false)}
            />
          </View>
        </View>

        {/* 5.5. Offline Privacy Promise */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.cardTitleRow}>
            <ShieldCheck size={18} color={isDark ? '#63C29B' : '#165E47'} />
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              VAULT Privacy Promise
            </Text>
          </View>
          <Text
            style={{
              fontSize: 12.5,
              lineHeight: 18,
              color: theme.textSecondary,
              marginBottom: 10,
            }}
          >
            Built to work 100% offline — even in Airplane Mode. Your finances,
            habits, inventory, and reminders never leave your phone.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {[
              'Zero Cloud Servers',
              'No Account Required',
              'No Ads or Trackers',
              'Local SQLite Only',
            ].map((badge) => (
              <View
                key={badge}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: isDark
                    ? 'rgba(76, 195, 138, 0.12)'
                    : 'rgba(27, 107, 74, 0.08)',
                  borderWidth: 1,
                  borderColor: isDark
                    ? 'rgba(76, 195, 138, 0.3)'
                    : 'rgba(27, 107, 74, 0.2)',
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '700',
                    color: isDark ? '#63C29B' : '#165E47',
                  }}
                >
                  ✓ {badge}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* 6. Danger Zone: Reset All Sections & Start Fresh */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: isDark ? '#2A1D1B' : '#F3E9E7',
              borderColor: isDark ? '#5A3A36' : '#E6D2CF',
            },
          ]}
        >
          <View style={styles.cardTitleRow}>
            <RotateCcw size={18} color={isDark ? '#E67A73' : '#A9322C'} />
            <Text
              style={[
                styles.cardTitle,
                { color: isDark ? '#E67A73' : '#A9322C' },
              ]}
            >
              Fresh Start & Reset All Sections
            </Text>
          </View>

          <Text
            style={[
              styles.dbStatsText,
              { color: isDark ? '#D9B3AE' : '#7F3B35', marginBottom: 14 },
            ]}
          >
            Clear all dummy or old items, transactions, habits, and tasks across
            all sections to begin completely fresh with your own details.
          </Text>

          <TouchableOpacity
            onPress={handleResetAllData}
            style={[
              styles.dataActionBtn,
              { backgroundColor: '#A9322C', borderColor: '#7F3B35' },
            ]}
          >
            <Trash2 size={18} color="#FFFFFF" />
            <View style={{ flex: 1 }}>
              <Text style={[styles.dataActionTitle, { color: '#FFFFFF' }]}>
                Reset All Sections & Start Fresh
              </Text>
              <Text style={[styles.dataActionSub, { color: '#F3E9E7' }]}>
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
            <Info size={18} color={isDark ? '#A9C0D4' : '#1C1E1C'} />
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
            VAULT v{appVersion}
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
                ? 'rgba(201, 227, 210, 0.14)'
                : '#EDF2EE',
            }}
          >
            <ShieldCheck size={14} color={isDark ? '#63C29B' : '#165E47'} />
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '600',
                color: isDark ? '#63C29B' : '#35503F',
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
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  screenSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  card: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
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
    color: '#A9322C',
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
    fontWeight: '600',
  },
  settingBlock: {
    marginBottom: 14,
  },
  inlineIconLabel: {
    flex: 1,
    minWidth: 0,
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
    flexWrap: 'wrap',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    paddingHorizontal: 6,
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
    gap: 12,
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
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  backupStatusText: {
    fontSize: 11.5,
    fontWeight: '600',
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
    fontWeight: '600',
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
    color: '#9E4234',
    fontSize: 12.5,
    fontWeight: '600',
  },
});
