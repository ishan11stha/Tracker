# VAULT — Offline Personal Finance & Life Tracker

**VAULT** is an offline-first Android app built with Expo SDK 58, React Native, Expo Router, TypeScript, and `expo-sqlite`. All data stays on-device in SQLite with Bikram Sambat (BS) / Gregorian (AD) date conversion and Nepal Standard Time (`Asia/Kathmandu`, UTC+05:45).

- **Android-only target:** `app.json` configures `"platforms": ["android"]` with no web or iOS targets.
- **Offline-first:** No remote API calls, cloud sync, or external network dependencies. Local JSON backup/restore is supported from Settings.

---

## Core Modules

- **Home:** Daily summary, Net Worth / Spent Today hero, quick-entry bar, upcoming reminders, and habit check-ins.
- **Money:** Income, expenses, wallet-to-wallet transfers, multi-wallet balances (Cash, Bank, Mobile Wallet, etc.), category breakdowns, and savings goals (`goals.tsx`).
- **Items:** Personal inventory and asset log with purchase price, quantity, status, location, and optional local photos.
- **Tracker:** Daily and weekday (`Sun–Fri`) habits with per-date completion history (`completedDates`) and streak tracking.
- **Reminders:** One-time and recurring alarms (`None`, `Daily`, `Weekdays`, `Weekly`, `Monthly`, or custom weekdays) with BS/AD calendar view, per-date completion saving, vibration, and offline Android TTS read-aloud.

---

## Quick Start

### Prerequisites
- Node.js 20 LTS or newer
- npm
- Physical Android device with Expo Go (or an Expo account for EAS cloud builds)

### Install & Verify
```powershell
npm ci
npm run typecheck
npm run verify
```

### Run in Development
```powershell
npm start          # Start Expo dev server
npm run android    # Launch on connected Android device
npm run tunnel     # Tunnel mode when LAN discovery is blocked
```

> Note: This project intentionally does not use ESLint (`npx expo lint` is not configured). Use `npm run typecheck` and `npm run verify` for verification.

---

## EAS Cloud Builds

Build profiles are defined in `eas.json` and project metadata in `app.json`.

```powershell
# Authenticate once
npx --yes eas-cli@latest login

# Build internal preview APK
npm run apk:cloud

# Build Play Store production AAB
npm run aab:cloud
```

Before a release build:
1. Update `expo.version` and increment `expo.android.versionCode` in `app.json`.
2. Run `npm run typecheck`, `npm run verify`, and `npx --yes expo-doctor`.
3. Keep native configuration in `app.json` and `plugins/` (never edit generated `android/` manually).

---

## Project Structure

```text
.
├── app.json                    # Expo & Android native configuration
├── eas.json                    # EAS build profiles (preview APK, production AAB)
├── plugins/                    # Custom Expo config plugins (lock-screen TTS)
├── scripts/
│   └── verify-vault.ts         # 23 core engine, schema, and contrast checks
└── src/
    ├── app/                    # Expo Router screens (_layout.tsx, settings, goals, (tabs)/)
    ├── components/             # Modals and shared UI components
    ├── constants/              # Default app settings
    ├── db/                     # SQLite schema, safe migrations, and CRUD
    ├── hooks/                  # NPT clock and date hooks
    ├── store/                  # Zustand state store with optimistic updates
    ├── theme/                  # Light/Dark mineral color tokens and layout spacing
    ├── types/                  # TypeScript types and Zod validation schemas
    └── utils/                  # BS/AD date math, currency formatting, NLP parser, TTS, alarms
```
