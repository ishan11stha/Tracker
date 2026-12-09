import { useEffect, useRef, useState } from 'react';
import {
  AppState,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Delete, Fingerprint, Lock } from 'lucide-react-native';
import { getThemeColors } from '../../theme/colors';
import { triggerLightHaptic } from '../../utils/haptics';
import { verifyPin } from '../../utils/appLock';
import {
  isBiometricAvailable,
  promptBiometricUnlock,
} from '../../utils/biometricAuth';

interface AppLockGateProps {
  enabled: boolean;
  biometricEnabled?: boolean;
  pinHash: string;
  pinSalt: string;
  failedAttempts: number;
  lockedUntil: string;
  isDark: boolean;
  onUnlock: () => void;
  onFailure: (attempts: number, lockedUntil: string) => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
const BACKGROUND_GRACE_MS = 15_000;
const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCKOUT_MS = 30_000;

/**
 * 100% offline 4-digit PIN lock overlay.
 * Locks on cold start and when returning after >= 15s in background (so
 * transient system pickers like Camera, Gallery, or Voice never false-lock).
 * Failed attempts and lockout timestamps persist in SQLite, so force-stopping
 * the app cannot reset the attempt counter.
 */
export function AppLockGate({
  enabled,
  biometricEnabled = false,
  pinHash,
  pinSalt,
  failedAttempts: persistedAttempts,
  lockedUntil,
  isDark,
  onUnlock,
  onFailure,
}: AppLockGateProps) {
  const isConfigured = Boolean(enabled && pinHash && pinSalt);
  const initialLockoutMs = Math.max(
    0,
    Date.parse(lockedUntil || '') - Date.now() || 0
  );
  const [locked, setLocked] = useState(isConfigured);
  const [entered, setEntered] = useState('');
  const [errorText, setErrorText] = useState(initialLockoutMs > 0
    ? `Too many incorrect attempts. Wait ${Math.ceil(initialLockoutMs / 1000)} seconds and try again.`
    : '');
  const [failedAttempts, setFailedAttempts] = useState(persistedAttempts || 0);
  const [lockedOut, setLockedOut] = useState(initialLockoutMs > 0);
  const [remainingSeconds, setRemainingSeconds] = useState(
    Math.ceil(initialLockoutMs / 1000)
  );
  const [verifying, setVerifying] = useState(false);
  const [canUseBiometric, setCanUseBiometric] = useState(false);
  const [lockoutUntilMs, setLockoutUntilMs] = useState(
    initialLockoutMs > 0 ? Date.now() + initialLockoutMs : 0
  );
  const backgroundedAtRef = useRef<number | null>(null);
  const biometricPromptedRef = useRef(false);

  useEffect(() => {
    if (!biometricEnabled) {
      setCanUseBiometric(false);
      return;
    }
    let mounted = true;
    void isBiometricAvailable().then((avail) => {
      if (mounted) setCanUseBiometric(avail);
    });
    return () => {
      mounted = false;
    };
  }, [biometricEnabled]);

  const handleBiometricUnlock = async () => {
    if (!canUseBiometric || lockedOut || verifying) return;
    triggerLightHaptic();
    const ok = await promptBiometricUnlock('Unlock VAULT');
    if (ok) {
      setLocked(false);
      setEntered('');
      setFailedAttempts(0);
      setErrorText('');
      onUnlock();
    }
  };

  useEffect(() => {
    if (locked && canUseBiometric && biometricEnabled && !lockedOut && !biometricPromptedRef.current) {
      biometricPromptedRef.current = true;
      void handleBiometricUnlock();
    }
    if (!locked) {
      biometricPromptedRef.current = false;
    }
  }, [locked, canUseBiometric, biometricEnabled, lockedOut]);

  useEffect(() => {
    if (!isConfigured) {
      setLocked(false);
      setEntered('');
      setErrorText('');
    }
  }, [isConfigured]);

  // Force-stopped apps restart here with the persisted attempt count. If the
  // previous lockout timestamp is gone but five attempts were recorded, start
  // a fresh 30-second lockout instead of allowing another guess.
  useEffect(() => {
    if (!isConfigured || lockedOut || failedAttempts < MAX_PIN_ATTEMPTS) return;
    const until = Date.now() + PIN_LOCKOUT_MS;
    setLockoutUntilMs(until);
    setRemainingSeconds(PIN_LOCKOUT_MS / 1000);
    setLockedOut(true);
    onFailure(0, new Date(until).toISOString());
  }, [failedAttempts, isConfigured, lockedOut, onFailure]);

  useEffect(() => {
    if (!lockedOut) return;
    const tick = () => {
      const remaining = Math.max(0, lockoutUntilMs - Date.now());
      setRemainingSeconds(Math.ceil(remaining / 1000));
      if (remaining <= 0) {
        setLockedOut(false);
        setFailedAttempts(0);
        setLockoutUntilMs(0);
        setErrorText('');
        onFailure(0, '');
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [lockedOut, lockoutUntilMs, onFailure]);

  useEffect(() => {
    if (!isConfigured) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background') {
        backgroundedAtRef.current = Date.now();
      } else if (nextState === 'active' && backgroundedAtRef.current !== null) {
        const elapsed = Date.now() - backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        if (elapsed >= BACKGROUND_GRACE_MS) {
          setLocked(true);
          setEntered('');
          setErrorText('');
        }
      }
    });
    return () => sub.remove();
  }, [isConfigured]);

  if (!isConfigured || !locked) return null;

  const theme = getThemeColors(isDark);
  const bg = isDark ? '#0E0F12' : '#F5F3EE';
  const accent = isDark ? '#5EA8D6' : '#1C5D7A';

  const beginLockout = () => {
    const until = Date.now() + PIN_LOCKOUT_MS;
    setLockoutUntilMs(until);
    setLockedOut(true);
    setEntered('');
    setFailedAttempts(0);
    setRemainingSeconds(PIN_LOCKOUT_MS / 1000);
    setErrorText(
      'Too many incorrect attempts. Wait 30 seconds and try again.'
    );
    onFailure(0, new Date(until).toISOString());
  };

  const handleKeyPress = async (k: string) => {
    if (lockedOut || verifying) return;
    triggerLightHaptic();
    if (k === 'del') {
      setEntered((prev) => prev.slice(0, -1));
      setErrorText('');
      return;
    }
    if (!k || entered.length >= 4) return;
    const next = `${entered}${k}`;
    setEntered(next);
    setErrorText('');

    if (next.length === 4) {
      setVerifying(true);
      let valid = false;
      try {
        valid = await verifyPin(next, pinSalt, pinHash);
      } catch {
        valid = false;
      }
      setVerifying(false);
      if (valid) {
        setLocked(false);
        setEntered('');
        setFailedAttempts(0);
        setErrorText('');
        onFailure(0, '');
        onUnlock();
        return;
      }

      const attempts = failedAttempts + 1;
      setFailedAttempts(attempts);
      setErrorText('Incorrect PIN. Try again.');
      setTimeout(() => setEntered(''), 220);

      if (attempts >= MAX_PIN_ATTEMPTS) {
        beginLockout();
      } else {
        onFailure(attempts, '');
      }
    }
  };

  return (
    <View style={[StyleSheet.absoluteFill, styles.overlay, { backgroundColor: bg }]}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <View
            style={[
              styles.lockCircle,
              {
                backgroundColor: isDark ? '#252A25' : '#1C1E1C',
                borderWidth: isDark ? 1 : 0,
                borderColor: '#2A2E37',
              }
            ]}
          >
            <Lock size={26} color="#A9C0D4" />
          </View>
          <Text style={[styles.title, { color: theme.textPrimary }]}>
            VAULT Locked
          </Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>
            Enter your 4-digit PIN to unlock
          </Text>

          <View style={styles.pinDotsRow}>
            {[0, 1, 2, 3].map((idx) => {
              const filled = idx < entered.length;
              return (
                <View
                  key={idx}
                  style={[
                    styles.pinDot,
                    {
                      backgroundColor: filled ? accent : 'transparent',
                      borderColor: errorText
                        ? isDark
                          ? '#EB6F6A'
                          : '#BD342D'
                        : filled
                          ? accent
                          : theme.border,
                    },
                  ]}
                />
              );
            })}
          </View>

          <Text
            style={[
              styles.errorText,
              { color: isDark ? '#EB6F6A' : '#BD342D' },
            ]}
            accessibilityLiveRegion="polite"
          >
            {lockedOut
              ? `Too many incorrect attempts. Wait ${remainingSeconds}s and try again.`
              : verifying
                ? 'Checking PIN…'
                : errorText || ' '}
          </Text>
        </View>

        <View style={styles.keypad}>
          {KEYS.map((k, idx) => {
            if (!k) {
              if (canUseBiometric && biometricEnabled && !lockedOut) {
                return (
                  <TouchableOpacity
                    key={`bio_${idx}`}
                    activeOpacity={0.72}
                    onPress={() => void handleBiometricUnlock()}
                    style={[
                      styles.keyBtn,
                      {
                        backgroundColor: theme.card,
                        borderColor: accent,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Unlock with fingerprint or face"
                  >
                    <Fingerprint size={24} color={accent} />
                  </TouchableOpacity>
                );
              }
              return <View key={`empty_${idx}`} style={styles.keyEmpty} />;
            }
            return (
              <TouchableOpacity
                key={k}
                activeOpacity={0.72}
                onPress={() => handleKeyPress(k)}
                style={[
                  styles.keyBtn,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
                accessibilityRole="button"
                accessibilityLabel={k === 'del' ? 'Backspace' : `Digit ${k}`}
              >
                {k === 'del' ? (
                  <Delete size={22} color={theme.textPrimary} />
                ) : (
                  <Text style={[styles.keyText, { color: theme.textPrimary }]}>
                    {k}
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { zIndex: 9999, elevation: 9999 },
  safe: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 40,
    paddingHorizontal: 24,
  },
  header: { alignItems: 'center', marginTop: 24 },
  lockCircle: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  subtitle: { fontSize: 13, fontWeight: '600', marginTop: 4 },
  pinDotsRow: { flexDirection: 'row', gap: 16, marginTop: 24 },
  pinDot: { width: 15, height: 15, borderRadius: 8, borderWidth: 2 },
  errorText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#EB6F6A',
    marginTop: 12,
  },
  keypad: {
    width: '100%',
    maxWidth: 276,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
    marginBottom: 12,
  },
  keyBtn: {
    width: '30%',
    maxWidth: 78,
    height: 64,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyEmpty: { width: '30%', maxWidth: 78, height: 64 },
  keyText: {
    fontSize: 24,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
