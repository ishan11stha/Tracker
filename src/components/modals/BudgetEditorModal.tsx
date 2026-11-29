import { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { X } from 'lucide-react-native';
import { getThemeColors } from '../../theme/colors';
import { EXPENSE_CATEGORIES, SupportedCurrency } from '../../types';
import { getCurrencySymbol } from '../../utils/currency';
import { sanitizeDecimalInput } from '../../utils/numberInput';

interface BudgetEditorModalProps {
  visible: boolean;
  isDark: boolean;
  currency: SupportedCurrency;
  budgets: Record<string, number>;
  initialCategory?: string;
  onSave: (nextBudgets: Record<string, number>) => Promise<void>;
  onClose: () => void;
}

export function BudgetEditorModal({
  visible,
  isDark,
  currency,
  budgets,
  initialCategory,
  onSave,
  onClose,
}: BudgetEditorModalProps) {
  const theme = getThemeColors(isDark);
  const accent = isDark ? '#34D399' : '#059669';
  const onAccent = isDark ? '#0B0F19' : '#FFFFFF';

  const [category, setCategory] = useState(
    initialCategory || EXPENSE_CATEGORIES[0]
  );
  const [amountText, setAmountText] = useState('');

  useEffect(() => {
    if (!visible) return;
    const cat = initialCategory || EXPENSE_CATEGORIES[0];
    setCategory(cat);
    const existing = budgets[cat];
    setAmountText(existing && existing > 0 ? String(existing) : '');
  }, [visible, initialCategory, budgets]);

  const handleSelectCategory = (cat: string) => {
    setCategory(cat);
    const existing = budgets[cat];
    setAmountText(existing && existing > 0 ? String(existing) : '');
  };

  const handleSave = async () => {
    const val = Number(amountText);
    const next = { ...budgets };
    if (Number.isFinite(val) && val > 0) {
      next[category] = val;
    } else {
      delete next[category];
    }
    await onSave(next);
    onClose();
  };

  const handleRemove = async () => {
    const next = { ...budgets };
    delete next[category];
    await onSave(next);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.overlay, { backgroundColor: theme.modalOverlay }]}
        onPress={onClose}
      >
        <Pressable
          style={[
            styles.sheet,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.dragHandleWrap}>
            <View style={[styles.dragHandle, { backgroundColor: theme.border }]} />
          </View>

          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.textPrimary }]}>
              Monthly Category Budget
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <X size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.label, { color: theme.textSecondary }]}>
            Expense Category
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {EXPENSE_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => handleSelectCategory(cat)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? accent : theme.inputBg,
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
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <Text style={[styles.label, { color: theme.textSecondary }]}>
            Monthly Limit ({getCurrencySymbol(currency).trim()})
          </Text>
          <TextInput
            value={amountText}
            onChangeText={(txt) =>
              setAmountText(sanitizeDecimalInput(txt).text)
            }
            keyboardType="decimal-pad"
            placeholder="e.g. 500"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: theme.inputBg,
                borderColor: theme.border,
                color: theme.textPrimary,
              },
            ]}
          />

          <View style={styles.actionsRow}>
            {budgets[category] ? (
              <TouchableOpacity
                onPress={handleRemove}
                style={[
                  styles.removeBtn,
                  { borderColor: theme.expense },
                ]}
              >
                <Text style={[styles.removeText, { color: theme.expense }]}>
                  Clear
                </Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={handleSave}
              style={[styles.saveBtn, { backgroundColor: accent }]}
            >
              <Text style={[styles.saveText, { color: onAccent }]}>
                Save Budget
              </Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingBottom: 28,
    paddingTop: 10,
  },
  dragHandleWrap: { alignItems: 'center', marginBottom: 10 },
  dragHandle: { width: 38, height: 4, borderRadius: 2 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: { fontSize: 17, fontWeight: '800' },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 8 },
  chipsRow: { gap: 8, paddingBottom: 14 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 16,
  },
  actionsRow: { flexDirection: 'row', gap: 10 },
  removeBtn: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: { fontSize: 14, fontWeight: '800' },
  saveBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { fontSize: 14, fontWeight: '900' },
});
