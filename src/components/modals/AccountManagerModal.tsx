import { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Plus, Trash2, Wallet, X } from 'lucide-react-native';
import { useVaultStore } from '../../store/useVaultStore';
import { getThemeColors } from '../../theme/colors';
import {
  Account,
  AccountScope,
  PaymentMethod,
  SupportedCurrency,
  getOrderedPaymentMethods,
} from '../../types';
import { formatCurrency } from '../../utils/currency';
import { sanitizeDecimalInput } from '../../utils/numberInput';

interface AccountManagerModalProps {
  visible: boolean;
  isDark: boolean;
  currency: SupportedCurrency;
  onClose: () => void;
}

export function AccountManagerModal({
  visible,
  isDark,
  currency,
  onClose,
}: AccountManagerModalProps) {
  const accounts = useVaultStore((s) => s.accounts);
  const transactions = useVaultStore((s) => s.transactions);
  const addAccount = useVaultStore((s) => s.addAccount);
  const updateAccount = useVaultStore((s) => s.updateAccount);
  const removeAccount = useVaultStore((s) => s.removeAccount);

  const theme = getThemeColors(isDark);
  const accent = isDark ? '#4CC38A' : '#1B6B4A';
  const onAccent = isDark ? '#0E0F12' : '#FFFFFF';

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [scope, setScope] = useState<AccountScope>('Personal');
  const [balanceText, setBalanceText] = useState('0');
  const [method, setMethod] = useState<PaymentMethod>('Bank Transfer');

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setScope('Personal');
    setBalanceText('0');
    setMethod('Bank Transfer');
  };

  const startEdit = (acc: Account) => {
    setEditingId(acc.id);
    setName(acc.name);
    setScope(acc.scope);
    setBalanceText(String(acc.initialBalance || 0));
    setMethod(acc.paymentMethod);
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Wallet Name Required', 'Please enter a name for this wallet.');
      return;
    }
    const initialBalance = Math.max(0, Number(balanceText) || 0);
    if (editingId) {
      await updateAccount(editingId, {
        name: trimmed,
        scope,
        initialBalance,
        paymentMethod: method,
      });
    } else {
      await addAccount({
        name: trimmed,
        scope,
        initialBalance,
        paymentMethod: method,
        color: scope === 'Personal' ? '#1C5D7A' : '#8E520E',
      });
    }
    resetForm();
  };

  const handleDelete = (acc: Account) => {
    if (accounts.length <= 1) {
      Alert.alert('Keep One Wallet', 'At least one wallet is required.');
      return;
    }
    const remaining = accounts.filter((a) => a.id !== acc.id);
    const fallback =
      remaining.find((a) => a.scope === acc.scope) || remaining[0];
    const linkedCount = transactions.filter(
      (t) => t.accountId === acc.id
    ).length;
    const msg =
      linkedCount > 0 && fallback
        ? `Remove "${acc.name}" (${acc.scope})? Its ${linkedCount} transaction${linkedCount === 1 ? '' : 's'} will be safely moved to "${fallback.name}".`
        : `Remove "${acc.name}" (${acc.scope})?`;
    Alert.alert('Delete Wallet', msg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void removeAccount(acc.id);
          if (editingId === acc.id) resetForm();
        },
      },
    ]);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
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
            <View
              style={[styles.dragHandle, { backgroundColor: theme.border }]}
            />
          </View>

          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Wallet size={18} color={accent} />
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                Manage Wallets
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <X size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={{ maxHeight: 460 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Existing Accounts */}
            <View style={{ gap: 8, marginBottom: 16 }}>
              {accounts.map((acc) => {
                const isEditing = editingId === acc.id;
                return (
                  <TouchableOpacity
                    key={acc.id}
                    activeOpacity={0.76}
                    onPress={() => startEdit(acc)}
                    style={[
                      styles.accRow,
                      {
                        backgroundColor: isEditing
                          ? isDark
                            ? 'rgba(201, 227, 210, 0.14)'
                            : '#EDF2EE'
                          : theme.inputBg,
                        borderColor: isEditing ? accent : theme.border,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.accName, { color: theme.textPrimary }]}
                      >
                        {acc.name}{' '}
                        <Text
                          style={{
                            fontSize: 11,
                            color:
                              acc.scope === 'Family'
                                ? isDark
                                  ? '#E5A94E'
                                  : '#8E520E'
                                : isDark
                                  ? '#C3D2DF'
                                  : '#40597A',
                          }}
                        >
                          ({acc.scope})
                        </Text>
                      </Text>
                      <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                        {acc.paymentMethod} • Starting:{' '}
                        {formatCurrency(acc.initialBalance || 0, currency)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleDelete(acc)}
                      hitSlop={8}
                    >
                      <Trash2 size={15} color={theme.expense} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Add / Edit Form */}
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              {editingId ? 'Edit Selected Wallet' : 'Add New Wallet'}
            </Text>

            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Wallet name (e.g. Savings Bank, PayPal, Cash)"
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

            <View style={styles.pairRow}>
              {(['Personal', 'Family'] as const).map((sc) => {
                const active = scope === sc;
                return (
                  <TouchableOpacity
                    key={sc}
                    onPress={() => setScope(sc)}
                    style={[
                      styles.pairBtn,
                      {
                        backgroundColor: active ? accent : theme.inputBg,
                        borderColor: active ? accent : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '600',
                        color: active ? onAccent : theme.textPrimary,
                      }}
                    >
                      {sc}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TextInput
              value={balanceText}
              onChangeText={(txt) =>
                setBalanceText(sanitizeDecimalInput(txt).text)
              }
              keyboardType="decimal-pad"
              placeholder="Initial balance (0)"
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

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, marginBottom: 14 }}
            >
              {getOrderedPaymentMethods(currency).map((pm) => {
                const active = method === pm;
                return (
                  <TouchableOpacity
                    key={pm}
                    onPress={() => setMethod(pm)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? accent : theme.inputBg,
                        borderColor: active ? accent : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '600',
                        color: active ? onAccent : theme.textSecondary,
                      }}
                    >
                      {pm}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.pairRow}>
              {editingId ? (
                <TouchableOpacity
                  onPress={resetForm}
                  style={[
                    styles.cancelBtn,
                    { borderColor: theme.border, backgroundColor: theme.inputBg },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: '700',
                      color: theme.textPrimary,
                    }}
                  >
                    Cancel Edit
                  </Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={handleSave}
                style={[styles.saveBtn, { backgroundColor: accent }]}
              >
                <Plus size={15} color={onAccent} strokeWidth={2.6} />
                <Text
                  style={{ fontSize: 14, fontWeight: '700', color: onAccent }}
                >
                  {editingId ? 'Update Wallet' : 'Add Wallet'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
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
  title: { fontSize: 17, fontWeight: '600' },
  accRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  accName: { fontSize: 13.5, fontWeight: '600' },
  sectionLabel: { fontSize: 12, fontWeight: '600', marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10,
  },
  pairRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  pairBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
