import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  History,
  MapPin,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import { useVaultStore } from '../../store/useVaultStore';
import { getSectionPalette, getThemeColors } from '../../theme/colors';
import { LAYOUT } from '../../theme/layout';
import { formatCurrency } from '../../utils/currency';
import { adToBs, formatADDateFull, formatBSDateNepali } from '../../utils/nepaliDate';
import { ITEM_STATUSES, ItemStatus, PersonalItem } from '../../types';
import { ItemFormModal } from '../../components/modals/ItemFormModal';
import {
  CardWithHeader,
  CurrencyDisplayer,
} from '../../components/finance/FinanceDisplay';
import { CategoryDonutChart } from '../../components/finance/FinanceCharts';
import { HeroCard } from '../../components/ui/HeroCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { PhotoPreviewModal } from '../../components/modals/PhotoPreviewModal';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';

function getStatusBadgeColors(
  isDark: boolean
): Record<ItemStatus, { bg: string; text: string }> {
  if (isDark) {
    return {
      Owned: { bg: 'rgba(201, 227, 210, 0.14)', text: '#4CC38A' },
      Borrowed: { bg: 'rgba(216, 183, 126, 0.14)', text: '#C4A46E' },
      Lent: { bg: 'rgba(224, 163, 154, 0.14)', text: '#C9A084' },
      Sold: { bg: 'rgba(195, 216, 233, 0.14)', text: '#5EA8D6' },
      Returned: { bg: 'rgba(154, 158, 149, 0.16)', text: '#C9CEC4' },
    };
  }
  return {
    Owned: { bg: 'rgba(74, 112, 91, 0.10)', text: '#4A705B' },
    Borrowed: { bg: 'rgba(124, 95, 58, 0.10)', text: '#7C5F3A' },
    Lent: { bg: 'rgba(124, 82, 61, 0.10)', text: '#7C523D' },
    Sold: { bg: 'rgba(79, 100, 120, 0.10)', text: '#1C5D7A' },
    Returned: { bg: 'rgba(109, 112, 105, 0.10)', text: '#555950' },
  };
}

export default function ItemTrackerScreen() {
  const { settings, items, itemHistory, removeItem } = useVaultStore(
    useShallow((s) => ({
      settings: s.settings,
      items: s.items,
      itemHistory: s.itemHistory,
      removeItem: s.removeItem,
    }))
  );
  const isDark = settings.theme === 'dark';
  const privateMode = Boolean(settings.privateMode);
  const theme = getThemeColors(isDark);
  const palette = getSectionPalette('items', isDark);

  const [statusFilter, setStatusFilter] = useState<'All' | ItemStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 120);
  const [formVisible, setFormVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<PersonalItem | null>(null);
  const [historyItem, setHistoryItem] = useState<PersonalItem | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{
    uri: string;
    title: string;
  } | null>(null);

  const stats = useMemo(() => {
    const totalItems = items.length;
    const totalUnits = items.reduce((acc, i) => acc + (i.quantity || 1), 0);
    const totalValue = items.reduce(
      (acc, i) => acc + (i.purchasePrice || 0) * (i.quantity || 1),
      0
    );
    const lentCount = items.filter((i) => i.status === 'Lent').length;
    const borrowedCount = items.filter((i) => i.status === 'Borrowed').length;
    return { totalItems, totalUnits, totalValue, lentCount, borrowedCount };
  }, [items]);

  // Asset valuation distribution by category for Donut Chart
  const assetCategoryDistribution = useMemo(() => {
    const map: Record<string, number> = {};
    for (const i of items) {
      const val = (i.purchasePrice || 0) * (i.quantity || 1);
      if (val > 0) {
        map[i.category] = (map[i.category] || 0) + val;
      }
    }
    return Object.entries(map)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (debouncedSearch.trim()) {
        const q = debouncedSearch.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.location.toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, statusFilter, debouncedSearch]);

  const selectedItemLogs = useMemo(() => {
    if (!historyItem) return [];
    return itemHistory.filter((h) => h.itemId === historyItem.id);
  }, [itemHistory, historyItem]);

  const handleDelete = (item: PersonalItem) => {
    Alert.alert(
      'Delete Item',
      `Remove "${item.name}" and its history from VAULT?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => removeItem(item.id),
        },
      ]
    );
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: palette.background }]}
      edges={['top']}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1, marginRight: 10 }}>
            <Text style={[styles.screenTitle, { color: palette.accentText }]}>
              Items
            </Text>
            <Text
              style={[styles.screenSubtitle, { color: theme.textSecondary }]}
              numberOfLines={1}
            >
              Personal assets & lending
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              setEditingItem(null);
              setFormVisible(true);
            }}
            style={[styles.addBtn, { backgroundColor: palette.accent }]}
          >
            <Plus size={15} color={palette.onAccent} strokeWidth={1.8} />
            <Text style={[styles.addBtnText, { color: palette.onAccent }]}>
              Add
            </Text>
          </TouchableOpacity>
        </View>

        {/* Asset Portfolio Hero Card */}
        <HeroCard isDark={isDark}>
          <View style={styles.summaryTopRow}>
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.summaryLabel,
                  { color: theme.textMuted },
                ]}
              >
                ASSET VALUATION
              </Text>
              <CurrencyDisplayer
                amount={stats.totalValue}
                currency={settings.currency}
                isDark={isDark}
                privateMode={privateMode}
                size="xl"
                color={theme.textPrimary}
              />
            </View>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: theme.surfaceContainerHigh, borderColor: theme.border },
              ]}
            >
              <Package size={20} color={theme.textSecondary} />
            </View>
          </View>

          <View style={styles.metricsRow}>
            <View
              style={[
                styles.metricBox,
                !isDark && {
                  backgroundColor: theme.surfaceContainerHigh,
                  borderWidth: 1,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.metricNum,
                  { color: theme.textPrimary },
                ]}
              >
                {stats.totalUnits}
              </Text>
              <Text
                style={[
                  styles.metricText,
                  { color: theme.textMuted },
                ]}
              >
                Units
              </Text>
            </View>

            <View
              style={[
                styles.metricBox,
                !isDark && {
                  backgroundColor: theme.surfaceContainerHigh,
                  borderWidth: 1,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.metricNum,
                  { color: theme.textPrimary },
                ]}
              >
                {stats.lentCount}
              </Text>
              <Text
                style={[
                  styles.metricText,
                  { color: theme.textMuted },
                ]}
              >
                Lent
              </Text>
            </View>

            <View
              style={[
                styles.metricBox,
                !isDark && {
                  backgroundColor: theme.surfaceContainerHigh,
                  borderWidth: 1,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.metricNum,
                  { color: theme.textPrimary },
                ]}
              >
                {stats.borrowedCount}
              </Text>
              <Text
                style={[
                  styles.metricText,
                  { color: theme.textMuted },
                ]}
              >
                Borrowed
              </Text>
            </View>
          </View>
        </HeroCard>

        {/* Asset Valuation Contribution Donut Card (Only shown when valued items exist) */}
        {assetCategoryDistribution.length > 0 && (
          <CardWithHeader
            title="Valuation by Category"
            subtitle="Portfolio share across personal item categories"
            isDark={isDark}
            accentColor={palette.accent}
          >
            <CategoryDonutChart
              items={assetCategoryDistribution}
              currency={settings.currency}
              isDark={isDark}
              privateMode={privateMode}
              emptyText="Add item valuations to view portfolio breakdown."
            />
          </CardWithHeader>
        )}

        {/* Search Input */}
        <View
          style={[
            styles.searchBar,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <Search size={18} color={theme.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search items by name, category, location..."
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
            accessibilityLabel="Search personal items"
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Clear item search"
              hitSlop={8}
            >
              <X size={16} color={theme.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Status Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {(['All', ...ITEM_STATUSES] as const).map((st) => {
            const active = statusFilter === st;
            return (
              <TouchableOpacity
                key={st}
                onPress={() => setStatusFilter(st)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? palette.accent : theme.card,
                    borderColor: active ? palette.accent : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? palette.onAccent : theme.textPrimary },
                  ]}
                >
                  {st}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Items List */}
        {filteredItems.length === 0 ? (
          (() => {
            const hasFilters =
              searchQuery.trim().length > 0 || statusFilter !== 'All';
            return (
              <EmptyState
                isDark={isDark}
                icon={<Package size={22} color={palette.accent} />}
                accentColor={palette.accent}
                title={hasFilters ? 'No matching items' : 'No items yet'}
                subtitle={
                  hasFilters
                    ? 'Try clearing your search or status filter.'
                    : 'Track electronics, books, documents, or lent belongings.'
                }
                actionLabel={hasFilters ? 'Reset Filters' : 'Add Item'}
                onAction={() => {
                  if (hasFilters) {
                    setSearchQuery('');
                    setStatusFilter('All');
                  } else {
                    setEditingItem(null);
                    setFormVisible(true);
                  }
                }}
              />
            );
          })()
        ) : (
          filteredItems.map((item) => {
            const badge =
              getStatusBadgeColors(isDark)[item.status] ??
              getStatusBadgeColors(isDark).Owned;
            const bs = adToBs(item.purchaseDateISO);
            return (
              <View
                key={item.id}
                style={[
                  styles.itemCard,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <TouchableOpacity
                  activeOpacity={0.78}
                  onPress={() => {
                    setEditingItem(item);
                    setFormVisible(true);
                  }}
                  style={styles.itemTopRow}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${item.name}`}
                >
                  {item.imageUri ? (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() =>
                        setPreviewPhoto({
                          uri: item.imageUri,
                          title: item.name,
                        })
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Preview photo for ${item.name}`}
                    >
                      <Image
                        source={{ uri: item.imageUri }}
                        style={styles.itemImage}
                      />
                    </TouchableOpacity>
                  ) : (
                    <View
                      style={[
                        styles.itemPlaceholder,
                        { backgroundColor: palette.accentSoft },
                      ]}
                    >
                      <Package size={22} color={palette.accent} />
                    </View>
                  )}

                  <View style={{ flex: 1 }}>
                    <View style={styles.nameBadgeRow}>
                      <Text
                        style={[styles.itemName, { color: theme.textPrimary }]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: badge.bg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeText,
                            { color: badge.text },
                          ]}
                        >
                          {item.status}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={[
                        styles.itemCategory,
                        { color: theme.textMuted },
                      ]}
                    >
                      {item.category} • Qty: {item.quantity}
                    </Text>

                    <View style={styles.locationRow}>
                      <MapPin size={12} color={palette.accent} />
                      <Text
                        style={[
                          styles.locationText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {item.location}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>

                {item.description ? (
                  <Text
                    style={[
                      styles.itemDescription,
                      { color: theme.textSecondary },
                    ]}
                  >
                    {item.description}
                  </Text>
                ) : null}

                <View
                  style={[
                    styles.itemFooterRow,
                    { borderTopColor: theme.divider },
                  ]}
                >
                  <View>
                    <Text
                      style={[styles.itemPrice, { color: theme.textPrimary }]}
                    >
                      {formatCurrency(
                        item.purchasePrice,
                        settings.currency,
                        false,
                        privateMode
                      )}
                    </Text>
                    <Text
                      style={[styles.itemDate, { color: theme.textMuted }]}
                    >
                      {settings.preferredCalendar === 'BS'
                        ? `${formatBSDateNepali(bs, false)} (${item.purchaseDateISO})`
                        : formatADDateFull(item.purchaseDateISO)}
                    </Text>
                  </View>

                  <View style={styles.actionBtnsGroup}>
                    <TouchableOpacity
                      onPress={() => setHistoryItem(item)}
                      style={[
                        styles.actionPillBtn,
                        { backgroundColor: theme.surfaceContainerHigh },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`View history for ${item.name}`}
                    >
                      <History size={13} color={palette.accentText} />
                      <Text
                        style={[
                          styles.actionPillText,
                          { color: palette.accentText },
                        ]}
                      >
                        History
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handleDelete(item)}
                      style={[
                        styles.iconBtn,
                        { backgroundColor: theme.expenseBg },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${item.name}`}
                      hitSlop={10}
                    >
                      <Trash2 size={15} color={theme.expense} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Add / Edit Item Modal */}
      {formVisible && (
        <ItemFormModal
          visible={formVisible}
          editingItem={editingItem}
          onClose={() => {
            setFormVisible(false);
            setEditingItem(null);
          }}
        />
      )}

      {/* Item History Modal */}
      <Modal
        visible={Boolean(historyItem)}
        transparent
        animationType="fade"
        onRequestClose={() => setHistoryItem(null)}
      >
        <Pressable
          style={[
            styles.modalOverlay,
            { backgroundColor: theme.modalOverlay },
          ]}
          onPress={() => setHistoryItem(null)}
        >
          <Pressable
            style={[
              styles.historyCard,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.historyHeader}>
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.historyTitle, { color: theme.textPrimary }]}
                >
                  Item History Log
                </Text>
                <Text
                  style={[
                    styles.historySubtitle,
                    { color: theme.textMuted },
                  ]}
                >
                  {historyItem?.name}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setHistoryItem(null)}>
                <X size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 320 }}>
              {selectedItemLogs.length === 0 ? (
                <Text
                  style={[styles.emptySub, { color: theme.textMuted, padding: 16 }]}
                >
                  No history entries recorded yet.
                </Text>
              ) : (
                selectedItemLogs.map((log) => {
                  const datePart = log.timestamp.slice(0, 10);
                  const bs = adToBs(datePart);
                  return (
                    <View
                      key={log.id}
                      style={[
                        styles.historyLogRow,
                        { borderBottomColor: theme.divider },
                      ]}
                    >
                      <View
                        style={[
                          styles.timelineDot,
                          { backgroundColor: palette.accent },
                        ]}
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.logAction,
                            { color: theme.textPrimary },
                          ]}
                        >
                          {log.action}
                        </Text>
                        <Text
                          style={[
                            styles.logNote,
                            { color: theme.textSecondary },
                          ]}
                        >
                          {log.note}
                        </Text>
                        <Text
                          style={[styles.logTime, { color: theme.textMuted }]}
                        >
                          {settings.preferredCalendar === 'BS'
                            ? `${formatBSDateNepali(bs, false)} (${datePart})`
                            : formatADDateFull(datePart)}
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <PhotoPreviewModal
        uri={previewPhoto?.uri ?? null}
        title={previewPhoto?.title}
        onClose={() => setPreviewPhoto(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    maxWidth: LAYOUT.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 22,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  screenSubtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 2,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  summaryCard: {
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    marginBottom: 12,
    elevation: 4,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 11,
  },
  summaryLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.9,
    marginBottom: 6,
    color: 'rgba(248, 250, 252, 0.65)',
  },
  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metricBox: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    alignItems: 'center',
  },
  metricNum: {
    fontSize: 18,
    fontWeight: '700',
  },
  metricText: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    color: 'rgba(248, 250, 252, 0.7)',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 44,
    gap: 8,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
  },
  filterRow: {
    gap: 8,
    paddingBottom: 14,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyCard: {
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
  },
  itemCard: {
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    marginBottom: 12,
  },
  itemTopRow: {
    flexDirection: 'row',
    gap: 12,
  },
  itemImage: {
    width: 54,
    height: 54,
    borderRadius: 16,
  },
  itemPlaceholder: {
    width: 54,
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  itemCategory: {
    fontSize: 12,
    marginTop: 2,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  locationText: {
    fontSize: 12,
    fontWeight: '600',
  },
  itemDescription: {
    fontSize: 12,
    marginTop: 8,
  },
  itemFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: '600',
  },
  itemDate: {
    fontSize: 11,
    marginTop: 1,
  },
  actionBtnsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  actionPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  historyCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  historyTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  historySubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  historyLogRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  timelineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 5,
  },
  logAction: {
    fontSize: 13,
    fontWeight: '600',
  },
  logNote: {
    fontSize: 12,
    marginTop: 2,
  },
  logTime: {
    fontSize: 11,
    marginTop: 2,
  },
  resetFilterBtn: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetFilterBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
