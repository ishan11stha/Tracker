import { useEffect, useRef } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { useVaultStore } from '../store/useVaultStore';
import { getThemeColors } from '../theme/colors';
import { AppErrorBoundary } from '../components/system/AppErrorBoundary';
import { OnboardingModal } from '../components/modals/OnboardingModal';
import { AppLockGate } from '../components/system/AppLockGate';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const router = useRouter();
  const {
    isHydrated,
    hydrateFromDB,
    themeMode,
    hasCompletedOnboarding,
    appLockEnabled,
    appLockPin,
    hasExistingData,
    error,
    clearError,
  } = useVaultStore(
    useShallow((s) => ({
      isHydrated: s.isHydrated,
      hydrateFromDB: s.hydrateFromDB,
      themeMode: s.settings.theme,
      hasCompletedOnboarding: Boolean(s.settings.hasCompletedOnboarding),
      appLockEnabled: Boolean(s.settings.appLockEnabled),
      appLockPin: s.settings.appLockPin || '',
      hasExistingData:
        s.transactions.length > 0 ||
        s.items.length > 0 ||
        s.activities.length > 0 ||
        s.reminders.length > 0,
      error: s.error,
      clearError: s.clearError,
    }))
  );
  const isDark = themeMode === 'dark';
  const theme = getThemeColors(isDark);

  useEffect(() => {
    hydrateFromDB();
  }, [hydrateFromDB]);

  useEffect(() => {
    if (isHydrated) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isHydrated]);

  const handledNotifIdRef = useRef<string | null>(null);

  // Tap-to-Open Reminders when the user taps a VAULT Android notification
  useEffect(() => {
    if (!isHydrated) return;
    let active = true;

    const navigateFromResponse = (
      response: Notifications.NotificationResponse | null
    ) => {
      if (!active || !response) return;
      const notifId = response.notification.request.identifier;
      if (notifId && handledNotifIdRef.current === notifId) return;
      handledNotifIdRef.current = notifId || 'handled';
      const route = response.notification.request.content.data?.route;
      if (typeof route === 'string' && route.startsWith('/')) {
        router.push(route as '/(tabs)/reminders');
      } else {
        router.push('/(tabs)/reminders');
      }
      Notifications.clearLastNotificationResponseAsync?.().catch(() => {});
    };

    Notifications.getLastNotificationResponseAsync()
      .then((res) => {
        if (res) navigateFromResponse(res);
      })
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((res) => {
      navigateFromResponse(res);
    });

    return () => {
      active = false;
      sub.remove();
    };
  }, [isHydrated, router]);

  useEffect(() => {
    if (!error) return;
    Alert.alert('VAULT could not complete that action', error, [
      { text: 'Dismiss', onPress: clearError },
    ]);
  }, [error, clearError]);

  const statusBarBackground = isDark ? '#0B0F19' : '#F8FAFC';

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <AppErrorBoundary>
        <StatusBar
          style={isDark ? 'light' : 'dark'}
        />
        {!isHydrated ? (
          <View
            style={[
              styles.loadingContainer,
              { backgroundColor: statusBarBackground },
            ]}
          >
            <View
              style={[
                styles.logoBadge,
                {
                  backgroundColor: isDark ? '#1E293B' : '#0F172A',
                  borderColor: isDark ? '#334155' : 'transparent',
                  borderWidth: isDark ? 1 : 0,
                },
              ]}
            >
              <Text style={styles.logoBadgeText}>V</Text>
            </View>
            <Text style={[styles.brandTitle, { color: theme.textPrimary }]}>
              VAULT
            </Text>
            <Text
              style={[styles.brandTagline, { color: theme.textSecondary }]}
            >
              Your life. Your records. Your control.
            </Text>
            <ActivityIndicator
              size="large"
              color={isDark ? '#60A5FA' : '#0F172A'}
              style={{ marginTop: 24 }}
            />
          </View>
        ) : (
          <>
            <Stack
              screenOptions={{
                headerShown: false,
                animation: 'slide_from_right',
                animationDuration: 180,
                freezeOnBlur: true,
                contentStyle: { backgroundColor: statusBarBackground },
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen
                name="settings"
                options={{
                  headerShown: false,
                  presentation: 'card',
                  animation: 'slide_from_right',
                }}
              />
              <Stack.Screen
                name="goals"
                options={{
                  headerShown: false,
                  presentation: 'card',
                  animation: 'slide_from_right',
                }}
              />
            </Stack>

            <OnboardingModal
              visible={!hasCompletedOnboarding && !hasExistingData}
              onComplete={() => {}}
            />

            <AppLockGate
              enabled={appLockEnabled}
              pin={appLockPin}
              isDark={isDark}
            />
          </>
        )}
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  logoBadge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    elevation: 6,
  },
  logoBadgeText: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '900',
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 3,
  },
  brandTagline: {
    fontSize: 13,
    marginTop: 4,
    fontWeight: '500',
  },
});
