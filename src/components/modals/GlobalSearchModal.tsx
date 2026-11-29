import { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Package,
  Search,
  X,
} from 'lucide-react-native';
import { useShallow } from 'zustand/react/shallow';
import { useVaultStore } from '../../store/useVaultStore';
import { getThemeColors } from '../../theme/colors';
import { formatCurrency } from '../../utils/currency';
import { formatTimeString } from '../../utils/nepaliDate';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';

interface GlobalSearchModalProps {
  visible: boolean;
  isDark: boolean;
  onClose: () => void;
}

export function GlobalSearchModal({
  visible,
  isDark,
  onClose,
}: GlobalSearchModalProps) {
  const router = useRouter();
  const theme = getThemeColors(isDark);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 120);

  const { settings, transactions, items, activities, reminders } =
    useVaultStore(
      useShallow((s) => ({
        settings: s.settings,
        transactions: s.transactions,
        items: s.items,
        activities: s.activities,
        reminders: s.reminders,
      }))
    );

  const q = debouncedQuery.trim().toLowerCase();

  const results = useMemo(() => {
    if (!q) {
      return {
        transactions: [],
        items: [],
        activities: [],
        reminders: [],
      };
    }
    return {
      transactions: transactions
        .filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            t.paymentMethod.toLowerCase().includes(q)
        )
        .slice(0, 6),
      items: items
        .filter(
          (i) =>
            i.name.toLowerCase().includes(q) ||
            i.category.toLowerCase().includes(q) ||
            i.location.toLowerCase().includes(q)
        )
        .slice(0, 6),
      activities: activities
        .filter(
          (a) =>
            a.title.toLowerCase().includes(q) ||
            a.category.toLowerCase().includes(q)
        )
        .slice(0, 6),
      reminders: reminders
        .filter(
          (r) =>
            r.title.toLowerCase().includes(q) ||
            r.category.toLowerCase().includes(q)
        )
        .slice(0, 6),
    };
  }, [q, transactions, items, activities, reminders]);

  const totalCount =
    results.transactions.length +
    results.items.length +
    results.activities.length +
    results.reminders.length;

  const goTo = (
    route: '/(tabs)/money' | '/(tabs)/items' | '/(tabs)/tracker' | '/(tabs)/reminders'
  ) => {
    onClose();
    setQuery('');
    router.push(route);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={[
          styles.safe,
          { backgroundColor: isDark ? '#0B0F19' : '#F8FAFC' },
        ]}
      >
        <View style={styles.header}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
          >
            <Search size={17} color={theme.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search money, items, habits, reminders..."
              placeholderTextColor={theme.textMuted}
              autoFocus
              returnKeyType="search"
              style={[styles.input, { color: theme.textPrimary }]}
            />
            {query.length > 0 && (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={8}>
                <X size={16} color={theme.textMuted} />
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity onPress={onClose} hitSlop={8}>
            <Text style={[styles.cancelText, { color: theme.brand }]}>
              Done
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          {!q ? (
            <View style={styles.hintBox}>
              <Search size={28} color={theme.textMuted} />
              <Text style={[styles.hintTitle, { color: theme.textPrimary }]}>
                Search Across Your Vault
              </Text>
              <Text style={[styles.hintSub, { color: theme.textMuted }]}>
                Find any transaction, tracked item, habit, or scheduled alert in
                one place.
              </Text>
            </View>
          ) : totalCount === 0 ? (
            <View style={styles.hintBox}>
              <Text style={[styles.hintTitle, { color: theme.textPrimary }]}>
                No results for "{query.trim()}"
              </Text>
              <Text style={[styles.hintSub, { color: theme.textMuted }]}>
                Try searching by title, category, or location.
              </Text>
            </View>
          ) : (
            <>
              {results.transactions.length > 0 && (
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                    MONEY ({results.transactions.length})
                  </Text>
                  {results.transactions.map((t) => (
                    <TouchableOpacity
                      key={t.id}
                      onPress={() => goTo('/(tabs)/money')}
                      style={[
                        styles.row,
                        { backgroundColor: theme.card, borderColor: theme.border },
                      ]}
                    >
                      {t.type === 'income' ? (
                        <ArrowDownLeft size={16} color={theme.income} />
                      ) : (
                        <ArrowUpRight size={16} color={theme.expense} />
                      )}
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[styles.rowTitle, { color: theme.textPrimary }]}
                          numberOfLines={1}
                        >
                          {t.title}
                        </Text>
                        <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                          {t.category} • {t.dateISO}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.rowVal,
                          {
                            color:
                              t.type === 'income' ? theme.income : theme.expense,
                          },
                        ]}
                      >
                        {formatCurrency(
                          t.amount,
                          settings.currency,
                          false,
                          Boolean(settings.privateMode)
                        )}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {results.items.length > 0 && (
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                    ITEMS ({results.items.length})
                  </Text>
                  {results.items.map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => goTo('/(tabs)/items')}
                      style={[
                        styles.row,
                        { backgroundColor: theme.card, borderColor: theme.border },
                      ]}
                    >
                      <Package size={16} color={isDark ? '#60A5FA' : '#2563EB'} />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[styles.rowTitle, { color: theme.textPrimary }]}
                          numberOfLines={1}
                        >
                          {item.name}
                        </Text>
                        <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                          {item.category} • {item.location} • {item.status}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {results.activities.length > 0 && (
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                    HABITS ({results.activities.length})
                  </Text>
                  {results.activities.map((a) => (
                    <TouchableOpacity
                      key={a.id}
                      onPress={() => goTo('/(tabs)/tracker')}
                      style={[
                        styles.row,
                        { backgroundColor: theme.card, borderColor: theme.border },
                      ]}
                    >
                      <Activity size={16} color={isDark ? '#A78BFA' : '#7C3AED'} />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[styles.rowTitle, { color: theme.textPrimary }]}
                          numberOfLines={1}
                        >
                          {a.title}
                        </Text>
                        <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                          {a.category} • {a.numericValue} {a.unit}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {results.reminders.length > 0 && (
                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>
                    REMINDERS ({results.reminders.length})
                  </Text>
                  {results.reminders.map((r) => (
                    <TouchableOpacity
                      key={r.id}
                      onPress={() => goTo('/(tabs)/reminders')}
                      style={[
                        styles.row,
                        { backgroundColor: theme.card, borderColor: theme.border },
                      ]}
                    >
                      <Bell size={16} color={isDark ? '#FB923C' : '#EA580C'} />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[styles.rowTitle, { color: theme.textPrimary }]}
                          numberOfLines={1}
                        >
                          {r.title}
                        </Text>
                        <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                          {r.dateISO} •{' '}
                          {formatTimeString(r.timeString, settings.timeFormat)}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  input: { flex: 1, fontSize: 14, fontWeight: '600', padding: 0 },
  cancelText: { fontSize: 14, fontWeight: '800' },
  scroll: { padding: 14, paddingBottom: 32 },
  hintBox: { alignItems: 'center', paddingTop: 64, paddingHorizontal: 24 },
  hintTitle: { fontSize: 16, fontWeight: '800', marginTop: 12 },
  hintSub: { fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  section: { marginBottom: 16, gap: 8 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  rowTitle: { fontSize: 14, fontWeight: '700' },
  rowSub: { fontSize: 11.5, marginTop: 2 },
  rowVal: {
    fontSize: 13.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
