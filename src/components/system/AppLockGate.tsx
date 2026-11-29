import { useEffect, useRef, useState } from 'react';
import {
  AppState,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Delete, Lock } from 'lucide-react-native';
import { getThemeColors } from '../../theme/colors';
import { triggerLightHaptic } from '../../utils/haptics';

interface AppLockGateProps {
  enabled: boolean;
  pin: string;
  isDark: boolean;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
const BACKGROUND_GRACE_MS = 15_000;

/**
 * 100% offline 4-digit PIN lock overlay.
 * Locks on cold start and when returning after >= 15s in background (so
 * transient system pickers like Camera, Gallery, or Voice never false-lock).
 */
export function AppLockGate({ enabled, pin, isDark }: AppLockGateProps) {
  const isConfigured = enabled && /^\d{4}$/.test(pin);
  const [locked, setLocked] = useState(isConfigured);
  const [entered, setEntered] = useState('');
  const [errorText, setErrorText] = useState('');
  const backgroundedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isConfigured) {
      setLocked(false);
      setEntered('');
      setErrorText('');
    }
  }, [isConfigured]);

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
  const bg = isDark ? '#0B0F19' : '#F8FAFC';
  const accent = isDark ? '#38BDF8' : '#0F172A';

  const handleKeyPress = (k: string) => {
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
      if (next === pin) {
        setLocked(false);
        setEntered('');
      } else {
        setErrorText('Incorrect PIN. Try again.');
        setTimeout(() => setEntered(''), 220);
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
              { backgroundColor: isDark ? '#151F32' : '#0F172A' },
            ]}
          >
            <Lock size={26} color="#38BDF8" />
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
                        ? '#EF4444'
                        : filled
                          ? accent
                          : theme.border,
                    },
                  ]}
                />
              );
            })}
          </View>

          <Text style={styles.errorText}>{errorText || ' '}</Text>
        </View>

        <View style={styles.keypad}>
          {KEYS.map((k, idx) => {
            if (!k) {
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
  title: { fontSize: 22, fontWeight: '900', letterSpacing: -0.3 },
  subtitle: { fontSize: 13, fontWeight: '600', marginTop: 4 },
  pinDotsRow: { flexDirection: 'row', gap: 16, marginTop: 24 },
  pinDot: { width: 15, height: 15, borderRadius: 8, borderWidth: 2 },
  errorText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#F87171',
    marginTop: 12,
  },
  keypad: {
    width: 276,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
    marginBottom: 12,
  },
  keyBtn: {
    width: 78,
    height: 64,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyEmpty: { width: 78, height: 64 },
  keyText: {
    fontSize: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
