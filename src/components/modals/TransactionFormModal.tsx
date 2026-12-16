import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Repeat,
  Trash2,
  X,
} from 'lucide-react-native';
import {
  AccountScope,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PaymentMethod,
  Transaction,
  TransactionRecurrence,
  TransactionType,
  getOrderedPaymentMethods,
  isTransferTransaction,
  transactionSchema,
} from '../../types';
import { useShallow } from 'zustand/react/shallow';
import { useVaultStore } from '../../store/useVaultStore';
import { getSectionPalette, getThemeColors } from '../../theme/colors';
import { LAYOUT } from '../../theme/layout';
import {
  adToBs,
  formatADDateFull,
  formatBSDateNepali,
  getNowInNPT,
} from '../../utils/nepaliDate';
import {
  evaluateAmountExpression,
  sanitizeAmountExpressionInput,
} from '../../utils/numberInput';
import { persistItemImage } from '../../utils/itemImages';
import { CategorySelector } from '../ui/CategorySelector';
import { NepaliCalendarModal } from './NepaliCalendarModal';
import { PhotoPreviewModal } from './PhotoPreviewModal';

interface TransactionFormModalProps {
  visible: boolean;
  initialType?: TransactionType;
  initialTransfer?: boolean;
  editingTransaction?: Transaction | null;
  onClose: () => void;
}

interface TransactionFormValues {
  type: TransactionType;
  title: string;
  amount: number;
  category: string;
  dateISO: string;
  paymentMethod: PaymentMethod;
  accountId?: string;
  toAccountId?: string;
  accountScope?: AccountScope;
  recurrence?: TransactionRecurrence;
  imageUri?: string;
  description: string;
}

export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  visible,
  initialType = 'expense',
  initialTransfer = false,
  editingTransaction = null,
  onClose,
}) => {
  const {
    settings,
    updateSettings,
    accounts,
    addTransaction,
    editTransaction,
    isSubmitting,
  } = useVaultStore(
    useShallow((s) => ({
      settings: s.settings,
      updateSettings: s.updateSettings,
      accounts: s.accounts,
      addTransaction: s.addTransaction,
      editTransaction: s.editTransaction,
      isSubmitting: s.isSubmitting,
    }))
  );
  const isDark = settings.theme === 'dark';
  const isBS = settings.preferredCalendar === 'BS';
  const theme = getThemeColors(isDark);
  const palette = getSectionPalette('money', isDark);

  const [showCalendar, setShowCalendar] = useState(false);
  const [amountInput, setAmountInput] = useState('');
  const [isTransferMode, setIsTransferMode] = useState(false);
  const [fromAccountId, setFromAccountId] = useState<string>('');
  const [toAccountId, setToAccountId] = useState<string>('');
  const [transferError, setTransferError] = useState<string>('');
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [previewPhotoUri, setPreviewPhotoUri] = useState<string | null>(null);

  const todayISO = getNowInNPT().isoDate;

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      type: initialType,
      title: '',
      amount: 0,
      category:
        initialType === 'income'
          ? INCOME_CATEGORIES[0]
          : EXPENSE_CATEGORIES[0],
      dateISO: todayISO,
      paymentMethod: 'Cash',
      accountScope: 'Personal',
      recurrence: 'none',
      imageUri: '',
      description: '',
    },
  });

  const currentType = watch('type');
  const currentDateISO = watch('dateISO');
  const currentCategory = watch('category');
  const currentPayment = watch('paymentMethod');
  const currentScope = watch('accountScope') || 'Personal';
  const currentRecurrence = watch('recurrence') || 'none';
  const currentImageUri = watch('imageUri') || '';

  useEffect(() => {
    if (visible) {
      setTransferError('');
      const defaultFrom = accounts[0]?.id || '';
      const defaultTo = accounts[1]?.id || accounts[0]?.id || '';
      if (editingTransaction) {
        const editingTransfer = isTransferTransaction(editingTransaction);
        setIsTransferMode(editingTransfer);
        setFromAccountId(editingTransaction.accountId || defaultFrom);
        setToAccountId(editingTransaction.toAccountId || defaultTo);
        reset({
          type: editingTransaction.type,
          title: editingTransaction.title,
          amount: editingTransaction.amount,
          category: editingTransaction.category,
          dateISO: editingTransaction.dateISO,
          paymentMethod: editingTransaction.paymentMethod,
          accountId: editingTransaction.accountId || undefined,
          toAccountId: editingTransaction.toAccountId || undefined,
          accountScope: editingTransaction.accountScope || 'Personal',
          recurrence: editingTransaction.recurrence || 'none',
          imageUri: editingTransaction.imageUri || '',
          description: editingTransaction.description || '',
        });
        setAmountInput(String(editingTransaction.amount));
        setShowMoreOptions(
          Boolean(
            (editingTransaction.recurrence &&
              editingTransaction.recurrence !== 'none') ||
              editingTransaction.imageUri ||
              editingTransaction.description?.trim()
          )
        );
      } else {
        const startTransfer = Boolean(initialTransfer && accounts.length >= 2);
        setIsTransferMode(startTransfer);
        setFromAccountId(defaultFrom);
        setToAccountId(defaultTo);
        const defaultCat = startTransfer
          ? 'Transfer'
          : initialType === 'income'
            ? INCOME_CATEGORIES[0]
            : EXPENSE_CATEGORIES[0];
        reset({
          type: startTransfer ? 'expense' : initialType,
          title: startTransfer ? 'Wallet Transfer' : '',
          amount: 0,
          category: defaultCat,
          dateISO: getNowInNPT().isoDate,
          paymentMethod: 'Cash',
          accountId: undefined,
          toAccountId: undefined,
          accountScope: 'Personal',
          recurrence: 'none',
          imageUri: '',
          description: '',
        });
        setAmountInput('');
        setShowMoreOptions(false);
      }
    }
  }, [visible, editingTransaction, initialType, initialTransfer, accounts, reset]);

  const defaultCategories =
    currentType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const categoryScope = currentType === 'income' ? 'income' : 'expense';
  const categories = settings.customCategories?.[categoryScope] ?? defaultCategories;
  const defaultPayments = getOrderedPaymentMethods(settings.currency);
  const paymentMethods = settings.customPaymentMethods ?? defaultPayments;

  const handleTypeSwitch = (nextMode: 'income' | 'expense' | 'transfer') => {
    setTransferError('');
    if (nextMode === 'transfer') {
      setIsTransferMode(true);
      setValue('type', 'expense');
      setValue('category', 'Transfer');
      if (!watch('title').trim()) {
        setValue('title', 'Wallet Transfer');
      }
      if (!fromAccountId && accounts[0]) setFromAccountId(accounts[0].id);
      if ((!toAccountId || toAccountId === fromAccountId) && accounts.length > 1) {
        const alt = accounts.find((a) => a.id !== (fromAccountId || accounts[0]?.id));
        if (alt) setToAccountId(alt.id);
      }
      return;
    }
    setIsTransferMode(false);
    setValue('type', nextMode);
    const list = nextMode === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const otherList =
      nextMode === 'income' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
    if (otherList.includes(currentCategory) || currentCategory === 'Transfer') {
      setValue('category', list[0]);
    }
    if (watch('title') === 'Wallet Transfer') {
      setValue('title', '');
    }
  };

  const onSubmit = async (values: TransactionFormValues) => {
    try {
      if (isTransferMode) {
        if (!fromAccountId || !toAccountId || fromAccountId === toAccountId) {
          setTransferError('Choose two different wallets for a transfer.');
          return;
        }
        const srcAcc = accounts.find((a) => a.id === fromAccountId);
        const payload: TransactionFormValues = {
          ...values,
          type: 'expense',
          category: 'Transfer',
          accountId: fromAccountId,
          toAccountId,
          accountScope: srcAcc?.scope || 'Personal',
          paymentMethod: srcAcc?.paymentMethod || values.paymentMethod,
        };
        if (editingTransaction) {
          await editTransaction(editingTransaction.id, payload);
        } else {
          await addTransaction(payload);
        }
      } else {
        const payload: TransactionFormValues = {
          ...values,
          toAccountId: undefined,
        };
        if (editingTransaction) {
          await editTransaction(editingTransaction.id, payload);
        } else {
          await addTransaction(payload);
        }
      }
      onClose();
    } catch {
      // handled in store
    }
  };

  const handlePickImage = async (useCamera: boolean) => {
    try {
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return;
        const res = await ImagePicker.launchCameraAsync({
          quality: 0.7,
          allowsEditing: true,
        });
        if (!res.canceled && res.assets?.[0]?.uri) {
          const persistedUri = await persistItemImage(res.assets[0].uri);
          setValue('imageUri', persistedUri);
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) return;
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.7,
          allowsEditing: true,
        });
        if (!res.canceled && res.assets?.[0]?.uri) {
          const persistedUri = await persistItemImage(res.assets[0].uri);
          setValue('imageUri', persistedUri);
        }
      }
    } catch {
      // Permission denial or picker cancellation: leave the current image.
    }
  };

  const bsDate = useMemo(
    () => adToBs(currentDateISO || todayISO),
    [currentDateISO, todayISO]
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior="height"
        style={[styles.overlay, { backgroundColor: theme.modalOverlay }]}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View
            style={{
              width: 38,
              height: 4,
              borderRadius: 2,
              alignSelf: 'center',
              marginBottom: 10,
              backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : '#D7D8D0',
            }}
          />
          {/* Header */}
          <View style={styles.headerRow}>
            <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
              {editingTransaction
                ? 'Edit Transaction'
                : isTransferMode
                  ? 'Wallet Transfer'
                  : currentType === 'income'
                    ? isBS
                      ? 'Add Income (आम्दानी)'
                      : 'Add Income'
                    : isBS
                      ? 'Add Expense (खर्च)'
                      : 'Add Expense'}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close transaction form"
              hitSlop={8}
            >
              <X size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
          >
            {/* Income / Expense / Transfer Switcher */}
            <View
              style={[
                styles.typeToggleRow,
                { backgroundColor: theme.inputBg, borderColor: theme.border },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.typeBtn,
                  !isTransferMode &&
                    currentType === 'income' && {
                      backgroundColor: '#165E47',
                    },
                ]}
                onPress={() => handleTypeSwitch('income')}
              >
                <ArrowDownLeft
                  size={15}
                  color={
                    !isTransferMode && currentType === 'income'
                      ? '#FFFFFF'
                      : isDark
                        ? '#63C29B'
                        : '#165E47'
                  }
                />
                <Text
                  style={[
                    styles.typeBtnText,
                    {
                      color:
                        !isTransferMode && currentType === 'income'
                          ? '#FFFFFF'
                          : theme.textSecondary,
                    },
                  ]}
                >
                  Income
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.typeBtn,
                  !isTransferMode &&
                    currentType === 'expense' && {
                      backgroundColor: '#A9322C',
                    },
                ]}
                onPress={() => handleTypeSwitch('expense')}
              >
                <ArrowUpRight
                  size={15}
                  color={
                    !isTransferMode && currentType === 'expense'
                      ? '#FFFFFF'
                      : isDark
                        ? '#E67A73'
                        : '#A9322C'
                  }
                />
                <Text
                  style={[
                    styles.typeBtnText,
                    {
                      color:
                        !isTransferMode && currentType === 'expense'
                          ? '#FFFFFF'
                          : theme.textSecondary,
                    },
                  ]}
                >
                  Expense
                </Text>
              </TouchableOpacity>

              {accounts.length >= 2 ? (
                <TouchableOpacity
                  style={[
                    styles.typeBtn,
                    isTransferMode && {
                      backgroundColor: '#24536E',
                    },
                  ]}
                  onPress={() => handleTypeSwitch('transfer')}
                >
                  <ArrowLeftRight
                    size={15}
                    color={
                      isTransferMode
                        ? '#FFFFFF'
                        : isDark
                          ? '#74B0D1'
                          : '#24536E'
                    }
                  />
                  <Text
                    style={[
                      styles.typeBtnText,
                      {
                        color: isTransferMode
                          ? '#FFFFFF'
                          : theme.textSecondary,
                      },
                    ]}
                  >
                    Transfer
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Amount Field */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>
                Amount ({settings.currency}) *
              </Text>
              <View
                style={[
                  styles.amountInputWrap,
                  {
                    backgroundColor: theme.inputBg,
                    borderColor: errors.amount ? '#A9322C' : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.currencyPrefix,
                    {
                      color:
                        currentType === 'income'
                          ? isDark
                            ? '#63C29B'
                            : '#165E47'
                          : isDark
                            ? '#E67A73'
                            : '#A9322C',
                    },
                  ]}
                >
                  {settings.currency}
                </Text>
                <TextInput
                  value={amountInput}
                  onChangeText={(txt) => {
                    const { text, value } = sanitizeAmountExpressionInput(txt);
                    setAmountInput(text);
                    setValue('amount', value, {
                      shouldValidate: true,
                    });
                  }}
                  onBlur={() => {
                    const resolved = evaluateAmountExpression(amountInput);
                    if (resolved !== null && /[+*/-]/.test(amountInput)) {
                      setAmountInput(String(resolved));
                      setValue('amount', resolved, { shouldValidate: true });
                    }
                  }}
                  placeholder="0.00 or 150+45"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="default"
                  style={[styles.amountInput, { color: theme.textPrimary }]}
                />
                {/[+*/-]/.test(amountInput) &&
                  evaluateAmountExpression(amountInput) !== null && (
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: theme.textMuted,
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      = {evaluateAmountExpression(amountInput)}
                    </Text>
                  )}
              </View>
              {errors.amount && (
                <Text style={[styles.errorText, { color: theme.expense }]}>{errors.amount.message}</Text>
              )}
            </View>

            {/* Title Field */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>
                Transaction Title *
              </Text>
              <Controller
                control={control}
                name="title"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    value={value}
                    onChangeText={onChange}
                    placeholder={
                      currentType === 'income'
                        ? 'e.g., Monthly Salary, Consulting Fee'
                        : 'e.g., Bhatbhateni Groceries, WorldLink Fiber'
                    }
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.textInput,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.textPrimary,
                        borderColor: errors.title ? '#A9322C' : theme.border,
                      },
                    ]}
                  />
                )}
              />
              {errors.title && (
                <Text style={[styles.errorText, { color: theme.expense }]}>{errors.title.message}</Text>
              )}
            </View>

            {/* Date Picker Trigger */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>
                {isBS ? 'Transaction Date (BS / AD) *' : 'Transaction Date *'}
              </Text>
              <TouchableOpacity
                onPress={() => setShowCalendar(true)}
                style={[
                  styles.dateSelectorBtn,
                  {
                    backgroundColor: theme.inputBg,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Calendar size={18} color={palette.accent} />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.dateMainText, { color: theme.textPrimary }]}
                  >
                    {isBS
                      ? formatBSDateNepali(bsDate, true)
                      : formatADDateFull(currentDateISO || todayISO)}
                  </Text>
                  <Text
                    style={[styles.dateSubText, { color: theme.textSecondary }]}
                  >
                    {isBS
                      ? formatADDateFull(currentDateISO || todayISO)
                      : currentDateISO || todayISO}
                  </Text>
                </View>
                <Text style={[styles.changeLink, { color: palette.accentText }]}>
                  Change
                </Text>
              </TouchableOpacity>
            </View>

            {/* Transfer Wallets vs Category & Payment Method */}
            {isTransferMode ? (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: theme.textSecondary }]}>
                    From Wallet *
                  </Text>
                  <View style={styles.chipsWrap}>
                    {accounts.map((acc) => {
                      const selected = fromAccountId === acc.id;
                      return (
                        <TouchableOpacity
                          key={`from_${acc.id}`}
                          onPress={() => {
                            setFromAccountId(acc.id);
                            setTransferError('');
                          }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: selected ? '#24536E' : theme.inputBg,
                              borderColor: selected ? '#24536E' : theme.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              { color: selected ? '#FFFFFF' : theme.textPrimary },
                            ]}
                          >
                            {acc.name} ({acc.scope})
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: theme.textSecondary }]}>
                    To Wallet *
                  </Text>
                  <View style={styles.chipsWrap}>
                    {accounts.map((acc) => {
                      const selected = toAccountId === acc.id;
                      const disabled = acc.id === fromAccountId;
                      return (
                        <TouchableOpacity
                          key={`to_${acc.id}`}
                          disabled={disabled}
                          onPress={() => {
                            setToAccountId(acc.id);
                            setTransferError('');
                          }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: selected ? '#165E47' : theme.inputBg,
                              borderColor: selected ? '#165E47' : theme.border,
                              opacity: disabled ? 0.4 : 1,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              { color: selected ? '#FFFFFF' : theme.textPrimary },
                            ]}
                          >
                            {acc.name} ({acc.scope})
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  {transferError ? (
                    <Text style={{ color: '#A9322C', fontSize: 12, marginTop: 6 }}>
                      {transferError}
                    </Text>
                  ) : null}
                </View>
              </>
            ) : (
              <>
            {/* Category Chips with + Custom & Edit mode */}
            <CategorySelector
              presets={categories}
              defaultPresets={defaultCategories}
              value={currentCategory}
              onChange={(cat) => setValue('category', cat, { shouldValidate: true })}
              onSaveList={(nextList) =>
                void updateSettings({
                  customCategories: {
                    ...(settings.customCategories || {}),
                    [categoryScope]: nextList,
                  },
                })
              }
              activeColor={currentType === 'income' ? theme.income : theme.expense}
              onActiveColor="#FFFFFF"
              theme={theme}
              error={errors.category?.message}
            />

            {/* Wallet / Ownership Scope */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>
                Wallet / Ownership Scope *
              </Text>
              <View style={styles.chipsWrap}>
                {(['Personal', 'Family'] as const).map((sc) => {
                  const selected = currentScope === sc;
                  const activeCol = sc === 'Personal' ? '#24536E' : '#854F1A';
                  return (
                    <TouchableOpacity
                      key={sc}
                      onPress={() =>
                        setValue('accountScope', sc, { shouldValidate: true })
                      }
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected
                            ? activeCol
                            : theme.inputBg,
                          borderColor: selected ? activeCol : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          {
                            color: selected ? '#FFFFFF' : theme.textPrimary,
                          },
                        ]}
                      >
                        {sc === 'Personal' ? 'Personal (Own)' : 'Family'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Payment Method Chips with + Custom & Edit mode */}
            <CategorySelector
              label="Payment Method *"
              singularLabel="payment method"
              placeholder="Enter custom payment method..."
              presets={paymentMethods}
              defaultPresets={defaultPayments}
              value={currentPayment}
              onChange={(pm) =>
                setValue('paymentMethod', pm, { shouldValidate: true })
              }
              onSaveList={(nextList) =>
                void updateSettings({
                  customPaymentMethods: nextList,
                })
              }
              activeColor={palette.accent}
              onActiveColor={palette.onAccent}
              theme={theme}
              error={errors.paymentMethod?.message}
            />
              </>
            )}

            {/* Collapsible More Options (Repeat Schedule & Notes) */}
            <TouchableOpacity
              onPress={() => setShowMoreOptions((v) => !v)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingVertical: 10,
                paddingHorizontal: 12,
                marginBottom: showMoreOptions ? 12 : 4,
                borderRadius: 12,
                borderWidth: 1,
                backgroundColor: theme.inputBg,
                borderColor: theme.border,
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: showMoreOptions }}
            >
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: '700',
                  color: theme.textSecondary,
                }}
              >
                More options (Photo, Repeat, Notes)
              </Text>
              {showMoreOptions ? (
                <ChevronUp size={16} color={theme.textSecondary} />
              ) : (
                <ChevronDown size={16} color={theme.textSecondary} />
              )}
            </TouchableOpacity>

            {showMoreOptions && (
              <>
            {/* Repeat Schedule (Recurring Bills / Salary / Transfers) */}
            <View style={styles.fieldGroup}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <Repeat size={13} color={theme.textSecondary} />
                <Text style={[styles.label, { color: theme.textSecondary, marginBottom: 0 }]}>
                  Repeat Schedule
                </Text>
              </View>
              <View style={styles.chipsWrap}>
                {(
                  [
                    { key: 'none', label: 'One-Time' },
                    { key: 'weekly', label: 'Weekly' },
                    { key: 'monthly', label: 'Monthly' },
                  ] as const
                ).map((opt) => {
                  const selected = currentRecurrence === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      onPress={() => setValue('recurrence', opt.key)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected
                            ? palette.accent
                            : theme.inputBg,
                          borderColor: selected ? palette.accent : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          {
                            color: selected
                              ? palette.onAccent
                              : theme.textPrimary,
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Optional Receipt / Transaction Photo */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>
                Receipt / Photo (Optional)
              </Text>
              {currentImageUri ? (
                <View style={styles.imagePreviewRow}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => setPreviewPhotoUri(currentImageUri)}
                    accessibilityRole="button"
                    accessibilityLabel="Preview transaction photo"
                  >
                    <Image
                      source={{ uri: currentImageUri }}
                      style={styles.previewImg}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setValue('imageUri', '')}
                    style={[
                      styles.removeImgBtn,
                      { backgroundColor: theme.expenseBg },
                    ]}
                  >
                    <Trash2 size={16} color={theme.expense} />
                    <Text style={[styles.removeImgText, { color: theme.expense }]}>
                      Remove Photo
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.photoBtnsRow}>
                  <TouchableOpacity
                    onPress={() => handlePickImage(false)}
                    style={[
                      styles.photoActionBtn,
                      {
                        backgroundColor: theme.inputBg,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <ImageIcon size={16} color={palette.accent} />
                    <Text
                      style={[
                        styles.photoActionText,
                        { color: theme.textPrimary },
                      ]}
                    >
                      Choose Photo
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handlePickImage(true)}
                    style={[
                      styles.photoActionBtn,
                      {
                        backgroundColor: theme.inputBg,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <Camera size={16} color={palette.accent} />
                    <Text
                      style={[
                        styles.photoActionText,
                        { color: theme.textPrimary },
                      ]}
                    >
                      Take Photo
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Notes / Description */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>
                Description & Notes (Optional)
              </Text>
              <Controller
                control={control}
                name="description"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    value={value}
                    onChangeText={onChange}
                    placeholder="Add additional details, invoice number, or remarks..."
                    placeholderTextColor={theme.textMuted}
                    multiline
                    numberOfLines={3}
                    style={[
                      styles.textArea,
                      {
                        backgroundColor: theme.inputBg,
                        color: theme.textPrimary,
                        borderColor: theme.border,
                      },
                    ]}
                  />
                )}
              />
            </View>
              </>
            )}

            {/* Submit Button */}
            <TouchableOpacity
              disabled={isSubmitting}
              onPress={() => {
                handleSubmit(onSubmit)();
              }}
              style={[
                styles.submitBtn,
                {
                  backgroundColor: isTransferMode
                    ? theme.info
                    : currentType === 'income'
                      ? theme.income
                      : theme.expense,
                  opacity: isSubmitting ? 0.6 : 1,
                },
              ]}
            >
              <Check size={18} color="#FFFFFF" />
              <Text style={styles.submitBtnText}>
                {editingTransaction
                  ? 'Update Transaction'
                  : isTransferMode
                    ? 'Save Transfer'
                    : currentType === 'income'
                      ? 'Save Income'
                      : 'Save Expense'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {showCalendar && (
          <NepaliCalendarModal
            visible={showCalendar}
            selectedDateISO={currentDateISO || todayISO}
            onSelectDate={(iso) =>
              setValue('dateISO', iso, { shouldValidate: true })
            }
            onClose={() => setShowCalendar(false)}
            accentColor={
              currentType === 'income'
                ? isDark
                  ? '#63C29B'
                  : '#165E47'
                : isDark
                  ? '#E67A73'
                  : '#A9322C'
            }
            title="Select Transaction Date"
          />
        )}

        <PhotoPreviewModal
          uri={previewPhotoUri}
          title={watch('title') || 'Transaction Photo'}
          onClose={() => setPreviewPhotoUri(null)}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: LAYOUT.maxModalWidth,
    alignSelf: 'center',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 28,
    maxHeight: '92%',
    borderTopWidth: 1,
    elevation: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  closeBtn: {
    padding: 4,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  typeToggleRow: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    marginBottom: 16,
    gap: 6,
  },
  typeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  typeBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  amountInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 54,
  },
  currencyPrefix: {
    fontSize: 16,
    fontWeight: '600',
    marginRight: 8,
  },
  amountInput: {
    flex: 1,
    fontSize: 22,
    fontWeight: '600',
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 48,
    fontSize: 14,
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 74,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  dateSelectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
  },
  dateMainText: {
    fontSize: 14,
    fontWeight: '700',
  },
  dateSubText: {
    fontSize: 11,
    marginTop: 1,
  },
  changeLink: {
    fontSize: 12,
    fontWeight: '700',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  errorText: {
    color: '#A9322C',
    fontSize: 11,
    marginTop: 4,
    fontWeight: '600',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 16,
    marginTop: 8,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  photoBtnsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  photoActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  photoActionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  imagePreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  previewImg: {
    width: 64,
    height: 64,
    borderRadius: 12,
  },
  removeImgBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  removeImgText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
