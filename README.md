# MAHSR Connect

**Integrated Digital Passenger & Railway Operations Platform for Mumbai–Ahmedabad High-Speed Rail (MAHSR)**  
*NavUtkarsh × Leo Hackathon 2026 — Problem Statement 01*

MAHSR Connect delivers one connected passenger and operations ecosystem across India's 12-station, 508.2 km Mumbai–Ahmedabad High-Speed Rail corridor:

`PLAN → BOOK → NAVIGATE → BOARD → TRAVEL → ARRIVE`

> **Illustrative Data Notice:** No official operational timetable, fare table, coach configuration, live GPS stream, or as-built station architectural layout is claimed. All corridor schedules, fares, train speeds/kinematics, and station layouts are clearly labelled illustrative prototype data powered by PostgreSQL persistence and the central backend train simulator.

---

## Official 12-Station Corridor Order

1. **Mumbai (BKC)** (`MUM`) — Underground Terminus (`0.0 km`)
2. **Thane** (`THN`)
3. **Virar** (`VIR`)
4. **Boisar** (`BSR`)
5. **Vapi** (`VAP`)
6. **Bilimora** (`BLM`)
7. **Surat** (`SRT`)
8. **Bharuch** (`BRC`)
9. **Vadodara** (`VDD`)
10. **Anand** (`AND`)
11. **Ahmedabad** (`ADI`)
12. **Sabarmati** (`SBR`) — Northern Terminus (`508.2 km`)

---

## Architecture & Repository Structure

All interfaces communicate with a single shared backend, PostgreSQL database, Socket.IO event bus, central train simulator, Journey State Engine, and HMAC-SHA256 QR ticket verifier:

```text
MAHASR CONNECT/
├── backend/   # Node.js + TypeScript + Express + Socket.IO + PostgreSQL 17 API & Simulator
├── mobile/    # React Native + Expo SDK 58 + TypeScript + Reanimated v4 Passenger App (13 screens + custom APK)
├── web/       # React + Vite + TypeScript Operations Control Center (11 operational modules + simulator console)
└── package.json
```

---

## Connected Modules

### 1. Passenger Mobile Application (`mobile/`)
- **Launch & Onboarding:** Custom dark obsidian bullet-train splash screen (`LaunchSplashOverlay` + `expo-splash-screen`, zero Expo Go branding), language preferences (`EN`, `हिन्दी`, `ગુજરાતી`, `मराठी`), guest mode, sign-in, and registration.
- **Complete Journey Flow (13 Screens):**
  1. Journey Planning (`HomePlannerScreen`)
  2. Train Search & Schedules (`TrainSearchResultsScreen`, `TrainDetailsScreen`)
  3. Coach & Interactive Seat Booking (`CoachSeatSelectionScreen`, `BookingConfirmationScreen`)
  4. Cryptographic Digital QR Tickets (`MyTicketsScreen`, `QrTicketScreen`)
  5. Station Navigation & Platform Routing (`StationNavigationScreen`)
  6. Platform & Gate Boarding Status (`PlatformBoardingScreen`)
  7. Live Journey Tracking & Progress (`LiveJourneyScreen`)
  8. Alerts & Notification Centre (`NotificationCentreScreen`)
  9. Profile & Settings (`ProfileSettingsScreen`)

### 2. High-Speed Rail Operations Website (`web/`)
Protected by backend-enforced `OPERATIONS_ADMIN` role authorization with real-time Socket.IO updates and automatic REST fallback:

1. **Overview Dashboard** (`/`) — Bullet-train corridor hero banner, 8 live KPI cards, operational alerts, corridor completion chart, platform hub summary, and recent event stream.
2. **Train Management** (`/trains`, `/trains/:scheduleId`) — Searchable corridor fleet schedule, train details, stop timetables, coach occupancy, and live operational actions.
3. **Live Train Tracking** (`/tracking`) — Interactive 12-station Northbound/Southbound schematic corridor monitor driven by the central backend simulator.
4. **Platform Management** (`/platforms`) — Station-scoped platform and boarding gate assignments synced immediately to passenger digital tickets and notifications.
5. **Passenger Bookings** (`/bookings`) — Searchable booking registry, journey lifecycle filters, passenger/seat details, and QR ticket reference inspection.
6. **QR Gate Scanner** (`/scanner`) — Live camera / manual QR & booking-reference gate validation updating boarding state (`VALID` / `ALREADY_USED` / `INVALID`).
7. **Alerts & Announcements** (`/announcements`) — Targeted passenger announcements by train, station, priority, and type.
8. **Live Operations Monitor** (`/monitor` & `/simulator`) — Operational health, active train telemetry, boarding progress, delayed services matrix, WebSocket stream, and integrated train simulator clock/delay controls.
9. **Operations Reports** (`/reports`) — Schedule adherence, delay summaries, booking lifecycle distribution charts, audit event counts, and CSV export.
10. **Events & Audit** (`/events`) — Filterable PostgreSQL operational & simulator event audit log.
11. **System Settings** (`/settings`) — Operator RBAC profile, REST/WebSocket endpoint diagnostics, notification toast preferences, and timetable/database reference info.

---

## Quick Start

### 1. Database Setup (PostgreSQL)

Ensure PostgreSQL is running and create the database:

```bash
psql -U postgres -c "CREATE DATABASE mahsr_connect;"
```

Copy `backend/.env.example` to `backend/.env` and configure `DATABASE_URL` (and secrets such as `JWT_SECRET` / `QR_HMAC_SECRET`), then run migrations and seed data:

```bash
npm run db:migrate
npm run db:seed
```

### 2. Start Shared Backend Server

```bash
npm run dev:backend
```

Backend runs on `http://0.0.0.0:4000` (health check: `http://localhost:4000/health`, API docs: `http://localhost:4000/api/docs`).

### 3. Start Operations Control Center (Web)

```bash
npm run dev:web
```

Open `http://localhost:5173` (or check terminal output if port `5173` is already in use) and sign in with the seeded `OPERATIONS_ADMIN` account:
- **Operator Email:** `ops.control@mahsr-demo.in`
- **Password:** `OpsAdmin@2026`

### 4. Start Passenger Mobile App (`mobile/`)

```bash
npm run start:mobile
```

- **Android Emulator:** Connects automatically to `http://10.0.2.2:4000` (see `mobile/src/config/api.ts`).
- **Physical Device (Expo Go):** Ensure your phone and host PC share the same LAN/Wi-Fi, or set `EXPO_PUBLIC_API_URL=http://<YOUR-LAN-IP>:4000` in `mobile/.env`.
- **Demo Passenger Sign-In:** `aarav.mehta@mahsr-demo.in` / `DemoPass@2026` (or tap **Continue as Guest Passenger**).

---

## Standalone Android APK (`com.mahsrconnect.passenger`)

`mobile/` is configured for standalone native Android builds (`app.json`, `eas.json`, custom 1024×1024 adaptive icons & splash assets, `expo-splash-screen`, and `expo-build-properties`).

### Build Locally via Gradle (Android SDK Required)

```powershell
cd mobile
npx expo prebuild --platform android
cd android
.\gradlew.bat assembleRelease --no-daemon "-PreactNativeArchitectures=arm64-v8a,x86_64"
```

Generated APK output (gitignored):
`mobile/android/app/build/outputs/apk/release/app-release.apk`

> **Windows Note:** If building from a long directory path on Windows, Ninja/CMake may hit Windows' 260-character `MAX_PATH` limit unless the project sits in a short path or CMake `buildStagingDirectory` + `-DCMAKE_OBJECT_PATH_MAX=245` are configured.

### Install & Launch on Android Emulator (`adb`)

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb install -r "mobile\android\app\build\outputs\apk\release\app-release.apk"
& $adb shell am start -W -n com.mahsrconnect.passenger/.MainActivity
```

### Build Cloud APK via EAS Build

```bash
cd mobile
npx eas-cli build --platform android --profile production
```

---

## Cross-Platform Sync Flows Verified

1. **Platform Change:** Website Platform Management (`POST /api/operations/platforms/assign`) updates PostgreSQL stop platform & gate, emits WebSocket events, and pushes `PLATFORM_CHANGED` notifications to matching passengers.
2. **QR Gate Boarding:** Passenger generates HMAC-signed QR ticket -> Website QR Gate Scanner (`POST /api/operations/gate/scan`) validates and transitions ticket state to boarded.
3. **Train Delay & Progress:** Simulator delay/advance actions propagate across live overview KPIs, corridor schematic tracking, and passenger journey tracking.
4. **Targeted Announcements:** Operations portal broadcasts train/station alerts persisted in PostgreSQL and delivered via notifications & live banners.

---

## Verification & Quality Checks

```bash
npm run typecheck:backend
npm run typecheck:web
npm run typecheck:mobile
npm run build:backend
npm run build:web
npm run test:backend
```
