import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Bell,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Repeat,
  Vibrate,
  Volume2,
  X,
} from 'lucide-react-native';
import {
  REMINDER_ALERT_MODES,
  REMINDER_CATEGORIES,
  REMINDER_PRIORITIES,
  REMINDER_WEEKDAYS,
  ReminderAlertMode,
  ReminderItem,
  ReminderPriority,
  ReminderRecurrence,
  WeekdayRecurrenceKey,
  parseRecurrenceWeekdays,
  reminderSchema,
} from '../../types';
import { useShallow } from 'zustand/react/shallow';
import { useVaultStore } from '../../store/useVaultStore';
import { getSectionPalette, getThemeColors } from '../../theme/colors';
import { LAYOUT } from '../../theme/layout';
import {
  adToBs,
  formatADDateFull,
  formatBSDateNepali,
  formatTimeString,
  getNowInNPT,
} from '../../utils/nepaliDate';
import { CategorySelector } from '../ui/CategorySelector';
import { NepaliCalendarModal } from './NepaliCalendarModal';
import { TimePickerModal } from './TimePickerModal';
import { promptAlarmAndBatterySetupIfNeeded } from '../../utils/notifications';

interface ReminderFormModalProps {
  visible: boolean;
  editingReminder?: ReminderItem | null;
  initialDateISO?: string;
  onClose: () => void;
}

interface ReminderFormValues {
  title: string;
  description: string;
  dateISO: string;
  timeString: string;
  priority: ReminderPriority;
  category: string;
  recurrence: ReminderRecurrence;
  alertMode?: ReminderAlertMode;
}

function getUpcomingNPTTimeString(): string {
  const now = getNowInNPT();
  const totalMins = now.hours * 60 + now.minutes + 5;
  const rounded = (Math.ceil(totalMins / 5) * 5) % 1440;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const ReminderFormModal: React.FC<ReminderFormModalProps> = ({
  visible,
  editingReminder = null,
  initialDateISO,
  onClose,
}) => {
  const { settings, updateSettings, addReminder, editReminder, isSubmitting } =
    useVaultStore(
      useShallow((s) => ({
        settings: s.settings,
        updateSettings: s.updateSettings,
        addReminder: s.addReminder,
        editReminder: s.editReminder,
        isSubmitting: s.isSubmitting,
      }))
    );
  const reminderCategories =
    settings.customCategories?.reminder ?? REMINDER_CATEGORIES;
  const isDark = settings.theme === 'dark';
  const theme = getThemeColors(isDark);
  const palette = getSectionPalette('reminders', isDark);

  const [showCalendar, setShowCalendar] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);

  const npt = getNowInNPT();

  const {
    control,
    handleSubmit,
    setValue,
    getValues,
    watch,
    reset,
    formState: { errors },
  } = useForm<ReminderFormValues>({
    resolver: zodResolver(reminderSchema),
    defaultValues: {
      title: '',
      description: '',
      dateISO: initialDateISO || npt.isoDate,
      timeString: getUpcomingNPTTimeString(),
      priority: 'Medium',
      category: REMINDER_CATEGORIES[0],
      recurrence: 'none',
      alertMode: 'both',
    },
  });

  const currentDateISO = watch('dateISO');
  const currentTime = watch('timeString');
  const currentPriority = watch('priority');
  const currentCategory = watch('category');
  const currentRecurrence = watch('recurrence');
  const currentAlertMode = watch('alertMode') || 'both';

  useEffect(() => {
    if (visible) {
      if (editingReminder) {
        reset({
          title: editingReminder.title,
          description: editingReminder.description || '',
          dateISO: editingReminder.dateISO,
          timeString: editingReminder.timeString,
          priority: editingReminder.priority,
          category: editingReminder.category,
          recurrence: editingReminder.recurrence,
          alertMode: editingReminder.alertMode || 'both',
        });
        setShowMoreOptions(Boolean(editingReminder.description?.trim()));
      } else {
        reset({
          title: '',
          description: '',
          dateISO: initialDateISO || getNowInNPT().isoDate,
          timeString: getUpcomingNPTTimeString(),
          priority: 'Medium',
          category: REMINDER_CATEGORIES[0],
          recurrence: 'none',
          alertMode: 'both',
        });
        setShowMoreOptions(false);
      }
    }
  }, [visible, editingReminder, initialDateISO, reset]);

  const onSubmit = async (values: ReminderFormValues) => {
    try {
      if (editingReminder) {
        await editReminder(editingReminder.id, values);
      } else {
        await addReminder(values);
      }
      onClose();
      if (settings.notificationsEnabled) {
        void promptAlarmAndBatterySetupIfNeeded();
      }
    } catch {
      // handled in store
    }
  };

  const bsDate = useMemo(
    () => adToBs(currentDateISO || npt.isoDate),
    [currentDateISO, npt.isoDate]
  );
  const selectedWeekdays = useMemo(
    () => parseRecurrenceWeekdays(currentRecurrence),
    [currentRecurrence]
  );
  const hasRepeatDays = selectedWeekdays.length > 0;
  const isEveryDaySelected = selectedWeekdays.length === REMINDER_WEEKDAYS.length;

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
            <View style={styles.titleRow}>
              <Bell size={18} color={palette.accent} />
              <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
                {editingReminder ? 'Edit Reminder' : 'Create Reminder'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close reminder form"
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
            {/* Reminder Title */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>
                Reminder Title *
              </Text>
              <Controller
                control={control}
                name="title"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    value={value}
                    onChangeText={onChange}
                    placeholder="e.g., Pay NEA Electricity Bill, Renew Insurance"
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

            {/* Nepali Date (hidden when Repeat Days are selected) & NPT Time Row */}
            <View style={styles.twoColRow}>
              {!hasRepeatDays && (
                <View style={{ flex: 1.35 }}>
                  <Text style={[styles.label, { color: theme.textSecondary }]}>
                    Date (BS / AD) *
                  </Text>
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
                    <Calendar size={16} color={palette.accent} />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.pickerMainText,
                          { color: theme.textPrimary },
                        ]}
                        numberOfLines={1}
                      >
                        {settings.preferredCalendar === 'BS'
                          ? formatBSDateNepali(bsDate, false)
                          : formatADDateFull(
                              currentDateISO || getNowInNPT().isoDate
                            )}
                      </Text>
                      <Text
                        style={[
                          styles.pickerSubText,
                          { color: theme.textMuted },
                        ]}
                      >
                        {currentDateISO}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </View>
              )}

              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  {settings.preferredCalendar === 'BS' ? 'Time (NPT) *' : 'Time *'}
                </Text>
                <TouchableOpacity
                  onPress={() => setShowTimePicker(true)}
                  style={[
                    styles.pickerBtn,
                    {
                      backgroundColor: theme.inputBg,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Clock size={16} color={palette.accent} />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.pickerMainText,
                        { color: theme.textPrimary },
                      ]}
                    >
                      {formatTimeString(currentTime, settings.timeFormat)}
                    </Text>
                    <Text
                      style={[styles.pickerSubText, { color: theme.textMuted }]}
                    >
                      Asia/Kathmandu
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>

            {/* Priority Level */}
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>
                Priority *
              </Text>
              <View style={styles.priorityRow}>
                {REMINDER_PRIORITIES.map((p) => {
                  const selected = currentPriority === p.label;
                  const priorityColor = isDark
                    ? p.label === 'High'
                      ? '#E67A73'
                      : p.label === 'Medium'
                        ? '#D8B77E'
                        : '#74B0D1'
                    : p.color;
                  return (
                    <TouchableOpacity
                      key={p.label}
                      onPress={() => setValue('priority', p.label)}
                      style={[
                        styles.priorityBtn,
                        {
                          backgroundColor: selected
                            ? priorityColor
                            : theme.inputBg,
                          borderColor: selected ? priorityColor : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.priorityBtnText,
                          { color: selected ? palette.onAccent : theme.textPrimary },
                        ]}
                      >
                        {p.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Alert Mode: Alarm & Vibrate */}
            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Volume2 size={13} color={theme.textSecondary} />
                <Text
                  style={[
                    styles.label,
                    { color: theme.textSecondary, marginBottom: 0 },
                  ]}
                >
                  Alert Mode (Alarm & Vibrate) *
                </Text>
              </View>
              <View style={styles.priorityRow}>
                {REMINDER_ALERT_MODES.map((mode) => {
                  const selected = currentAlertMode === mode.key;
                  const iconColor = selected ? palette.onAccent : palette.accent;
                  return (
                    <TouchableOpacity
                      key={mode.key}
                      onPress={() => {
                        setValue('alertMode', mode.key, {
                          shouldValidate: true,
                        });
                        if (
                          mode.key === 'vibrate' ||
                          mode.key === 'both'
                        ) {
                          try {
                            Vibration.vibrate([0, 200, 100, 300]);
                          } catch {
                            // Ignore on devices without vibrator
                          }
                        }
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${mode.label} (${mode.sublabel})`}
                      style={[
                        styles.priorityBtn,
                        {
                          backgroundColor: selected
                            ? palette.accent
                            : theme.inputBg,
                          borderColor: selected ? palette.accent : theme.border,
                          paddingHorizontal: 6,
                          paddingVertical: 9,
                          gap: 3,
                        },
                      ]}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        {mode.key === 'alarm' ? (
                          <Volume2 size={14} color={iconColor} />
                        ) : mode.key === 'vibrate' ? (
                          <Vibrate size={14} color={iconColor} />
                        ) : (
                          <Bell size={14} color={iconColor} />
                        )}
                        <Text
                          style={[
                            styles.priorityBtnText,
                            {
                              fontSize: 12,
                              color: selected ? '#FFFFFF' : theme.textPrimary,
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {mode.label}
                        </Text>
                      </View>
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '600',
                          color: selected
                            ? 'rgba(255,255,255,0.86)'
                            : theme.textMuted,
                        }}
                        numberOfLines={1}
                      >
                        {mode.sublabel}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Recurrence (Days of the Week) */}
            <View style={styles.fieldGroup}>
              <View
                style={[
                  styles.labelRow,
                  { justifyContent: 'space-between' },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Repeat size={13} color={theme.textSecondary} />
                  <Text style={[styles.label, { color: theme.textSecondary, marginBottom: 0 }]}>
                    Repeat Days
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() =>
                    setValue(
                      'recurrence',
                      isEveryDaySelected
                        ? 'none'
                        : REMINDER_WEEKDAYS.map((d) => d.key).join(',')
                    )
                  }
                  hitSlop={8}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 8,
                    backgroundColor: isEveryDaySelected
                      ? palette.accentSoft
                      : theme.inputBg,
                    borderWidth: 1,
                    borderColor: isEveryDaySelected
                      ? palette.accent
                      : theme.border,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11.5,
                      fontWeight: '700',
                      color: palette.accentText,
                    }}
                  >
                    {isEveryDaySelected ? 'Clear' : 'Every Day'}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.chipsWrap}>
                {REMINDER_WEEKDAYS.map((day) => {
                  const selected = selectedWeekdays.includes(day.key);
                  const handleToggleDay = (key: WeekdayRecurrenceKey) => {
                    const liveDays = parseRecurrenceWeekdays(
                      getValues('recurrence')
                    );
                    const isCurrentlySelected = liveDays.includes(key);
                    const nextDays = isCurrentlySelected
                      ? liveDays.filter((d) => d !== key)
                      : REMINDER_WEEKDAYS.filter(
                        (d) => liveDays.includes(d.key) || d.key === key
                      ).map((d) => d.key);
                    setValue(
                      'recurrence',
                      nextDays.length > 0 ? nextDays.join(',') : 'none'
                    );
                  };
                  return (
                    <TouchableOpacity
                      key={day.key}
                      onPress={() => handleToggleDay(day.key)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={`Repeat on ${day.label}`}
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
                          { color: selected ? palette.onAccent : theme.textPrimary },
                        ]}
                      >
                        {day.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Category with + Custom & Edit mode */}
            <CategorySelector
              presets={reminderCategories}
              defaultPresets={REMINDER_CATEGORIES}
              value={currentCategory}
              onChange={(cat) => setValue('category', cat, { shouldValidate: true })}
              onSaveList={(nextList) =>
                void updateSettings({
                  customCategories: {
                    ...(settings.customCategories || {}),
                    reminder: nextList,
                  },
                })
              }
              activeColor={palette.accent}
              onActiveColor={palette.onAccent}
              theme={theme}
              error={errors.category?.message}
            />

            {/* Collapsible Notes */}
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
                Notes (Optional)
              </Text>
              {showMoreOptions ? (
                <ChevronUp size={16} color={theme.textSecondary} />
              ) : (
                <ChevronDown size={16} color={theme.textSecondary} />
              )}
            </TouchableOpacity>

            {showMoreOptions && (
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>
                Description & Notes
              </Text>
              <Controller
                control={control}
                name="description"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    value={value}
                    onChangeText={onChange}
                    placeholder="Additional details for the Android notification..."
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
            )}

            <TouchableOpacity
              disabled={isSubmitting}
              onPress={() => {
                handleSubmit(onSubmit)();
              }}
              style={[
                styles.submitBtn,
                {
                  backgroundColor: palette.accent,
                  opacity: isSubmitting ? 0.6 : 1,
                },
              ]}
            >
              <Check size={18} color={palette.onAccent} />
              <Text style={[styles.submitBtnText, { color: palette.onAccent }]}>
                {editingReminder ? 'Update Reminder' : 'Schedule Reminder'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {showCalendar && (
          <NepaliCalendarModal
            visible={showCalendar}
            selectedDateISO={currentDateISO || npt.isoDate}
            onSelectDate={(iso) => setValue('dateISO', iso)}
            onClose={() => setShowCalendar(false)}
            accentColor={palette.accent}
            title="Select Reminder Date"
          />
        )}

        {showTimePicker && (
          <TimePickerModal
            visible={showTimePicker}
            value24={currentTime}
            onSelectTime={(t) => setValue('timeString', t)}
            onClose={() => setShowTimePicker(false)}
            accentColor={palette.accent}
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  fieldGroup: {
    marginBottom: 14,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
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
    minHeight: 72,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  pickerMainText: {
    fontSize: 13,
    fontWeight: '700',
  },
  pickerSubText: {
    fontSize: 10,
  },
  priorityRow: {
    flexDirection: 'row',
    gap: 10,
  },
  priorityBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  priorityBtnText: {
    fontSize: 13,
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
});
