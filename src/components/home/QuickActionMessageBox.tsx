import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertCircle,
  ArrowUp,
  CheckCircle2,
  Mic,
  RotateCcw,
  CornerDownLeft,
  Square,
  X,
} from 'lucide-react-native';
import { requireOptionalNativeModule } from 'expo';
import type {
  ExpoSpeechRecognitionErrorEvent,
  ExpoSpeechRecognitionResultEvent,
} from 'expo-speech-recognition';
import { useVaultStore } from '../../store/useVaultStore';
import { getThemeColors } from '../../theme/colors';
import { triggerLightHaptic } from '../../utils/haptics';
import { parseQuickInput } from '../../utils/nlpParser';
import { formatTimeString } from '../../utils/nepaliDate';
import { formatCurrency } from '../../utils/currency';

type SpeechRecognitionNativeModule = {
  addListener?: <T = unknown>(
    eventName: string,
    listener: (event: T) => void
  ) => { remove: () => void };
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  start: (options: {
    lang?: string;
    interimResults?: boolean;
    maxAlternatives?: number;
    continuous?: boolean;
  }) => void;
  stop: () => void;
  abort: () => void;
};

/**
 * Safely resolves the native ExpoSpeechRecognition module only when it is
 * compiled into the current Android binary (returns null in Expo Go without crashing).
 */
function getSpeechModule(): SpeechRecognitionNativeModule | null {
  try {
    return requireOptionalNativeModule<SpeechRecognitionNativeModule>(
      'ExpoSpeechRecognition'
    );
  } catch {
    return null;
  }
}

interface QuickActionMessageBoxProps {
  isDark?: boolean;
}

export function QuickActionMessageBox({
  isDark = false,
}: QuickActionMessageBoxProps) {
  const processQuickCommand = useVaultStore((s) => s.processQuickCommand);
  const transactions = useVaultStore((s) => s.transactions);
  const appLanguage = useVaultStore((s) => s.settings.language);
  const currency = useVaultStore((s) => s.settings.currency);
  const theme = getThemeColors(isDark);

  // Derive top frequent recent expenses for 1-tap quick-spend chips
  const quickTemplates = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const t of transactions) {
      if (t.type !== 'expense' || t.toAccountId) continue;
      const key = `${t.title.trim().toLowerCase()}_${Math.round(t.amount)}`;
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else if (t.title.trim()) {
        counts.set(key, {
          label: `${t.title.trim()} ${Math.round(t.amount)}`,
          count: 1,
        });
      }
    }
    const top = [...counts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 3)
      .map((item) => ({ label: item.label, instant: true }));
    if (top.length > 0) return top;
    return [
      { label: 'Coffee 150', instant: false },
      { label: 'Gym 30 mins', instant: false },
      { label: 'Pay rent tomorrow 9am', instant: false },
    ];
  }, [transactions]);

  const [inputVal, setInputVal] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    isError?: boolean;
    undo?: () => Promise<void>;
  } | null>(null);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestTranscriptRef = useRef('');
  const submittedVoiceRef = useRef(false);
  const isProcessingRef = useRef(false);
  const handleSubmitRef = useRef<(textToProcess?: string) => Promise<void>>(
    async () => {}
  );

  // Live intent preview while typing or speaking (>= 3 chars)
  const livePreview = useMemo(() => {
    const trimmed = inputVal.trim();
    if (trimmed.length < 3) return null;
    const parsed = parseQuickInput(trimmed);
    if (parsed.intent === 'reminder') {
      const t = formatTimeString(parsed.timeString || '09:00', '12h');
      const recur =
        parsed.recurrence === 'daily'
          ? ' • Every Day'
          : parsed.recurrence && parsed.recurrence !== 'none'
            ? ' • Sun–Fri'
            : '';
      return {
        dot: '#9E4234',
        text: `Reminder • ${parsed.title} • ${t}${recur}`,
      };
    }
    if (parsed.intent === 'activity') {
      return {
        dot: '#854F1A',
        text: `Habit • ${parsed.title} (${parsed.numericValue || 1} ${parsed.unit || 'mins'})`,
      };
    }
    if (parsed.intent === 'income') {
      const amt = parsed.amount
        ? formatCurrency(parsed.amount, currency)
        : 'add amount';
      return {
        dot: '#165E47',
        text: `Income • ${parsed.title} • ${amt}`,
      };
    }
    const amt = parsed.amount
      ? formatCurrency(parsed.amount, currency)
      : 'add amount';
    return {
      dot: parsed.isItemAndExpense ? '#24536E' : '#A9322C',
      text: `${parsed.isItemAndExpense ? 'Expense + Item' : 'Expense'} • ${parsed.title} • ${amt}`,
    };
  }, [inputVal, currency]);

  useEffect(
    () => () => {
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
      try {
        getSpeechModule()?.abort();
      } catch {
        // Ignore if speech module is not active
      }
    },
    []
  );

  const handleSubmit = useCallback(
    async (textToProcess?: string) => {
      const query = (textToProcess ?? inputVal).trim();
      if (!query || isProcessingRef.current) return;

      isProcessingRef.current = true;
      setIsProcessing(true);
      Keyboard.dismiss();

      try {
        const result = await processQuickCommand(query);

        if (result.success) {
          setInputVal('');
          triggerLightHaptic();
          setFeedback({
            message: result.message,
            isError: false,
            undo: result.undoAction,
          });
        } else {
          // Keep user's text in the input so they can quickly add the missing amount
          setFeedback({
            message: result.message,
            isError: true,
          });
        }

        if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
        feedbackTimer.current = setTimeout(() => {
          setFeedback((current) =>
            current?.message === result.message ? null : current
          );
        }, 6000);
      } catch (err) {
        setFeedback({
          message:
            err instanceof Error ? err.message : 'Failed to process command',
          isError: true,
        });
      } finally {
        isProcessingRef.current = false;
        setIsProcessing(false);
      }
    },
    [inputVal, processQuickCommand]
  );

  handleSubmitRef.current = handleSubmit;

  // Register native speech listeners ONCE so interim results never tear them down mid-sentence
  useEffect(() => {
    const mod = getSpeechModule();
    if (!mod || typeof mod.addListener !== 'function') return;

    const startSub = mod.addListener('start', () => {
      latestTranscriptRef.current = '';
      submittedVoiceRef.current = false;
      setIsListening(true);
    });

    const endSub = mod.addListener('end', () => {
      setIsListening(false);
      if (latestTranscriptRef.current && !submittedVoiceRef.current) {
        submittedVoiceRef.current = true;
        void handleSubmitRef.current(latestTranscriptRef.current);
      }
    });

    const resultSub = mod.addListener(
      'result',
      (event: ExpoSpeechRecognitionResultEvent) => {
        const transcript = event.results?.[0]?.transcript?.trim() || '';
        if (!transcript) return;
        latestTranscriptRef.current = transcript;
        setInputVal(transcript);

        if (event.isFinal && !submittedVoiceRef.current) {
          submittedVoiceRef.current = true;
          setIsListening(false);
          void handleSubmitRef.current(transcript);
        }
      }
    );

    const errorSub = mod.addListener(
      'error',
      (event: ExpoSpeechRecognitionErrorEvent) => {
        setIsListening(false);
        if (event.error === 'no-speech' || event.error === 'aborted') {
          return;
        }
        setFeedback({
          message: event.message || 'Could not recognize speech. Try again.',
          isError: true,
        });
      }
    );

    return () => {
      startSub?.remove?.();
      endSub?.remove?.();
      resultSub?.remove?.();
      errorSub?.remove?.();
    };
  }, []);

  const handleToggleMic = useCallback(async () => {
    if (isProcessing) return;
    triggerLightHaptic();

    const mod = getSpeechModule();
    if (!mod) {
      Alert.alert(
        'Voice Input Requires Android APK',
        'Voice recognition uses Android native speech services, which are included in your built Android APK (not Expo Go).'
      );
      return;
    }

    if (isListening) {
      try {
        mod.stop();
      } catch {
        setIsListening(false);
      }
      return;
    }

    Keyboard.dismiss();

    try {
      const perm = await mod.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Microphone Permission Needed',
          'Allow microphone access in Android Settings to use voice quick input.'
        );
        return;
      }

      mod.start({
        lang: appLanguage === 'ne' ? 'ne-NP' : 'en-US',
        interimResults: true,
        maxAlternatives: 1,
        continuous: false,
      });
    } catch {
      setIsListening(false);
      Alert.alert(
        'Voice Input Unavailable',
        'Could not start Android speech recognition on this device.'
      );
    }
  }, [appLanguage, isListening, isProcessing]);

  const handleUndo = useCallback(async () => {
    if (!feedback?.undo) return;
    try {
      await feedback.undo();
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
      setFeedback(null);
      Alert.alert('Reverted', 'Action has been undone.');
    } catch {
      Alert.alert('Undo Failed', 'Could not undo this action.');
    }
  }, [feedback]);

  return (
    <View style={styles.wrap}>
      {feedback && (
        <View
          style={[
            styles.feedbackBanner,
            feedback.isError
              ? {
                  backgroundColor: isDark ? '#2E241A' : '#F4F0E6',
                  borderColor: isDark ? '#5A4632' : '#E6D6B0',
                }
              : {
                  backgroundColor: isDark ? '#1E2A22' : '#EDF2EE',
                  borderColor: isDark ? '#435C4C' : '#CFE0D5',
                },
          ]}
        >
          <View style={styles.feedbackLeft}>
            {feedback.isError ? (
              <AlertCircle
                size={15}
                color={isDark ? '#C4A46E' : '#7A5C38'}
                style={{ marginRight: 6 }}
              />
            ) : (
              <CheckCircle2
                size={15}
                color={isDark ? '#63C29B' : '#165E47'}
                style={{ marginRight: 6 }}
              />
            )}
            <Text
              style={[
                styles.feedbackText,
                {
                  color: feedback.isError
                    ? isDark
                      ? '#F4E8D8'
                      : '#7A5C38'
                    : isDark
                      ? '#EDF2EE'
                      : '#35503F',
                },
              ]}
              numberOfLines={2}
            >
              {feedback.message}
            </Text>
          </View>

          <View style={styles.feedbackActions}>
            {feedback.undo && (
              <TouchableOpacity
                onPress={handleUndo}
                style={[
                  styles.undoBtn,
                  { backgroundColor: isDark ? '#3F664F' : '#E6EFE8' },
                ]}
              >
                <RotateCcw
                  size={11}
                  color={isDark ? '#FFFFFF' : '#3F664F'}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={[
                    styles.undoBtnText,
                    { color: isDark ? '#FFFFFF' : '#3F664F' },
                  ]}
                >
                  Undo
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => setFeedback(null)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={14} color={isDark ? '#9CA3AF' : '#6B7280'} />
            </TouchableOpacity>
          </View>
        </View>
      )}

      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: theme.card,
            borderColor: isListening
              ? isDark
                ? '#E67A73'
                : '#A9322C'
              : theme.border,
          },
        ]}
      >
        <View
          style={[
            styles.sparkleBadge,
            {
              backgroundColor: isListening
                ? 'rgba(224, 163, 154, 0.14)'
                : isDark
                  ? 'rgba(195, 216, 233, 0.16)'
                  : '#ECE8DE',
            },
          ]}
        >
          <CornerDownLeft
            size={15}
            color={
              isListening
                ? isDark
                  ? '#E67A73'
                  : '#A9322C'
                : isDark
                  ? '#A9C0D4'
                  : '#1C1E1C'
            }
          />
        </View>

        <TextInput
          style={[styles.textInput, { color: theme.textPrimary }]}
          value={inputVal}
          onChangeText={setInputVal}
          placeholder={
            isListening
              ? 'Listening... say "paid 12 for coffee" or "remind 7am"'
              : 'Type or speak: paid 12 for coffee, 5km run, remind 7am...'
          }
          placeholderTextColor={
            isListening
              ? isDark
                ? '#E67A73'
                : '#A9322C'
              : theme.textMuted
          }
          accessibilityLabel="Quick add command"
          returnKeyType="send"
          onSubmitEditing={() => handleSubmit()}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!isProcessing}
        />

        {inputVal.length > 0 && !isListening && (
          <TouchableOpacity
            onPress={() => setInputVal('')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={{ marginRight: 2 }}
          >
            <X size={15} color={theme.textMuted} />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={handleToggleMic}
          disabled={isProcessing}
          accessibilityRole="button"
          accessibilityLabel={
            isListening ? 'Stop voice input' : 'Start voice input'
          }
          style={[
            styles.micButton,
            {
              backgroundColor: isListening
                ? '#A9322C'
                : isDark
                  ? 'rgba(195, 216, 233, 0.14)'
                  : '#ECE8DE',
            },
          ]}
        >
          {isListening ? (
            <Square size={12} color="#FFFFFF" fill="#FFFFFF" />
          ) : (
            <Mic size={15} color={isDark ? '#A9C0D4' : '#1C1E1C'} />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => handleSubmit()}
          disabled={!inputVal.trim() || isProcessing}
          accessibilityRole="button"
          accessibilityLabel="Process quick add command"
          accessibilityState={{ disabled: !inputVal.trim() || isProcessing }}
          style={[
            styles.sendButton,
            {
              backgroundColor:
                inputVal.trim().length > 0
                  ? isDark
                    ? '#A9C0D4'
                    : '#1C1E1C'
                  : isDark
                    ? '#2B2F2C'
                    : '#D7D8D0',
            },
          ]}
        >
          {isProcessing ? (
            <ActivityIndicator
              size="small"
              color={
                inputVal.trim().length > 0
                  ? isDark
                    ? '#101211'
                    : '#FFFFFF'
                  : theme.textMuted
              }
            />
          ) : (
            <ArrowUp
              size={15}
              color={
                inputVal.trim().length > 0
                  ? isDark
                    ? '#101211'
                    : '#FFFFFF'
                  : theme.textMuted
              }
              strokeWidth={2.8}
            />
          )}
        </TouchableOpacity>
      </View>

      {livePreview && (
        <View
          style={[
            styles.previewPill,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
            },
          ]}
        >
          <View
            style={[styles.previewDot, { backgroundColor: livePreview.dot }]}
          />
          <Text
            style={[styles.previewText, { color: theme.textSecondary }]}
            numberOfLines={1}
          >
            {livePreview.text}
          </Text>
        </View>
      )}

      {inputVal.length === 0 && !feedback && !isListening && (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 6,
            marginTop: 7,
          }}
        >
          {quickTemplates.map((tpl) => (
            <TouchableOpacity
              key={tpl.label}
              onPress={() => {
                if (tpl.instant) {
                  void handleSubmitRef.current(tpl.label);
                } else {
                  setInputVal(tpl.label);
                }
              }}
              style={{
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 10,
                backgroundColor: theme.surfaceContainerHigh,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: theme.textSecondary,
                }}
              >
                {tpl.instant ? `+ ${tpl.label}` : tpl.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 12,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
    gap: 8,
  },
  feedbackLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  feedbackActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  undoBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 8,
  },
  sparkleBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    paddingVertical: 5,
  },
  micButton: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButton: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  previewDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  previewText: {
    fontSize: 11.5,
    fontWeight: '700',
    flex: 1,
  },
});
