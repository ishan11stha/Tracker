# VAULT — Offline Android Finance & Life Tracker

**VAULT** is a 100% offline-first Android app built with Expo SDK 58, React Native, Expo Router, TypeScript, and `expo-sqlite`. All records stay on-device in SQLite with Bikram Sambat (BS) / Gregorian (AD) date conversion and Nepal Standard Time (`Asia/Kathmandu`, UTC+05:45).

- **Android-only target:** `app.json` declares `"platforms": ["android"]` with no web or iOS targets.
- **Offline-first & private:** Zero remote API calls, zero cloud tracking. Local JSON/CSV export and pre-restore snapshot backup are supported in Settings.

---

## Core Modules

- **Home:** Daily summary, Net Worth / Spent Today hero, NLP quick-entry bar, upcoming schedule, and habit check-ins.
- **Money:** Income, expenses, wallet-to-wallet transfers, multi-wallet balances, category splits, budgets, and savings goals.
- **Items:** Personal inventory log with custom statuses, categories, purchase history, location, and optional local photos.
- **Tracker:** Daily and weekday (`Sun–Fri`) habits with per-date `completedDates`, custom units/categories, and streaks.
- **Reminders:** One-time and repeating alarms (`Daily`, `Weekdays`, `Weekly`, `Monthly`, or custom weekdays) with BS/AD calendar, per-date completion & cancellation (`Reason` + `Restore`), vibration, and offline Android TTS read-aloud.
- **Inline Customization:** Every creation/edit modal supports `+ Custom` entries and an inline `Edit` mode to add, rename, remove, or reset saved categories, payment methods, item statuses, and habit units.

---

## Quick Start

### Prerequisites
- Node.js 20 LTS or newer and npm
- Physical Android device with Expo Go (or an Expo account for standalone EAS cloud builds)

### Install & Verify (Windows PowerShell)
```powershell
npm ci
npm run typecheck
npm run verify
npx --yes expo-doctor
```

### Run in Development
```powershell
npm start          # Start Expo dev server
npm run android    # Launch on connected Android device
npm run tunnel     # Tunnel mode when LAN discovery is blocked
```

> This project intentionally has no ESLint dependency (`npx expo lint` is not used). Verify with `npm run typecheck`, `npm run verify` (24 core suites), and `npx --yes expo-doctor`.

---

## EAS Cloud Builds

Build profiles (`preview` APK and `production` AAB) are configured in `eas.json` and project settings in `app.json`.

```powershell
# Authenticate once
npx --yes eas-cli@latest login

# Build standalone preview APK
npm run apk:cloud

# Build Play Store production AAB
npm run aab:cloud
```

Before a release build:
1. Update `expo.version` and increment `expo.android.versionCode` in `app.json`.
2. Run `npm run typecheck`, `npm run verify`, `npx --yes expo-doctor`, and `npm ci --dry-run`.
3. Put native configuration in `app.json` and `plugins/` (never edit generated `android/` manually).

---

## Project Structure

```text
.
├── .agents/skills/             # Android release runbook (SKILL.md)
├── app.json                    # Expo & Android native configuration
├── eas.json                    # EAS build profiles (preview APK, production AAB)
├── plugins/                    # Custom Expo config plugin (lock-screen TTS)
├── scripts/
│   └── verify-vault.ts         # 24 core engine, schema, recurrence & contrast suites
└── src/
    ├── app/                    # Expo Router screens (_layout.tsx, settings, goals, (tabs)/)
    ├── components/             # Modals and shared UI components
    ├── constants/              # Default app settings
    ├── db/                     # SQLite schema, idempotent migrations, and CRUD
    ├── hooks/                  # NPT clock, date, and debounce hooks
    ├── store/                  # Zustand state store with optimistic updates
    ├── theme/                  # Light/Dark mineral color tokens and layout spacing
    ├── types/                  # TypeScript interfaces and Zod validation schemas
    └── utils/                  # BS/AD date math, currency, NLP parser, TTS, alarms, backups
```
