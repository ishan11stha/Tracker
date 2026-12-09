import { StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Activity, Bell, Home, Package, Wallet } from 'lucide-react-native';
import { useVaultStore } from '../../store/useVaultStore';
import { getThemeColors } from '../../theme/colors';

/**
 * Bottom navigation: one ink accent, no rainbow pills. Labels stay strictly
 * English (`Home`, `Money`, `Items`, `Tracker`, `Reminders`).
 */
export default function TabsLayout() {
  const themeMode = useVaultStore((s) => s.settings.theme);
  const insets = useSafeAreaInsets();
  const isDark = themeMode === 'dark';
  const theme = getThemeColors(isDark);
  const bottomPad = Math.max(10, insets.bottom);

  return (
    <Tabs
      detachInactiveScreens={false}
      screenOptions={{
        headerShown: false,
        lazy: true,
        freezeOnBlur: true,
        animation: 'none',
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: theme.tabBar,
          borderTopColor: theme.tabBarBorder,
          borderTopWidth: 1,
          height: 58 + bottomPad,
          paddingTop: 7,
          paddingBottom: bottomPad,
          elevation: 0,
          shadowOpacity: 0,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          lineHeight: 15,
          fontWeight: '600',
          letterSpacing: 0.1,
          marginTop: 2,
        },
        tabBarActiveTintColor: theme.textPrimary,
        tabBarInactiveTintColor: theme.textMuted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.iconFrame,
                focused && { backgroundColor: theme.surfaceContainerHigh },
              ]}
            >
              <Home size={20} color={color} strokeWidth={focused ? 2.2 : 1.7} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="money"
        options={{
          title: 'Money',
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.iconFrame,
                focused && { backgroundColor: theme.surfaceContainerHigh },
              ]}
            >
              <Wallet size={20} color={color} strokeWidth={focused ? 2.2 : 1.7} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="items"
        options={{
          title: 'Items',
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.iconFrame,
                focused && { backgroundColor: theme.surfaceContainerHigh },
              ]}
            >
              <Package size={20} color={color} strokeWidth={focused ? 2.2 : 1.7} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="tracker"
        options={{
          title: 'Tracker',
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.iconFrame,
                focused && { backgroundColor: theme.surfaceContainerHigh },
              ]}
            >
              <Activity size={20} color={color} strokeWidth={focused ? 2.2 : 1.7} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="reminders"
        options={{
          title: 'Reminders',
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.iconFrame,
                focused && { backgroundColor: theme.surfaceContainerHigh },
              ]}
            >
              <Bell size={20} color={color} strokeWidth={focused ? 2.2 : 1.7} />
            </View>
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconFrame: {
    width: 44,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
