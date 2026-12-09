import { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, Pencil, Plus, RotateCcw, X } from 'lucide-react-native';
import { ThemeColors } from '../../theme/colors';

interface CategorySelectorProps {
  presets: readonly string[];
  defaultPresets?: readonly string[];
  value: string;
  onChange: (value: string) => void;
  onSaveList?: (nextList: string[]) => void;
  activeColor: string;
  onActiveColor?: string;
  theme: ThemeColors;
  label?: string;
  singularLabel?: string;
  error?: string;
  placeholder?: string;
}

/**
 * Reusable pill selector with "+ Custom" one-off entry and an inline "Edit" mode
 * to add, rename, remove, or reset saved categories and payment methods.
 */
export function CategorySelector({
  presets,
  defaultPresets,
  value,
  onChange,
  onSaveList,
  activeColor,
  onActiveColor = '#FFFFFF',
  theme,
  label = 'Category *',
  singularLabel = 'category',
  error,
  placeholder = 'Enter custom category...',
}: CategorySelectorProps) {
  const [customMode, setCustomMode] = useState(
    () => Boolean(value && !presets.includes(value))
  );
  const [editingList, setEditingList] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draftText, setDraftText] = useState('');

  useEffect(() => {
    if (value && !presets.includes(value)) {
      setCustomMode(true);
    } else if (presets.includes(value)) {
      setCustomMode(false);
    }
  }, [value, presets]);

  const isCustomSelected =
    !editingList && (customMode || Boolean(value && !presets.includes(value)));

  const handleToggleEdit = () => {
    setEditingList((prev) => !prev);
    setEditingIndex(null);
    setDraftText('');
  };

  const handleCommitDraft = () => {
    if (!onSaveList) return;
    const trimmed = draftText.trim();
    if (!trimmed) return;

    if (editingIndex !== null && presets[editingIndex]) {
      const oldName = presets[editingIndex];
      const duplicate = presets.some(
        (item, idx) =>
          idx !== editingIndex && item.toLowerCase() === trimmed.toLowerCase()
      );
      if (duplicate) return;

      const nextList = presets.map((item, idx) =>
        idx === editingIndex ? trimmed : item
      );
      onSaveList(nextList);
      if (value === oldName) {
        onChange(trimmed);
      }
      setEditingIndex(null);
      setDraftText('');
      return;
    }

    const existing = presets.find(
      (item) => item.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      onChange(existing);
      setDraftText('');
      return;
    }

    const nextList = [...presets, trimmed];
    onSaveList(nextList);
    onChange(trimmed);
    setCustomMode(false);
    setDraftText('');
  };

  const handleRemovePreset = (idx: number) => {
    if (!onSaveList || presets.length <= 1) return;
    const removed = presets[idx];
    const nextList = presets.filter((_, i) => i !== idx);
    onSaveList(nextList);
    if (value === removed && nextList[0]) {
      onChange(nextList[0]);
    }
    if (editingIndex === idx) {
      setEditingIndex(null);
      setDraftText('');
    }
  };

  const handleResetDefaults = () => {
    if (!onSaveList || !defaultPresets || defaultPresets.length === 0) return;
    const nextList = [...defaultPresets];
    onSaveList(nextList);
    if (!nextList.includes(value)) {
      onChange(nextList[0]);
    }
    setEditingIndex(null);
    setDraftText('');
  };

  return (
    <View style={styles.fieldGroup}>
      <View style={styles.headerRow}>
        <Text style={[styles.label, { color: theme.textSecondary }]}>{label}</Text>
        {onSaveList && (
          <View style={styles.headerActions}>
            {editingList && defaultPresets && (
              <TouchableOpacity
                onPress={handleResetDefaults}
                hitSlop={6}
                style={[
                  styles.editBtn,
                  {
                    backgroundColor: theme.inputBg,
                    borderColor: theme.border,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Reset ${singularLabel} list`}
              >
                <RotateCcw size={11} color={theme.textSecondary} />
                <Text style={[styles.editBtnText, { color: theme.textSecondary }]}>
                  Reset
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={handleToggleEdit}
              hitSlop={6}
              style={[
                styles.editBtn,
                {
                  backgroundColor: editingList ? activeColor : theme.inputBg,
                  borderColor: editingList ? activeColor : theme.border,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                editingList ? `Done editing ${singularLabel}s` : `Edit ${singularLabel}s`
              }
            >
              {editingList ? (
                <Check size={11} color={onActiveColor} />
              ) : (
                <Pencil size={11} color={theme.textSecondary} />
              )}
              <Text
                style={[
                  styles.editBtnText,
                  { color: editingList ? onActiveColor : theme.textSecondary },
                ]}
              >
                {editingList ? 'Done' : 'Edit'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.chipsWrap}>
        {presets.map((cat, idx) => {
          const isBeingRenamed = editingList && editingIndex === idx;
          const selected = !editingList && !isCustomSelected && value === cat;

          return (
            <View
              key={`${cat}_${idx}`}
              style={[
                styles.chip,
                editingList && styles.editableChip,
                {
                  backgroundColor:
                    selected || isBeingRenamed ? activeColor : theme.inputBg,
                  borderColor:
                    selected || isBeingRenamed ? activeColor : theme.border,
                },
              ]}
            >
              <TouchableOpacity
                onPress={() => {
                  if (editingList) {
                    setEditingIndex(idx);
                    setDraftText(cat);
                  } else {
                    setCustomMode(false);
                    onChange(cat);
                  }
                }}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color:
                        selected || isBeingRenamed
                          ? onActiveColor
                          : theme.textPrimary,
                    },
                  ]}
                >
                  {cat}
                </Text>
              </TouchableOpacity>

              {editingList && presets.length > 1 && (
                <TouchableOpacity
                  onPress={() => handleRemovePreset(idx)}
                  hitSlop={6}
                  style={styles.removeBadge}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${cat}`}
                >
                  <X
                    size={12}
                    color={isBeingRenamed ? onActiveColor : theme.textMuted}
                  />
                </TouchableOpacity>
              )}
            </View>
          );
        })}

        {!editingList && (
          <TouchableOpacity
            onPress={() => {
              setCustomMode(true);
              if (presets.includes(value)) {
                onChange('');
              }
            }}
            style={[
              styles.chip,
              styles.customChip,
              {
                backgroundColor: isCustomSelected ? activeColor : theme.inputBg,
                borderColor: isCustomSelected ? activeColor : theme.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Custom ${singularLabel}`}
          >
            <Plus
              size={13}
              color={isCustomSelected ? onActiveColor : theme.textSecondary}
            />
            <Text
              style={[
                styles.chipText,
                { color: isCustomSelected ? onActiveColor : theme.textPrimary },
              ]}
            >
              Custom
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {editingList && (
        <View style={styles.editBarRow}>
          <TextInput
            value={draftText}
            onChangeText={setDraftText}
            placeholder={
              editingIndex !== null
                ? `Rename "${presets[editingIndex]}"...`
                : `Add new ${singularLabel}...`
            }
            placeholderTextColor={theme.textMuted}
            maxLength={32}
            autoCapitalize="words"
            onSubmitEditing={handleCommitDraft}
            style={[
              styles.editInput,
              {
                backgroundColor: theme.inputBg,
                borderColor: activeColor,
                color: theme.textPrimary,
              },
            ]}
          />
          <TouchableOpacity
            onPress={handleCommitDraft}
            style={[styles.editActionBtn, { backgroundColor: activeColor }]}
            accessibilityRole="button"
            accessibilityLabel={
              editingIndex !== null ? 'Save rename' : `Add ${singularLabel}`
            }
          >
            {editingIndex !== null ? (
              <Check size={16} color={onActiveColor} />
            ) : (
              <Plus size={16} color={onActiveColor} />
            )}
          </TouchableOpacity>
          {editingIndex !== null && (
            <TouchableOpacity
              onPress={() => {
                setEditingIndex(null);
                setDraftText('');
              }}
              style={[
                styles.editActionBtn,
                {
                  backgroundColor: theme.inputBg,
                  borderWidth: 1,
                  borderColor: theme.border,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Cancel rename"
            >
              <X size={15} color={theme.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {isCustomSelected && (
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={theme.textMuted}
          maxLength={32}
          autoCapitalize="words"
          style={[
            styles.customInput,
            {
              backgroundColor: theme.inputBg,
              borderColor: error ? theme.expense : activeColor,
              color: theme.textPrimary,
            },
          ]}
        />
      )}

      {!!error && (
        <Text style={[styles.errorText, { color: theme.expense }]}>{error}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fieldGroup: {
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  editBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  editableChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 9,
  },
  removeBadge: {
    paddingLeft: 2,
  },
  customChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderStyle: 'dashed',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  editBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  editInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 9,
    fontSize: 13.5,
    fontWeight: '600',
  },
  editActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customInput: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
  },
  errorText: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '600',
  },
});
