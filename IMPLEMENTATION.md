# PRAVAHA — Technical Implementation Reference

**Baseline Commit:** `db87dbd` (`feat: rebrand to PRAVAHA, restructure operations portal and centralize simulation controls`)  
**Corridor:** Mumbai–Ahmedabad High-Speed Rail (MAHSR • 12 Stations • 508.2 km)  
**Purpose:** Exhaustive, source-code-grounded technical reference for UI redesign and frontend engineering on the PRAVAHA Operations Control Centre (`web/`), without breaking existing API contracts, authentication, real-time synchronization, QR scanning, or centralized simulation behavior.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [System Architecture](#2-system-architecture)
3. [Website Architecture (`web/`)](#3-website-architecture-web)
4. [Complete Page-by-Page Implementation](#4-complete-page-by-page-implementation)
5. [Simulation Centre (`SimulatorPage.tsx`)](#5-simulation-centre-simulatorpagetsx)
6. [Backend and Database (`backend/`)](#6-backend-and-database-backend)
7. [Cross-Application Workflows](#7-cross-application-workflows)
8. [UI Redesign Scope & Constraints](#8-ui-redesign-scope--constraints)
9. [Known Limitations and Planned Improvements](#9-known-limitations-and-planned-improvements)
10. [Local Development & Verification](#10-local-development--verification)

---

## 1. Project Overview

### 1.1 Problem Statement & Product Objectives

**PRAVAHA** (formerly *MAHSR Connect*) is a unified digital operations and passenger experience platform built for the **Mumbai–Ahmedabad High-Speed Rail (MAHSR)** corridor (12 official stations across 508.2 km between Mumbai BKC `MUM` and Sabarmati `SBR`).

High-speed rail travel requires continuous coordination between passenger-facing tools (trip planning, seat booking, station wayfinding, digital boarding passes, live trip telemetry) and railway operations control (fleet monitoring, platform/gate dispatch, cryptographic QR ticket validation, passenger announcements, and auditability). PRAVAHA solves this by connecting a **Passenger Mobile Application (`mobile/`)** and a **Railway Operations Control Centre Website (`web/`)** to a single **PostgreSQL-backed Express + Socket.IO backend (`backend/`)**.

### 1.2 Three Core Subsystems

1. **Passenger Mobile Application (`mobile/`, React Native / Expo):**
   - Multilingual (English `en`, Hindi `hi`, Gujarati `gu`, Marathi `mr`) companion app supporting Firebase Phone Auth + backend email/password + guest login, train search, coach/seat locking & booking, HMAC-SHA256 QR pass rendering, 6-step SVG station wayfinding, platform/boarding status, automatic **Live Journey Mode** activation upon gate scan, and persistent real-time notifications.
2. **Operations Control Centre Website (`web/`, React + Vite + TypeScript):**
   - Authenticated `OPERATIONS_ADMIN` desktop/tablet web portal organized into command, railway operations, passenger services, analytics, administration, and an isolated **Simulation Centre** for controlling the virtual railway clock and injecting test events.
3. **Centralized Virtual Railway Environment (`backend/src/services/trainSimulator.ts`):**
   - Server-authoritative simulation loop running in PostgreSQL + Node.js (`2000 ms` tick default, `120x` default speed multiplier) that drives train positions, speed curves, ETAs, approach alerts, and arrival transitions across all 8 seeded schedules without any duplicate client-side simulation clocks.

### 1.3 Simulated Railway Data vs. Real Implemented Functionality

| Domain | Simulated / Illustrative Prototype Data | Real Implemented System Behaviour |
|---|---|---|
| **Timetables, Distances & Fares** | 12 station coordinates/facilities (`backend/src/config/stations.ts`), 8 daily train templates (`89101`–`89108`), and sample INR fares (`schedules.is_illustrative = TRUE`). | Stored in PostgreSQL (`stations`, `routes`, `trains`, `schedules`, `train_stops`, `coaches`, `seats`), queried live via REST APIs. |
| **Train Telemetry & Kinematics** | Train movement, speed curve (`140–320 km/h` sine profile), intermediate halts, ETA, and clock acceleration (`1x–600x`) computed mathematically by `TrainSimulatorEngine`. | Persisted in `simulation_states` & `simulation_events`, broadcast over Socket.IO (`mahsr:event`) to both web and mobile clients in real time. |
| **Station Floorplans & Maps** | Schematic 12-station corridor track map (`LiveTrackingPage.tsx`) and static 6-node SVG station wayfinding layout (`StationNavigationScreen.tsx`). | Platform numbers, boarding gates, and coach positions dynamically reflect PostgreSQL `train_stops`, `bookings`, and live platform reassignment mutations. |
| **Auth, Bookings, QR & Comms** | Fictional/seeded user accounts (`DemoPass@2026`, `OpsAdmin@2026`), unconfigured SMS gateway (`provider: 'none'` unless Twilio/MSG91 vars are set). | Real bcrypt passwords, JWT sessions (`7d`), `firebase-admin` token verification (`mahsr-connect-eb0b5`), PostgreSQL transactional seat locking (`seat_locks` 5-min TTL), HMAC-SHA256 signed QR codes (`MAHSR1.*`) decoded from physical camera frames, transactional state machine (`journeyState.ts`), and targeted notification delivery. |

---

## 2. System Architecture

### 2.1 Technology Stack

| Layer | Technologies |
|---|---|
| **Operations Website (`web/`)** | React `19.0.0`, TypeScript `5.7.3`, Vite `6.1.0`, React Router DOM `7.2.0`, `@tanstack/react-query` `5.66.0`, `socket.io-client` `4.8.1`, `lucide-react` `0.475.0`, `recharts` `2.15.1`, `@zxing/browser` `0.2.1` + `@zxing/library` `0.23.0` + `jsqr` `1.4.0`, custom CSS variables dark theme (`theme.css`). |
| **Backend (`backend/`)** | Node.js + Express, TypeScript (`tsx` runtime), PostgreSQL (`pg`), Socket.IO server, `zod` validation, `jsonwebtoken`, `bcryptjs`, `firebase-admin`, `helmet`, `cors`, Node built-in `node:test` + `supertest` (`npm test` runs 4 test suites). |
| **Mobile App (`mobile/`)** | Expo SDK 58 / React Native `0.88.1` (`com.mahsrconnect.passenger`), React Navigation (Native Stack + Bottom Tabs), `@react-native-firebase/app` & `@react-native-firebase/auth`, `expo-secure-store`, `i18next` + `react-i18next`, `react-native-reanimated`, `react-native-svg`, `socket.io-client`. |
| **Database** | PostgreSQL (`mahsr_connect`) with 3 SQL migrations (`001_initial_schema.sql`, `002_operations_announcements.sql`, `003_phone_otp.sql`). |

### 2.2 Repository Structure

```text
MAHASR-CONNECT-/
├── package.json                  # Workspace npm scripts (dev:backend, dev:web, build:web, test:backend, typecheck:*)
├── backend/
│   ├── .env / .env.example
│   └── src/
│       ├── app.ts                # Express app factory, helmet, cors, /health, route mounts
│       ├── server.ts             # HTTP + Socket.IO bootstrap, runs migrations + seed, starts simulator loop
│       ├── config/
│       │   ├── env.ts            # Typed env loader (PORT, DATABASE_URL, JWT_SECRET, QR_SIGNING_SECRET, FIREBASE_*)
│       │   └── stations.ts       # Canonical 12-station MAHSR seed data
│       ├── db/
│       │   ├── pool.ts           # pg Pool, query(), withTransaction()
│       │   ├── migrate.ts        # Runs migrations/* idempotently via schema_migrations table
│       │   ├── seed.ts           # Seeds stations, platforms, 2 routes, 8 trains/schedules, coaches, seats, users
│       │   └── migrations/       # 001_initial_schema.sql, 002_operations_announcements.sql, 003_phone_otp.sql
│       ├── middleware/
│       │   ├── auth.ts           # signAuthToken, requireAuth, optionalAuth, requireOperations (OPERATIONS_ADMIN)
│       │   └── errorHandler.ts   # ZodError (400), JourneyTransitionError (409), generic error mapper
│       ├── realtime/
│       │   └── socketServer.ts   # Socket.IO server: user:<id>, schedule:<id>, operations rooms & mahsr:event bus
│       ├── routes/               # auth, docs, stations, trains, bookings, tickets, notifications, operations, simulator
│       ├── services/             # firebaseAuth, journeyState, notificationService, qrTicket, smsProvider, trainSimulator
│       └── __tests__/            # api.test.ts, firebaseAuth.test.ts, operations.test.ts, otp.test.ts
├── web/
│   ├── index.html                # Title "PRAVAHA — High-Speed Rail Operations", PR SVG favicon
│   ├── vite.config.ts            # Dev server :5173 proxying /api and /socket.io -> http://localhost:4000
│   └── src/
│       ├── App.tsx               # QueryClientProvider, OperationsProvider, BrowserRouter, route table
│       ├── config/env.ts         # ENV.apiBaseUrl ('' in dev proxy), ENV.wsUrl ('http://localhost:4000')
│       ├── types/operations.ts   # Complete TS interfaces matching backend responses
│       ├── context/OperationsContext.tsx
│       ├── services/
│       │   ├── apiClient.ts      # OperationsApiClient (fetch + Bearer JWT + 401 handler)
│       │   └── realtimeClient.ts # OperationsRealtimeClient (Socket.IO 'operations' room + dedupe)
│       ├── components/           # ShellLayout.tsx, ConfirmModal.tsx, StatusPill.tsx
│       ├── pages/                # 14 page components (Login, Overview, Monitor, Trains, Detail, Tracking, Platforms, Bookings, Scanner, Announcements, Reports, Events, Settings, Simulator, NotFound)
│       └── styles/theme.css      # CSS variables, layout, cards, KPIs, tables, modals, responsive rules
└── mobile/
    ├── app.json                  # Expo config, package com.mahsrconnect.passenger, Firebase plugins
    └── src/                      # AppContext, apiClient, realtimeClient, firebasePhoneAuth, i18n/, 13 screens
```

### 2.3 High-Level System Architecture & Data Flow

```mermaid
flowchart LR
    Web["Operations Web Portal (web/ :5173)"] -->|"REST JSON (Bearer JWT)\nVite Proxy /api/*"| API["Express API Server (backend/ :4000)"]
    Mobile["Passenger App (mobile/)"] -->|"REST JSON (Bearer JWT)"| API
    Mobile -->|"Phone OTP Auth"| FB["Firebase Auth (mahsr-connect-eb0b5)"]
    FB -->|"Firebase ID Token"| API

    API -->|"SQL Transactions"| PG[("PostgreSQL (mahsr_connect)")]
    API -->|"Triggers & Tick Loop"| SIM["TrainSimulatorEngine (trainSimulator.ts)"]
    SIM -->|"Persists state & events"| PG

    SIM -->|"Emits envelope"| IO["Socket.IO Server (socketServer.ts)"]
    API -->|"Emits BOARDING / PLATFORM / SCAN / ANNOUNCEMENT"| IO
    IO -->|"room: operations ('mahsr:event')"| Web
    IO -->|"rooms: user:<id>, schedule:<id>"| Mobile
```

### 2.4 Authentication, Authorization & Real-Time Channels

1. **Web Operator Authentication:**
   - Web signs in via `POST /api/auth/login` (`email`, `password`). Backend validates bcrypt hash (`users.password_hash`) and returns a 7-day JWT signed with `JWT_SECRET` (`{ userId, role, isGuest }`).
   - Seeded admin account: `ops.control@mahsr-demo.in` / `OpsAdmin@2026` (`role: 'OPERATIONS_ADMIN'`).
   - All `/api/operations/*` endpoints are guarded by `router.use(requireAuth, requireOperations)` (`backend/src/routes/operations.ts` line 15). Non-admin `PASSENGER` tokens receive `HTTP 403`.
   - Frontend stores token in `localStorage['mahsr_ops_token']` (`OperationsContext.tsx`). On reload, `GET /api/auth/me` re-validates the token; `user.role !== 'OPERATIONS_ADMIN'` triggers the Access Denied screen inside `LoginPage.tsx`. Any `HTTP 401` invokes `opsApi.setUnauthorizedHandler` to sign out and toast `"Session Expired"`.
2. **Socket.IO Rooms & Event Transport:**
   - Web connects with query `{ userId, role: 'OPERATIONS_ADMIN' }` -> backend automatically joins socket to room `operations` (plus `user:<userId>`).
   - Backend `emitScheduleEvent(scheduleId, eventType, payload)` emits **both** `eventType` and generic `'mahsr:event'` to `schedule:<scheduleId>`, AND emits `'mahsr:event'` to room `'operations'`.
   - Web listens on `'mahsr:event'` (`realtimeClient.ts`), deduplicates via `${eventType}:${scheduleId ?? ''}:${timestamp}` (200-key LRU-style cap), updates `recentLiveEvents` (max 30), clears `isStale`, and triggers targeted React Query invalidations (`OperationsContext.tsx` lines 140–161).

---

## 3. Website Architecture (`web/`)

### 3.1 Routing Table (`web/src/App.tsx`)

Unauthenticated users, or authenticated non-admins (`accessDenied === true`), see `LoginPage`. During initial token hydration (`isHydrating`), a full-screen centered `PR` badge + `"Connecting to PRAVAHA Operations Control…"` view renders. Once authenticated as `OPERATIONS_ADMIN`, all routes render inside `<ShellLayout />`:

| Path | Component | Sidebar Group |
|---|---|---|
| `/` | `OverviewPage` | COMMAND CENTRE → Overview Dashboard |
| `/monitor` | `LiveOperationsMonitorPage` | COMMAND CENTRE → Live Operations |
| `/trains` | `TrainsPage` | RAILWAY OPERATIONS → Train Management |
| `/trains/:scheduleId` | `TrainDetailPage` | *(Drill-down from Fleet/Overview/Events/Tracking)* |
| `/tracking` | `LiveTrackingPage` | RAILWAY OPERATIONS → Live Train Tracking |
| `/platforms` | `PlatformsPage` | RAILWAY OPERATIONS → Station & Platforms |
| `/bookings` | `BookingsPage` | PASSENGER SERVICES → Passenger Bookings |
| `/scanner` | `QrScannerPage` | PASSENGER SERVICES → Gate & QR Scanner |
| `/announcements` | `AnnouncementsPage` | PASSENGER SERVICES → Alerts & Announcements |
| `/reports` | `OperationsReportsPage` | ANALYTICS → Operations Reports |
| `/events` | `EventsAuditPage` | ANALYTICS → Events & Audit |
| `/settings` | `SettingsPage` | ADMINISTRATION → System Settings |
| `/simulator` | `SimulatorPage` | Bottom Footer → Simulation Centre (`?tab=overview\|runs\|scenarios\|clock\|history`) |
| `*` | `NotFoundPage` | 404 fallback card (`Return to Overview Dashboard` -> `/`) |

### 3.2 Shell Layout & Navigation (`web/src/components/ShellLayout.tsx`)

- **Sidebar Header:** `PR` badge (`ops-brand-badge`), `"PRAVAHA"` title, `"MAHSR CONTROL CENTRE"` subtitle, and collapse toggle button (`ChevronLeft` / `ChevronRight`). Initial state defaults to collapsed when `window.innerWidth <= 820`.
- **5 Operational Nav Groups (`NAV_GROUPS`):** Rendered inside scrollable `<nav className="ops-nav">`. When collapsed (`width: 76px`), group titles become thin `.ops-nav-group-divider` lines and labels hide with native `title` tooltips.
- **Dedicated Simulation Footer (`ops-sim-footer`):** Separated by a top border (`--border-strong`) above the user profile/Sign Out footer. Displays `"ENVIRONMENT CONTROL"` label and `Simulation Centre` (`/simulator`) with `Cpu` icon and amber highlight styling (`.ops-sim-nav-item`). Conditionally rendered only when `user?.role === 'OPERATIONS_ADMIN'`.
- **Top Sticky Header (`ops-topbar`):**
  - **Left:** Hamburger menu button (`Menu` icon, toggles `collapsed`), dynamic breadcrumb (`PRAVAHA / <Group> / <Page>` or `PRAVAHA / Railway Operations / Train Management / Schedule #<id>`), page title, and page subtitle from `ROUTE_TITLES`.
  - **Right:**
    1. Subtle `.sim-env-pill`: `"Simulated Env"` with `FlaskConical` icon and explanatory tooltip.
    2. Conditional `"Stale Sync — Retrying"` warning pill (`isStale === true`).
    3. WebSocket status pill (`WS Live` green or `Polling Fallback` amber).
    4. `lastUpdateAt` timestamp in monospace.
    5. Notification bell button showing `recentLiveEvents.length`; toggles an absolute-positioned popover showing the latest 10 Socket.IO events (`Live WebSocket Feed`).
- **Toast Stack:** Fixed bottom-right `.toast-stack` displaying up to 4 auto-dismissing (`4500ms`) notifications triggered by `pushToast`.

### 3.3 State Management (`OperationsContext.tsx` & React Query)

- **`QueryClient` (`App.tsx`):** `retry: 1`, `staleTime: 3000`, `refetchOnWindowFocus: false` global defaults.
- **Shared Stations Query (`OperationsContext.tsx`):**
  - `['ops', 'stations']`: Calls `opsApi.getStations()`, unwraps `res.stations`, retries up to `3` times with exponential backoff (`min(1000 * 2^attempt, 5000)`), `staleTime: 5 * 60 * 1000`, `refetchOnWindowFocus: true`, `refetchOnReconnect: true`. Exposes `stations`, `stationsLoading`, `stationsError`, and `refetchStations`.
- **Query Keys & Real-Time Invalidation Strategy:**
  - `['ops', 'overview']` (Overview, LiveOperationsMonitor, OperationsReports)
  - `['ops', 'trains']` (TrainsPage, LiveTrackingPage, QrScannerPage, AnnouncementsPage, BookingsPage, SimulatorPage)
  - `['ops', 'train', scheduleId]` (TrainDetailPage)
  - `['ops', 'platforms', stationCode]` (PlatformsPage)
  - `['ops', 'bookings', filters]` and `['ops', 'booking-detail', id]` (BookingsPage)
  - `['ops', 'announcements']` (AnnouncementsPage)
  - `['ops', 'events', filters]` (EventsAuditPage, SimulatorPage History, OperationsReportsPage)
  - When Socket.IO receives `mahsr:event`: invalidates `['ops', 'overview']`, `['ops', 'trains']`, `['ops', 'events']`, and conditionally `['ops', 'train', env.scheduleId]`, `['ops', 'platforms']`, `['ops', 'bookings']`.
  - Fallback timer (every `6000ms`): if `!opsRealtime.isConnected()`, sets `isStale = true` and invalidates `['ops', 'overview']`.

### 3.4 Reusable Components & CSS System

- **[ConfirmModal.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/components/ConfirmModal.tsx):** Accessible modal (`role="dialog"`, `aria-modal="true"`) with `title`, `description`, `variant` (`primary` | `danger` | `warning`), `loading` state disabling buttons, `onConfirm`, `onCancel`, and optional `children`. Used by `PlatformsPage` and `SimulatorPage`.
- **[StatusPill.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/components/StatusPill.tsx):** Pill badge with 6 semantic tones (`ontime`, `boarding`, `delayed`, `cancelled`, `completed`, `accent`) and optional pulsing status dot (`pulse`). Includes helper functions `toneFromSim(phase, delayMinutes, boardingStatus)` and `toneFromJourneyState(state)`.
- **[theme.css](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/styles/theme.css):**
  - **Palette:** `--bg-primary: #090e16`, `--bg-secondary: #142333`, `--surface-card: #172b3a`, `--surface-elevated: #203448`, `--accent: #69d6b0`, semantic statuses (`#38d399`, `#38bdf8`, `#f59e0b`, `#ef4444`, `#94a3b8`).
  - **Typography:** `--font-sans` (`Inter`, system sans-serif), `--font-mono` (`JetBrains Mono`, monospace via `.mono`).
  - **Layout Primitives:** `.card`, `.card-elevated`, `.card-header`, `.kpi-grid` (`auto-fit, minmax(190px, 1fr)`), `.grid-2`, `.grid-3` (collapse to 1 column `<= 1100px`), `.ops-table`, `.btn` variants (`btn-primary`, `btn-secondary`, `btn-warning`, `btn-danger`, `btn-sm`), `.input`, `.select`, `.textarea`, `.hero-showcase`, `.visual-banner`, `.ops-tab-bar` / `.ops-tab-btn`.
  - **Responsive Sidebar Breakpoint (`<= 820px`):** `.ops-sidebar` becomes `position: fixed; z-index: 30;`; `.ops-sidebar.collapsed` slides off-canvas (`transform: translateX(-100%)`).

---

## 4. Complete Page-by-Page Implementation

> **Important Note for UI Redesign:** Preserve every `useQuery` key, `useMutation` call, `opsApi.*` contract, form validation rule, confirmation dialog guard, and Socket.IO reactive invalidation listed below.

### 4.1 Login & Access Guard (`LoginPage.tsx`)
- **Purpose & User:** Entry authentication screen for railway operators (`OPERATIONS_ADMIN`).
- **Source & Route:** [web/src/pages/LoginPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/LoginPage.tsx) (rendered automatically when `!token || !user || accessDenied` in `App.tsx`).
- **Sections & Controls:**
  - *Split Hero Showcase (Left `.login-hero-panel`):* Image `bullet-train-hero.jpg`, live corridor pill (`MUMBAI BKC ↔ SABARMATI • 508 KM`), headline `"High-Speed Rail Digital Operations"`, description, and 2 static corridor stat chips (`320 km/h`, `12 Hubs`).
  - *Login Form Panel (Right `.login-form-panel`):* `PRAVAHA` / `MAHSR OPERATIONS CONTROL` header, `Operator Email` (`#ops-email`), `Password` (`#ops-password`), error banner (`role="alert"`), submit button `"Sign In to Control Center"`.
  - *Access Denied View (conditional on `accessDenied && user`):* Shows signed-in user identity/role, explains `OPERATIONS_ADMIN` requirement, provides `"Sign Out & Switch Account"` button (`signOut()`).
- **Handlers & API:** `handleSubmit` calls `useOperations().signIn(email.trim(), password)` -> `POST /api/auth/login`.
- **States:** Validating blank email/password locally; inline API error alert; `loading` disables submit button (`"Authenticating…"`).
- **Must Preserve:** Role gate blocking non-admins (`accessDenied`), `signIn` / `signOut` context lifecycle.

### 4.2 Overview Dashboard (`OverviewPage.tsx`)
- **Purpose & User:** Executive command snapshot of corridor health, fleet status, platform occupancy, and recent activity.
- **Source & Route:** [web/src/pages/OverviewPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/OverviewPage.tsx) • Route `/` (Command Centre).
- **Data Source:** `useQuery(['ops', 'overview'], () => opsApi.getOverview(), { refetchInterval: 10000 })`.
- **Sections, Metrics & Controls:**
  1. **Hero Showcase (`.hero-showcase`):** Background `bullet-train-hero.jpg`, title `"PRAVAHA Operations Control Centre"`, summary text, 3 navigation buttons (`Live Corridor Map` -> `/tracking`, `Manage Fleet` -> `/trains`, `Platform Control` -> `/platforms`), plus 3 glass telemetry chips: `Active Services` (`kpis.activeTrains / kpis.totalScheduledTrains`), `On-Time Rate` (`Math.round((kpis.onTimeTrains / kpis.totalScheduledTrains) * 100)%`), `Passengers` (`kpis.passengerBookings`).
  2. **8 KPI Cards (`.kpi-grid`):**
     - `Scheduled Trains`: `kpis.totalScheduledTrains`
     - `Active Trains`: `kpis.activeTrains` (`isRunning` or phase `BOARDING|EN_ROUTE|APPROACHING`)
     - `On-Time Services`: `kpis.onTimeTrains` (`totalScheduledTrains - delayedTrains`)
     - `Delayed Trains`: `kpis.delayedTrains` (`delayMinutes > 0`)
     - `Boarding Now`: `kpis.boardingTrains` (`boardingStatus === 'OPEN'`)
     - `Completed Runs`: `kpis.completedJourneys` (`phase === 'ARRIVED'`)
     - `Passenger Bookings`: `kpis.passengerBookings` (non-cancelled), meta `${kpis.onboardPassengers} onboard now` (`ONBOARD|ARRIVING`)
     - `Platform Occupancy`: `${kpis.platformOccupancyPct}%` (`occupiedPlatforms / totalPlatforms`)
  3. **2-Column Row (`.grid-2`):**
     - *Active Operational Alerts Card:* Lists backend-computed `alerts` (`TRAIN_DELAYED` warning or `BOARDING_STARTED` info); clicking any alert navigates to `/trains/${a.scheduleId}`. Empty state when `alerts.length === 0`.
     - *Corridor Progress & Delay Snapshot (`recharts` `BarChart`):* X-axis `trainNumber`, Y-axis `0–100`, plots `progress` (`Math.round(t.simulation.progressRatio * 100)`).
  4. **Live Train Activity & Departures Table:** Header button `"View All Trains"` (`/trains`). Columns: `Train` (`trainNumber`, `trainName`), `Corridor` (`origin→destination`, `direction`), `Departure`, `Platform` (clickable `btn-sm` pill navigating to `/platforms?station=${t.originCode}` via `e.stopPropagation()`), `Location` (`currentStationCode`), `Next Stop`, `ETA Dest`, `Status` (`StatusPill`). Clicking row navigates to `/trains/${t.scheduleId}`.
  5. **Platform Overview Card:** Visual banner (`station-concourse.jpg`) + `"Open Platform Control"` button (`/platforms`) + 6 quick hub cards (`MUM`, `SRT`, `VDD`, `ADI`, `SBR`, `THN`) clicking through to `/platforms?station=${code}`.
  6. **Recent Operational & Simulator Events:** Header button `"Full Audit Log"` (`/events`); renders top 8 `recentEvents` clickable to `/trains/${ev.scheduleId}`.
- **States:** Skeleton layout (`8` KPI skeletons + `320px` chart skeleton), error card with `Retry` button (`refetch()`), empty alerts/events messages.
- **Must Preserve:** All KPI calculations from server response, clickable drill-down links (`/trains/:id`, `/platforms?station=`, `/events`, `/tracking`), Recharts progress chart, and `['ops', 'overview']` query.

### 4.3 Live Operations (`LiveOperationsMonitorPage.tsx`)
- **Purpose & User:** Continuous operational telemetry console for active train dispatch monitoring and connectivity health without simulation mutation controls.
- **Source & Route:** [web/src/pages/LiveOperationsMonitorPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/LiveOperationsMonitorPage.tsx) • Route `/monitor` (Command Centre).
- **Data Source:** `useQuery(['ops', 'overview'], opsApi.getOverview, { refetchInterval: 4000 })` + `OperationsContext` (`isWsConnected`, `isStale`, `lastUpdateAt`, `recentLiveEvents`).
- **Sections & Controls:**
  1. **Visual Banner (`station-concourse.jpg`):** Live pill `"REAL-TIME OPERATIONS MONITOR • LIVE TELEMETRY"` + `"Corridor Schematic"` button (`/tracking`). *(Simulation toggle/deck was intentionally relocated to `/simulator`.)*
  2. **4 KPI Cards:** `Active Services`, `Platform Occupancy`, `Boarding Progress` (`boardingServices.length Open`, onboard & active tickets), `Operational Health` (`${delayedServices.length} Delayed` | `NOMINAL` | `DEGRADED SYNC`).
  3. **2-Column Health Row:** *Delayed Services & Active Alerts* (clickable -> `/trains/${a.scheduleId}`) and *Subsystem Connectivity & Sync Health* (DB status, Socket.IO streaming vs polling fallback, `lastUpdateAt`).
  4. **Live Train Services & Boarding Status Table:** Button `"Platform Control"` (`/platforms`). Columns: `Service`, `Corridor`, `Phase` (`RUNNING`/`PAUSED` • phase), `Speed` (`currentSpeedKmh km/h`), `Progress` (progress bar + `%`), `Platform & Gate`, `Next Station` (`code (ETA)`), `Status` (`StatusPill`). Row click navigates to `/trains/${t.scheduleId}`.
  5. **2-Column Event Streams:** *Recent Persisted System Events* (top 6 clickable rows + `"Full Audit"` -> `/events`) and *Live WebSocket Event Stream* (top 6 session `recentLiveEvents`).
- **Must Preserve:** 4s polling + WS live invalidation, connectivity diagnostics, clickable fleet/event navigation, clean separation from Simulation Centre controls.

### 4.4 Train Management (`TrainsPage.tsx`)
- **Purpose & User:** Searchable, filterable corridor fleet directory of all 8 scheduled bullet train services.
- **Source & Route:** [web/src/pages/TrainsPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/TrainsPage.tsx) • Route `/trains` (Railway Operations).
- **Data Source:** `useQuery(['ops', 'trains'], opsApi.getTrains, { refetchInterval: 8000 })`.
- **Sections & Controls:**
  1. **Visual Banner (`coach-interior.jpg`):** Shows fleet count (`data?.trains?.length ?? 0 Trains`).
  2. **Filter Bar:**
     - Text search input (`search`: matches `trainNumber`, `trainName`, `originCode`, `destinationCode`).
     - Direction `<select>`: `ALL`, `NORTHBOUND`, `SOUTHBOUND`.
     - Service Type `<select>`: `ALL`, `LIMITED_STOP`, `EXPRESS_SHUTTLE`, `ALL_STOP`.
  3. **Fleet Schedule Table (`filtered`):** 12 columns (`Train #`, `Train Name`, `Service Type`, `Source`, `Destination`, `Departure`, `Arrival`, `Location`, `Next Station`, `ETA`, `Delay`, `Status`). Clicking any row navigates to `/trains/${t.scheduleId}`.
- **States:** Skeleton (`280px`), error message + `Retry`, empty filter message.
- **Must Preserve:** Client-side memoized filtering over `trains` query, 12-column operational visibility, row drill-down to `/trains/:scheduleId`.

### 4.5 Train Details (`TrainDetailPage.tsx`)
- **Purpose & User:** Deep inspection and legitimate boarding/platform dispatch for a single bullet train schedule.
- **Source & Route:** [web/src/pages/TrainDetailPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/TrainDetailPage.tsx) • Route `/trains/:scheduleId`.
- **Data Source:** `useQuery(['ops', 'train', id], () => opsApi.getTrainDetail(id), { enabled: !Number.isNaN(id), refetchInterval: 6000 })`.
- **Controls & Endpoints:**
  - `All Trains` button -> `navigate('/trains')`.
  - `Open Boarding` button -> `actionMut` calls `opsApi.openBoarding(t.scheduleId)` (`POST /api/operations/simulator/:scheduleId/open-boarding`) — legitimate operational boarding release. *(Start/Pause simulation button was relocated to `/simulator`.)*
  - `Manage Platform` button -> `navigate('/platforms?station=' + t.originCode)`.
- **Sections:**
  1. **Header Summary Card:** Train number/serviceType/direction, name, routeName, times, duration, `StatusPill`, and 4 KPI cards (`Current Location`, `Next Station`, `Assigned Platform`, `Active Delay`).
  2. **Stop-by-Stop Timetable Table (`t.stops`):** Columns `#`, `Station (code)`, `Arr`, `Dep`, `PF`, `km`.
  3. **Coach Consist & Occupancy Grid (`t.coaches`):** 3-column grid showing `coachCode` (`B1`, `E1`, `E2`, `C1–C3`), `layoutType` (`2+1`, `2+2`, `3+2`), `coachClass`, `${occupiedCount} / ${seatCount} seats`.
  4. **Passenger Booking Lifecycle Summary (`t.bookingSummary`):** Counts grouped by `journey_state`.
  5. **Recent Train Events (`t.recentEvents`):** Latest 6 simulation/operational events for this schedule.
- **Must Preserve:** `Open Boarding` operational button, `Manage Platform` contextual link, timetable, coach occupancy, and booking breakdown.

### 4.6 Live Train Tracking (`LiveTrackingPage.tsx`)
- **Purpose & User:** Illustrative 12-station schematic corridor visualizer showing train progress along Northbound/Southbound tracks.
- **Source & Route:** [web/src/pages/LiveTrackingPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/LiveTrackingPage.tsx) • Route `/tracking` (Railway Operations).
- **Data Source:** `useQuery(['ops', 'trains'], opsApi.getTrains, { refetchInterval: 4000 })` + `useOperations().stations`.
- **Sections & Interactions:**
  1. **Schematic Disclaimer & Sync Bar:** Explicitly notes schematic map is not GPS; shows `Stale Connection` or `Synced with Backend` pill + timestamp.
  2. **12-Station Schematic Map:** Uses `stations.map` positioned horizontally by `(st.kmFromMumbai / totalKm) * 100%`; renders clickable train pill markers on Northbound track (`left: progressRatio * 100%`) and Southbound track (`left: (1 - progressRatio) * 100%`). Clicking a train marker updates `selectedScheduleId`.
  3. **Selected Train Telemetry Card:** Button `"Inspect Train"` -> `/trains/${selectedTrain.scheduleId}`, plus 4 KPIs (`Progress`, `Live Speed`, `Current / Next Station`, `Destination ETA & Delay`).
- **Redesign Boundary:** **Leave `LiveTrackingPage.tsx` structurally unchanged** — a full geographical/3D corridor map overhaul is planned separately outside this redesign scope.

### 4.7 Station & Platforms (`PlatformsPage.tsx`)
- **Purpose & User:** Authoritative station-scoped platform monitor and platform/boarding-gate reassignment desk.
- **Source & Route:** [web/src/pages/PlatformsPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/PlatformsPage.tsx) • Route `/platforms` (supports `?station=CODE`).
- **Data Sources:** `useOperations()` (`stations`, `stationsLoading`, `stationsError`, `refetchStations`) + `useQuery(['ops', 'platforms', stationCode], () => opsApi.getPlatforms(stationCode), { refetchInterval: 8000 })`.
- **Sections & Controls:**
  1. **Station Visual Banner (`station-concourse.jpg`):** Displays active station name and code chip.
  2. **Station Selector Bar:** Dropdown listing all 12 stations (`01 — Mumbai (BKC) (MUM)` .. `12 — Sabarmati (SBR)`); updates URL `?station=CODE`, resets `newGate` & `formError`, includes fallback/retry button if `stations.length === 0`. Displays Station Type (`Underground Terminus` | `Elevated Viaduct`) and `platformCount`.
  3. **Platform Cards Grid (`.grid-3`):** One card per platform (`1..platformCount`), showing `Platform {pf.platformNumber}`, default `pf.boardingGate`, and `activeTrain` (`#trainNumber`, boarding `StatusPill`, `trainName`, `Gate {active.gate} • Dep {departureTime} • {bookingCount} booking(s)`), plus scheduled train count on that platform.
  4. **Reassign Train Platform Form:**
     - `#pf-train` `<select>`: Trains stopping at selected station (`data.stationTrains`).
     - `#pf-new` `<select>`: Valid platform options `1..data.station.platformCount` (auto-clamped when switching stations so 2-platform stations don't retain invalid values like 4–6).
     - `#pf-gate` `<input>`: Optional gate override (defaults backend-side to `${gatePrefix}-${newPlatform}`).
     - Submit validates selection & prevents no-op reassignment (`selectedTrain.platformNumber === newPlatform`), then opens `<ConfirmModal>` which executes `assignMutation` -> `POST /api/operations/platforms/assign`.
- **Backend Conflict & Sync Rules:** Backend checks `newPlatform <= station.platform_count`, checks stop existence, and blocks `±25 min` headway platform conflicts (`HTTP 409`). On success: updates `train_stops`, `simulation_states`, station-matching `bookings`, inserts `PLATFORM_CHANGED` audit event, creates deduplicated passenger notifications, and emits Socket.IO updates.
- **Must Preserve:** Confirmation modal before mutation, conflict error display (`formError`), URL `?station=` sync, `1..platformCount` normalization, retryable stations loading.

### 4.8 Passenger Bookings (`BookingsPage.tsx`)
- **Purpose & User:** Paginated, searchable passenger booking registry with masked PII and detailed ticket/audit drawer.
- **Source & Route:** [web/src/pages/BookingsPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/BookingsPage.tsx) • Route `/bookings` (Passenger Services).
- **Data Sources:**
  - `useQuery(['ops', 'trains'], opsApi.getTrains)`
  - `useQuery(['ops', 'bookings', filters], () => opsApi.getBookings({ ...filters, limit: 15 }), { refetchInterval: 10000 })`
  - `useQuery(['ops', 'booking-detail', detailId], () => opsApi.getBookingDetail(detailId!), { enabled: Boolean(detailId) })`
- **Filters & Controls (all reset `page` to `1` on change):**
  - Search box (`q` — matches `bookingRef` or passenger `fullName`)
  - Train filter (`scheduleId`: `ALL` or train list)
  - Journey State (`BOOKED`, `AT_STATION`, `BOARDING`, `ONBOARD`, `ARRIVING`, `COMPLETED`, `CANCELLED`)
  - Boarding Status (`NOT_STARTED`, `OPEN`, `COMPLETED`)
  - Origin (`originCode`: 12 stations) & Destination (`destinationCode`: 12 stations)
  - Sort selector (`created_at:desc`, `created_at:asc`, `travel_date:asc`, `booking_ref:asc`, `journey_state:asc`)
  - Pagination buttons (`Prev`, `Next`)
- **Table & Detail Modal:** Table displays masked PII (`ID ****1234`), seats, platform, `journeyState`, `boardingStatus`. Clicking a row opens the Booking Detail Modal (`detailQuery`) showing ticket code/status, fare, full masked passenger list, and `journey_state_history` audit trail.
- **Must Preserve:** Masked PII presentation, all 7 backend query params, pagination, booking detail modal (`GET /api/operations/bookings/:id`).

### 4.9 Gate & QR Scanner (`QrScannerPage.tsx`)
- **Purpose & User:** Station gate terminal for live physical webcam QR scanning and manual fallback validation to authenticate and board passengers.
- **Source & Route:** [web/src/pages/QrScannerPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/QrScannerPage.tsx) • Route `/scanner` (Passenger Services).
- **Architecture & Scanner Pipeline (CRITICAL TO PRESERVE):**
  - **Camera Lifecycle:** `startCamera()` requests `navigator.mediaDevices.getUserMedia({ video: { deviceId } | { facingMode: 'environment' }, audio: false })`, enumerates post-permission cameras (`enumerateDevices()`), keeps `<video>` persistently mounted in DOM so `srcObject` binds reliably, and runs a `setTimeout` decode loop every `120ms`.
  - **3-Tier Decoder Chain (`decodeFrame`):**
    1. Native `window.BarcodeDetector({ formats: ['qr_code'] })` (Chromium hardware/native fast path)
    2. `@zxing/browser` `BrowserQRCodeReader.decodeFromCanvas(canvas)`
    3. `jsQR` (center `72%` ROI crop first, then full frame with `inversionAttempts: 'attemptBoth'`)
  - **Anti-Duplicate Hold Latch:** Tracks `activeVisiblePayloadRef` and `lastSeenAtRef`. Once decoded, camera switches to `'holding'` status and will **not** resubmit the same QR code until the QR leaves camera view for `> 1500ms` or the operator clicks `"Scan Next Ticket"`.
- **Gate Controls & Actions:**
  - `Selected Train (Gate Enforcement)` (`#gate-train`): Sets `expectedScheduleId` (enforces `WRONG_TRAIN` check when selected). Shows selected train context banner with `BOARDING` status badge + `"Open Boarding"` button (`openBoardingMut` -> `opsApi.openBoarding`) when `NOT_STARTED`.
  - `Gate / Station Context` (`#gate-id`): Overrides `gateId` sent to `/api/operations/gate/scan`.
  - `Camera Device` `<select>`, `"Enable Camera Scanner"` / `"Stop Camera"`, `"Scan Next Ticket"`.
  - `Manual Validation Fallback` form: Submits `qrPayload` if input starts with `'MAHSR1.'`, else `bookingRef`.
- **7 Supported Validation Outcomes (`OUTCOME_META`):**
  1. `VALID_TICKET` (HTTP 200 -> green card + passenger boarded + `ONBOARD` Journey Mode sync)
  2. `TAMPERED_TICKET` (HTTP 400 -> red card)
  3. `INVALID_TICKET` (HTTP 400 -> red card)
  4. `WRONG_TRAIN` (HTTP 409 -> amber card)
  5. `ALREADY_BOARDED` (HTTP 409 -> amber card)
  6. `CANCELLED_BOOKING` (HTTP 409 -> red card)
  7. `NOT_ELIGIBLE_FOR_BOARDING` (HTTP 409 -> amber card + inline `"Open Boarding for Train #..."` shortcut button when `boardingStatus === 'NOT_STARTED'`)
- **Session Scan History:** Local session state (`history`, capped at 15 entries) rendered in right column.
- **Must Preserve:** Persist `<video>` + `<canvas>` DOM mounting structure, 3-tier decoding order, 1.5s duplicate-hold guard, all 7 result codes, inline Open Boarding helper, and manual fallback!

### 4.10 Alerts & Announcements (`AnnouncementsPage.tsx`)
- **Purpose & User:** Targeted passenger announcement dispatcher and history viewer.
- **Source & Route:** [web/src/pages/AnnouncementsPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/AnnouncementsPage.tsx) • Route `/announcements` (Passenger Services).
- **Data Sources:** `['ops', 'trains']`, `['ops', 'announcements']` (`refetchInterval: 10000`), `stations` from context.
- **Composer Controls & Validation (`POST /api/operations/announcements`):**
  - `Announcement Title` (`min 3` chars), `Passenger Message` (`min 5` chars)
  - `Announcement Type` (`PLATFORM_CHANGED`, `TRAIN_DELAYED`, `BOARDING_STARTED`, `BOARDING_GATE`, `TRAIN_CANCELLED`, `DESTINATION_APPROACHING`, `GENERAL`)
  - `Priority` (`NORMAL`, `HIGH`, `CRITICAL`)
  - `Associated Train` (`scheduleId`), `Station (Optional)` (`stationCode`)
  - `Target Audience Rule` (`TRAIN_PASSENGERS`, `STATION_PASSENGERS`, `PLATFORM_AFFECTED`, `DELAY_AFFECTED`) — note client-side check + backend Zod refine ensuring targeted audience rules have matching train/station so alerts are never blindly broadcast to unrelated travelers.
- **History Feed:** Displays persisted `operational_announcements` with priority badge, metadata, and exact `deliveredCount` passenger count.
- **Must Preserve:** Targeted validation rules, query invalidations on publish (`['ops', 'announcements']`, `['ops', 'events']`).

### 4.11 Operations Reports (`OperationsReportsPage.tsx`)
- **Purpose & User:** Operational adherence analytics, revenue/booking state breakdown, Recharts bar visualizations, and CSV export.
- **Source & Route:** [web/src/pages/OperationsReportsPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/OperationsReportsPage.tsx) • Route `/reports` (Analytics).
- **Data Sources:** `['ops', 'overview']` (`10s`), `['ops', 'reports', 'bookings']` (`limit: 100, page: 1`, `15s`), `['ops', 'reports', 'events']` (`15s`).
- **Derived Metrics (`stats` `useMemo`):**
  - `onTimePct`: `Math.round((kpis.onTimeTrains / Math.max(1, kpis.totalScheduledTrains)) * 100)`
  - `totalDelayMin` / `maxDelayMin`: sum & max of `t.simulation.delayMinutes` across all trains
  - `avgProgress`: average `Math.round(progressRatio * 100)` across all trains
  - `totalRevenueInr`: sum of `totalFareInr` for non-cancelled bookings in the 100-record sample
  - `stateChart`: booking counts per `journeyState`
  - `eventCounts`: event counts per `eventType` across returned events (max 100)
- **Interactive Controls & Visuals:**
  - `"Export CSV Summary"` button (`handleExportCsv`): builds client-side CSV of all 8 trains (`TrainNumber`..`BoardingStatus`) and downloads `mahsr-operations-report-YYYY-MM-DD.csv`.
  - 6 KPI cards, 2 `recharts` `BarChart`s (`Train Corridor Progress vs Delay`, `Passenger Booking Lifecycle Distribution`), `Train Performance & Schedule Adherence` table, and `Operational Activity Breakdown` card.
- **Must Preserve:** Exact metric formulas, CSV export columns, honest `"sampled (recent records)"` scope indicators.

### 4.12 Events & Audit (`EventsAuditPage.tsx`)
- **Purpose & User:** Persisted PostgreSQL `simulation_events` audit log with filtering and train drill-down.
- **Source & Route:** [web/src/pages/EventsAuditPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/EventsAuditPage.tsx) • Route `/events` (Analytics).
- **Data Source:** `useQuery(['ops', 'events', { eventType }], () => opsApi.getEvents({ eventType }), { refetchInterval: 8000 })`.
- **Controls:** `Event Type` filter dropdown (`ALL`, `PLATFORM_CHANGED`, `BOARDING_STARTED`, `PASSENGER_BOARDED`, `TRAIN_DELAYED`, `DESTINATION_APPROACHING`, `JOURNEY_COMPLETED`). Note: backend also logs `ANNOUNCEMENT_*` types viewable under `ALL`. Clicking any row navigates to `/trains/${ev.scheduleId}`.

### 4.13 System Settings (`SettingsPage.tsx`)
- **Purpose & User:** Operator account diagnostics, backend/Socket.IO connection metadata, browser alert mute toggle, and corridor setup info.
- **Source & Route:** [web/src/pages/SettingsPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/SettingsPage.tsx) • Route `/settings` (Administration).
- **Controls:** `"Sign Out of Control Center"` (`signOut`), `"Live Console Alert Toasts"` toggle persisted in `localStorage['mahsr_ops_pref_toast_alerts']`, read-only diagnostics (`ENV.apiBaseUrl`, `ENV.wsUrl`, WS status, `stations.length / 12`).

---

## 5. Simulation Centre (`SimulatorPage.tsx`)

- **Source & Route:** [web/src/pages/SimulatorPage.tsx](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/web/src/pages/SimulatorPage.tsx) • Route `/simulator` (URL query `?tab=overview|runs|scenarios|clock|history`).
- **Role Enforcement:** Explicit component-level guard (`if (user?.role !== 'OPERATIONS_ADMIN')` renders `"Administrator Privileges Required"`) paired with conditional sidebar entry in `ShellLayout.tsx` and backend `requireAuth, requireOperations` middleware.
- **Design Principle:** Zero independent frontend simulation state or fake timers. All state comes from `GET /api/operations/trains` (`3s` polling) + Socket.IO invalidation, and every mutation calls `/api/operations/simulator/*` before invalidating `['ops']`.

### 5.1 Five Internal Tabs

| Tab (`?tab=`) | Controls & Interactive Elements | API Calls & Side Effects |
|---|---|---|
| **`overview`** | Fleet KPI cards (`Active Sim Clocks`, `Corridor Phases`, `Injected Delays`, `Clock Acceleration`); `"Pause Running"` button; `"Reset Fleet"` button (`ConfirmModal`); per-row `"Start"`/`"Resume"`/`"Pause"` & `"Details"` buttons (switches to `runs` tab). | Calls `opsApi.pauseSimulator` (in parallel for currently running trains), `opsApi.resetSimulator` (for all 8 schedules), `opsApi.startSimulator(scheduleId, speedMultiplier)`. |
| **`runs`** | Shared Target Train Selector; status pills (`CLOCK RUNNING`/`CLOCK PAUSED`, phase, delay); 4 kinematics KPIs (`Progress & Distance`, `Velocity & Clock`, `Current / Next Hub`, `Dest ETA & Boarding`); animated progress bar; `"Start Run"`/`"Resume Run"`, `"Pause Run"`, `"Step +10m"`, `"Reset Run"` (`ConfirmModal`), `"Inject Event"` (-> `scenarios` tab), `"Open Operational View"` (-> `/trains/:id`). | Calls `startSimulator`, `pauseSimulator`, `advanceSimulator(id, 10)`, `resetSimulator(id)`. Starting a run with `boardingStatus === 'NOT_STARTED'` also automatically opens boarding (`openBoarding`) on the backend. |
| **`scenarios`** | Shared Target Train Selector; **Inject Synthetic Schedule Delay** form (`1–180` min + reason); **Deterministic State & Phase Triggers** (`Trigger Destination Approach (88%)`, `Trigger Boarding Window`, `Reset Train State`); **Quick Disruption Drills** (`+15m Signal Clearance Drill`, `+25m Monsoon Speed Advisory`). Includes explicit disclaimer about engine limits. | Calls `triggerDelay` (`POST /delay` -> updates `delay_minutes`, recomputes ETAs, logs `TRAIN_DELAYED`, notifies active bookings), `triggerApproach` (`POST /trigger-approach` -> advances to `~88%` duration, emits `DESTINATION_APPROACHING`, transitions `ONBOARD` -> `ARRIVING`), `openBoarding` (`POST /open-boarding`), `resetSimulator`. |
| **`clock`** | Shared Target Train Selector; **Time Acceleration** preset buttons (`1×`, `10×`, `30×`, `60×`, `120×`, `240×`, `600×`) + custom input (`1–600×`); **Manual Time Advancement** presets (`+1m`, `+5m`, `+15m`, `+20m`, `+60m`) + custom float input (`0.1–300` min); **Corridor Clock Architecture Note** with batch `"Pause All Active"` and `"Reset All Schedules"` buttons. | Calls `setSimulatorSpeed` (`POST /speed`) and `advanceSimulator` (`POST /advance`). Because the backend maintains clock state per `scheduleId` (no global fleet clock endpoint), batch controls dispatch per-schedule HTTP requests via `Promise.all`. |
| **`history`** | Train filter (`ALL` or `#89101..#89108`) and Event Type filter (`ALL`, `BOARDING_STARTED`, `TRAIN_DELAYED`, `DESTINATION_APPROACHING`, `JOURNEY_COMPLETED`, `PLATFORM_CHANGED`, `PASSENGER_BOARDED`); 2-column feed showing persisted `simulation_events` (max 100) and live session `recentLiveEvents`. | Reads `GET /api/operations/events` (`4s` polling) and `OperationsContext.recentLiveEvents`. |

### 5.2 Legitimate Operational Actions vs. Simulation Controls

| Kept in Operational Pages (Legitimate Operations) | Centralized in Simulation Centre (`/simulator`) |
|---|---|
| `Open Boarding` on `TrainDetailPage.tsx` and `QrScannerPage.tsx` | `Start Run` / `Resume Run` / `Pause Run` |
| `Reassign Platform & Gate` on `PlatformsPage.tsx` | `Reset` (single schedule & fleet batch) |
| `Gate & QR Scanner` ticket validation on `QrScannerPage.tsx` | `Speed Multiplier` (`1×–600×` time acceleration) |
| `Publish Targeted Alert` on `AnnouncementsPage.tsx` | `Advance Clock` (`+1m..+60m` or custom `0.1–300m`) |
| Telemetry viewing across Overview, Monitor, Tracking, Reports, Events | Synthetic `Delay Injection`, `Trigger Approach (88%)`, `Simulation Scenarios` |

---

## 6. Backend and Database (`backend/`)

### 6.1 Middleware & Route Registry (`backend/src/app.ts`)

| Mount Prefix | File | Auth Requirement | Primary Responsibility |
|---|---|---|---|
| `/health` | `app.ts` | Public | DB `SELECT 1` liveness probe |
| `/api/docs` | `docs.ts` | Public | JSON service directory (`PRAVAHA Backend API`) |
| `/api/auth` | `auth.ts` | Public / `requireAuth` | Email login/register, Guest token, `/me`, `/preferences`, legacy OTP (`/otp/*`), Firebase Phone Auth (`/firebase/status`, `/firebase-phone`) |
| `/api/stations` | `stations.ts` | Public | Returns 12 corridor stations & individual station layouts/platforms |
| `/api/trains` | `trains.ts` | Public / `optionalAuth` | Directional schedule search (`?from=&to=&date=&passengers=`), details, real-time seat availability & user lock ownership |
| `/api/bookings` | `bookings.ts` | `requireAuth` (+ `requireOperations` on `/:id/board`) | Seat locking (`5 min`), transactional booking creation + QR signing, arrive-station, cancel, assistance request |
| `/api/tickets` | `tickets.ts` | `requireAuth` / Public validate | Ticket retrieval + read-only signature verification (`POST /validate`) |
| `/api/notifications` | `notifications.ts` | `requireAuth` | User notification inbox + mark read / read-all |
| `/api/operations` | `operations.ts` | `requireAuth` + `requireOperations` (`OPERATIONS_ADMIN`) | Overview, Trains, Platforms/Assign, Bookings, Gate QR Scan, Announcements, Audit Events, Role-protected Simulator endpoints (`/simulator/:scheduleId/*`) |
| `/api/simulator` | `simulator.ts` | `GET /status/:id` public; mutations `requireOperations` | Alternate direct simulator status & mutation routes |

### 6.2 Database Schema & Relationships

```mermaid
erDiagram
    users ||--o{ bookings : "places"
    users ||--o{ notifications : "receives"
    stations ||--o{ platforms : "has"
    stations ||--o{ train_stops : "served_by"
    routes ||--o{ trains : "assigns"
    trains ||--o{ schedules : "operates"
    trains ||--o{ coaches : "consists_of"
    coaches ||--o{ seats : "contains"
    schedules ||--o{ train_stops : "defines"
    schedules ||--|| simulation_states : "tracked_by"
    schedules ||--o{ simulation_events : "logs"
    schedules ||--o{ bookings : "booked_on"
    bookings ||--o{ passengers : "carries"
    bookings ||--|| tickets : "issues"
    bookings ||--o{ boarding_records : "audited_by"
    bookings ||--o{ journey_state_history : "transitions"
```

- **Migrations Applied (`backend/src/db/migrations/`):**
  1. `001_initial_schema.sql`: Core 18 tables (`schema_migrations`, `users`, `stations`, `routes`, `trains`, `schedules`, `train_stops`, `coaches`, `seats`, `platforms`, `bookings`, `passengers`, `seat_locks`, `tickets`, `boarding_records`, `journey_state_history`, `notifications`, `simulation_states`, `simulation_events`).
  2. `002_operations_announcements.sql`: Adds `operational_announcements` with `CHECK (priority IN ('NORMAL', 'HIGH', 'CRITICAL'))`.
  3. `003_phone_otp.sql`: Adds `users.phone_verified` (`BOOLEAN`) + `otp_challenges` table for rate-limited SMS OTP verification.

### 6.3 Booking Lifecycle & Simulation Engine

- **Journey State Machine ([journeyState.ts](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/src/services/journeyState.ts)):** Row-locked transitions (`SELECT ... FOR UPDATE` + audit insert into `journey_state_history`):
  - `BOOKED` → `AT_STATION` | `BOARDING` | `CANCELLED`
  - `AT_STATION` → `BOARDING` | `CANCELLED`
  - `BOARDING` → `ONBOARD` | `CANCELLED`
  - `ONBOARD` → `ARRIVING` | `COMPLETED`
  - `ARRIVING` → `COMPLETED`
  - `COMPLETED` / `CANCELLED` → terminal (`409 JourneyTransitionError` on invalid transition).
- **Kinematics & Simulator Loop ([trainSimulator.ts](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/src/services/trainSimulator.ts)):**
  - `tickAllRunning()` runs every `SIMULATOR_TICK_MS` (`2000ms`), querying `WHERE is_running = TRUE` and calling `advanceSimulation(scheduleId, (simulatorTickMs / 60000) * speed_multiplier)`.
  - `computeKinematics()` interpolates `currentKm` linearly between stop offsets, models velocity with `Math.round(140 + 180 * sin(pi * clamp(segFrac, 0.08, 1)))` (`0` during halts), and adds `delayMinutes` to `etaNextStationMin` and `etaDestinationMin`.
  - Phase transitions: `progressRatio > 0.05` closes boarding (`boarding_status = 'COMPLETED'`); `progressRatio >= 0.85 || etaDestinationMin <= 12` transitions train to `APPROACHING` and `ONBOARD` bookings to `ARRIVING`; `progressRatio >= 1` transitions train to `ARRIVED` (`is_running = FALSE`) and `ONBOARD`/`ARRIVING` bookings to `COMPLETED` (marking tickets `USED`).

### 6.4 QR Generation & Validation ([qrTicket.ts](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/src/services/qrTicket.ts))

- **Format:** `MAHSR1.<base64url(JSON)>.<hmac_sha256_hex>` signed using `QR_SIGNING_SECRET`.
- **Verification:** `POST /api/operations/gate/scan` validates structure (`parts.length === 3 && parts[0] === 'MAHSR1'`), runs constant-time `crypto.timingSafeEqual` against expected HMAC signature, matches `tickets.qr_signature` in DB, checks cancellation, `expectedScheduleId` train match, duplicate onboarding (`ONBOARD`/`ARRIVING`/`COMPLETED`), and boarding window (`NOT_STARTED`/`COMPLETED`), then transitions the booking cleanly to `ONBOARD`, writes `boarding_records` (`OPS_SCAN:<userId>`), emits `PASSENGER_BOARDED` to both schedule and user rooms, and creates a deduplicated notification.

### 6.5 Notification Deduplication ([notificationService.ts](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/src/services/notificationService.ts))

`createNotification()` uses `ON CONFLICT (user_id, dedupe_key) DO NOTHING` before emitting `NOTIFICATION_CREATED` to `user:<userId>`. Examples: `BOARDING_STARTED:${bookingId}`, `PASSENGER_BOARDED:${bookingId}`, `TRAIN_DELAYED:${bookingId}:${delayMinutes}`, `PLATFORM_CHANGED:${bookingId}:${newPlatform}:${resolvedGate}`, `DESTINATION_APPROACHING:${bookingId}`, `JOURNEY_COMPLETED:${bookingId}`, `ANNOUNCEMENT:${announcementId}:${bookingId}`.

---

## 7. Cross-Application Workflows

### 7.1 End-to-End Booking, Platform Change, Boarding, QR Scan & Live Journey Mode

```mermaid
sequenceDiagram
    actor Pax as Passenger (Mobile App)
    participant API as Backend + Simulator (:4000)
    participant IO as Socket.IO Server
    actor Ops as Operator (PRAVAHA Web)

    Pax->>API: POST /api/bookings/lock-seats -> POST /api/bookings
    API-->>Pax: 201 Booking (BOOKED) + Signed QR (MAHSR1.*)
    API->>IO: Subscribe passenger to user:<id> & schedule:<id>

    Note over Ops,API: Optional Platform Reassignment (PlatformsPage)
    Ops->>API: POST /api/operations/platforms/assign
    API->>IO: Emit PLATFORM_CHANGED (schedule) & BOOKING_UPDATED (user)
    IO-->>Pax: Updates Platform & Gate + Wayfinding + Alert Banner

    Note over Ops,API: Operator Opens Boarding (TrainDetail / QrScanner)
    Ops->>API: POST /api/operations/simulator/:id/open-boarding
    API->>API: Transitions BOOKED/AT_STATION -> BOARDING
    API->>IO: Emit BOARDING_STARTED + NOTIFICATION_CREATED
    IO-->>Pax: PlatformBoardingScreen flips to "BOARDING: OPEN"

    Note over Ops,Pax: Physical QR Scan (QrScannerPage Camera)
    Pax->>Ops: Shows Digital QR Ticket on phone screen
    Ops->>API: POST /api/operations/gate/scan (qrPayload, expectedScheduleId)
    API->>API: Verifies HMAC-SHA256 + updates booking -> ONBOARD
    API-->>Ops: 200 VALID_TICKET (Passenger Boarded)
    API->>IO: Emit PASSENGER_BOARDED to user:<id> & schedule:<id>
    IO-->>Pax: AppContext sets justBoardedBookingId -> Auto navigates to Live Journey Mode
```

### 7.2 Simulation Clock, Synthetic Delay & Arrival Flow

```mermaid
sequenceDiagram
    actor Admin as Admin (Simulation Centre)
    participant SIM as TrainSimulatorEngine
    participant IO as Socket.IO Server
    actor Ops as Web Operations Views
    actor Pax as Mobile App (Live Journey)

    Admin->>SIM: Start / Speed (Clock tab) -> POST /simulator/:id/start
    loop Every 2000ms while is_running=true
        SIM->>SIM: computeKinematics() + persist simulation_states
        SIM->>IO: Emit TRAIN_POSITION_UPDATED ('mahsr:event')
        IO-->>Ops: Updates Overview, Monitor, Tracking, Simulation KPIs
        IO-->>Pax: Updates animated speed (km/h), km, ETA
    end

    Admin->>SIM: Inject Delay (Scenario Builder) -> POST /simulator/:id/delay
    SIM->>IO: Emit TRAIN_DELAYED + NOTIFICATION_CREATED
    IO-->>Ops: Raises Warning alert card
    IO-->>Pax: Displays delay pill + ETA shift + alert banner

    SIM->>SIM: Reaches progressRatio >= 0.85 (or Trigger Approach)
    SIM->>IO: Emit DESTINATION_APPROACHING (ONBOARD -> ARRIVING)
    SIM->>SIM: Reaches progressRatio >= 1.0
    SIM->>IO: Emit JOURNEY_COMPLETED (ARRIVING -> COMPLETED, Ticket -> USED)
```

---

## 8. UI Redesign Scope & Constraints

### What the Redesign Teammate Should Improve
- Visual hierarchy, spacing, typography rhythm, card density, table scannability, responsive mobile/tablet refinements (including adding a responsive drawer backdrop/close-on-navigate for `<= 820px` in `ShellLayout.tsx` if desired), chart styling, form ergonomics, status badge polish, and dashboard readability across the operational pages.

### Strict Boundaries — Do Not Change or Break
1. **Branding:** Keep **PRAVAHA** for product titles, sidebar/header branding, login/about references, and retain **MAHSR** where referring to the Mumbai–Ahmedabad High-Speed Rail corridor.
2. **Routes & Sidebar Structure:** Preserve all existing routes (`/`, `/monitor`, `/trains`, `/trains/:scheduleId`, `/tracking`, `/platforms`, `/bookings`, `/scanner`, `/announcements`, `/reports`, `/events`, `/settings`, `/simulator`) and the grouped sidebar + bottom admin-restricted **Simulation Centre**.
3. **Contracts & State:** Do not alter `apiClient.ts` endpoint paths, React Query keys (`['ops', ...]`), `OperationsContext.tsx` auth/station/WS lifecycle, `ConfirmModal` safety confirmations, or QR scanner `<video>`/`<canvas>`/decoder/1.5s hold behavior.
4. **Explicitly Out of Scope:**
   - **Live Train Tracking (`LiveTrackingPage.tsx`):** Leave structurally unchanged (reserved for a future geographical corridor map + 3D train visualization upgrade).
   - **Core Simulation Engine & Database:** Do not edit `backend/src/services/trainSimulator.ts`, PostgreSQL schema/migrations, `mobile/`, Firebase configuration, or API route contracts.

---

## 9. Known Limitations and Planned Improvements

All limitations below are verified directly in committed commit `db87dbd`:

| Area | Current Behavior in Source Code | Planned Backend / Architecture Improvement |
|---|---|---|
| **Date-Specific Train Runs** | `simulation_states` has `schedule_id` as its primary key (`001_initial_schema.sql`), representing one shared run per daily schedule template regardless of `bookings.travel_date`. Calling `openBoarding`, `advanceSimulation`, or `triggerDelay` affects all active bookings on that `scheduleId`. | Key simulation state by `(schedule_id, travel_date)` so multiple travel dates remain isolated. |
| **Centralized Simulation Clock** | `TrainSimulatorEngine` stores `is_running`, `speed_multiplier`, and `elapsed_sim_minutes` independently per schedule; there is no unified corridor-wide clock endpoint. Web `Pause Running` / `Reset Fleet` actions fan out per-schedule API calls via `Promise.all`. | Add a unified corridor simulation clock controller and atomic batch endpoints (`POST /api/operations/simulator/fleet/*`). |
| **Passenger-Specific ETA & Segment Arrival** | `computeKinematics()` calculates `etaDestinationMin` and `progressRatio` relative to the train's final terminus (`effectiveDuration`), and `ARRIVING` / `COMPLETED` only trigger at `85%` (`<= 12 min` to terminus) and `100%` of the entire route (`trainSimulator.ts`). | Compute per-booking remaining ETA/progress and trigger `ARRIVING` / `COMPLETED` at each passenger's booked `destination_station_id`. |
| **Intermediate-Station Boarding** | Opening boarding flips train-wide `simulation_states.boarding_status`, and once `progressRatio > 0.05` `advanceSimulation()` sets `boarding_status = 'COMPLETED'`. Gate scan (`operations.ts`) rejects subsequent intermediate-station passengers with `NOT_ELIGIBLE_FOR_BOARDING` unless boarding is re-opened. | Track boarding windows per `(schedule_id, station_id)` aligned to scheduled arrival/departure halts. |
| **Delay Simulation & Deduplication** | `triggerDelay` overwrites `delay_minutes` linearly with no multi-train platform/headway ripple or schedule recovery, and uses `dedupeKey: TRAIN_DELAYED:${b.id}:${delayMinutes}` (so applying the exact same delay value twice on one booking is deduplicated). | Support cumulative/recoverable delay timelines, cascading downstream train delays, and timestamp/sequence-based delay alert keys. |
| **Operational vs. Simulation Boarding Endpoint** | Operational `"Open Boarding"` on `TrainDetailPage.tsx` and `QrScannerPage.tsx` still calls `/api/operations/simulator/:scheduleId/open-boarding`. | Split legitimate station gate-opening into an operational route (e.g. `/api/operations/trains/:scheduleId/boarding/open`) distinct from `/simulator/*`. |
| **Dynamic Station Navigation** | `mobile/src/screens/StationNavigationScreen.tsx` interpolates dynamic platform, gate, and coach text onto a fixed 6-node SVG step path (`NAV_STEP_COORDS`) shared by all 12 stations. | Replace static SVG path with station-specific concourse/platform coordinate maps and live crowd/gate routing. |
| **Analytics Sampling Window** | `OperationsReportsPage.tsx` queries `bookings` (`limit: 100`) and `/api/operations/events` (`LIMIT 100`), so KPI revenue/state/event charts summarize the latest 100 records rather than full-table aggregates. | Add dedicated backend SQL aggregation endpoints for revenue, state distribution, and event metrics. |
| **Geographical Live Map** | `LiveTrackingPage.tsx` plots trains linearly (`kmFromMumbai / 508.2`) across a 1D schematic rail diagram. | Replace with geospatial coordinate corridor map (stations already store `latitude` / `longitude`) and planned 3D train view. |

---

## 10. Local Development & Verification

### 10.1 Prerequisites & Service Ports

- Node.js 20+ and npm, PostgreSQL 15+ (`mahsr_connect` database)
- Default ports: Backend API + Socket.IO **`:4000`**, Operations Website Vite **`:5173`** (proxies `/api` & `/socket.io` -> `:4000`), Expo Metro **`:8081`**

### 10.2 Environment Variables (Names Only — Never Commit Real Secrets)

- **`backend/.env`** (based on [backend/.env.example](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/.env.example)):
  - Server & DB: `PORT`, `NODE_ENV`, `CORS_ORIGIN`, `DATABASE_URL`
  - Security: `JWT_SECRET`, `QR_SIGNING_SECRET`
  - Simulator: `SIMULATOR_SPEED_MULTIPLIER`, `SIMULATOR_TICK_MS`
  - Optional SMS OTP: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`
  - Firebase Verification: `FIREBASE_PROJECT_ID`, optional `FIREBASE_SERVICE_ACCOUNT_PATH`, optional `FIREBASE_SERVICE_ACCOUNT_JSON`
- **`mobile/.env`** ([mobile/.env.example](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/mobile/.env.example)): `EXPO_PUBLIC_API_URL`
- **`web/`** (optional overrides): `VITE_API_BASE_URL` (leave empty in dev so Vite proxy forwards `/api` -> `localhost:4000`), `VITE_WS_URL` (defaults to `http://localhost:4000`)

### 10.3 Setup, Run & Verification Commands

```bash
# Install workspace packages
npm --prefix backend install
npm --prefix web install
npm --prefix mobile install

# Database migrations & deterministic idempotent seeding
npm run db:migrate
npm run db:seed

# Start development services (separate terminals)
npm run dev:backend      # Express + Socket.IO + Simulator (:4000)
npm run dev:web          # PRAVAHA Operations Control Centre (:5173)
npm run start:mobile     # Expo Metro bundler (:8081, optional)

# Seeded Demo Accounts (db/seed.ts)
# Operations Admin (Web): ops.control@mahsr-demo.in / OpsAdmin@2026
# Passenger (Mobile):     aarav.mehta@mahsr-demo.in / DemoPass@2026

# Verification & Builds
npm run typecheck:web
npm run typecheck:backend
npm run typecheck:mobile
npm run build:web        # Runs tsc -b && vite build (2358 modules)
npm run test:backend     # Runs 4 backend integration/unit suites (18 tests)
```

### 10.4 Troubleshooting Quick Notes

- **Empty Station Dropdown / `0 / 12` Stations Loaded:** Ensure backend `:4000` is running. `OperationsContext` automatically retries `GET /api/stations` (up to 3 times) and refreshes on sign-in or window focus; if backend was offline during login, click **Retry Stations** on `/platforms`.
- **Operations Portal "Access Denied":** Signing in with a `PASSENGER` account renders the Access Denied screen; sign in with `ops.control@mahsr-demo.in` (`OPERATIONS_ADMIN`).
- **Camera Scanner Unavailable (`getUserMedia` error):** Browsers require `localhost` or `HTTPS` for webcam access. Use `http://localhost:5173` on desktop or test via the **Manual Validation Fallback** form using a signed `MAHSR1....` payload or booking reference (`MH...`).
- **Mobile Phone Connectivity via USB:** Run `adb reverse tcp:4000 tcp:4000` and `adb reverse tcp:8081 tcp:8081` when testing a physical Android device against `http://localhost:4000`.
