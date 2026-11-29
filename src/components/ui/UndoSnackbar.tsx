import { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { RotateCcw, X } from 'lucide-react-native';

interface UndoSnackbarProps {
  visible: boolean;
  message: string;
  isDark: boolean;
  onUndo: () => void;
  onDismiss: () => void;
  durationMs?: number;
}

/**
 * Floating bottom snackbar for 0ms optimistic deletions with one-tap Undo.
 */
export function UndoSnackbar({
  visible,
  message,
  isDark,
  onUndo,
  onDismiss,
  durationMs = 4500,
}: UndoSnackbarProps) {
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(timer);
  }, [visible, message, durationMs, onDismiss]);

  if (!visible || !message) return null;

  return (
    <View pointerEvents="box-none" style={styles.wrap}>
      <View
        style={[
          styles.bar,
          {
            backgroundColor: isDark ? '#1E293B' : '#0F172A',
            borderColor: isDark ? '#334155' : '#1E293B',
          },
        ]}
      >
        <Text style={styles.msg} numberOfLines={1}>
          {message}
        </Text>

        <TouchableOpacity
          onPress={onUndo}
          activeOpacity={0.78}
          style={styles.undoBtn}
          accessibilityRole="button"
          accessibilityLabel="Undo delete"
        >
          <RotateCcw size={13} color="#38BDF8" strokeWidth={2.4} />
          <Text style={styles.undoText}>Undo</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onDismiss}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Dismiss notification"
        >
          <X size={15} color="#94A3B8" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 14,
    zIndex: 100,
    elevation: 8,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  msg: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
  },
  undoText: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '800',
  },
});
