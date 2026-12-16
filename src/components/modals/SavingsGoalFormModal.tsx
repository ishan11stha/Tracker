import React, { useEffect, useState } from 'react';
import {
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
import {
  Calendar,
  Car,
  Check,
  GraduationCap,
  Heart,
  Home,
  Plane,
  Shield,
  Smartphone,
  Target,
  X,
} from 'lucide-react-native';
import {
  SAVINGS_GOAL_PRESETS,
  SavingsGoal,
  SavingsGoalIcon,
} from '../../types';
import { useShallow } from 'zustand/react/shallow';
import { useVaultStore } from '../../store/useVaultStore';
import { getThemeColors } from '../../theme/colors';
import { LAYOUT } from '../../theme/layout';
import { adToBs, formatADDateFull, formatBSDateNepali, getNowInNPT } from '../../utils/nepaliDate';
import { sanitizeDecimalInput } from '../../utils/numberInput';
import { NepaliCalendarModal } from './NepaliCalendarModal';

export function renderGoalIcon(
  icon: SavingsGoalIcon,
  color: string,
  size = 20
) {
  switch (icon) {
    case 'plane':
      return <Plane size={size} color={color} />;
    case 'shield':
      return <Shield size={size} color={color} />;
    case 'smartphone':
      return <Smartphone size={size} color={color} />;
    case 'car':
      return <Car size={size} color={color} />;
    case 'home':
      return <Home size={size} color={color} />;
    case 'heart':
      return <Heart size={size} color={color} />;
    case 'graduation':
      return <GraduationCap size={size} color={color} />;
    default:
      return <Target size={size} color={color} />;
  }
}

interface SavingsGoalFormModalProps {
  visible: boolean;
  editingGoal?: SavingsGoal | null;
  onClose: () => void;
}


const GOAL_LIGHT_ACCENTS: Record<string, string> = {
  '#A65B52': '#A9322C',
  '#B47A8C': '#8A4E63',
  '#94566A': '#8A4E63',
  '#9C7A4A': '#80603A',
  '#7C5F3A': '#80603A',
  '#5D7894': '#24536E',
  '#52708B': '#24536E',
  '#4F6478': '#24536E',
  '#4F726C': '#3A726A',
  '#7A6882': '#854F1A',
  '#3D7956': '#165E47',
  '#3F7A72': '#3A726A',
};

const GOAL_DARK_ACCENTS: Record<string, string> = {
  '#165E47': '#63C29B',
  '#52708B': '#74B0D1',
  '#5D7894': '#74B0D1',
  '#7A6882': '#E0A967',
  '#A9322C': '#E67A73',
  '#A65B52': '#E67A73',
  '#3A726A': '#B7DDD5',
  '#3F7A72': '#B7DDD5',
  '#7C5F3A': '#C4A46E',
  '#9C7A4A': '#C4A46E',
  '#5B5E7A': '#A9B0CE',
  '#24536E': '#74B0D1',
  '#4F6478': '#74B0D1',
  '#4F726C': '#B7DDD5',
  '#3D7956': '#63C29B',
  '#94566A': '#D8A6B4',
  '#B47A8C': '#D8A6B4',
};

export const SavingsGoalFormModal: React.FC<SavingsGoalFormModalProps> = ({
  visible,
  editingGoal = null,
  onClose,
}) => {
  const { settings, addSavingsGoal, editSavingsGoal, isSubmitting } =
    useVaultStore(
      useShallow((s) => ({
        settings: s.settings,
        addSavingsGoal: s.addSavingsGoal,
        editSavingsGoal: s.editSavingsGoal,
        isSubmitting: s.isSubmitting,
      }))
    );
  const isDark = settings.theme === 'dark';
  const theme = getThemeColors(isDark);
  const displayColor = (color: string): string => {
    const key = color.toUpperCase();
    return isDark
      ? GOAL_DARK_ACCENTS[key] ?? '#E0A967'
      : GOAL_LIGHT_ACCENTS[key] ?? color;
  };

  const [title, setTitle] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [targetValue, setTargetValue] = useState(0);
  const [savedInput, setSavedInput] = useState('');
  const [savedValue, setSavedValue] = useState(0);
  const [targetDateISO, setTargetDateISO] = useState<string>('');
  const [selectedIcon, setSelectedIcon] = useState<SavingsGoalIcon>('shield');
  const [selectedColor, setSelectedColor] = useState<string>('#165E47');
  const [showCalendar, setShowCalendar] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (visible) {
      setErrorMsg('');
      if (editingGoal) {
        setTitle(editingGoal.title);
        setTargetInput(String(editingGoal.targetAmount));
        setTargetValue(editingGoal.targetAmount);
        setSavedInput(String(editingGoal.savedAmount));
        setSavedValue(editingGoal.savedAmount);
        setTargetDateISO(editingGoal.targetDateISO || '');
        setSelectedIcon(editingGoal.icon);
        setSelectedColor(editingGoal.color);
      } else {
        setTitle('');
        setTargetInput('');
        setTargetValue(0);
        setSavedInput('0');
        setSavedValue(0);
        setTargetDateISO('');
        setSelectedIcon('shield');
        setSelectedColor('#165E47');
      }
    }
  }, [visible, editingGoal]);

  const handleSave = async () => {
    if (!title.trim()) {
      setErrorMsg('Please enter a goal name.');
      return;
    }
    if (targetValue <= 0) {
      setErrorMsg('Target amount must be greater than 0.');
      return;
    }
    setErrorMsg('');

    const payload = {
      title: title.trim(),
      targetAmount: targetValue,
      savedAmount: Math.max(0, savedValue),
      targetDateISO: targetDateISO || undefined,
      icon: selectedIcon,
      color: selectedColor,
    };

    try {
      if (editingGoal) {
        await editSavingsGoal(editingGoal.id, payload);
      } else {
        await addSavingsGoal(payload);
      }
      onClose();
    } catch {
      // handled in store
    }
  };

  const todayISO = getNowInNPT().isoDate;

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
          <View style={styles.headerRow}>
            <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
              {editingGoal ? 'Edit Savings Goal' : 'New Savings Goal'}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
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
            {/* Goal Title */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>
                Goal Name *
              </Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="e.g., Emergency Fund, New Phone, Vacation"
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.textInput,
                  {
                    backgroundColor: theme.inputBg,
                    color: theme.textPrimary,
                    borderColor: theme.border,
                  },
                ]}
              />
            </View>

            {/* Target Amount & Saved So Far */}
            <View style={styles.twoColRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Target ({settings.currency}) *
                </Text>
                <TextInput
                  value={targetInput}
                  onChangeText={(txt) => {
                    const { text, value } = sanitizeDecimalInput(txt);
                    setTargetInput(text);
                    setTargetValue(value);
                  }}
                  keyboardType="numeric"
                  placeholder="50000"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.textInput,
                    {
                      backgroundColor: theme.inputBg,
                      color: theme.textPrimary,
                      borderColor: theme.border,
                    },
                  ]}
                />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Saved So Far
                </Text>
                <TextInput
                  value={savedInput}
                  onChangeText={(txt) => {
                    const { text, value } = sanitizeDecimalInput(txt);
                    setSavedInput(text);
                    setSavedValue(value);
                  }}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.textInput,
                    {
                      backgroundColor: theme.inputBg,
                      color: theme.textPrimary,
                      borderColor: theme.border,
                    },
                  ]}
                />
              </View>
            </View>

            {/* Icon & Theme Preset */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>
                Icon & Color
              </Text>
              <View style={styles.presetsGrid}>
                {SAVINGS_GOAL_PRESETS.map((preset) => {
                  const active = selectedIcon === preset.icon;
                  return (
                    <TouchableOpacity
                      key={preset.icon}
                      onPress={() => {
                        setSelectedIcon(preset.icon);
                        setSelectedColor(preset.color);
                      }}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: active
                            ? `${displayColor(preset.color)}20`
                            : theme.inputBg,
                          borderColor: active
                            ? displayColor(preset.color)
                            : theme.border,
                        },
                      ]}
                    >
                      {renderGoalIcon(preset.icon, displayColor(preset.color), 17)}
                      <Text
                        style={[
                          styles.presetLabel,
                          {
                            color: active
                              ? displayColor(preset.color)
                              : theme.textSecondary,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {preset.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Optional Target Date */}
            <View style={styles.fieldGroup}>
              <View style={styles.dateLabelRow}>
                <Text
                  style={[
                    styles.label,
                    { color: theme.textSecondary, marginBottom: 0 },
                  ]}
                >
                  Target Date (Optional)
                </Text>
                {targetDateISO ? (
                  <TouchableOpacity onPress={() => setTargetDateISO('')}>
                    <Text style={[styles.clearDateText, { color: theme.expense }]}>Clear</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <TouchableOpacity
                onPress={() => setShowCalendar(true)}
                style={[
                  styles.pickerBtn,
                  {
                    backgroundColor: theme.inputBg,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Calendar size={16} color={displayColor(selectedColor)} />
                <Text
                  style={[
                    styles.pickerMainText,
                    {
                      color: targetDateISO
                        ? theme.textPrimary
                        : theme.textMuted,
                    },
                  ]}
                >
                  {targetDateISO
                    ? settings.preferredCalendar === 'BS'
                      ? `${formatBSDateNepali(adToBs(targetDateISO), false)} (${targetDateISO})`
                      : formatADDateFull(targetDateISO)
                    : 'No target date set (tap to choose)'}
                </Text>
              </TouchableOpacity>
            </View>

            {errorMsg ? (
              <Text style={[styles.errorText, { color: theme.expense }]}>{errorMsg}</Text>
            ) : null}

            <TouchableOpacity
              disabled={isSubmitting}
              onPress={handleSave}
              style={[
                styles.submitBtn,
                {
                  backgroundColor: displayColor(selectedColor),
                  opacity: isSubmitting ? 0.6 : 1,
                },
              ]}
            >
              <Check size={18} color={isDark ? '#0E0F12' : '#FFFFFF'} />
              <Text
                style={[
                  styles.submitBtnText,
                  { color: isDark ? '#0E0F12' : '#FFFFFF' },
                ]}
              >
                {editingGoal ? 'Update Goal' : 'Create Goal'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {showCalendar && (
          <NepaliCalendarModal
            visible={showCalendar}
            selectedDateISO={targetDateISO || todayISO}
            onSelectDate={(iso) => setTargetDateISO(iso)}
            onClose={() => setShowCalendar(false)}
            accentColor={displayColor(selectedColor)}
            title="Select Target Date"
          />
        )}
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
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 24,
    maxHeight: '90%',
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
    paddingBottom: 16,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  dateLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  clearDateText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#A9322C',
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 46,
    fontSize: 14,
  },
  presetsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    width: '23%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  presetLabel: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  pickerMainText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  errorText: {
    color: '#A9322C',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 10,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 4,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
