---
name: vault-android-release
description: >-
  Runbook for VAULT Android native configuration, alarm/notification scheduling,
  optional native modules (voice/speech), splash screen / edge-to-edge layout,
  and EAS cloud APK builds. Use when modifying app.json, native modules,
  Android notifications/alarms, or building/troubleshooting an Android APK.
---

# VAULT Android Release & Native Runbook

## 1. Optional Native Modules (Expo Go + APK Compatibility)

When integrating any native module not bundled in Expo Go (such as `expo-speech-recognition` or `expo-speech`):
1. Install with `npx expo install <package>` and verify its plugin entry in `app.json`.
2. **Never** use a top-level value import that executes `requireNativeModule(...)` at import time.
3. Import only types (`import type { ... }`) and load the runtime module via `requireOptionalNativeModule('<ModuleName>')` from `'expo'` / `'expo-modules-core'`.
4. Attach native listeners inside `useEffect` only when the module is non-null, and show a friendly alert in Expo Go explaining that an APK rebuild activates the feature.

## 2. Android Alarms, Icons & Exact Repeat Counts

- Channels (`src/utils/notifications.ts`) use `AndroidAudioUsage.ALARM` (`vault-alarm-v5`, `vault-vibrate-v5`, `vault-alarm-vibrate-v5`) with a **single-pulse vibration** (`[0, 550]`) per burst and `lightColor: '#E48978'`.
- `expo-notifications` in `app.json` uses `"icon": "./assets/android-icon-monochrome.png"` and `"color": "#24536E"` (no `largeIcon`, keeping the left-side notification icon clean).
- Lock-screen speech is handled natively on standalone builds via `./plugins/withVaultLockScreenSpeech.js`.
- **Never** call `Vibration.vibrate()` inside `setNotificationHandler` or before scheduling `triggerImmediateReminderAlert` — Android's channel handles 1 sound + 1 vibration per scheduled burst.
- Before rescheduling on app hydration or when `alarmRepeatCount` / `notificationsEnabled` changes, call `cancelAllScheduledReminderNotifications()` so stale bursts from previous settings never fire.

## 3. Splash Screen & Edge-to-Edge Safe Area

- Keep `expo-splash-screen` configured in `app.json` with `./assets/splash-icon.png`, `backgroundColor: "#F3F1EA"` (light) and `"#101211"` (dark).
- Keep `SafeAreaProvider initialMetrics={initialWindowMetrics}` and `SplashScreen.preventAutoHideAsync()` -> `SplashScreen.hideAsync()` on hydration in `src/app/_layout.tsx`.
- Keep `useSafeAreaInsets()` bottom padding and `lazy: true`, `freezeOnBlur: true`, `animation: 'none'` on the tab bar in `src/app/(tabs)/_layout.tsx`.

## 4. Pre-Build Verification & EAS Cloud APK Build

Run in Windows PowerShell (`;` chaining):
```powershell
npx --yes tsc --noEmit --noUnusedLocals --noUnusedParameters; if ($LASTEXITCODE -eq 0) { npm run verify }; if ($LASTEXITCODE -eq 0) { npx --yes expo-doctor }; if ($LASTEXITCODE -eq 0) { npm ci --dry-run }
```

Verify EAS login and trigger a cloud APK build:
```powershell
npx --yes eas-cli@latest whoami
npx --yes eas-cli@latest build --platform android --profile preview --non-interactive --no-wait
```
Share the resulting `https://expo.dev/.../builds/<id>` link for direct Android installation.
