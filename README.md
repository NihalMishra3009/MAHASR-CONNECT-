# MAHSR Connect

**Integrated Digital Passenger Platform for High-Speed Rail**

> Complete Technical Architecture, System Reference, and Developer Onboarding Guide  
> **Target Domain:** Mumbai–Ahmedabad High-Speed Rail (MAHSR) Corridor (12 Official Stations, 508.2 km)  
> **Repository:** `https://github.com/NihalMishra3009/MAHASR-CONNECT-.git` (`main`)  
> **Android Application ID:** `com.mahsrconnect.passenger`  
> **Latest Verified Commit:** `24566a5` (`feat: sync latest MAHSR Connect and Firebase phone authentication`)

```text
PLAN  ──►  BOOK  ──►  NAVIGATE  ──►  BOARD  ──►  TRAVEL  ──►  ARRIVE
```

> **Prototype & Illustrative Data Notice:** No live connection to National High-Speed Rail Corporation Limited (NHSRCL) or Indian Railways ticketing, GPS telemetry, signalling, or station operational systems is claimed. Train timetables, seat inventories, fares, 320 km/h speed telemetry, indoor station wayfinding schematics, and station facility datasets are illustrative prototype models persisted in PostgreSQL and driven by a backend simulation engine.

---

## Table of Contents

- [Section 1 – Project Overview](#section-1--project-overview)
- [Section 2 – Problem Statement](#section-2--problem-statement)
- [Section 3 – Objectives](#section-3--objectives)
- [Section 4 – Project Scope](#section-4--project-scope)
- [Section 5 – Complete Feature Documentation](#section-5--complete-feature-documentation)
- [Section 6 – Technology Stack](#section-6--technology-stack)
- [Section 7 – Complete System Architecture](#section-7--complete-system-architecture)
- [Section 8 – Backend Architecture](#section-8--backend-architecture)
- [Section 9 – Mobile Application Architecture](#section-9--mobile-application-architecture)
- [Section 10 – Operations Website Architecture](#section-10--operations-website-architecture)
- [Section 11 – Database Architecture](#section-11--database-architecture)
- [Section 12 – API Documentation](#section-12--api-documentation)
- [Section 13 – Authentication and Security](#section-13--authentication-and-security)
- [Section 14 – Real-Time Train and Journey System](#section-14--real-time-train-and-journey-system)
- [Section 15 – QR Ticketing and Boarding System](#section-15--qr-ticketing-and-boarding-system)
- [Section 16 – Multilingual Support](#section-16--multilingual-support)
- [Section 17 – Installation and Local Development](#section-17--installation-and-local-development)
- [Section 18 – Android APK Build and Configuration](#section-18--android-apk-build-and-configuration)
- [Section 19 – Testing and Quality Assurance](#section-19--testing-and-quality-assurance)
- [Section 20 – Project Development History](#section-20--project-development-history)
- [Section 21 – Current Project Status](#section-21--current-project-status)
- [Section 22 – Known Issues and Limitations](#section-22--known-issues-and-limitations)
- [Section 23 – Future Roadmap](#section-23--future-roadmap)
- [Section 24 – Contribution and Development Guidelines](#section-24--contribution-and-development-guidelines)
- [Section 25 – Conclusion](#section-25--conclusion)

---

## Section 1 – Project Overview

### Simple Explanation

**MAHSR Connect** is a connected digital travel companion built specifically for high-speed bullet train travel between **Mumbai (BKC)** and **Sabarmati (Ahmedabad)**. Instead of forcing passengers to juggle separate apps for booking tickets, finding their station platform, verifying boarding gates, and checking arrival alerts, MAHSR Connect puts the entire door-to-door corridor journey into one Android application—while giving rail operators a synchronized web Operations Control Centre to manage platforms, scan QR tickets at the gate, broadcast alerts, and run live train simulations.

### Technical Explanation

MAHSR Connect is a three-tier monorepo platform (`backend/`, `mobile/`, `web/`) built around a single **Node.js + Express + TypeScript** API server, a **PostgreSQL** relational database (20 tables across three SQL migrations), a **Socket.IO** real-time event bus, an **HMAC-SHA256** cryptographic QR ticketing service, a backend **Train Simulator Engine** (`320 km/h` peak profile), and a unified **Journey State Engine** enforcing deterministic passenger lifecycle state transitions (`BOOKED -> AT_STATION -> BOARDING -> ONBOARD -> ARRIVING -> COMPLETED` or `CANCELLED`).

- **Intended Users:**
  1. **High-Speed Rail Passengers (`PASSENGER` role):** Commuters, business travelers, tourists, and passengers requiring accessibility/multilingual guidance using the Android mobile app (`com.mahsrconnect.passenger`).
  2. **Authorised Corridor Operators (`OPERATIONS_ADMIN` role):** Station controllers, gate attendants, and corridor dispatchers using the browser-based Operations Control Centre (`web/`).
- **Vision:** Deliver an airport-grade, real-time, multilingual digital passenger experience tailored exclusively to dedicated high-speed rail corridors—bridging digital ticketing, indoor terminal guidance, operator-controlled boarding, and live onboard progression.

### Corridor Coverage (12 Official MAHSR Stations, 508.2 km)

| Sequence | Code | Station Name | City / State | Distance from Mumbai (`km`) | Configuration |
|---:|---|---|---|---:|---|
| 1 | `MUM` | Mumbai (BKC) | Mumbai, Maharashtra | 0.0 | Underground Terminus (`6` platforms) |
| 2 | `THN` | Thane | Thane, Maharashtra | 21.0 | Elevated (`4` platforms) |
| 3 | `VIR` | Virar | Palghar, Maharashtra | 64.5 | Elevated (`4` platforms) |
| 4 | `BSR` | Boisar | Palghar, Maharashtra | 102.0 | Elevated (`2` platforms) |
| 5 | `VAP` | Vapi | Valsad, Gujarat | 168.0 | Elevated (`4` platforms) |
| 6 | `BLM` | Bilimora | Navsari, Gujarat | 215.5 | Elevated (`2` platforms) |
| 7 | `SRT` | Surat | Surat, Gujarat | 263.0 | Elevated (`4` platforms) |
| 8 | `BRC` | Bharuch | Bharuch, Gujarat | 322.5 | Elevated (`2` platforms) |
| 9 | `VDD` | Vadodara | Vadodara, Gujarat | 396.0 | Elevated (`4` platforms) |
| 10 | `AND` | Anand | Anand, Gujarat | 435.5 | Elevated (`2` platforms) |
| 11 | `ADI` | Ahmedabad | Ahmedabad, Gujarat | 495.0 | Elevated (`6` platforms) |
| 12 | `SBR` | Sabarmati | Ahmedabad, Gujarat | 508.2 | Northern Terminus (`6` platforms) |

---

## Section 2 – Problem Statement

Conventional passenger rail ecosystems are fragmented across booking portals, static PDF tickets, third-party schedule trackers, physical signboards, and uncoordinated station staff announcements. On a 320 km/h high-speed rail corridor—where halts last only 2–5 minutes and dedicated security/concourse/gate staging is critical—this fragmentation creates friction at every stage:

| Journey Challenge | Friction in Fragmented Systems | How MAHSR Connect Addresses It (Prototype Implementation) |
|---|---|---|
| **Journey Planning & Discovery** | Separate timetable lookup vs. corridor direction filters | Direct `NORTHBOUND`/`SOUTHBOUND` corridor planner with 1–6 passenger seat-availability filtering (`GET /api/trains/search`) |
| **Seat Selection & Booking** | No car-specific layout preview or concurrency holds | Interactive `2+1`, `2+2`, `3+2` coach grids, accessible-seat tags, temporary 5-minute `seat_locks`, atomic booking transactions |
| **Passenger Info Management** | Repeated passenger & accessibility entry | Account profile preferences (`notificationPrefs`, `accessibilityPrefs`, `preferredLanguage`) persisted in PostgreSQL |
| **Station Navigation** | Disconnected indoor directions and last-mile transport info | 6-stage SVG indoor wayfinding (`ENTRY -> SEAT`), step-free filter, and localized parking, taxi, metro & facility guides |
| **Platform & Boarding Guidance** | Manual boards lag platform reassignments | Instant `train_stops` updates via `POST /api/operations/platforms/assign` synced via Socket.IO + targeted passenger alerts |
| **QR Ticket Verification** | Forgeable screenshots or unverified self-boarding | Server-generated `MAHSR1.<base64url>.<hmacSha256>` tickets checked with timing-safe HMAC validation + operator-authorized gate scans |
| **Live Tracking, Delays & Arrivals** | Generic SMS delays without live state transitions | Central simulator ticks `currentKm`, speed, ETAs, delays, `ONBOARD -> ARRIVING -> COMPLETED` transitions, and deduplicated alerts |

> **Verification Boundary:** The features above connect real mobile/web UIs to a real PostgreSQL + Socket.IO backend, while timetable schedules, fare values, station indoor coordinates, and live train kinematics use simulated/illustrative data rather than external official NHSRCL feeds.

---

## Section 3 – Objectives

1. **Unified Passenger Experience:** Consolidate `PLAN -> BOOK -> NAVIGATE -> BOARD -> TRAVEL -> ARRIVE` inside one 13-screen mobile application with context-aware transitions.
2. **Digital Ticketing with Tamper Resistance:** Issue Base64URL-encoded JSON tickets signed with HMAC-SHA256 (`qr_signature`) and verify them deterministically against PostgreSQL ticket state (`VALID` / `USED` / `CANCELLED`).
3. **Interactive Seat Selection & Concurrency Safety:** Prevent double booking using PostgreSQL `seat_locks` (`UNIQUE(schedule_id, travel_date, seat_id)`) and row-level `FOR UPDATE` locking.
4. **Secure Passenger Authentication:** Provide guest access, email/password authentication, legacy server-OTP routes, and native Android Firebase Phone Authentication verified server-side via Firebase Admin SDK before minting MAHSR JWTs stored in Expo `SecureStore`.
5. **Operator-Authorized QR Boarding:** Ensure passengers enter Live Journey Mode only after a legitimate `POST /api/operations/gate/scan` or `POST /api/bookings/:id/board` transition authorized by `OPERATIONS_ADMIN`.
6. **Real-Time Journey & Operations Synchronization:** Propagate simulator ticks, delays, platform reassignments, boarding opens, and targeted announcements via Socket.IO rooms (`schedule:<id>`, `user:<id>`, `operations`) with REST polling fallbacks.
7. **Station Navigation & Accessibility:** Deliver step-free indoor terminal wayfinding filters, accessible seat markers, and one-tap station wheelchair/escort assistance requests persisted to bookings.
8. **Complete Multilingual Support:** Support instant runtime UI switching across **English (`en`)**, **Hindi (`hi`)**, **Gujarati (`gu`)**, and **Marathi (`mr`)**, including localized station infrastructure notes and formatted notifications.
9. **Scalable Shared Backend:** Decouple mobile and web clients behind typed Zod-validated REST APIs, centralized `JourneyTransitionError` state guards, and idempotent SQL migrations.

---

## Section 4 – Project Scope

### 1. Passenger Application (`mobile/`)
- Onboarding & language selection (`en`, `hi`, `gu`, `mr`), Guest session, Email/Password sign-in/register, and Phone Sign-In (native Firebase Phone Auth integrated in code; see [Section 13](#section-13--authentication-and-security) for live test status).
- Corridor search across 12 stations (`MUM`–`SBR`), schedule & stop inspection, interactive coach/seat map with 5-minute locks, fare calculation, booking creation, and cancellation.
- HMAC-signed QR ticket display + self-validation check, prototype 6-step indoor station wayfinding + localized facilities, boarding gate/coach strip status, locked-until-boarded Live Journey Mode, notifications inbox, and profile settings.

### 2. Operations Control Centre (`web/`)
- Protected by backend RBAC (`requireOperations` checking `role === 'OPERATIONS_ADMIN'`).
- Fleet KPIs dashboard, searchable train schedules & consist occupancy, 12-station schematic live tracking monitor, conflict-checked platform/gate assignment, paginated booking registry (with masked passenger ID `idLast4`), 3-engine camera/manual QR Gate Scanner, targeted passenger announcements, integrated Train Simulator console, Recharts operational reports + CSV export, PostgreSQL audit event log, and system diagnostics.

### 3. Backend Infrastructure (`backend/`)
- Express HTTP API (`helmet`, `cors`, Zod validation, centralized error handler), PostgreSQL connection pool + SQL migrations (`001`–`003`) + idempotent seeder, JWT auth (`jsonwebtoken` + `bcryptjs`) + `firebase-admin`, HMAC QR ticket verifier, `TrainSimulatorEngine` background tick interval, `JourneyState` FSM, `NotificationService` with unique `dedupe_key`, and Socket.IO WebSocket/polling server.

### 4. Out of Scope & Simulated / Prototype-Only Capabilities
- **Out of Scope:** Pan-India conventional Indian Railways freight/suburban/IRCTC ticketing, live payment gateway settlement (card/UPI/PCI processing—payment status is automatically set to `CONFIRMED` on booking creation), turnstile hardware drivers, and official NHSRCL signalling/CAD integrations.
- **Simulated / Prototype-Only Capabilities:**
  - `TrainSimulatorEngine` mathematically interpolates 0–320 km/h speed and km progression from `schedules`/`train_stops` offsets (`SIMULATOR_SPEED_MULTIPLIER`, default `120x`).
  - `StationNavigationScreen` uses structured coordinate metadata + SVG floorplans (not live Bluetooth beacons/UWB RTLS).
  - `LiveTrackingPage` explicitly labels its schematic track as illustrative (not GPS).
  - Seeded fares, train schedules, and station parking/taxi/facility details are prototype fixtures (`is_illustrative = TRUE`).
  - No live email delivery or physical SMS carrier integration is configured by default; legacy `/api/auth/otp/*` routes require `TWILIO_*` or `MSG91_*` credentials, while Firebase Phone Auth uses Firebase's console-managed OTP/test-number infrastructure.

---

## Section 5 – Complete Feature Documentation

### Passenger Mobile Application Features (`mobile/`)

| Feature | Purpose | User Workflow & Implementation | Backend Interaction & Data | Status |
|---|---|---|---|---|
| **Splash & Onboarding** | Branded cold start without Expo Go UI; entry to auth | `LaunchSplashOverlay` renders edge-to-edge hero art during hydration; `SplashOnboardingScreen` offers `welcome`, `mobile`, `otp`, `email`, `register` modes | Calls `continueAsGuest`, `signIn`, `register`, or Firebase ID token exchange (`POST /api/auth/firebase-phone`) | **Implemented** (Phone OTP needs E2E device test) |
| **Guest & Email Auth** | Fast demo onboarding or persistent credentials | One-tap Guest Passenger session (`POST /api/auth/guest`) or email sign-in/register with Zod checks | Creates `users` row (`is_guest`), returns 7-day JWT stored in `SecureStore` | **Completed** |
| **Phone Number Auth (Firebase)** | Passwordless mobile verification | Country code + number -> `sendFirebasePhoneOtp` -> 6-digit OTP boxes -> `verifyFirebasePhoneOtp` -> `POST /api/auth/firebase-phone` | `verifyFirebasePhoneIdToken` validates RS256 token via `firebase-admin`, issues MAHSR JWT (`phone_verified = TRUE`) | **Implemented (Not E2E Tested on APK)** |
| **Corridor Journey Planner** | Plan bullet train trips | `HomePlannerScreen` picks origin/destination via `StationPickerModal`, swaps stations, picks 7-day date & 1–6 pax, saves `recentSearches` | Hydrates 12 stations (`GET /api/stations`), shows active booking & unread badge | **Completed** |
| **Train Search & Details** | Discover schedules, halts & class availability | `TrainSearchResultsScreen` filters (`ALL`, `LIMITED_STOP`, `EXPRESS_SHUTTLE`, `ALL_STOP`) & sorts (`EARLIEST`, `FASTEST`, `CHEAPEST`); `TrainDetailsScreen` shows timetable & class comparison | `GET /api/trains/search` and `GET /api/trains/:scheduleId` compute segment fares & remaining seats | **Completed** |
| **Interactive Coach & Seat Booking** | Select exact coach seats & create booking | `CoachSeatSelectionScreen` renders `B1` (`2+1`), `E1/E2` (`2+2`), `C1-C3` (`3+2`), collects passenger form (`name`, `age`, `gender`, `idLast4`), triggers hold + confirm | `GET /api/trains/:id/seats`, `POST /api/bookings/lock-seats` (5-min TTL), transactional `POST /api/bookings` | **Completed** |
| **Booking Confirmation** | Verify summary after checkout | `BookingConfirmationScreen` displays `bookingRef`, platform, gate, seat list, and itemized fare breakdown (base + convenience fee + 5% GST) | Fetches `GET /api/bookings/:id`; refreshes `AppContext.bookings` & notifications | **Completed** |
| **Digital QR Tickets** | Present verifiable boarding pass | `MyTicketsScreen` filters Upcoming/Completed/Cancelled & allows cancel; `QrTicketScreen` draws `QrCodeMatrix` + runs self-verification | `GET /api/tickets/booking/:bookingId`, `POST /api/tickets/validate`, `POST /api/bookings/:id/cancel` | **Completed** |
| **Station Navigation & Assistance** | Guide passenger inside terminal & request help | `StationNavigationScreen` steps through 6 zones on interactive SVG concourse map, persists `stepFreeRouteOnly`, shows localized parking/taxi/metro/facilities, submits assistance | Reads localized `stationContent.ts`; calls `PATCH /api/auth/preferences` & `POST /api/bookings/:id/assistance` | **Completed** (Prototype indoor schematic) |
| **Platform & Boarding Status** | Track assigned platform, gate & coach alignment | `PlatformBoardingScreen` renders platform/gate status (`NOT_STARTED`/`OPEN`/`COMPLETED`), `B1-C3` coach alignment strip, and self check-in (`arriveAtStation`) | Calls `POST /api/bookings/:id/arrive-station`; syncs via `PLATFORM_CHANGED`, `BOARDING_STARTED`, `PASSENGER_BOARDED` | **Completed** |
| **Live Journey Mode** | Track active trip after boarding | `LiveJourneyScreen` stays locked (`isLiveJourneyAllowed`) until `ONBOARD`/`ARRIVING`/`COMPLETED`; shows speed, progress bar, current/next station, ETAs & 6-stage lifecycle | Subscribes to `schedule:<id>` Socket.IO room + `GET /api/simulator/status/:scheduleId`; `AppNavigator` auto-opens tab on `justBoardedBookingId` | **Completed** (Simulator-driven) |
| **Real-Time Notifications** | Alert passengers on changes & milestones | `InAppAlertBanner` slides in on foreground events; `NotificationCentreScreen` formats localized messages & deep-links by `eventType` | `NOTIFICATION_CREATED` Socket event + `GET /api/notifications`, `PATCH /:id/read`, `POST /read-all` | **Completed** |
| **Profile, Languages & Session Persistence** | Manage preferences & survive restarts | `ProfileSettingsScreen` toggles `en/hi/gu/mr`, 5 notification toggles, 4 accessibility toggles, and sign out; `AppContext` hydrates JWT from `SecureStore` + verifies `/api/auth/me` | `GET /api/auth/me`, `PATCH /api/auth/preferences`; clears `SecureStore` + `firebaseSignOut` on sign out | **Completed** |

### Operations Control Centre Features (`web/`)

| Module / Route | Purpose | Key UI & Engineering Details | Backend Endpoints Used | Status |
|---|---|---|---|---|
| **Login & Access Gate** | Restrict control center to authorised admins | `LoginPage` handles credentials; `OperationsContext` blocks non-`OPERATIONS_ADMIN` accounts with explicit Access Denied UI | `POST /api/auth/login`, `GET /api/auth/me` | **Completed** |
| **Overview Dashboard (`/`)** | High-level corridor health & fleet metrics | `OverviewPage` renders 8 KPI cards, active alerts, Recharts fleet progress `BarChart`, fleet activity table, 6 terminal hub cards, recent events | `GET /api/operations/overview` (10s poll + WS invalidation) | **Completed** |
| **Train Fleet & Detail (`/trains`, `/trains/:scheduleId`)** | Fleet inspection, timetables, coach occupancy & quick simulator triggers | `TrainsPage` filters by direction/serviceType; `TrainDetailPage` shows stop timetable, per-coach occupied counts (`B1`–`C3`), booking counts, Open Boarding & Start/Pause buttons | `GET /api/operations/trains`, `GET /api/operations/trains/:scheduleId`, simulator start/pause/open-boarding | **Completed** |
| **Live Tracking (`/tracking`)** | Corridor-wide train schematic | `LiveTrackingPage` plots Northbound/Southbound progress linearly along the 12 stations + telemetry card | `GET /api/operations/trains` (4s poll + `TRAIN_POSITION_UPDATED` WS) | **Completed** (Illustrative schematic) |
| **Platform Management (`/platforms`)** | Reassign platforms & gates safely | `PlatformsPage` shows platform status (`NORMAL`/`CHANGED`/`CLOSED`), schedule conflicts, and `ConfirmModal`-protected reassignment form | `GET /api/operations/platforms`, `POST /api/operations/platforms/assign` | **Completed** |
| **Booking Registry (`/bookings`)** | Inspect passenger bookings & audit trail | `BookingsPage` provides filter/sort/pagination (`limit=15`), masked passenger IDs (`idLast4`), ticket metadata, and `journeyHistory` modal | `GET /api/operations/bookings`, `GET /api/operations/bookings/:id` | **Completed** |
| **QR Gate Scanner (`/scanner`)** | Authorize gate boarding via live camera or manual entry | `QrScannerPage` decodes frames every 120ms using `BarcodeDetector` -> `@zxing/browser` -> `jsqr` (ROI + full frame + inversion attempts), supports manual fallback & `autoOpenBoarding` | `POST /api/operations/gate/scan`, `POST /api/operations/simulator/:id/open-boarding` | **Completed** |
| **Alerts & Announcements (`/announcements`)** | Targeted operational passenger messaging | `AnnouncementsPage` sends `NORMAL`/`HIGH`/`CRITICAL` notices targeting train, station, platform-affected, or delay-affected passengers | `GET /api/operations/announcements`, `POST /api/operations/announcements` | **Completed** |
| **Live Monitor & Simulator (`/monitor`, `/simulator`)** | Real-time telemetry & simulation clock control | `LiveOperationsMonitorPage` shows delayed alerts, WS health, active bars, embedded `SimulatorPage` (`1x`–`240x` speed, `+20m` step, trigger delay, trigger approach, reset confirm) | `GET /api/operations/overview`, `POST /api/operations/simulator/:id/{start,pause,reset,speed,advance,open-boarding,delay,trigger-approach}` | **Completed** (Simulator tool) |
| **Operations Reports (`/reports`)** | Operational KPIs, charts & CSV export | `OperationsReportsPage` renders 2 Recharts bar charts (Progress/Delay & Lifecycle breakdown) and downloads CSV report | `GET /api/operations/overview`, `bookings`, `events` | **Completed** |
| **Events & Audit Log (`/events`)** | Inspect persisted system & simulator audit trail | `EventsAuditPage` filters latest 100 `simulation_events` rows by `eventType` | `GET /api/operations/events` | **Completed** |
| **System Settings (`/settings`)** | Diagnostics & operator preferences | `SettingsPage` displays RBAC role, REST/WS URLs, live WS connection state, toast preference in `localStorage`, and seeded schema summary | Context telemetry (`stations`, `wsConnected`, `user`) | **Completed** |

---

## Section 6 – Technology Stack

All versions below are verified directly against `backend/package.json`, `mobile/package.json`, `web/package.json`, and local Android Gradle configuration.

### Backend (`backend/`)

| Technology | Package / Version | Purpose | Where Used | Why It Is Used |
|---|---|---|---|---|
| **Node.js** | Runtime (types `@types/node ^22.13.10`) | JavaScript server runtime | `backend/src/server.ts` | Unified TS/JS ecosystem shared with web & mobile |
| **Express** | `express ^4.21.2` | HTTP REST framework & middleware | `backend/src/app.ts`, `routes/*` | Predictable routing, middleware chaining, JSON handling |
| **TypeScript** | `typescript ^5.8.2` | Static typing (`strict: true`) | `backend/src/**/*` | End-to-end compile-time safety across services & DB payloads |
| **PostgreSQL (`pg`)** | `pg ^8.14.1` (PostgreSQL 17 local) | Relational DB driver (parameterized SQL, no ORM) | `backend/src/db/pool.ts`, routes/services | Explicit transaction & row-lock (`FOR UPDATE`) control |
| **Socket.IO** | `socket.io ^4.8.1` | Bidirectional real-time server | `backend/src/realtime/socketServer.ts` | Room-scoped pub/sub (`schedule:*`, `user:*`, `operations`) |
| **Zod** | `zod ^3.24.2` | Request payload/query validation | `backend/src/routes/*`, `errorHandler.ts` | Declarative schema checks with structured 400 error details |
| **JWT (`jsonwebtoken`)** | `jsonwebtoken ^9.0.2` | Application session tokens (7d TTL) | `backend/src/middleware/auth.ts` | Stateless signed Bearer auth for REST & Socket handshakes |
| **bcryptjs** | `bcryptjs ^3.0.2` | Password hashing | `backend/src/routes/auth.ts`, `seed.ts` | Secure salted password verification |
| **Firebase Admin SDK** | `firebase-admin ^14.5.1` | Server-side Firebase ID token verification | `backend/src/services/firebaseAuth.ts` | Cryptographically verifies phone auth tokens before issuing MAHSR JWTs |
| **Helmet & CORS** | `helmet ^8.1.0`, `cors ^2.8.5` | Security HTTP headers & origin rules | `backend/src/app.ts` | Protects Express endpoints and enables cross-origin web/mobile calls |
| **tsx & Supertest** | `tsx ^4.19.3`, `supertest ^7.0.0` | TS runner & `node:test` HTTP integration tests | `backend/src/__tests__/*.test.ts` | Fast watch mode & real PostgreSQL-backed API test execution |

### Mobile Application (`mobile/`)

| Technology | Package / Version | Purpose | Where Used | Why It Is Used |
|---|---|---|---|---|
| **Expo** | `expo ~58.1.1` | Native build tooling, config plugins & runtime APIs | `mobile/app.json`, `eas.json` | Manages splash, secure store, build properties, and Firebase plugins |
| **React Native & React** | `react-native 0.88.1`, `react 19.3.0` | Cross-platform native UI framework (Hermes + New Arch) | `mobile/src/**/*` | Native Android rendering (`com.mahsrconnect.passenger`) |
| **TypeScript** | `typescript ~6.0.3` | Strict UI & API contract typing | `mobile/tsconfig.json`, `src/**/*` | Matches backend response models cleanly |
| **React Native Firebase** | `@react-native-firebase/app`, `@react-native-firebase/auth ^27.2.0` | Native Android Firebase Phone OTP flow | `mobile/src/services/firebasePhoneAuth.ts` | Native phone auth supporting Firebase fictional test numbers without DOM reCAPTCHA |
| **Expo SecureStore** | `expo-secure-store ~58.0.3` | Encrypted native token persistence | `mobile/src/context/AppContext.tsx` | Secures `mahsr_auth_token` in Android Keystore-backed storage |
| **AsyncStorage** | `@react-native-async-storage/async-storage 2.2.0` | Non-sensitive local cache | `mobile/src/context/AppContext.tsx` | Persists language preference, cached profile, and recent searches |
| **React Navigation** | `@react-navigation/native ^7.5.2`, `native-stack ^7.21.1`, `bottom-tabs ^7.22.0` | Stack + 5-tab navigation | `mobile/src/navigation/AppNavigator.tsx` | Auth-gated stack switching and deep-linking to Live Journey Tab |
| **Reanimated & Linear Gradient** | `react-native-reanimated 4.7.1`, `expo-linear-gradient ~58.0.4` | 60fps UI transitions & surfaces | Splash overlay, onboarding, Live Journey | Smooth splash fade-out, progress bars, and premium dark cards |
| **i18next & react-i18next** | `i18next ^27.2.11`, `react-i18next ^18.0.3` | Runtime 4-language i18n | `mobile/src/i18n/**/*` | Instant switching across English, Hindi, Gujarati, and Marathi |
| **QRCode & React Native SVG** | `qrcode ^1.5.4`, `react-native-svg 15.16.0` | Vector QR & indoor floorplan rendering | `QrCodeMatrix.tsx`, `StationNavigationScreen.tsx` | Crisp resolution-independent QR modules and interactive concourse maps |
| **Socket.IO Client** | `socket.io-client ^4.8.4` | Mobile live event listener | `mobile/src/services/realtimeClient.ts` | Receives live train position, platform, boarding, and notification events |

### Web Operations Control Centre (`web/`)

| Technology | Package / Version | Purpose | Where Used | Why It Is Used |
|---|---|---|---|---|
| **React & Vite** | `react ^19.0.0`, `vite ^6.1.0` | SPA framework & fast dev/build bundler | `web/src/**/*`, `vite.config.ts` | Rapid HMR dev workflow with `/api` and `/socket.io` dev proxies |
| **Custom CSS Design System** | `web/src/styles/theme.css` | Dark operations styling (851 lines, **no Tailwind CSS**) | Imported in `web/src/main.tsx` | Fine-tuned rail-ops telemetry tables, KPI grids, banners, and modals |
| **React Router** | `react-router-dom ^7.2.0` | Client-side routing | `web/src/App.tsx`, `ShellLayout.tsx` | Deep-linkable operational modules (`/trains/:scheduleId`, `/scanner`, etc.) |
| **TanStack React Query** | `@tanstack/react-query ^5.66.0` | Server-state caching & polling intervals | All operational pages in `web/src/pages/` | Clean cache invalidation driven by incoming Socket.IO events |
| **Recharts & Lucide** | `recharts ^2.15.1`, `lucide-react ^0.475.0` | Interactive bar charts & crisp icons | `OverviewPage`, `OperationsReportsPage`, UI | Visualizes fleet progress, delays, and booking lifecycle distributions |
| **ZXing & jsQR** | `@zxing/browser ^0.2.1`, `@zxing/library ^0.23.0`, `jsqr ^1.4.0` | Camera QR code decoding fallback chain | `web/src/pages/QrScannerPage.tsx` | Ensures reliable browser webcam scanning even where `BarcodeDetector` is absent |
| **Socket.IO Client** | `socket.io-client ^4.8.1` | Admin WebSocket listener | `web/src/services/realtimeClient.ts` | Pushes live WS indicator, toast feed, and triggers React Query cache invalidation |

### Development & Build Tools

| Tool | Purpose |
|---|---|
| **Git & GitHub** | Version control (`main` synced with `NihalMishra3009/MAHASR-CONNECT-.git`) |
| **Gradle `9.4.1` & Android SDK / NDK `28.2.13676358`** | Local Android release APK compilation (`mobile/android/`, gitignored) |
| **EAS CLI (`eas.json`)** | Optional cloud Android APK build profiles (`development`, `preview`, `production`) |
| **npm** | Multi-package script runner (`dev:backend`, `dev:web`, `start:mobile`, `typecheck:*`, `test:backend`) |

---

## Section 7 – Complete System Architecture

MAHSR Connect follows a **hub-and-spoke real-time client-server architecture**. Both the Passenger Android App and the Operations Control Centre connect exclusively to the central Express + Socket.IO server (`backend/`), which owns PostgreSQL state, business invariants, QR signature secrets, train simulation kinematics, and Firebase ID token verification.

### A. High-Level System Architecture

```mermaid
flowchart LR
    subgraph MobileClient["Passenger Android App (Expo / RN)"]
        MUI["13 Passenger Screens + i18n"]
        MStore["SecureStore (MAHSR JWT)"]
        MFb["@react-native-firebase/auth"]
    end

    subgraph WebClient["Operations Control Centre (React + Vite)"]
        WUI["14 Operational Pages + Recharts"]
        WQR["3-Engine QR Camera Scanner"]
    end

    subgraph ExtFirebase["Firebase Auth (Cloud)"]
        FbPhone["Firebase Phone Auth / Test Numbers"]
    end

    subgraph Backend["MAHSR Shared Backend (Node.js + Express + Socket.IO)"]
        AuthMW["Auth & RBAC Middleware (JWT / OPERATIONS_ADMIN)"]
        FbAdmin["Firebase Admin Verifier"]
        APIRoutes["REST Routers (/api/auth, trains, bookings, tickets, ops, sim)"]
        QRService["HMAC-SHA256 QR Service"]
        JourneyFSM["Journey State Engine (bookings FSM)"]
        SimEngine["TrainSimulatorEngine Loop (2s tick)"]
        NotifSvc["Notification Service (dedupe_key)"]
        WSBus["Socket.IO Server (rooms: user, schedule, operations)"]
    end

    DB[("PostgreSQL 17 (20 Tables)")]

    MFb <-->|"Phone OTP & Verification"| FbPhone
    MUI -->|"REST + Bearer JWT"| AuthMW
    WUI -->|"REST + Bearer JWT"| AuthMW
    WQR -->|"POST /api/operations/gate/scan"| AuthMW
    MUI <-->|"Socket.IO (user & schedule rooms)"| WSBus
    WUI <-->|"Socket.IO (operations room)"| WSBus

    AuthMW --> APIRoutes
    APIRoutes --> FbAdmin
    FbAdmin -.->|"Verify RS256 ID Token"| FbPhone
    APIRoutes --> QRService
    APIRoutes --> JourneyFSM
    APIRoutes --> NotifSvc
    SimEngine --> JourneyFSM
    SimEngine --> NotifSvc
    SimEngine --> WSBus
    NotifSvc --> WSBus
    APIRoutes --> DB
    SimEngine --> DB
    QRService --> DB
    JourneyFSM --> DB
    NotifSvc --> DB
```

### B. Passenger Authentication Architecture

> Distinguishes **Firebase ID Tokens** (short-lived proof of phone verification from Firebase) from **MAHSR Connect JWTs** (7-day application session tokens issued only by the MAHSR backend after server-side verification).

```mermaid
sequenceDiagram
    actor Passenger
    participant MobileApp as Mobile App (SplashOnboardingScreen)
    participant RNFB as React Native Firebase Auth
    participant Firebase as Firebase Auth Service
    participant Backend as MAHSR Backend (/api/auth/firebase-phone)
    participant FBAdmin as firebase-admin (verifyIdToken)
    participant PG as PostgreSQL (users table)
    participant SecureStore as Expo SecureStore

    Passenger->>MobileApp: Enter phone number & tap Send Verification Code
    MobileApp->>RNFB: signInWithPhoneNumber(auth, phoneE164)
    RNFB->>Firebase: Request OTP (or test-number flow)
    Firebase-->>RNFB: ConfirmationResult
    Passenger->>MobileApp: Enter 6-digit OTP code
    MobileApp->>RNFB: confirmation.confirm(code)
    RNFB->>Firebase: Verify OTP code
    Firebase-->>RNFB: UserCredential
    MobileApp->>RNFB: getIdToken(user, true)
    RNFB-->>MobileApp: Signed Firebase ID Token (RS256)
    MobileApp->>Backend: POST /api/auth/firebase-phone { idToken, preferredLanguage }
    Backend->>FBAdmin: verifyIdToken(idToken, checkRevoked)
    FBAdmin-->>Backend: Decoded token (uid, phone_number, sign_in_provider=phone)
    Backend->>PG: Lookup or INSERT verified passenger (phone_verified=TRUE)
    PG-->>Backend: User row (role=PASSENGER, is_guest=FALSE)
    Backend-->>MobileApp: 200 OK { token: MAHSR_JWT, user, authProvider: "firebase" }
    MobileApp->>SecureStore: SecureStore.setItemAsync("mahsr_auth_token", MAHSR_JWT)
    MobileApp->>Passenger: Enter MainTabs Passenger Dashboard
```

### C. Booking Workflow Architecture

```mermaid
flowchart TD
    S1["1. Search Trains: GET /api/trains/search (from, to, date, passengers)"]
    S2["2. Inspect Train & Class: GET /api/trains/:scheduleId"]
    S3["3. Load Coach Seat Map: GET /api/trains/:scheduleId/seats (clears expired seat_locks)"]
    S4["4. Lock Selected Seats: POST /api/bookings/lock-seats (5-min TTL, UNIQUE seat lock)"]
    S5["5. Submit Passenger Details: POST /api/bookings"]
    S6["6. PostgreSQL Transaction (FOR UPDATE lock on schedule)"]
    S7["Compute Base Fare + INR 45/pax Fee + 5% GST"]
    S8["INSERT bookings (BOOKED), passengers, tickets (MAHSR1 HMAC QR), journey_state_history, notifications"]
    S9["DELETE user seat_locks + Emit NOTIFICATION_CREATED via Socket.IO"]
    S10["Display BookingConfirmationScreen -> QrTicketScreen"]

    S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> S8 --> S9 --> S10
```

### D. QR Boarding Workflow Architecture

```mermaid
sequenceDiagram
    participant PassengerApp as Passenger App (QrTicketScreen)
    participant OpsScanner as Operations Web (QrScannerPage)
    participant Backend as Backend (/api/operations/gate/scan)
    participant QR as qrTicket Service (HMAC-SHA256)
    participant DB as PostgreSQL (bookings, tickets, boarding_records)
    participant WS as Socket.IO Server
    participant Nav as Mobile AppNavigator

    PassengerApp->>PassengerApp: Render QrCodeMatrix (MAHSR1.payload.signature)
    OpsScanner->>OpsScanner: Webcam frame decode (BarcodeDetector / ZXing / jsQR)
    OpsScanner->>Backend: POST /api/operations/gate/scan { qrPayload, expectedScheduleId, autoOpenBoarding }
    Backend->>QR: verifySignedQrTicket(qrPayload) using crypto.timingSafeEqual
    Backend->>DB: Lock booking FOR UPDATE, verify not CANCELLED/USED/WRONG_TRAIN
    alt Simulation boarding is NOT_STARTED and autoOpenBoarding=true
        Backend->>DB: Promote simulation_states.boarding_status = OPEN
    end
    Backend->>DB: Transition journey_state -> ONBOARD, boarding_status = COMPLETED
    Backend->>DB: Insert boarding_records & PASSENGER_BOARDED notification
    Backend->>WS: emitScheduleEvent & emitUserEvent(PASSENGER_BOARDED)
    Backend-->>OpsScanner: 200 OK { valid: true, code: "VALID_TICKET" }
    WS-->>PassengerApp: Refresh bookings & notifications
    Nav->>Nav: Detect transition into ONBOARD (justBoardedBookingId)
    Nav->>PassengerApp: Auto-navigate to MainTabs -> JourneyTab (Live Journey Mode)
```

### E. Real-Time Communication Architecture

```mermaid
flowchart TB
    subgraph Triggers["Server-Side Event Producers"]
        T1["TrainSimulatorEngine (every 2000ms)"]
        T2["bookings.ts (arrive-station, board, cancel)"]
        T3["operations.ts (platform assign, gate scan, announcement)"]
        T4["notificationService.ts (deduplicated insert)"]
    end

    subgraph SocketServer["Socket.IO Server (backend/src/realtime/socketServer.ts)"]
        RoomUser["Room: user:<userId>"]
        RoomSched["Room: schedule:<scheduleId>"]
        RoomOps["Room: operations (OPERATIONS_ADMIN)"]
    end

    subgraph Consumers["Subscribed Clients"]
        Mob["Mobile App (AppContext + realtimeClient)"]
        Web["Web Operations Center (OperationsContext + opsRealtime)"]
    end

    T1 -->|"TRAIN_POSITION_UPDATED / DESTINATION_APPROACHING / JOURNEY_COMPLETED"| RoomSched
    T1 -->|"mahsr:event (all schedule events)"| RoomOps
    T2 -->|"BOOKING_UPDATED / PASSENGER_BOARDED"| RoomUser
    T2 -->|"PASSENGER_BOARDED"| RoomSched
    T3 -->|"PLATFORM_CHANGED / PASSENGER_BOARDED"| RoomSched
    T3 -->|"OPERATIONAL_ANNOUNCEMENT on mahsr:event"| RoomOps
    T4 -->|"NOTIFICATION_CREATED"| RoomUser

    RoomUser -->|"mahsr:event"| Mob
    RoomSched -->|"mahsr:event"| Mob
    RoomOps -->|"mahsr:event (triggers React Query invalidation)"| Web
```

### F. Project Monorepo Structure

```mermaid
flowchart TD
    Root["MAHASR-CONNECT (Root package.json & README.md)"]
    Root --> Backend["backend/ (Express + TypeScript + PG + Socket.IO)"]
    Root --> Mobile["mobile/ (Expo SDK 58 + React Native + Android APK)"]
    Root --> Web["web/ (React 19 + Vite + Operations Center)"]

    Backend --> BRoutes["routes/ (auth, stations, trains, bookings, tickets, notifications, operations, simulator, docs)"]
    Backend --> BServices["services/ (firebaseAuth, journeyState, notificationService, qrTicket, smsProvider, trainSimulator)"]
    Backend --> BDB["db/ (pool, migrate, seed, 3 SQL migrations)"]
    Backend --> BTests["__tests__/ (api, firebaseAuth, operations, otp)"]

    Mobile --> MScreens["screens/ (13 passenger screens)"]
    Mobile --> MState["context/AppContext + services/ (apiClient, firebasePhoneAuth, realtimeClient)"]
    Mobile --> MI18n["i18n/ (en, hi, gu, mr + stationContent + notificationFormatter)"]
    Mobile --> MNative["app.json + google-services.json + gitignored android/"]

    Web --> WPages["pages/ (14 operational views + LoginPage + NotFoundPage)"]
    Web --> WState["context/OperationsContext + services/ (apiClient, realtimeClient)"]
    Web --> WUI["components/ (ShellLayout, ConfirmModal, StatusPill) + styles/theme.css"]
```

---

## Section 8 – Backend Architecture

The backend (`backend/`) runs a single Express HTTP + Socket.IO server backed by PostgreSQL connection pooling (`pg.Pool`) and an internal simulation interval loop.

### Request, Security & Service Flow
1. **Entrypoint (`backend/src/server.ts`):** Executes `runMigrations()` and `seedDatabase()` on startup, mounts Express via `createApp()`, initializes Socket.IO (`initSocketServer`), starts `trainSimulator.startLoop()`, and listens on `0.0.0.0:4000` (default). Graceful shutdown stops the simulator loop, closes the HTTP server, and drains `pool.end()`.
2. **Application Middleware (`backend/src/app.ts`):** Applies `helmet()` headers, `cors()`, `express.json({ limit: '1mb' })`, exposes `GET /health` (`SELECT 1` DB check), mounts all 9 API routers under `/api/*`, returns `404` JSON on unknown paths, and terminates with `errorHandler`.
3. **Authentication & RBAC (`backend/src/middleware/auth.ts`):**
   - `requireAuth`: Validates Bearer JWTs signed with `JWT_SECRET` (7-day expiry) and attaches `{ userId, role, isGuest }`.
   - `optionalAuth`: Extracts `req.user` when valid without blocking anonymous requests (used for personalized `lockedByMe` flags on seat maps).
   - `requireOperations`: Rejects non-`OPERATIONS_ADMIN` tokens with HTTP `403`.
4. **Error Handling (`backend/src/middleware/errorHandler.ts`):** Serializes `ZodError` validation failures into HTTP `400`, `JourneyTransitionError` into HTTP `409`, and explicit HTTP errors or `500` server errors cleanly.

### Backend Folder Tree

```text
backend/
├── .env.example
├── package.json
├── tsconfig.json
└── src/
    ├── app.ts                          # Express app composition, CORS, Helmet, /health, router mounting
    ├── server.ts                       # Startup migrations, seeding, HTTP + Socket.IO + Simulator bootstrap
    ├── config/
    │   ├── env.ts                      # Typed environment loader (DB, JWT, QR, simulator, SMS, Firebase)
    │   └── stations.ts                 # Official 12-station MAHSR corridor definitions & facility metadata
    ├── db/
    │   ├── pool.ts                     # PostgreSQL pg.Pool singleton + query() & withTransaction() helpers
    │   ├── migrate.ts                  # Idempotent ordered SQL migration runner (tracks schema_migrations)
    │   ├── seed.ts                     # Seeds 12 stations, platforms, 2 routes, 8 trains/schedules, coaches, seats & 3 demo users
    │   └── migrations/
    │       ├── 001_initial_schema.sql
    │       ├── 002_operations_announcements.sql
    │       └── 003_phone_otp.sql
    ├── middleware/
    │   ├── auth.ts                     # signAuthToken, requireAuth, optionalAuth, requireOperations
    │   └── errorHandler.ts             # ZodError (400), JourneyTransitionError (409), generic error JSON
    ├── realtime/
    │   └── socketServer.ts             # Socket.IO room subscriptions & emitScheduleEvent / emitUserEvent
    ├── routes/
    │   ├── auth.ts                     # Guest, Email register/login, Preferences, Legacy OTP, Firebase Phone verify
    │   ├── bookings.ts                 # Seat locks, booking checkout, arrive-station, ops board, cancel, assistance
    │   ├── docs.ts                     # GET /api/docs endpoint directory & realtime event catalog
    │   ├── notifications.ts            # Fetch inbox & mark-read routes
    │   ├── operations.ts               # OPERATIONS_ADMIN endpoints (KPIs, platforms, gate scanner, announcements, simulator)
    │   ├── simulator.ts                # Public status + admin simulator controls
    │   ├── stations.ts                 # 12 corridor stations + platform list
    │   ├── tickets.ts                  # Booking QR retrieval + public HMAC QR validation
    │   └── trains.ts                   # Corridor directional search, train detail & live seat map
    ├── services/
    │   ├── firebaseAuth.ts             # Lazy firebase-admin initialization & RS256 phone ID token verifier
    │   ├── journeyState.ts             # Finite state machine + transitionBookingState + audit history inserts
    │   ├── notificationService.ts      # Idempotent PostgreSQL notification insert + WS emission
    │   ├── qrTicket.ts                 # MAHSR1 base64url + HMAC-SHA256 generator & timingSafeEqual verifier
    │   ├── smsProvider.ts              # Optional Twilio / MSG91 SMS gateway adapter for legacy OTP route
    │   └── trainSimulator.ts           # Stateful multi-train tick loop, 320 km/h kinematics & milestone transitions
    ├── types/
    │   └── domain.ts                   # Shared backend TypeScript enums & event union types
    └── __tests__/
        ├── api.test.ts                 # End-to-end corridor, search, locking, booking, QR & simulator tests
        ├── firebaseAuth.test.ts        # Firebase token verification, forged-token rejection & MAHSR JWT tests
        ├── operations.test.ts          # RBAC, cross-app gate scan, platform assign & targeting tests
        └── otp.test.ts                 # Legacy server OTP issuance, cooldown, invalid/expired tests
```

---

## Section 9 – Mobile Application Architecture

The passenger app (`mobile/`) is an **Expo SDK 58 + React Native 0.88.1** TypeScript application configured with React Navigation v7, Reanimated 4.7.1, Expo SecureStore, i18next, and native React Native Firebase (`@react-native-firebase/auth`).

### Session & Navigation Architecture
1. **Entrypoint (`mobile/App.tsx`):** Initializes i18n synchronously, prevents premature splash hiding via `expo-splash-screen`, and mounts `AppProvider`, `AppNavigator`, and `LaunchSplashOverlay` (full-bleed hero image fading smoothly over 280ms once context hydration finishes).
2. **State & Persistence (`mobile/src/context/AppContext.tsx`):**
   - Stores `mahsr_auth_token` in hardware/OS-backed `expo-secure-store` on native Android (migrating legacy `AsyncStorage` tokens automatically on upgrade).
   - Hydrates cached profile, language (`mahsr_language`), recent searches, stations, bookings, and notifications in parallel; validates token against `/api/auth/me` cleanly.
   - Manages WebSocket subscriptions (`subscribe:user` + dynamic `subscribe:schedule` for the active booking's schedule) and refreshes state immediately on `BOOKING_UPDATED`, `NOTIFICATION_CREATED`, `PLATFORM_CHANGED`, `BOARDING_STARTED`, `PASSENGER_BOARDED`, `TRAIN_POSITION_UPDATED`, `TRAIN_DELAYED`, `DESTINATION_APPROACHING`, and `JOURNEY_COMPLETED`.
3. **Automatic Live Journey Transition (`mobile/src/navigation/AppNavigator.tsx`):** Tracks `prevBookingStatesRef`; whenever an active booking moves from `BOOKED`/`AT_STATION`/`BOARDING` into `ONBOARD`, `AppContext` sets `justBoardedBookingId`, causing `AppNavigator` to trigger haptic confirmation and jump automatically to `MainTabs -> JourneyTab`.

### Mobile Folder Tree

```text
mobile/
├── App.tsx                             # Root SafeArea, GestureHandler, AppProvider, Navigator, SplashOverlay
├── app.json                            # Expo config (package com.mahsrconnect.passenger, plugins, adaptive icons)
├── eas.json                            # EAS Build APK profiles (development, preview, production)
├── google-services.json                # Client-side Firebase config (mahsr-connect-eb0b5)
├── package.json
├── tsconfig.json
├── .env.example
├── android/                            # Gitignored native Gradle project (local builds & NDK config)
├── assets/                             # App icons, adaptive icons, bullet-train-hero-portrait.jpg, coach/station images
└── src/
    ├── config/
    │   └── api.ts                      # Resolves EXPO_PUBLIC_API_URL -> Expo LAN host -> Android 10.0.2.2 -> localhost
    ├── constants/
    │   ├── journeyStates.ts            # Lifecycle badge configs, COACH_ORDER, isLiveJourneyAllowed()
    │   └── stations.ts                 # Fallback 12-station dataset when offline on startup
    ├── context/
    │   └── AppContext.tsx              # Auth session, SecureStore, Socket sync, bookings, notifications, language
    ├── i18n/
    │   ├── index.ts                    # i18next config + EN/HI/GU/MR resource bundles + RTL/locale helpers
    │   ├── notificationFormatter.ts    # Client-side multilingual formatter for backend event notifications
    │   ├── stationContent.ts           # Multilingual parking/taxi/metro/accessibility/facility catalog (12 stations)
    │   └── translations/{en,hi,gu,mr}.ts
    ├── navigation/
    │   ├── AppNavigator.tsx            # Auth-gated RootStack + 5-tab MainTabs + InAppAlertBanner overlay
    │   └── types.ts                    # Typed RootStackParamList & MainTabParamList
    ├── components/
    │   ├── AppButton.tsx, AppCard.tsx, AppInput.tsx, ScreenContainer.tsx, StatusBadge.tsx
    │   ├── InAppAlertBanner.tsx        # Foreground animated notification alert banner
    │   ├── LaunchSplashOverlay.tsx     # Full-screen hero splash overlay during boot hydration
    │   ├── QrCodeMatrix.tsx            # Vector QR matrix renderer via qrcode + react-native-svg
    │   └── StationPickerModal.tsx      # Searchable 12-station selector modal
    ├── screens/                        # 13 passenger workflow screens
    │   ├── SplashOnboardingScreen.tsx
    │   ├── HomePlannerScreen.tsx
    │   ├── TrainSearchResultsScreen.tsx
    │   ├── TrainDetailsScreen.tsx
    │   ├── CoachSeatSelectionScreen.tsx
    │   ├── BookingConfirmationScreen.tsx
    │   ├── MyTicketsScreen.tsx
    │   ├── QrTicketScreen.tsx
    │   ├── StationNavigationScreen.tsx
    │   ├── PlatformBoardingScreen.tsx
    │   ├── LiveJourneyScreen.tsx
    │   ├── NotificationCentreScreen.tsx
    │   └── ProfileSettingsScreen.tsx
    ├── services/
    │   ├── apiClient.ts                # Typed Fetch wrapper + ApiError + Firebase/OTP/booking endpoints
    │   ├── firebasePhoneAuth.ts        # @react-native-firebase/auth modular OTP wrapper & error mapper
    │   └── realtimeClient.ts           # Socket.IO client wrapper with room management & deduplication
    ├── theme/
    │   └── tokens.ts                   # Dark-mode palette, spacing, radii & typography tokens
    └── types/
        └── models.ts                   # Domain interfaces shared across screens & services
```

---

## Section 10 – Operations Website Architecture

The Operations Control Centre (`web/`) is a **React 19 + TypeScript + Vite 6** single-page application designed for authorized corridor controllers.

### Communication, Caching & RBAC Architecture
- **RBAC Enforcement:** Even though `LoginPage` handles operator sign-in (`mahsr_ops_token` in `localStorage`), `OperationsContext` inspects `user.role` and denies portal access unless `role === 'OPERATIONS_ADMIN'`, matching backend `requireOperations` middleware enforcement across all `/api/operations/*` and `/api/simulator/:id/*` endpoints.
- **Hybrid Sync Model:** `OperationsContext` opens a single Socket.IO connection with `query: { userId, role: 'OPERATIONS_ADMIN' }`. Incoming `mahsr:event` packets immediately update the live bell feed, display optional toast notifications, and call `queryClient.invalidateQueries` for affected operational keys (`overview`, `trains`, `train`, `platforms`, `bookings`, `events`). If the WebSocket disconnects, a 6-second interval marks sync stale and polls `/api/operations/overview`.
- **Vite Dev Proxy:** `web/vite.config.ts` proxies `/api` and `/socket.io` (`ws: true`) directly to `http://localhost:4000` in development unless `VITE_API_BASE_URL` / `VITE_WS_URL` are overridden.

### Operations Website Folder Tree

```text
web/
├── .env.example
├── index.html                          # Dark HTML shell with MC SVG favicon
├── package.json
├── tsconfig.json
├── vite.config.ts                      # Dev proxy for /api & /socket.io -> :4000
└── src/
    ├── App.tsx                         # QueryClientProvider, OperationsProvider, BrowserRouter, 14 route definitions
    ├── main.tsx                        # Mounts React 19 app & imports styles/theme.css
    ├── config/
    │   └── env.ts                      # VITE_API_BASE_URL & VITE_WS_URL config
    ├── context/
    │   └── OperationsContext.tsx       # RBAC verification, WS live feed, QueryClient invalidation & toast manager
    ├── components/
    │   ├── ShellLayout.tsx             # Sidebar (11 links), topbar status pills, WS alert drawer & toast stack
    │   ├── ConfirmModal.tsx            # Guarded confirmation modal for platform changes & simulator resets
    │   └── StatusPill.tsx              # Color-coded badges for journey/simulation/platform states
    ├── services/
    │   ├── apiClient.ts                # OperationsApiClient for all /api/operations/* endpoints
    │   └── realtimeClient.ts           # Socket.IO admin client with event deduplication
    ├── styles/
    │   └── theme.css                   # Complete dark operations CSS system (851 lines, no Tailwind CSS)
    ├── types/
    │   └── operations.ts               # Typed DTOs for overview KPIs, trains, platforms, bookings, scanner & audit events
    └── pages/
        ├── LoginPage.tsx               # Operator login & Access Denied RBAC screen
        ├── OverviewPage.tsx            # Corridor hero, 8 KPIs, Recharts progress chart, hub summary
        ├── TrainsPage.tsx              # Fleet filter & train directory
        ├── TrainDetailPage.tsx         # Stop timetable, coach occupancy & quick simulator triggers
        ├── LiveTrackingPage.tsx        # 12-station Northbound/Southbound schematic monitor
        ├── PlatformsPage.tsx           # Station platform occupancy & conflict-checked reassignment
        ├── BookingsPage.tsx            # Filterable/paginated registry + journey audit modal
        ├── QrScannerPage.tsx           # 3-decoder webcam QR gate scanner + manual payload boarding
        ├── AnnouncementsPage.tsx       # Targeted alert broadcast & announcement history
        ├── LiveOperationsMonitorPage.tsx # System health, delayed services, live stream + embedded SimulatorPage
        ├── SimulatorPage.tsx           # Simulator start/pause/reset/speed/advance/delay/approach controls
        ├── OperationsReportsPage.tsx   # Recharts analytics & CSV export
        ├── EventsAuditPage.tsx         # PostgreSQL simulation_events audit viewer
        ├── SettingsPage.tsx            # Endpoint diagnostics, RBAC profile & local toast toggle
        └── NotFoundPage.tsx            # Fallback 404 route view
```

---

## Section 11 – Database Architecture

MAHSR Connect uses **PostgreSQL** with raw parameterized SQL queries via `pg.Pool` (no ORM) and an ordered forward-only migration runner ([migrate.ts](backend/src/db/migrate.ts)) tracking applied `.sql` files in `schema_migrations`.

### Migration History & Table Catalog (20 Tables)

1. **`001_initial_schema.sql`** (`pgcrypto` extension + 18 core tables):
   - `schema_migrations`: `id`, `filename` (UNIQUE), `applied_at`.
   - `users`: `id` (UUID PK), `email` (UNIQUE), `phone`, `password_hash`, `full_name`, `is_guest`, `role`, `preferred_language`, `notification_prefs` (JSONB), `accessibility_prefs` (JSONB), `created_at`, `updated_at`.
   - `stations`: `id`, `code` (UNIQUE), `name`, `short_name`, `city`, `state`, `sequence_order` (UNIQUE), `km_from_mumbai`, `is_underground`, `latitude`, `longitude`, `platform_count`, `default_boarding_gate_prefix`, `tagline`, `parking_info` (JSONB), `taxi_info` (JSONB), `facilities` (JSONB), `accessibility_notes`.
   - `routes`: `id`, `code` (UNIQUE), `name`, `direction` (`NORTHBOUND`/`SOUTHBOUND`), `origin_station_code` (FK -> `stations.code`), `destination_station_code` (FK -> `stations.code`), `total_distance_km`.
   - `trains`: `id`, `train_number` (UNIQUE), `train_name`, `service_type` (`LIMITED_STOP`/`ALL_STOP`/`EXPRESS_SHUTTLE`), `direction`, `route_id` (FK -> `routes.id`), `total_coaches`, `max_speed_kmh`, `status`.
   - `schedules`: `id`, `train_id` (FK -> `trains.id`), `departure_time_ist`, `arrival_time_ist`, `duration_minutes`, `base_fare_standard`, `base_fare_executive`, `base_fare_business`, `runs_on_days`, `is_illustrative`.
   - `train_stops`: `id`, `schedule_id` (FK), `station_id` (FK), `stop_sequence`, `arrival_offset_min`, `departure_offset_min`, `scheduled_arrival`, `scheduled_departure`, `default_platform`, `default_gate`, `halt_minutes`, `distance_km`; `UNIQUE(schedule_id, stop_sequence)`, `UNIQUE(schedule_id, station_id)`.
   - `coaches`: `id`, `train_id` (FK), `coach_code`, `coach_class` (`BUSINESS`/`EXECUTIVE`/`STANDARD`), `seat_count`, `layout_type` (`2+1`/`2+2`/`3+2`), `position_index`; `UNIQUE(train_id, coach_code)`.
   - `seats`: `id`, `coach_id` (FK), `seat_number`, `row_num`, `col_letter`, `seat_type` (`WINDOW`/`AISLE`/`MIDDLE`), `is_accessible`; `UNIQUE(coach_id, seat_number)`.
   - `platforms`: `id`, `station_id` (FK), `platform_number`, `boarding_gate`, `status` (`NORMAL`/`CHANGED`/`CLOSED`); `UNIQUE(station_id, platform_number)`.
   - `bookings`: `id` (UUID PK), `booking_ref` (UNIQUE), `user_id` (FK -> `users.id`), `schedule_id` (FK), `origin_station_id` (FK), `destination_station_id` (FK), `travel_date`, `coach_class`, `journey_state` (`BOOKED`/`AT_STATION`/`BOARDING`/`ONBOARD`/`ARRIVING`/`COMPLETED`/`CANCELLED`), `total_fare_inr`, `fare_breakdown` (JSONB), `assigned_platform`, `boarding_gate`, `boarding_status` (`NOT_STARTED`/`OPEN`/`COMPLETED`), `payment_status`, `assistance_requested`, `assistance_note`, `created_at`, `updated_at`; indexes on `(user_id)` and `(schedule_id, travel_date)`.
   - `passengers`: `id` (UUID PK), `booking_id` (FK), `full_name`, `age` (`1..120`), `gender`, `id_type`, `id_last4`, `seat_id` (FK -> `seats.id`), `coach_code`, `seat_number`, `passenger_fare_inr`, `accessibility_need`; indexes on `booking_id` and `seat_id`.
   - `seat_locks`: `id` (UUID PK), `schedule_id` (FK), `travel_date`, `seat_id` (FK), `locked_by_user_id` (FK -> `users.id`), `expires_at`, `created_at`; `UNIQUE(schedule_id, travel_date, seat_id)`.
   - `tickets`: `id` (UUID PK), `booking_id` (UNIQUE FK -> `bookings.id`), `ticket_code` (UNIQUE), `qr_payload`, `qr_signature`, `status` (`VALID`/`USED`/`CANCELLED`), `issued_at`, `validated_at`.
   - `boarding_records`: `id` (UUID PK), `booking_id` (FK), `ticket_id` (FK), `boarded_at`, `gate_scanned`, `platform_used`, `verified_by`.
   - `journey_state_history`: `id`, `booking_id` (FK), `from_state`, `to_state`, `reason`, `triggered_by`, `created_at`.
   - `notifications`: `id` (UUID PK), `user_id` (FK), `booking_id` (FK nullable), `train_id` (FK nullable), `event_type`, `title`, `body`, `metadata` (JSONB), `is_read`, `dedupe_key`, `created_at`; `UNIQUE(user_id, dedupe_key)`, index on `(user_id, created_at DESC)`.
   - `simulation_states`: `schedule_id` (PK & FK -> `schedules.id`), `train_id` (FK), `is_running`, `speed_multiplier`, `elapsed_sim_minutes`, `progress_ratio`, `current_km`, `current_speed_kmh`, `current_station_code`, `next_station_code`, `eta_next_station_min`, `eta_destination_min`, `delay_minutes`, `active_platform`, `boarding_status`, `phase` (`SCHEDULED`/`BOARDING`/`EN_ROUTE`/`APPROACHING`/`ARRIVED`), `updated_at`.
   - `simulation_events`: `id`, `schedule_id` (FK), `train_id` (FK), `event_type`, `payload` (JSONB), `triggered_by`, `created_at`.
2. **`002_operations_announcements.sql`**:
   - `operational_announcements`: `id` (UUID PK), `title`, `message`, `announcement_type`, `schedule_id` (FK nullable), `station_code` (FK -> `stations.code` nullable), `target_audience`, `priority` (`NORMAL`/`HIGH`/`CRITICAL`), `delivered_count`, `created_by_user_id` (FK -> `users.id`), `created_at`; index on `created_at DESC`.
3. **`003_phone_otp.sql`**:
   - Adds `users.phone_verified BOOLEAN NOT NULL DEFAULT FALSE`.
   - `otp_challenges`: `id` (UUID PK), `phone`, `otp_hash`, `expires_at`, `attempts`, `max_attempts`, `consumed_at`, `created_at`; index on `(phone, created_at DESC)`.

### Database Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : places
    USERS ||--o{ SEAT_LOCKS : holds
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ OPERATIONAL_ANNOUNCEMENTS : broadcasts

    STATIONS ||--o{ PLATFORMS : has
    STATIONS ||--o{ TRAIN_STOPS : hosts
    STATIONS ||--o{ ROUTES : bounds
    ROUTES ||--o{ TRAINS : defines

    TRAINS ||--o{ SCHEDULES : operates
    TRAINS ||--o{ COACHES : comprises
    COACHES ||--o{ SEATS : contains

    SCHEDULES ||--o{ TRAIN_STOPS : stops_at
    SCHEDULES ||--o{ BOOKINGS : books_on
    SCHEDULES ||--o{ SEAT_LOCKS : locks_for
    SCHEDULES ||--|| SIMULATION_STATES : simulated_by
    SCHEDULES ||--o{ SIMULATION_EVENTS : logs

    BOOKINGS ||--o{ PASSENGERS : carries
    BOOKINGS ||--|| TICKETS : issues
    BOOKINGS ||--o{ BOARDING_RECORDS : records
    BOOKINGS ||--o{ JOURNEY_STATE_HISTORY : audits
    BOOKINGS ||--o{ NOTIFICATIONS : triggers
    SEATS ||--o{ PASSENGERS : assigned_to
    SEATS ||--o{ SEAT_LOCKS : locked_by
    TICKETS ||--o{ BOARDING_RECORDS : scanned_in
```

---

## Section 12 – API Documentation

Base URL: `http://<host>:4000`. All authenticated routes expect `Authorization: Bearer <MAHSR_JWT>`. `OPERATIONS_ADMIN` routes reject `PASSENGER` JWTs with `403`.

### System Health & API Directory

| Method | Endpoint | Auth | Purpose | Response / Error Codes |
|---|---|---|---|---|
| `GET` | `/health` | Public | Verify backend & PostgreSQL availability | `200 { status: "ok", database: "connected" }` / `503` degraded |
| `GET` | `/api/docs` | Public | List API endpoints, corridor notice & realtime events | `200 { service, version, corridor, realtimeEvents, endpoints }` |

### Authentication & Passenger Profile (`/api/auth`)

| Method | Endpoint | Auth | Request Query / Body | Response & Errors |
|---|---|---|---|---|
| `POST` | `/api/auth/register` | Public | `{ email, password (min 6), fullName, phone?, preferredLanguage? }` | `201 { token, user }` / `409` duplicate email |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | `200 { token, user }` / `401` invalid credentials |
| `POST` | `/api/auth/guest` | Public | `{ fullName?, preferredLanguage? }` | `201 { token, user }` (`isGuest: true`, random demo suffix) |
| `GET` | `/api/auth/firebase/status` | Public | — | `200 { enabled, projectId, revocationCheckEnabled }` |
| `POST` | `/api/auth/firebase-phone` | Public | `{ idToken (min 20), fullName?, preferredLanguage? }` | `200 { token, user, authProvider: "firebase" }` / `400` invalid E.164 or body / `401 FIREBASE_TOKEN_*` |
| `GET` | `/api/auth/otp/status` *(Legacy/SMS)* | Public | — | `200 { smsConfigured, provider }` (`none`/`twilio`/`msg91`) |
| `POST` | `/api/auth/otp/request` *(Legacy/SMS)* | Public | `{ phone }` (E.164, `+91` `[6-9]\d{9}`) | `200 { sent, expiresInSeconds, resendCooldownSeconds }` / `400` / `429` cooldown/limit / `503 SMS_PROVIDER_NOT_CONFIGURED` |
| `POST` | `/api/auth/otp/verify` *(Legacy/SMS)* | Public | `{ phone, otp (6 digits), fullName?, preferredLanguage? }` | `200 { token, user }` / `401 OTP_INVALID\|OTP_EXPIRED` / `429 OTP_MAX_ATTEMPTS` |
| `GET` | `/api/auth/me` | `requireAuth` | — | `200 { user }` / `401` / `404` |
| `PATCH` | `/api/auth/preferences` | `requireAuth` | `{ fullName?, phone?, preferredLanguage?, notificationPrefs?, accessibilityPrefs? }` | `200 { user }` / `404` |

### Stations & Journey Planning (`/api/stations`, `/api/trains`)

| Method | Endpoint | Auth | Request Query / Body | Response & Errors |
|---|---|---|---|---|
| `GET` | `/api/stations` | Public | — | `200 { corridor, totalDistanceKm: 508.2, stationCount: 12, stations }` |
| `GET` | `/api/stations/:code` | Public | Path `code` (e.g. `MUM`, `SRT`) | `200 { station: { ..., platforms, prototypeNotice } }` / `404` |
| `GET` | `/api/trains/search` *(Illustrative data)* | Public | `?from=MUM&to=SBR&date=YYYY-MM-DD&passengers=1&serviceType=ALL` | `200 { query, count, trains }` (fares & seat availability per class) / `400` same stations / `404` invalid station |
| `GET` | `/api/trains/:scheduleId` | Public | Path `scheduleId` (int) | `200 { schedule: { ..., fares, stops, coaches, simulation } }` / `400` / `404` |
| `GET` | `/api/trains/:scheduleId/seats` | `optionalAuth` | `?date=YYYY-MM-DD` | `200 { scheduleId, travelDate, coaches: [{ ..., seats: [{ status, lockedByMe }] }] }` / `404` |

### Bookings & Assistance (`/api/bookings`)

| Method | Endpoint | Auth | Request Query / Body | Response & Errors |
|---|---|---|---|---|
| `POST` | `/api/bookings/lock-seats` | `requireAuth` | `{ scheduleId, travelDate, seatIds (1..6) }` | `200 { locked: true, seatIds, expiresInSeconds: 300 }` / `409` booked or locked by other user |
| `POST` | `/api/bookings` | `requireAuth` | `{ scheduleId, originCode, destinationCode, travelDate, coachClass, passengers: [{ fullName, age, gender, idType?, idLast4?, seatId, accessibilityNeed? }] }` | `201 { booking }` / `400` validation or duplicate seats / `404` / `409` seat conflict |
| `GET` | `/api/bookings` | `requireAuth` | — | `200 { bookings }` for current passenger |
| `GET` | `/api/bookings/:id` | `requireAuth` | Path `id` (UUID) | `200 { booking }` / `404` |
| `POST` | `/api/bookings/:id/arrive-station` | `requireAuth` | Path `id` (UUID) | `200 { booking }` (`BOOKED -> AT_STATION`) / `404` / `409` invalid transition |
| `POST` | `/api/bookings/:id/board` | `requireOps` | Path `id` (UUID) | `200 { booking }` (`-> ONBOARD`, inserts `boarding_records`) / `404` / `409` boarding `NOT_STARTED` |
| `POST` | `/api/bookings/:id/cancel` | `requireAuth` | Path `id` (UUID) | `200 { booking }` (`-> CANCELLED`, cancels ticket) / `404` / `409` |
| `POST` | `/api/bookings/:id/assistance` | `requireAuth` | `{ note? }` (max 240 chars) | `200 { booking }` / `404` |

### Tickets & QR Verification (`/api/tickets`)

| Method | Endpoint | Auth | Request Body | Response & Errors |
|---|---|---|---|---|
| `GET` | `/api/tickets/booking/:bookingId` | `requireAuth` | — | `200 { ticket: { qrPayload, qrSignature, status, ... } }` / `404` |
| `POST` | `/api/tickets/validate` | Public | `{ qrPayload }` (`MAHSR1.<data>.<sig>`) | `200 { valid: true, ticket }` / `400 TAMPERED_TICKET\|INVALID_TICKET` / `404` / `409` cancelled |

### Notifications (`/api/notifications`)

| Method | Endpoint | Auth | Purpose | Response & Errors |
|---|---|---|---|---|
| `GET` | `/api/notifications` | `requireAuth` | Fetch up to 100 alerts + unread counter | `200 { unreadCount, notifications }` |
| `PATCH` | `/api/notifications/:id/read` | `requireAuth` | Mark one alert read | `200 { success: true }` / `404` |
| `POST` | `/api/notifications/read-all` | `requireAuth` | Mark all alerts read | `200 { success: true }` |

### Operations Control Centre & Simulator (`/api/operations`, `/api/simulator`)

*(All `/api/operations/*` and write `/api/simulator/:scheduleId/*` routes require `OPERATIONS_ADMIN` JWT; `GET /api/simulator/status/:scheduleId` is public; simulator routes are prototype/demo simulation tools.)*

| Method | Endpoint | Auth | Request Query / Body | Response & Errors |
|---|---|---|---|---|
| `GET` | `/api/operations/overview` | `requireOps` | — | `200 { kpis, trains, alerts, recentEvents, serverTimestamp }` |
| `GET` | `/api/operations/trains` | `requireOps` | — | `200 { trains }` |
| `GET` | `/api/operations/trains/:scheduleId` | `requireOps` | Path `scheduleId` | `200 { train: { ..., stops, coaches, bookingSummary, recentEvents, simulation } }` / `400` / `404` |
| `GET` | `/api/operations/platforms` | `requireOps` | `?stationCode=MUM` | `200 { station, platforms, stationTrains }` / `404` |
| `POST` | `/api/operations/platforms/assign` | `requireOps` | `{ scheduleId, stationCode, newPlatform (1..6), newGate? }` | `200 { success, stationCode, scheduleId, newPlatform, newGate, simulation }` / `400` / `404` / `409` conflict within ±25 min |
| `GET` | `/api/operations/bookings` | `requireOps` | `?q=&scheduleId=&originCode=&destinationCode=&journeyState=&boardingStatus=&page=1&limit=20&sortBy=created_at&sortDir=desc` | `200 { pagination, bookings }` |
| `GET` | `/api/operations/bookings/:id` | `requireOps` | Path `id` (UUID) | `200 { booking: { ..., ticket, passengers, journeyHistory, boardingRecords } }` / `404` |
| `POST` | `/api/operations/gate/scan` | `requireOps` | `{ qrPayload?, bookingRef?, expectedScheduleId?, gateId?, autoOpenBoarding? }` | `200 { valid: true, code: "VALID_TICKET", ticket }` / `400 INVALID_TICKET\|TAMPERED_TICKET` / `409 WRONG_TRAIN\|CANCELLED_BOOKING\|ALREADY_BOARDED\|NOT_ELIGIBLE_FOR_BOARDING` |
| `GET` | `/api/operations/announcements` | `requireOps` | — | `200 { announcements }` (latest 50) |
| `POST` | `/api/operations/announcements` | `requireOps` | `{ title, message, announcementType, scheduleId?, stationCode?, targetAudience, priority? }` | `201 { announcement }` (delivers deduplicated notifications + WS emit) / `400` |
| `GET` | `/api/operations/events` | `requireOps` | `?scheduleId=&eventType=` | `200 { events }` (latest 100) |
| `GET` | `/api/simulator/status/:scheduleId` | Public | Path `scheduleId` | `200 { simulation, recentEvents }` / `404` |
| `POST` | `/api/simulator/:scheduleId/{start,pause,reset,open-boarding}` *(and `/api/operations/simulator/...`)* | `requireOps` | Optional `{ speedMultiplier }` on `start` | `200 { simulation }` |
| `POST` | `/api/simulator/:scheduleId/speed` *(and ops alias)* | `requireOps` | `{ speedMultiplier (1..600) }` | `200 { simulation }` |
| `POST` | `/api/simulator/:scheduleId/delay` *(and ops alias)* | `requireOps` | `{ delayMinutes (1..180), reason? }` | `200 { simulation }` |
| `POST` | `/api/simulator/:scheduleId/advance` *(and ops alias)* | `requireOps` | `{ deltaSimMinutes (0.1..300) }` | `200 { simulation }` |
| `POST` | `/api/operations/simulator/:scheduleId/trigger-approach` | `requireOps` | — | `200 { simulation }` (jumps to 88% duration) / `404` |

---

## Section 13 – Authentication and Security

### 1. Firebase Phone Authentication Flow
1. **Mobile Client (`mobile/src/services/firebasePhoneAuth.ts`, `SplashOnboardingScreen.tsx`):**
   - Validates country code + phone digits (`+91` requires `6-9` + 9 digits; international requires 7–14 digits) and invokes `signInWithPhoneNumber(getAuth(), fullPhoneE164)`.
   - Handles 6-digit OTP entry (auto-advance, paste split, 60-second resend cooldown) and calls `confirmation.confirm(code)` followed by `getIdToken(credential.user, true)`.
   - Maps Firebase SDK error codes (`auth/invalid-phone-number`, `auth/invalid-verification-code`, `auth/code-expired`, `auth/session-expired`, `auth/too-many-requests`, `auth/network-request-failed`, `auth/operation-not-allowed`, `auth/app-not-authorized`) into localized i18n messages.
2. **Backend Verification (`backend/src/services/firebaseAuth.ts`, `POST /api/auth/firebase-phone`):**
   - Lazily initializes `firebase-admin` using `FIREBASE_SERVICE_ACCOUNT_JSON`, `FIREBASE_SERVICE_ACCOUNT_PATH` / `GOOGLE_APPLICATION_CREDENTIALS`, or `FIREBASE_PROJECT_ID` (`mahsr-connect-eb0b5`).
   - Calls `verifyIdToken(idToken, revocationCheckEnabled)` (validating RS256 Google public keys, issuer, audience `mahsr-connect-eb0b5`, and expiry; revocation check is enabled only when service account credentials are provided).
   - Rejects tokens where `firebase.sign_in_provider !== 'phone'` or `phone_number` is absent.
   - Normalizes E.164 phone number and executes `findOrCreatePhoneUserSession()` to reuse or create a verified non-guest passenger (`phone_verified = TRUE`, `is_guest = FALSE`), then signs a **7-day MAHSR Connect JWT** (`signAuthToken`) returned to the mobile app.
3. **Client Storage (`mobile/src/context/AppContext.tsx`):** Stores the MAHSR JWT in `expo-secure-store` (not Firebase tokens or admin credentials). Never stores Firebase Admin service account credentials anywhere inside `mobile/`.

> **Important Current Integration Status (Unresolved Verification):**
> Firebase Phone Authentication and backend Firebase Admin verification are implemented in the codebase and verified by automated backend unit/integration tests and TypeScript checks. However:
> 1. **End-to-end live verification on emulator/device has NOT been completed** yet (requires Phone Sign-In + fictional test numbers enabled in Firebase Console `mahsr-connect-eb0b5` and a fresh APK build containing `@react-native-firebase/auth`).
> 2. **Legacy `SMS Gateway Required` UI artifacts remain in code:** While `handleRequestOtp` in [SplashOnboardingScreen.tsx](mobile/src/screens/SplashOnboardingScreen.tsx#L72-L148) calls `sendFirebasePhoneOtp()`, the screen still retains `smsNotConfigured` state and the `auth.smsNotConfiguredTitle` (`"SMS Gateway Required"`) notice banner JSX from the older backend SMS OTP flow. If an older pre-Firebase APK is still installed on an emulator/device, users will continue hitting `/api/auth/otp/request` and seeing `SMS Gateway Required` until a newly built APK is installed.

### 2. Other Authentication Paths
- **Guest Mode (`POST /api/auth/guest`):** Issues a `PASSENGER` (`isGuest: true`) JWT for quick trial bookings.
- **Email & Password (`POST /api/auth/register`, `POST /api/auth/login`):** `bcryptjs` salted password hashes + 7-day JWTs (used by both passengers and `OPERATIONS_ADMIN` web operators).
- **Legacy Backend SMS OTP Routes (`GET /api/auth/otp/status`, `POST /api/auth/otp/request`, `POST /api/auth/otp/verify`):** Retained in `backend/src/routes/auth.ts` for backwards compatibility with `003_phone_otp.sql` (`otp_challenges`). Enforces 60s resend cooldown, 5 requests per 15-minute window, 5-minute challenge expiry, max 5 wrong attempts, and returns HTTP `503 SMS_PROVIDER_NOT_CONFIGURED` if Twilio/MSG91 variables are unset.

### 3. Security Controls Summary
- **HTTP Hardening:** `helmet()` middleware + 1 MB JSON body limit (`backend/src/app.ts`).
- **Validation:** Every request body/query schema validated with `zod` before database operations.
- **PII Protection:** Operations booking views expose masked `idLast4` document digits instead of full government ID strings.
- **Authorization:** Strict separation between `PASSENGER` and `OPERATIONS_ADMIN` via `requireOperations`; Firebase Admin credentials live strictly in server environment variables (never committed or bundled into `mobile/`).
- **Secret Hygiene:** `.gitignore` ignores all `.env` files, `*serviceAccount*.json`, `*credentials*.json`, `*.keystore`, `*.jks`, and `mobile/android/`.

---

## Section 14 – Real-Time Train and Journey System

The corridor telemetry engine lives in `backend/src/services/trainSimulator.ts` (`TrainSimulatorEngine`) and synchronizes state with PostgreSQL (`simulation_states`, `simulation_events`) and Socket.IO.

### Simulator Kinematics & Lifecycle
- **Background Loop:** Ticks every `SIMULATOR_TICK_MS` (`2000` ms default), advancing all rows where `is_running = TRUE` by `(tickMs / 60000) * speed_multiplier` simulated minutes (`4` simulated minutes per 2-second wall-clock tick at `120x`).
- **Kinematics Model (`computeKinematics`):**
  - During scheduled station halts (`arrival_offset_min <= elapsed < departure_offset_min`): speed drops to `0 km/h` and train locks to the station's km marker.
  - Between stops: linearly interpolates `current_km` and computes illustrative speed along a sinusoidal acceleration/cruising/braking arc peaking at `320 km/h`:
    `Math.round(140 + 180 * Math.sin(Math.PI * clampedSegFrac))`
  - **Delay Injection (`triggerDelay`):** Increases `delay_minutes`, adds delay to `eta_next_station_min` and `eta_destination_min`, inserts `TRAIN_DELAYED` simulation events + deduplicated passenger notifications, and emits `TRAIN_DELAYED`.
- **Automatic Milestone Transitions (`advanceSimulation`):**
  - **Approach (`progressRatio >= 0.85` or `etaDestinationMin <= 12`):** Updates simulator `phase = 'APPROACHING'`, transitions `ONBOARD` bookings to `ARRIVING`, issues `DESTINATION_APPROACHING` notifications, and emits WebSocket events.
  - **Arrival (`progressRatio >= 1`):** Sets `phase = 'ARRIVED'`, `is_running = FALSE`, transitions `ONBOARD`/`ARRIVING` bookings to `COMPLETED`, marks `VALID` tickets as `USED`, and emits `JOURNEY_COMPLETED`.
  - **Platform Assignment (`POST /api/operations/platforms/assign` / `triggerPlatformChange`):** Updates `train_stops` and `bookings.assigned_platform`/`boarding_gate`, notifies matching train passengers, and emits `PLATFORM_CHANGED`.

> **Simulated Data Boundary:** All speed, ETA, and corridor coordinates come from `TrainSimulatorEngine` computations over seeded illustrative `schedules` and `train_stops`—not live signalling, train-borne ETCS/TCAS equipment, or GPS receivers.

---

## Section 15 – QR Ticketing and Boarding System

1. **QR Creation (`backend/src/services/qrTicket.ts`):**
   - At booking confirmation (`POST /api/bookings`), the backend serializes claims `{ v: 1, ticketCode, bookingRef, trainNumber, originCode, destinationCode, travelDate, seats, issuedAt }` into Base64URL JSON.
   - Signs the Base64URL string using HMAC-SHA256 with `env.qrSigningSecret`:
     `MAHSR1.<base64urlPayload>.<hmacHexSignature>`
   - Stores both `qr_payload` and `qr_signature` in PostgreSQL `tickets`.
2. **Rendering (`mobile/src/components/QrCodeMatrix.tsx`):** Generates deterministic QR modules via `qrcode` (`errorCorrectionLevel: 'M'`) with at least a 4.5-module quiet zone margin rendered cleanly with `react-native-svg`.
3. **Dual Verification Modes:**
   - **Public Verification (`POST /api/tickets/validate`):** Verifies structure (`MAHSR1.*.*`), recomputes HMAC-SHA256, compares signatures using constant-time `crypto.timingSafeEqual`, checks matching PostgreSQL ticket record and non-`CANCELLED` status, and timestamps `validated_at`.
   - **Operator Gate Boarding (`POST /api/operations/gate/scan`):** Requires `OPERATIONS_ADMIN`. Supports live webcam scanning in [QrScannerPage.tsx](web/src/pages/QrScannerPage.tsx) (`BarcodeDetector` -> `@zxing/browser` -> `jsqr` with ROI crop + inverted fallback) or manual `qrPayload`/`bookingRef` input.
4. **Boarding Authorization & Duplicate Protection:**
   - Locks booking row (`FOR UPDATE OF b`), checks schedule match (`WRONG_TRAIN` if mismatched), rejects cancelled bookings (`CANCELLED_BOOKING`), rejects duplicate gate scans (`ALREADY_BOARDED` when ticket `USED` or already `ONBOARD`/`ARRIVING`/`COMPLETED`), and requires boarding to be open (optionally auto-opening if `autoOpenBoarding = true`, otherwise `409 NOT_ELIGIBLE_FOR_BOARDING`).
   - Transitions booking state `BOOKED|AT_STATION|BOARDING -> ONBOARD`, writes `boarding_records`, emits `PASSENGER_BOARDED` to user & schedule rooms, and pushes localized `PASSENGER_BOARDED` notification—triggering automatic Live Journey Mode activation on the passenger's device.

---

## Section 16 – Multilingual Support

MAHSR Connect provides full runtime multilingual support across **4 languages**:

| Code | Display Name | Locale | Coverage |
|---|---|---|---|
| `en` | English | `en-IN` | Default & fallback (`fallbackLng: 'en'`) |
| `hi` | हिन्दी (Hindi) | `hi-IN` | Full UI + Auth errors + Stations + Notifications |
| `gu` | ગુજરાતી (Gujarati) | `gu-IN` | Full UI + Auth errors + Stations + Notifications |
| `mr` | मराठी (Marathi) | `mr-IN` | Full UI + Auth errors + Stations + Notifications |

- **UI Translations (`mobile/src/i18n/translations/{en,hi,gu,mr}.ts`):** Managed via `i18next` and `react-i18next`. Changing languages from `SplashOnboardingScreen` or `ProfileSettingsScreen` updates `i18n.changeLanguage()` immediately, persists to `AsyncStorage` (`mahsr_language`), and syncs `preferredLanguage` via `PATCH /api/auth/preferences` when authenticated.
- **Station Infrastructure Localization (`mobile/src/i18n/stationContent.ts`):** Translates parking availability, pickup/drop zones, taxi/app-cab stands, metro connections, accessibility notes, and terminal facilities (`getLocalizedStationContent`, `getLocalizedFacilityZone`) for all 12 official stations without altering proper station names or train numbers.
- **Server Notification Localization (`mobile/src/i18n/notificationFormatter.ts`):** Formats system-generated event notifications (`BOOKING_CONFIRMED`, `BOARDING_STARTED`, `PASSENGER_BOARDED`, `PLATFORM_CHANGED`, `TRAIN_DELAYED`, `DESTINATION_APPROACHING`, `JOURNEY_COMPLETED`) in the active UI language using structured `notification.metadata` plus regex parameter extraction, while preserving free-form operator announcements verbatim.

---

## Section 17 – Installation and Local Development

### Prerequisites
- **Node.js:** v20+ or v22+ recommended (`@types/node ^22.13.10` in backend; verified running in Node.js v26.4.0 local dev)
- **npm:** v10+
- **PostgreSQL:** PostgreSQL 17 (with `pgcrypto` support)
- **Java / JDK:** JDK 17+ (for Android Gradle builds)
- **Android SDK & NDK:** Android Studio / SDK Command-line Tools + **NDK `28.2.13676358`** (for native Android builds)
- **Firebase Project (`mahsr-connect-eb0b5`):** Phone sign-in enabled in Firebase Authentication Console with fictional test phone numbers configured for local/demo verification, plus `mobile/google-services.json` matching `com.mahsrconnect.passenger`.

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/NihalMishra3009/MAHASR-CONNECT-.git
cd MAHASR-CONNECT-

npm --prefix backend install
npm --prefix web install
npm --prefix mobile install
```

### 2. Configure Environment Variables (Never Commit `.env` Files)

#### Backend (`backend/.env` copied from `backend/.env.example`)
| Variable | Purpose |
|---|---|
| `PORT` | HTTP & Socket.IO server port (default `4000`) |
| `NODE_ENV` | `development` / `test` / `production` |
| `CORS_ORIGIN` | Allowed CORS origins (`*` in local dev) |
| `DATABASE_URL` | PostgreSQL connection string (e.g. `postgresql://postgres:<password>@localhost:5432/mahsr_connect`) |
| `JWT_SECRET` | Secret key used to sign/verify 7-day MAHSR JWTs |
| `QR_SIGNING_SECRET` | Secret key used for HMAC-SHA256 `MAHSR1` QR signatures |
| `SIMULATOR_SPEED_MULTIPLIER` | Default simulation speed factor (`120`) |
| `SIMULATOR_TICK_MS` | Background simulator loop interval in ms (`2000`) |
| `FIREBASE_PROJECT_ID` | Firebase project ID (`mahsr-connect-eb0b5`) for token issuer/audience validation |
| `FIREBASE_SERVICE_ACCOUNT_PATH` / `FIREBASE_SERVICE_ACCOUNT_JSON` / `GOOGLE_APPLICATION_CREDENTIALS` | Optional server-side service account credentials to enable Firebase token revocation checks (`checkRevoked=true`) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` | Optional credentials for legacy `/api/auth/otp/*` SMS fallback |

#### Operations Web (`web/.env` copied from `web/.env.example`)
| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Optional API base URL if bypassing Vite proxy (default `http://localhost:4000`) |
| `VITE_WS_URL` | Socket.IO server origin (`http://localhost:4000`) |

#### Mobile (`mobile/.env` copied from `mobile/.env.example`)
| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_API_URL` | Reachable backend API URL baked into Expo client bundles |

### 3. Initialize Database & Run Servers

```bash
psql -U postgres -c "CREATE DATABASE mahsr_connect;"
npm run db:migrate
npm run db:seed

# Terminal 1: Backend API + Socket.IO + Train Simulator (http://localhost:4000)
npm run dev:backend

# Terminal 2: Operations Control Center (http://localhost:5173)
npm run dev:web

# Terminal 3: Mobile Metro Dev Server
npm run start:mobile
```

> Inspect [backend/src/db/seed.ts](backend/src/db/seed.ts) locally for the seeded demo passenger (`aarav.mehta@mahsr-demo.in`) and operator (`ops.control@mahsr-demo.in`) accounts created in PostgreSQL.

### 4. Mobile Networking (Emulator vs. Physical Device)
- **Android Emulator (`emulator-5554`):** Default fallback in [mobile/src/config/api.ts](mobile/src/config/api.ts) maps `localhost` host traffic to `http://10.0.2.2:4000`, or set `EXPO_PUBLIC_API_URL=http://10.0.2.2:4000` in `mobile/.env` (or run `adb reverse tcp:4000 tcp:4000`).
- **Physical Android Device:** `localhost` and `10.0.2.2` will **not** reach your development computer from a physical phone. Set `EXPO_PUBLIC_API_URL=http://<YOUR_PC_LAN_IP>:4000` on shared Wi-Fi for local testing, and use an **HTTPS** reverse proxy/domain in production deployments (`usesCleartextTraffic: true` is enabled only for local prototype convenience).

---

## Section 18 – Android APK Build and Configuration

- **Expo & Package Identity ([mobile/app.json](mobile/app.json)):**
  - `expo.android.package`: `com.mahsrconnect.passenger`, `versionCode`: `2`, `version`: `1.0.0`.
  - `expo.android.googleServicesFile`: `./google-services.json`.
  - Native plugins configured: `expo-image`, `expo-splash-screen`, `expo-build-properties`, `expo-secure-store`, `@react-native-firebase/app`, `@react-native-firebase/auth`.
  - Runtime properties ([mobile/android/gradle.properties](mobile/android/gradle.properties) locally): **Hermes enabled**, **New Architecture enabled** (`newArchEnabled=true`), Edge-to-Edge enabled, release R8 minification & PNG crunch enabled.
- **EAS Build Config ([mobile/eas.json](mobile/eas.json)):** Defines `development`, `preview`, and `production` Android APK profiles.

> **Important Git Repository Limitation (`mobile/android/` is Gitignored):**
> Both `.gitignore` and `mobile/.gitignore` intentionally exclude `mobile/android/` (alongside `*.keystore`, `.env`, APKs, and native CMake/Gradle caches). Consequently, local Gradle customizations applied on the development workstation are **not** reproduced automatically by a fresh `git clone`:
> 1. **Pinned Valid NDK:** Local `mobile/android/gradle.properties` sets `ndkVersion=28.2.13676358` so `ExpoRootProjectPlugin.kt` does not fall back to an incomplete local `27.1.12297006` NDK stub.
> 2. **Windows CMake `MAX_PATH` Staging Workaround:** Local `mobile/android/build.gradle` and `mobile/android/app/build.gradle` set `buildStagingDirectory` to `C:/Temp/mahsr_cxx/${sub.name}` (and `app`) plus `-DCMAKE_OBJECT_PATH_MAX=245` to bypass Windows 260-character path overflows during Ninja/C++ builds.
> 3. **Release Signing & Firebase Plugin:** Local `mobile/android/app/` holds the release keystore (`mahsr-release.keystore`, **not tracked in Git**), `com.google.gms:google-services:4.5.0`, and copied `google-services.json`. A fresh clone must run `npx expo prebuild --platform android`, supply its own release keystore/signing credentials, and re-apply Windows CMake/NDK pins if building locally on Windows.

### Reference Build & Install Commands (Do Not Commit Keystores)

```powershell
# Re-generate native Android folder on fresh clone (if needed)
cd mobile
npx expo prebuild --platform android

# Build signed standalone release APK (requires configured keystore & valid NDK 28.2.13676358)
cd android
.\gradlew.bat assembleRelease --no-daemon

# Install and launch on connected emulator/device
adb install -r app\build\outputs\apk\release\app-release.apk
adb shell am start -W -n com.mahsrconnect.passenger/.MainActivity
```

---

## Section 19 – Testing and Quality Assurance

### Automated Test & Typecheck Commands

```bash
npm run typecheck:backend
npm run typecheck:mobile
npm run typecheck:web
npm run test:backend
npm run build:backend
npm run build:web
```

### Verified Checks on Current Commit (`24566a5`)

| Check | Scope / Details | Latest Verified Result |
|---|---|---|
| `npm run typecheck:backend` | `backend/tsconfig.json` (`tsc --noEmit`) | **PASS** (verified against `24566a5`) |
| `npm run typecheck:mobile` | `mobile/tsconfig.json` (`tsc --noEmit`) | **PASS** (verified against `24566a5`) |
| `npm run typecheck:web` | `web/tsconfig.json` (`tsc --noEmit`) | **PASS** (verified against `24566a5`) |
| `npm run test:backend` | **18/18 tests across 4 suites** (`api.test.ts` 6 tests, `firebaseAuth.test.ts` 5 tests, `operations.test.ts` 3 tests, `otp.test.ts` 4 tests) against local PostgreSQL | **PASS (18/18)** (verified against `24566a5`; `firebaseAuth.test.ts` tests real `firebase-admin` forged-token rejection + stubbed valid ID token issuance) |
| Gradle `:app:processReleaseGoogleServices` | Verified prior to commit (`ndk: 28.2.13676358`, `@react-native-firebase_app` + `auth` autolinking, `google-services.json`) | **PASS** (local `mobile/android/`) |
| Gradle `signingReport` | Extracted Debug & Release SHA-1 / SHA-256 for `com.mahsrconnect.passenger` | **PASS** (local `mobile/android/`) |

### Pending Manual & Device Verification
- Rebuild release APK incorporating `@react-native-firebase/auth` (last `app-release.apk` on disk predates Firebase auth commits).
- Enable Phone Auth + register fictional test phone numbers in Firebase Console (`mahsr-connect-eb0b5`) and test OTP send/verify/token exchange end-to-end on Android emulator and physical Android device.
- Re-verify booking -> gate scan -> auto Live Journey Mode -> simulator arrival after installing updated Firebase APK.

---

## Section 20 – Project Development History

Based directly on repository commit history (`git log --all`):

1. **`9a6492e` — Initial Full-Stack Platform Checkpoint:** Established shared PostgreSQL schema (`001_initial_schema.sql`), Express API, Journey State Machine, HMAC QR ticketing, simulator engine, React Native passenger app, and React/Vite operations scaffolding.
2. **`a610fd5` — Operations Website QA & Integration Verification:** Hardened RBAC (`OPERATIONS_ADMIN`), announcement schema/migrations (`002_operations_announcements.sql`), platform management, booking registry, and cross-app sync tests.
3. **`a0ee341` — Standalone Android APK Configuration:** Configured `app.json` (`com.mahsrconnect.passenger`), adaptive icons, `expo-build-properties`, `eas.json`, and standalone launch assets (removing Expo Go dependency from release builds).
4. **`8402157` — Operations UI Polish & Visual Redesign:** Finalized dark operations CSS (`theme.css`), bullet-train / concourse / coach photography, `LaunchSplashOverlay`, and Recharts dashboards.
5. **`9748ccc` — Documentation Update:** Documented operations modules, 12 corridor stations, and Windows Gradle APK instructions in `README.md`.
6. **`6515b83` — QR Gate Scanner & Automated Boarding Flow:** Added 3-engine camera decoding (`BarcodeDetector` / `@zxing/browser` / `jsqr`), high-contrast QR matrix quiet zones, and automatic navigation to `JourneyTab` upon boarding.
7. **`24566a5` — Multilingual Polish, Secure Storage & Firebase Phone Auth Sync:** Added complete 4-language translations (`stationContent.ts`, `notificationFormatter.ts`), `expo-secure-store` token storage, legacy OTP routes (`003_phone_otp.sql`), `@react-native-firebase/auth`, `firebase-admin` `/api/auth/firebase-phone` verification, and resolved local NDK `28.2.13676358` Gradle configuration.

---

## Section 21 – Current Project Status

| Component / Capability | Status | Evidence & Notes |
|---|---|---|
| Shared Express + PostgreSQL Backend | **Completed** | Migrates, seeds, serves REST + Socket.IO, 18/18 tests passing |
| Guest & Email/Password Auth + `SecureStore` | **Completed** | Persists JWTs securely and restores sessions after restart |
| Booking, Seat Locks & Itemized Fares | **Completed** | Atomic transactions, 5-min lock protection, Booking Confirmation copy fixed |
| HMAC-SHA256 QR Generation & Gate Boarding | **Completed** | Timing-safe verification + 3-engine camera scanner + auto Live Journey Mode |
| Operations Control Centre (14 Pages + RBAC) | **Completed** | Typechecks pass cleanly (`tsc --noEmit`) |
| 4-Language Support (`en`, `hi`, `gu`, `mr`) | **Completed** | Covers UI, auth errors, station facilities, and event notifications |
| Train Simulator & Real-Time Socket Sync | **Completed** *(Prototype Simulator)* | 2s loop, kinematics up to 320 km/h, WebSocket room broadcasting |
| Firebase Phone Auth (Mobile + Admin SDK) | **Implemented, Not Fully Tested** | Typechecks & backend token tests pass; end-to-end device OTP & APK rebuild pending |
| Legacy `SMS Gateway Required` UI Removal | **In Progress / Cleanup Pending** | `smsNotConfigured` state & translation strings still remain in `SplashOnboardingScreen.tsx` |
| Standalone Android APK (`com.mahsrconnect.passenger`) | **In Progress (Rebuild Needed)** | Previous v2 APK passed emulator checks before Firebase Auth was added; new APK not yet built |
| Local Windows Android NDK & CMake Setup | **Completed Locally (Untracked)** | `mobile/android/` is gitignored; `ndkVersion=28.2.13676358` & CMake pins remain local-only |
| Physical Device Verification & Live NHSRCL Feeds | **Planned / Blocked by External Setup** | Requires Firebase Console Phone test numbers, physical APK install, and external official APIs |

---

## Section 22 – Known Issues and Limitations

1. **Firebase Phone OTP Not Yet Verified End-to-End:** While mobile `@react-native-firebase/auth` code and backend `firebase-admin` token verification compile cleanly and pass automated API tests, live fictional-number OTP verification has not yet been executed on a rebuilt APK on the emulator or a physical device.
2. **Legacy `SMS Gateway Required` State & UI Retained:** [SplashOnboardingScreen.tsx](mobile/src/screens/SplashOnboardingScreen.tsx#L72) still defines `smsNotConfigured` state and renders the `"SMS Gateway Required"` warning banner JSX (and translation keys exist in `en`/`hi`/`gu`/`mr`), alongside `requestPhoneOtp`/`verifyPhoneOtp` methods in `AppContext.tsx` and `apiClient.ts`. Although `setSmsNotConfigured(true)` is no longer invoked in source, an older installed APK lacking the Firebase update will still display `SMS Gateway Required`.
3. **Standalone APK Rebuild Pending:** The existing APK on disk (`mobile/android/app/build/outputs/apk/release/app-release.apk`) was compiled before `@react-native-firebase/app` & `auth` integration and NDK pinning, so Firebase Phone Auth is not active in that older APK binary.
4. **Gitignored Android Native Configuration (`mobile/android/`):** Because `mobile/android/` is ignored by Git, a clean clone will not automatically receive `ndkVersion=28.2.13676358`, `C:/Temp/mahsr_cxx` Windows path workarounds, or release keystore signing setup.
5. **Local Workstation Broken NDK Stubs:** Two partial NDK folders (`27.0.12077973` and `27.1.12297006`) without `source.properties` exist in the local Android SDK; builds fail unless `ndkVersion=28.2.13676358` is pinned.
6. **Firebase Token Revocation Check Disabled Without Service Account:** `verifyFirebasePhoneIdToken()` passes `checkRevoked = false` when only `FIREBASE_PROJECT_ID` is set; full revocation checks require configuring a backend Firebase Admin service account file/JSON.
7. **Simulated Operational Data & Offline Limits:** Schedules, fares, kinematics, and station floorplans are illustrative prototype datasets; real-time features and ticket validation require backend connectivity (no offline ticket queue or offline SQLite sync exists).

---

## Section 23 – Future Roadmap

*(All items below are **Planned / Not Yet Implemented** in the current repository.)*

- **Authentication & Verification Completion:** Remove legacy `smsNotConfigured` UI/routes once Firebase Phone Auth passes full E2E device testing; add backend service account provisioning for Firebase token revocation checks and Firebase App Check / Play Integrity enforcement.
- **Official Railway Data Integrations (Planned):** Replace seeded illustrative schedules, fares, and `TrainSimulatorEngine` ticks with authenticated NHSRCL timetable APIs, PRS/ticketing inventory feeds, and real-time GPS / ETCS-L2 signalling telemetry streams.
- **Production Infrastructure & Security (Planned):** HTTPS/TLS termination (`usesCleartextTraffic: false` in production), Redis-backed Socket.IO adapter for horizontal backend scaling, rate limiting middleware across public endpoints, and automated CI/CD APK signing workflows (EAS Build or GitHub Actions with encrypted keystore secrets).
- **Passenger & Accessibility Enhancements (Planned):** BLE/UWB indoor terminal positioning, screen-reader/TalkBack voice navigation polish, offline encrypted QR ticket wallet caching, UPI/payment gateway SDK integration, and Firebase Cloud Messaging (FCM) background push notifications when the app is closed.
- **Operations Observability (Planned):** Structured request logging, Prometheus/OpenTelemetry metrics, database backup automation, and multi-station operator shift/role scoping.

---

## Section 24 – Contribution and Development Guidelines

- **Branching & Commits:** Work against feature/fix branches off `main` using clear Conventional Commit prefixes (`feat:`, `fix:`, `docs:`, `refactor:`).
- **Pre-Commit Mandatory Validation:** Always pass all workspace checks before committing:
  ```bash
  npm run typecheck:backend
  npm run typecheck:mobile
  npm run typecheck:web
  npm run test:backend
  ```
- **Regression Safety Rules:**
  - Never bypass `JourneyState` FSM guards (`transitionBookingState`) or remove `FOR UPDATE` row locks during seat booking or gate boarding.
  - Never relax `requireOperations` RBAC on `/api/operations/*` or `/api/simulator/:scheduleId/*`.
  - Keep all four i18n bundles (`en`, `hi`, `gu`, `mr`) synchronized whenever adding passenger-facing keys.
  - Preserve existing API contracts relied upon by cross-platform tests (`api.test.ts`, `operations.test.ts`, `firebaseAuth.test.ts`, `otp.test.ts`).
- **Secret & Credential Policy:** Never commit `.env` files, `firebase-service-account.json`, `*.keystore`/`*.jks`, signing passwords, or `JWT_SECRET`/`QR_SIGNING_SECRET` production keys. Keep `.gitignore` protections intact.

---

## Section 25 – Conclusion

MAHSR Connect demonstrates a cohesive full-stack blueprint for high-speed rail digital passenger services—connecting an internationalized, dark-themed Android passenger application (`com.mahsrconnect.passenger`) and a 14-page browser Operations Control Centre to a shared PostgreSQL-backed API, Socket.IO event bus, cryptographic HMAC-SHA256 QR gate verifier, and real-time corridor train simulator.

At commit `24566a5`, the platform's core passenger lifecycle (`PLAN -> BOOK -> NAVIGATE -> BOARD -> TRAVEL -> ARRIVE`), cross-platform WebSocket synchronization, 4-language localization, `SecureStore` session persistence, and all 18 automated backend integration tests are solid and passing. Completing the remaining end-to-end Firebase Phone OTP validation on a rebuilt Android APK and hardening deployment infrastructure will bridge this functional hackathon/academic prototype toward a production-ready corridor platform.
