# PRAVAHA — System Architecture Specification (`ARCHITECTURE.md` v1.0)

**Version:** `1.0.0`  
**Status:** Definitive Target Architecture Blueprint  
**Baseline:** Local `MAHASR-CONNECT-` codebase as verified in [ARCHITECTURE_AUDIT.md](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/ARCHITECTURE_AUDIT.md)  
**Architectural Style:** Modular, Event-Driven Monolith with Transactional Outbox & Pluggable Railway Telemetry Provider  
**Technology Stack:** TypeScript, Node.js, Express, PostgreSQL (`pg`), Socket.IO, Zod, React 19 + Vite + React Query (`web/`), Expo React Native (`mobile/`), Firebase Phone Auth

> [!IMPORTANT]
> **Baseline vs. Target Distinction:**
> Every section in this specification explicitly separates **`[BASELINE — Existing Codebase]`** (what runs today in `backend/`, `web/`, and `mobile/`) from **`[TARGET — v1.0 Architecture]`** (the planned modular event-driven architecture). Security hardening (`Phase 0`) executes strictly before structural refactoring (`Phase 1+`). All concurrency invariants rely on **PostgreSQL constraints and row locks**, never application-layer checks alone.

---

## 1. Architectural Goals & Design Principles

PRAVAHA unifies a **Passenger Mobile Application (`mobile/`)**, an **Operations Control Centre (`web/`)**, and a **Central Railway Backend (`backend/`)** for the 12-station, 508.2 km Mumbai–Ahmedabad High-Speed Rail (MAHSR) corridor.

To eliminate the structural defects documented in [ARCHITECTURE_AUDIT.md](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/ARCHITECTURE_AUDIT.md) (`ARCH-01` through `ARCH-14`), v1.0 enforces seven non-negotiable architectural principles:

1. **Security & Access Integrity First:** Every authenticated HTTP endpoint and Socket.IO channel verifies cryptographic identity (`JWT`) server-side; non-operators never mutate ticket validation timestamps; production startup fails fast on default secrets.
2. **Schedule Templates vs. Date-Specific Train Runs:** Static corridor timetables (`schedules`, `train_stops`) are strictly separated from date-bound operational executions (`train_runs`, `train_run_stops`), preventing live ticks or sandbox resets from mutating other travel dates.
3. **Segment-Aware Allocation Backed by DB Constraints:** Seats are allocated per overlapping corridor segment (`[origin_stop_seq, destination_stop_seq)`) and protected by PostgreSQL unique segment-occupancy tables so concurrent transactions cannot double-book any overlapping leg.
4. **Domain Encapsulation inside a Modular Monolith:** Backend code is organized into autonomous domain modules (`routes -> service -> repository`). Cross-module mutations occur only via explicit module interfaces or committed domain events—never raw cross-domain SQL in routes or inside the simulator.
5. **Post-Commit Eventual Consistency via Transactional Outbox:** Domain state updates and `domain_outbox_events` commit atomically inside the same PostgreSQL transaction (`BEGIN ... COMMIT`). Real-time Socket.IO room broadcasts and internal handlers fire **strictly post-commit**.
6. **Replaceable Railway Data Provider:** Operational and passenger domains depend only on an abstract `IRailwayDataProvider` contract so the Virtual Railway Engine can later be swapped cleanly for an external live telemetry feed without rewriting bookings, notifications, or UIs.
7. **Single Source of Truth Contracts (`packages/contracts`):** Shared Zod schemas, DTOs, fare/segment helpers, error envelopes, and typed Socket.IO events replace duplicated definitions across `backend/`, `web/`, and `mobile/`.

---

## 2. Existing Implementation vs. Target Architecture Overview

| Dimension | `[BASELINE — Existing Codebase]` | `[TARGET — v1.0 Architecture]` |
|---|---|---|
| **Backend Structure** | Flat `routes/*.ts` containing raw SQL + business math (`operations.ts` = 1,516 LOC); cross-domain mutations inside `trainSimulator.ts`. | Modular monolith under `backend/src/modules/<domain>/{routes,service,repository}.ts` + strict acyclic dependency boundaries. |
| **Train Execution Entity** | Only static `schedules` + 1:1 `simulation_states (PK: schedule_id)`. No `travel_date` scoping. | Date-bound `train_runs (schedule_id, run_date)` + `train_run_stops (train_run_id, stop_sequence, actual_platform, boarding_window_status)`. |
| **Simulation Clock** | Independent per-schedule `elapsed_sim_minutes` & `speed_multiplier` (`120x` vs `240x`) using fixed tick intervals. | Centralized `simulation_clock` driving all active `train_runs` consistently via elapsed-time delta + delay-aware stop kinematics. |
| **Seat Availability** | Whole-train blocking (`schedule_id, travel_date, seat_id`) across entire 508.2 km route; `/lock-seats` lacks row locks. | Segment-aware `booking_seat_segments` & `seat_lock_segments` with DB `UNIQUE(train_run_id, seat_id, segment_index)` preventing double-booking across overlapping legs. |
| **Boarding & Alerts** | Origin-biased `progressRatio > 0.05` permanently sets `COMPLETED`; `APPROACHING` / `COMPLETED` trigger only at terminus (`0.85` / `1.0`). | Stop-level `boarding_window_status` per `(train_run_id, station_id)` and passenger-specific destination proximity alerts evaluated against each booking's `destination_stop_seq`. |
| **Realtime & Events** | `socketServer.ts` trusts `?role` / `?userId` without JWT; `createNotification` emits WS inside open DB transactions; no event replay. | JWT-verified Socket.IO handshake (`io.use`), DB Transactional Outbox (`FOR UPDATE SKIP LOCKED`), post-commit dispatch, and `afterSeq` reconnect delta catch-up. |
| **Shared Contracts** | Duplicated types, station arrays (`stations.ts`), fees (`45` INR + `5%` GST), and phase/event literals across 3 apps; 4 mismatched enum/event names. | Shared `@pravaha/contracts` workspace package generating Zod validators, TS types, WS event maps, and OpenAPI 3.x docs. |
| **QR Ticket Validation** | `POST /api/tickets/validate` is unauthenticated and mutates `tickets.validated_at`; `QrTicketScreen` triggers it on passenger preview. | Read-only owner self-verification (`POST /api/tickets/:id/verify`) vs `OPERATIONS_ADMIN` stop-validated gate boarding (`POST /api/operations/gate/scan`). |
| **Client Resilience & Tests** | `web/` (0 tests), `mobile/` (0 tests), no `ErrorBoundary`, `mobile/` missing runtime 401 handler, offline mode limited to station fallback. | Comprehensive backend/web/mobile test suites, offline encrypted ticket & navigation cache + queued actions on mobile, ErrorBoundaries, and deterministic recovery flows. |

---

## 3. High-Level System Architecture

### 3.1 Target System & Modular Monolith Diagram

```mermaid
flowchart TB
    subgraph Clients["Client Applications (Shared @pravaha/contracts)"]
        MOB["Passenger App (Expo React Native)\nOffline Cache (SecureStore + AsyncStorage)\nOffline QR Wallet + Queue + Sync"]
        WEB["Operations Control Portal (React 19 + Vite)\nReact Query + Role Gated Console\nGate QR Scanner + Dispatch + Sim Controls"]
        GUEST["Shared Trip Viewer (Public Web Route / Mobile)\nRead-Only Expiring Token Projection"]
    end

    subgraph SharedPkg["Shared Workspace Contract Package"]
        CONTRACTS["packages/contracts\nZod Schemas | DTOs | Error Envelope\nWS Typed Events | Segment & Corridor Constants"]
    end

    subgraph Edge["Verified HTTP & Realtime Gateway (:4000)"]
        HTTP["Express Router + Zod Param/Body Validation\nJWT Auth + Role Guard + Rate Limiter"]
        WS["Authenticated Socket.IO Server (io.use JWT)\nVerified Rooms: user:{id} | run:{id} | ops:corridor | share:{token}"]
    end

    subgraph Monolith["Backend Modular Event-Driven Monolith (backend/src/modules/)"]
        IAM["Identity & Access\n(Users, OTP, Firebase, Token Revocation)"]
        CAT["Corridor Catalog\n(Stations, Routes, Schedules, Trains)"]
        RES["Reservation & Ticketing\n(Segment Locks, Fares, Bookings, Signed QR)"]
        OPS["Railway Operations\n(Platform Dispatch, Gate Scan, Announcements)"]
        LIFE["Journey Lifecycle\n(Booking FSM, Stop Boarding, Passenger Alerts)"]
        ORCH["Journey Orchestration Engine\n(Proactive Nudges, Transfer/Miss Risk)"]
        REC["Intelligent Journey Recovery\n(Disruption Alternatives & Atomic Rebooking)"]
        NAV["Dynamic Station Navigation\n(Indoor Graph + Step-Free Routing + Live Platform)"]
        COMM["Communication & Notifications\n(Prefs Filter, Actionable Payloads, Dedupe)"]
        SHARE["Expiring Journey Sharing\n(Hashed Tokens, PII-Stripped Live View)"]
        ANAL["Analytics & Observability\n(Server KPIs, Audits, Health/Readiness Probes)"]
        AI["Optional AI Assistant Adapter\n(Feature-Flagged Read-Only Tool Gateway)"]
    end

    subgraph ProviderSeam["Replaceable Railway Telemetry Boundary"]
        IFACE{{"IRailwayDataProvider Interface"}}
        VRE["Virtual Railway Engine\n(Central Simulation Clock + train_runs Sandbox)"]
        EXT["Future External Feed Provider\n(e.g., CRIS / NTES / Live Telemetry)"]
    end

    subgraph Persistence["PostgreSQL + Post-Commit Event Spine"]
        PG[("PostgreSQL Database\nRow Locks (FOR UPDATE) + Segment Uniqueness")]
        OUTBOX[("domain_outbox_events\n(Transactional Outbox + LISTEN/NOTIFY)")]
        BUS["In-Process Typed Domain Event Bus\n(Post-COMMIT Dispatch + Retry + DLQ)"]
    end

    SharedPkg -.-> MOB
    SharedPkg -.-> WEB
    SharedPkg -.-> Edge
    MOB <-->|"REST + Bearer JWT"| HTTP
    WEB <-->|"REST + Bearer JWT"| HTTP
    GUEST -->|"GET /api/share/:token"| HTTP
    MOB <-->|"Authenticated WS"| WS
    WEB <-->|"Authenticated WS"| WS
    GUEST -.->|"Scoped share:{token} WS"| WS

    HTTP --> Monolith
    Monolith --> PG
    Monolith -->|"Same DB Tx"| OUTBOX
    VRE -->|implements| IFACE
    EXT -.->|implements| IFACE
    IFACE -->|"Railway Events + Tx"| OUTBOX
    OUTBOX -->|"Post-COMMIT Poll / NOTIFY"| BUS
    BUS --> LIFE
    BUS --> ORCH
    BUS --> REC
    BUS --> COMM
    BUS --> ANAL
    COMM --> WS
    SHARE --> WS
    AI -->|"Read-Only Facades"| CAT
    AI -->|"Read-Only Scoped User"| NAV
    AI -->|"Read-Only Scoped User"| RES
```

### 3.2 Transactional Outbox & Post-Commit Synchronization Flow

```mermaid
sequenceDiagram
    autonumber
    participant Clock as SimulationClock / LiveFeed
    participant VRE as VirtualRailwayEngine
    participant DB as PostgreSQL (withTransaction)
    participant Outbox as OutboxDispatcher (Post-Commit)
    participant Life as JourneyLifecycleSubscriber
    participant Comm as Notifications & Socket.IO
    participant Client as Mobile / Web Clients

    Clock->>VRE: Tick delta (active train_run_id)
    VRE->>DB: BEGIN + SELECT train_runs FOR UPDATE
    VRE->>DB: Update train_run kinematics + train_run_stops boarding_window
    VRE->>DB: INSERT domain_outbox_events (TRAIN_STOP_APPROACHING, RUN_UPDATED)
    VRE->>DB: COMMIT
    Note over DB,Outbox: Zero WS events emitted prior to COMMIT
    DB-->>Outbox: NOTIFY domain_outbox_channel (or 500ms fallback poll)
    Outbox->>DB: SELECT ... FROM domain_outbox_events FOR UPDATE SKIP LOCKED
    Outbox->>Life: Dispatch TRAIN_STOP_APPROACHING(trainRunId, stopSeq)
    Life->>DB: BEGIN + Query ONBOARD bookings matching destination_stop_seq = stopSeq
    Life->>DB: transitionBookingState(ONBOARD -> ARRIVING) + INSERT outbox(PASSENGER_ARRIVING)
    Life->>DB: COMMIT
    Outbox->>Comm: Dispatch PASSENGER_ARRIVING -> Create User Notification (dedupe by train_run_id)
    Comm-->>Client: Emit authenticated WS 'pravaha:event' (with monotonic eventSeq)
    Note over Client: On WS reconnect -> GET /api/realtime/events?afterSeq=lastSeq
```

---

## 4. Proposed Repository Structure

The target layout preserves the existing three-package workspace while adding `packages/contracts/` and organizing `backend/` by cohesive domain modules instead of flat SQL-heavy route files.

```text
MAHASR-CONNECT-/
├── package.json                          # Workspaces / coordinated scripts for contracts, backend, web, mobile
├── ARCHITECTURE_AUDIT.md                 # Verified baseline audit
├── ARCHITECTURE.md                       # This architectural specification (v1.0)
├── packages/
│   └── contracts/                        # [@pravaha/contracts] Compiled TS + Zod schemas for Node, Vite & Metro
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           ├── corridor.ts               # Shared enum/fee defaults & API-backed reference types (no static hacks)
│           ├── enums.ts                  # JourneyState, TrainRunPhase, BoardingWindowStatus, UserRole, ErrorCode
│           ├── api/                      # Auth, Corridor, Reservation, Operations, Simulator, Navigation, Share DTOs
│           └── events/                   # DomainEventEnvelope, Socket ServerToClient & ClientToServer contracts
├── backend/
│   ├── package.json
│   └── src/
│       ├── app.ts                        # Express assembly: middleware + OpenAPI docs + module routers
│       ├── server.ts                     # HTTP + authenticated Socket.IO + OutboxDispatcher + Telemetry lifecycle
│       ├── platform/                     # Cross-cutting infrastructure (zero business logic)
│       │   ├── config/env.ts             # Strict env validation (fail-fast secrets in production)
│       │   ├── db/
│       │   │   ├── pool.ts               # pg.Pool + withTransaction + lock helpers
│       │   │   ├── migrate.ts
│       │   │   ├── seed.ts
│       │   │   └── migrations/           # 001..003 (existing) + 004_train_runs_segments, 005_outbox_nav_share...
│       │   ├── security/
│       │   │   ├── jwt.ts                # HTTP & Socket.IO JWT verify + token_version check
│       │   │   ├── rbac.ts               # Role guards (OPERATIONS_ADMIN, PASSENGER)
│       │   │   └── params.ts             # Express Zod UUID & positive integer param validators
│       │   ├── events/
│       │   │   ├── eventBus.ts           # Typed internal publish/subscribe
│       │   │   └── outboxDispatcher.ts   # PostgreSQL LISTEN/NOTIFY + FOR UPDATE SKIP LOCKED worker
│       │   ├── realtime/
│       │   │   └── socketServer.ts       # Authenticated WS rooms + sequence replay integration
│       │   └── observability/
│       │       ├── logger.ts             # Structured JSON logs with correlationId / trainRunId
│       │       └── errorHandler.ts       # Canonical { error, code, details, requestId } envelope
│       ├── providers/railway/
│       │   ├── railwayDataProvider.ts    # IRailwayDataProvider interface & canonical telemetry types
│       │   ├── virtualRailwayProvider.ts # Adapter backed by Virtual Railway Engine
│       │   └── liveFeedProvider.stub.ts  # Future external rail telemetry seam
│       ├── modules/
│       │   ├── identity-access/          # { routes, service, repository, otp, firebase }
│       │   ├── corridor-catalog/         # { routes, service, repository } (stations, routes, trains, schedules)
│       │   ├── reservation-ticketing/    # { routes, service, repository, pricing, qrSigner }
│       │   ├── railway-operations/       # { routes, dispatchService, gateService, announcementService, repo }
│       │   ├── virtual-railway-engine/   # { routes, clockService, engine, repository }
│       │   ├── journey-lifecycle/        # { fsm, subscribers, repository }
│       │   ├── journey-orchestration/    # { engine, rules, subscribers }
│       │   ├── journey-recovery/         # { routes, service, repository }
│       │   ├── station-navigation/       # { routes, graphService, accessibilityRouter, repository }
│       │   ├── communication/            # { routes, notificationService, outboxSubscribers, repository }
│       │   ├── journey-sharing/          # { routes, service, repository }
│       │   ├── analytics-observability/  # { routes, metricsService, healthRoutes, repository }
│       │   └── ai-assistant/             # Optional, feature-flagged read-only assistant module
│       └── __tests__/                    # Unit, concurrency-race, WS-auth, outbox & supertest integration suites
├── web/
│   └── src/
│       ├── components/ErrorBoundary.tsx  # Global & route error boundary
│       ├── context/OperationsContext.tsx # Consumes verified WS events + @pravaha/contracts
│       ├── services/                     # apiClient.ts, realtimeClient.ts (using @pravaha/contracts)
│       └── pages/                        # Operations pages consuming aligned APIs + server analytics
└── mobile/
    └── src/
        ├── offline/                      # Sync queue, cached QR wallet, offline graph & run cache
        ├── context/AppContext.tsx        # Split or slimmed context + 401 handler + WS delta catch-up
        ├── services/                     # apiClient.ts, realtimeClient.ts, localNotificationActions.ts
        └── screens/                      # Passenger UI wired to dynamic nav, recovery, smart notifs, share links
```

---

## 5. Backend Module Boundaries, Responsibilities & Dependencies

### 5.1 Strict Dependency Governance Rules
1. **Acyclic Module Dependency Graph:** No cyclic imports between `modules/*`.
2. **Router Thinness:** `routes.ts` only parses validated `@pravaha/contracts` inputs, invokes its module's `service.ts`, and serializes responses. **Zero raw SQL in `routes.ts`**.
3. **Database Schema Ownership:** Only a module's `repository.ts` may write to its owned PostgreSQL tables. Other modules must read via exported read-only **Module Facades** or subscribe asynchronously via committed **Domain Events**.
4. **Telemetry Abstraction:** Only `virtual-railway-engine` and `providers/railway` reference `simulation_clock`, `train_runs` kinematics state, or simulator ticks. All consumer modules depend strictly on `IRailwayDataProvider` and Domain Events.

### 5.2 Module Boundary Specification

| Module | Owned Tables (Target) | Core Responsibilities | Allowed Outbound Dependencies |
|---|---|---|---|
| **Identity & Access** | `users`, `otp_challenges`, `user_sessions` (optional token version on `users`) | Auth (email/password, Firebase Phone, SMS OTP, guest), JWT issuance/revocation, profile & preference updates (`phone_verified` invalidation on change). | `platform/db`, `platform/security`, external SMS/Firebase SDKs |
| **Corridor Catalog** | `stations`, `routes`, `trains`, `schedules`, `train_stops`, `coaches`, `seats`, `platforms` | Authoritative corridor topology, station metadata, train blueprints, fare tariffs, timetable templates. Read-only for operations/reservations. | `platform/db`, `packages/contracts` |
| **Reservation & Ticketing** | `bookings`, `booking_seat_segments`, `passengers`, `seat_locks`, `seat_lock_segments`, `tickets` | Segment-aware seat search/locking/booking, pricing engine, QR signing, owner ticket read/self-verify, cancellations. | `Corridor Catalog` (facade), `platform/db`, `platform/events` (outbox) |
| **Railway Operations** | `boarding_records`, `operational_announcements` (plus writes to `train_run_stops` via facade/ops lock) | Station platform dispatch with headway checks, operator QR gate validation (`gate/scan`), corridor fleet overview, manual operational announcements. | `Corridor Catalog`, `Reservation & Ticketing` (facade), `IRailwayDataProvider`, `Journey Lifecycle` (facade) |
| **Virtual Railway Engine** | `simulation_clock`, `train_runs`, `train_run_stops`, `simulation_events` | Centralized virtual corridor clock, deterministic delay-aware stop kinematics, per-stop boarding window & halt progression, run sandbox reset/injection. | `Corridor Catalog` (read), `platform/events` (outbox) — **zero knowledge of bookings/tickets/notifications** |
| **Journey Lifecycle** | `journey_state_history`, `bookings.journey_state` (status transitions only) | Enforces 7-state passenger FSM; reacts to railway stop/delay/gate events to update `AT_STATION -> BOARDING -> ONBOARD -> ARRIVING -> COMPLETED` per booking segment. | `platform/events` (subscriber + outbox) |
| **Journey Orchestration** | `orchestration_nudges` (or derived insight records) | Correlates train telemetry + passenger state + navigation walking time + prefs to emit proactive boarding lead-time nudges, late-arrival risk, and stop prep alerts. | `Corridor Catalog`, `Station Navigation` (walk times), `IRailwayDataProvider`, `platform/events` |
| **Dynamic Station Navigation** | `station_navigation_nodes`, `station_navigation_edges`, `station_localized_content` | Multi-level concourse/gate/platform indoor graph routing, accessibility (`stepFreeRouteOnly`) shortest path, multi-language station directory overlaid with live `train_run_stops` platform/gate. | `Corridor Catalog`, `IRailwayDataProvider` (live platform/gate), `platform/db` |
| **Journey Recovery** | `journey_recovery_offers` | Evaluates disruption threshold (`delay >= 30m` or cancellation), discovers contiguous open segments on later `train_runs`, executes atomic rebooking/voucher/refund transitions. | `Reservation & Ticketing`, `IRailwayDataProvider`, `platform/events` |
| **Communication & Notifications** | `notifications` | User preference enforcement, run-scoped deduplication, structured multi-lingual metadata creation, actionable deep-link payload formatting, Socket.IO post-commit emission. | `Identity & Access` (prefs facade), `platform/realtime`, `platform/events` |
| **Journey Sharing** | `journey_share_links` | Generates expiring cryptographic share links (`SHA-256` token lookup), computes PII-free live journey snapshot (`trainNumber`, progress, ETA, platform, delay), auto-expires after trip completion. | `Reservation & Ticketing` (read facade), `IRailwayDataProvider`, `platform/realtime` |
| **Analytics & Observability** | `domain_outbox_events` (status), `audit_events` view | Server-aggregated punctuality/occupancy/revenue KPIs, full audit registry, `/health/live` & `/health/ready`, structured correlation logging. | `platform/db` (read-only projections across views), `platform/observability` |
| **AI Assistant *(Optional)*** | None (stateless or ephemeral) | Feature-flagged (`AI_ASSISTANT_ENABLED`) conversational helper answering route, live train, and indoor-navigation questions via strict read-only RBAC-scoped module calls. | Read-only facades: `Corridor`, `Station Navigation`, `Reservation`, `IRailwayDataProvider` |

---

## 6. Core Domain Designs (Target v1.0)

### 6.1 Date-Specific Train Runs & Centralized Simulation Clock

**`[BASELINE]`** Only static `schedules` exist; `simulation_states` uses `schedule_id` as primary key (`001_initial_schema.sql:251`), has per-train `speed_multiplier` (`120x`/`240x`) and `elapsed_sim_minutes`, and ignores `travel_date`.

**`[TARGET]`** Separate static timetable blueprints from live daily instances via **`train_runs`** and **`train_run_stops`**, governed by a single **`simulation_clock`**:

1. **`simulation_clock` (Singleton Corridor Clock):**
   - Fields: `id (1)`, `active_run_date DATE`, `sim_minutes_since_midnight NUMERIC(10,3)`, `speed_multiplier INT (1..600)`, `is_running BOOLEAN`, `last_wall_tick_at TIMESTAMPTZ`, `version INT`.
   - Every background tick measures actual elapsed wall time `dtSec = now - last_wall_tick_at` (clamped for server sleep safety) and advances `sim_minutes_since_midnight += (dtSec / 60) * speed_multiplier`.
   - **Result:** All trains on `active_run_date` advance against the exact same corridor clock (`06:15`, `07:00`, `08:30`, ...) enabling real timetable precedence, station dwell coordination, and headway conflict detection.
2. **`train_runs` (`UNIQUE (schedule_id, run_date, run_mode)`):**
   - `run_mode`: `'LIVE' | 'SANDBOX'`. Production/real-date bookings default to `'LIVE'`; simulation resets and scenario testing create or reset `'SANDBOX'` runs (or archive & create a fresh `train_run` row so past `tickets`/`notifications`/`journey_state_history` are never orphaned or stuck behind stale `dedupe_key`s!).
   - Lazily instantiated when a booking search/create or operations query targets `(schedule_id, travel_date)` if no run row exists yet (`status = 'SCHEDULED'`, seeded from `train_stops`).
3. **`train_run_stops` (`UNIQUE (train_run_id, stop_sequence)`):**
   - Holds per-station, per-run live state: `scheduled_arrival_min`, `scheduled_departure_min`, `estimated_arrival_min`, `estimated_departure_min`, `actual_arrival_min`, `actual_departure_min`, `assigned_platform`, `assigned_gate`, `boarding_window_status ('NOT_OPEN' | 'OPEN' | 'CLOSING_SOON' | 'CLOSED')`, `stop_status ('PENDING' | 'APPROACHING' | 'DWELLING' | 'DEPARTED' | 'SKIPPED')`.
4. **Delay-Aware & Sub-Step Kinematics:**
   - Effective stop times equal `scheduled_min + cumulative_delay_min` (with optional makeup speed recovery rules cleanly configured).
   - A tick advancing `clock` from `t0 -> t1` evaluates **all threshold crossings** inside `(t0, t1]` in stop order (`APPROACHING` at `estimated_arrival - 8m` -> `ARRIVED` at `estimated_arrival` -> `DEPARTED` at `estimated_departure`), preventing fast simulation speeds (`240x` = `8` min/tick) from ever skipping 2-minute intermediate halts or terminus `APPROACHING` alerts!
   - Delays extend ETA cleanly all the way to `estimated_arrival_min`—never snapping `etaDestinationMin` from `+30m` to `0m` prematurely.

### 6.2 Station-Specific Boarding & Segment-Aware Seat Allocation

#### A. Station-Specific Boarding Windows
**`[BASELINE]`** `trainSimulator.ts:578-580` marks `boarding_status = 'COMPLETED'` when `progressRatio > 0.05`, blocking all intermediate-station passengers at `gate/scan`.

**`[TARGET]`**
- Each `train_run_stops` row manages its own `boarding_window_status`:
  - Opens automatically (e.g., `T - 20` sim minutes before `estimated_departure_min`, or manually via Operations `POST /api/operations/runs/:runId/stops/:stationCode/boarding/open`).
  - Transitions to `CLOSING_SOON` (`T - 3` min before `estimated_departure_min`) triggering urgent nudges.
  - Transitions to `CLOSED` only when that specific stop's `TRAIN_STOP_DEPARTED` event commits.
- `POST /api/operations/gate/scan` locks the booking (`FOR UPDATE`) and joins the booking's `(train_run_id, origin_stop_seq)` `train_run_stops` row: gate entry is permitted **if and only if** the operator gate's station matches `booking.origin_station_id` AND that stop's `boarding_window_status IN ('OPEN', 'CLOSING_SOON')`!

#### B. Segment-Aware Seat Allocation (Zero Double-Booking via DB Constraints)
**`[BASELINE]`** `trains.ts` and `bookings.ts` check `bookings.schedule_id = $1 AND bookings.travel_date = $2`, meaning a passenger traveling `MUM(1) -> VPI(4)` locks that seat for `SRT(6) -> SBR(12)` as well.

**`[TARGET]`**
Model elementary leg occupancy using explicit sequence segments `[stop_seq, stop_seq + 1)` stored in **two small normalized segment-lock tables** requiring zero custom Postgres extensions:
- **Booking Segments (`booking_seat_segments`):**
  - Columns: `train_run_id BIGINT`, `seat_id INT`, `segment_index INT` (representing traversal from `stop_sequence = segment_index` to `segment_index + 1`), `booking_id UUID`.
  - **Constraint:** `PRIMARY KEY (train_run_id, seat_id, segment_index)`.
  - When passenger A books `MUM(1) -> VPI(4)` on seat `C1-12`, rows `(runId, C1-12, 1)`, `(runId, C1-12, 2)`, `(runId, C1-12, 3)` are inserted into `booking_seat_segments`.
  - Passenger B booking `VPI(4) -> SBR(12)` inserts `segment_index` `4..11`—zero overlap, **permitted and concurrent**!
  - Passenger C attempting `THN(2) -> SRT(6)` attempts `segment_index` `2..5`, colliding directly on `(runId, seat_id, 2)` with a **PostgreSQL `23505` unique violation** inside the DB transaction! On cancellation (`POST /:id/cancel`), `DELETE FROM booking_seat_segments WHERE booking_id = $1` atomically frees those segments.
- **Seat Locks (`seat_lock_segments`):**
  - Columns: `train_run_id BIGINT`, `seat_id INT`, `segment_index INT`, `lock_id UUID`, `locked_by_user_id UUID`, `expires_at TIMESTAMPTZ`.
  - **Constraint:** `PRIMARY KEY (train_run_id, seat_id, segment_index)`.
  - `/lock-seats` cleans expired locks first (`DELETE FROM seat_locks WHERE expires_at <= NOW()`, cascading to `seat_lock_segments`), acquires ordered `FOR UPDATE` on `(train_run_id, seat_ids ORDER BY seat_id ASC)` to prevent deadlocks, validates zero conflicts against `booking_seat_segments` and active other-user `seat_lock_segments`, and inserts segment locks atomically.
- **Seat Availability Queries:** `GET /api/trains/search` and `GET /api/trains/:scheduleId/seats?from=&to=&date=` accept `from` & `to` station codes and report a seat as `AVAILABLE` if zero rows exist in `booking_seat_segments` or non-expired `seat_lock_segments` for `segment_index BETWEEN from_seq AND (to_seq - 1)`.

### 6.3 Shared API & Event Contracts (`packages/contracts`)

All DTOs, validation schemas, enums, and event payloads live in `packages/contracts`:
- **Canonical Enums:**
  - `TrainRunPhase`: `'SCHEDULED' | 'BOARDING' | 'EN_ROUTE' | 'DWELLING' | 'APPROACHING_TERMINUS' | 'ARRIVED' | 'CANCELLED'` (completely removing dead `'DEPARTED'` filter drift seen in `SimulatorPage.tsx:97`).
  - `StopBoardingWindow`: `'NOT_OPEN' | 'OPEN' | 'CLOSING_SOON' | 'CLOSED'`.
  - `NotificationEventType`: Unified list including `'OPERATIONAL_ANNOUNCEMENT'`, `'JOURNEY_RECOVERY_OFFER'`, `'BOARDING_CLOSING_SOON'`, `'STATION_ARRIVED'`, `'DESTINATION_APPROACHING'`, etc., always carrying structured `metadata` (`{ trainNumber, stationCode, stationName, platform, gate, delayMinutes, etaMin }`) so mobile localizes natively without regex-parsing English sentences.
- **Canonical Error Envelope:** Every non-2xx HTTP response returns `{ error: string, code: ErrorCode, details?: unknown, requestId?: string }`.
- **Aligned Endpoints Fixing Baseline Drift:**
  - `GET /api/operations/trains` includes `boardingGate` (fixing `QrScannerPage` fallback).
  - `GET /api/operations/analytics/reports` computes aggregated KPIs server-side over the full DB dataset (replacing the 50-row client truncation bug in `OperationsReportsPage.tsx`).
  - `GET /api/docs` serves generated OpenAPI 3.0.3 JSON synchronized directly with Zod contracts.

### 6.4 Transactional Outbox & Event-Driven Synchronization

```text
domain_outbox_events
├── id               BIGSERIAL PRIMARY KEY   (monotonic global sequence cursor!)
├── event_id         UUID UNIQUE NOT NULL    (idempotency UUID for consumers)
├── aggregate_type   VARCHAR(40) NOT NULL    ('TRAIN_RUN' | 'BOOKING' | 'OPS' | 'SHARE')
├── aggregate_id     VARCHAR(80) NOT NULL
├── event_type       VARCHAR(60) NOT NULL
├── target_rooms     JSONB NOT NULL          (["ops:corridor", "run:42", "user:uuid"])
├── payload          JSONB NOT NULL
├── status           VARCHAR(20)             ('PENDING' | 'DISPATCHED' | 'FAILED' | 'DEAD_LETTER')
├── attempts         INT NOT NULL DEFAULT 0
├── next_attempt_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
├── created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
└── dispatched_at    TIMESTAMPTZ
```

**Execution Guarantees:**
1. Services append domain events to `domain_outbox_events` using the active `PoolClient` inside `withTransaction` + `SELECT pg_notify('domain_outbox_channel', id::text)`. If the transaction rolls back, **zero** events exist or leak.
2. `OutboxDispatcher` claims batches using `SELECT ... FROM domain_outbox_events WHERE status IN ('PENDING', 'FAILED') AND next_attempt_at <= NOW() ORDER BY id ASC FOR UPDATE SKIP LOCKED LIMIT 50`.
3. Internal subscribers (`JourneyLifecycle`, `JourneyOrchestration`, `JourneyRecovery`, `Communication`) execute idempotently using `(consumer_name, event_id)` checkpointing (`processed_domain_events`) or natural DB idempotency keys (`UNIQUE (user_id, dedupe_key)` scoped by `train_run_id`).
4. **Socket.IO Reconnect Catch-Up:** Every WS broadcast carries `eventSeq = outbox.id`. On Socket.IO reconnect, `web/` and `mobile/` call `GET /api/realtime/events?afterSeq=<lastSeenSeq>&runIds=...`, immediately applying missed deltas without waiting for polling or triggering heavy full-state thundering herds.

### 6.5 Replaceable Railway Data Provider Interface

```typescript
export interface RailwayRunSnapshot {
  trainRunId: number;
  scheduleId: number;
  runDate: string;
  runMode: 'LIVE' | 'SANDBOX';
  trainNumber: string;
  trainName: string;
  phase: TrainRunPhase;
  currentKm: number;
  currentSpeedKmh: number;
  progressRatio: number;
  delayMinutes: number;
  currentStopSequence: number | null;
  nextStopSequence: number | null;
  etaNextStopMin: number;
  etaTerminusMin: number;
  stops: RailwayRunStopSnapshot[];
  telemetrySource: 'VIRTUAL_ENGINE' | 'EXTERNAL_FEED';
  updatedAt: string;
}

export interface IRailwayDataProvider {
  readonly sourceId: 'VIRTUAL_ENGINE' | 'EXTERNAL_FEED';
  ensureRunForScheduleDate(scheduleId: number, runDate: string, mode?: 'LIVE' | 'SANDBOX'): Promise<RailwayRunSnapshot>;
  getRunSnapshot(trainRunId: number): Promise<RailwayRunSnapshot | null>;
  listRunsForDate(runDate: string, mode?: 'LIVE' | 'SANDBOX'): Promise<RailwayRunSnapshot[]>;
  requestPlatformOverride(input: PlatformOverrideCommand, txClient?: PoolClient): Promise<RailwayRunStopSnapshot>;
  startIngestion(): Promise<void>;
  stopIngestion(): Promise<void>;
}
```
- **Operations & Booking Isolation:** `RailwayOperations`, `JourneyLifecycle`, `JourneyOrchestration`, and `ReservationTicketing` import **only** `IRailwayDataProvider` and subscribe to canonical telemetry outbox events (`RAILWAY_RUN_STOP_ARRIVED`, `RAILWAY_RUN_STOP_DEPARTED`, `RAILWAY_RUN_DELAY_UPDATED`, `RAILWAY_PLATFORM_REASSIGNED`).
- **Explicit Simulated-Data Provenance:** Every `IRailwayDataProvider` snapshot, API train/overview/search DTO, and Socket.IO event envelope carries explicit provenance metadata (`telemetrySource: 'VIRTUAL_ENGINE' | 'EXTERNAL_FEED'`, `runMode: 'LIVE' | 'SANDBOX'`, and `isIllustrative: boolean`). Client badges (`Simulated Env` in `web/` and disclaimer notices in `mobile/`) bind directly to these fields so virtual train kinematics and illustrative timetables/fares cannot be mistaken for live physical rail infrastructure feeds.

### 6.6 Intelligent Journey Orchestration Engine

An event-driven rule evaluator (`modules/journey-orchestration`) subscribing post-commit to railway and booking lifecycle events:
- **Stop-Accurate Passenger Proximity Alerts:** Evaluates every `ONBOARD` passenger on `train_run_id` whenever `eta_at_stop[booking.destination_stop_seq] <= 12 min` (or `progress_to_dest >= 0.90`). Transitions booking `ONBOARD -> ARRIVING` and triggers `DESTINATION_APPROACHING` specifically for that passenger's alighting station (e.g., Surat `SRT`), never wrongly at Sabarmati terminus!
- **Pre-Boarding Countdown & Gate Buffer Nudges:** Combines `train_run_stops.estimated_departure_min`, `StationNavigationService.estimateWalkMinutes(stationCode, stepFreeRouteOnly)`, and current `journey_state`:
  - At `T - (20 + walkMinutes)` if booking is still `BOOKED` -> emits `BOARDING_PREP_NUDGE` (`"Leave for Platform 2 via elevator route (~8 min walk)"`).
  - At `boarding_window_status = 'CLOSING_SOON'` (`T - 3m`) if `journey_state IN ('BOOKED', 'AT_STATION')` -> emits high-priority `BOARDING_CLOSING_SOON`.
- **Automatic Terminal Completion:** When `RAILWAY_RUN_STOP_ARRIVED` fires for `stop_seq = booking.destination_stop_seq`, transitions `ONBOARD | ARRIVING -> COMPLETED`, updates `tickets.status = 'USED'`, and closes any active `journey_share_links` gracefully (`completedAt + graceWindow`).

### 6.7 Dynamic Accessible Station Navigation

**`[BASELINE]`** `mobile/src/screens/StationNavigationScreen.tsx` renders a hardcoded 6-node SVG prototype and displays `activeBooking?.assignedPlatform` even when browsing another station via `StationPickerModal`. `STATION_CONTENT` duplicates all 12 stations' facilities locally in 4 i18n files.

**`[TARGET]`**
- Backend owns `station_navigation_nodes` (`id, station_id, node_code, level ('CONCOURSE' | 'MEZZANINE' | 'PLATFORM' | 'STREET'), node_type ('ENTRY' | 'SECURITY' | 'ELEVATOR' | 'RAMP' | 'ESCALATOR' | 'STAIRS' | 'GATE' | 'PLATFORM' | 'RESTROOM' | 'ASSISTANCE'), x_norm, y_norm, label_key`) and `station_navigation_edges` (`from_node_id, to_node_id, walk_seconds, is_step_free, is_tactile_guided`).
- `GET /api/stations/:code/navigation?fromNode=ENTRY&toPlatform=2&stepFree=true&runId=42`:
  - Resolves dynamic `assigned_platform` & `assigned_gate` from `train_run_stops` when `runId` is supplied (so inspecting a connecting hub shows live reassigned gates/platforms!).
  - Computes shortest weighted path (Dijkstra), filtering out `is_step_free = FALSE` edges when `stepFree=true` (or matching user's `accessibility_prefs`), returning ordered path waypoints, total walk seconds, elevator transfers, and SVG coordinates (`x_norm, y_norm`) synced to mobile cache.

### 6.8 Intelligent Journey Recovery

Automated disruption recovery module (`modules/journey-recovery`) reacting when `RAILWAY_RUN_DELAY_UPDATED` crosses severity thresholds (e.g., `delayMinutes >= 30`) or `RAILWAY_RUN_CANCELLED` fires:
1. Identifies affected bookings (`journey_state IN ('BOOKED', 'AT_STATION', 'BOARDING')`) whose origin stop has not yet departed.
2. Queries candidate downstream `train_runs` on `run_date` stopping at both `booking.origin_station_id` and `booking.destination_station_id` (`from_seq < to_seq`), checking contiguous `booking_seat_segments` / `seat_lock_segments` availability for `booking.passengers.length`.
3. Persists `journey_recovery_offers (id, booking_id, disrupted_run_id, candidate_run_id, recommended_class, price_delta_inr, status ('OFFERED' | 'ACCEPTED' | 'EXPIRED'), expires_at)` and sends an actionable `JOURNEY_RECOVERY_OFFER` notification.
4. `POST /api/recovery/offers/:offerId/accept` executes an atomic PostgreSQL transaction locking both original booking + target candidate run segments: cancels original segment allocations cleanly, assigns contiguous candidate seats, updates `assigned_platform` / `boarding_gate`, re-issues signed QR ticket payload (`tickets`), and records `RECOVERY_REBOOKED` audit history.

### 6.9 Offline-First Passenger Experience (`mobile/`)

**`[BASELINE]`** Only `stations` (`FALLBACK_MAHSR_STATIONS`) and `user_profile` survive offline; opening `BookingConfirmationScreen` or `QrTicketScreen` without network can spin indefinitely on `getBooking`, and no queued actions survive disconnect.

**`[TARGET]`**
- **Encrypted / Persistent Local Read Store:** Versioned local store persisting:
  - Active & upcoming bookings + `tickets.qr_payload` + `qr_signature` (HMAC-signed for offline display/presentation at station concourses, while **authoritative gate validation and boarding transitions execute online** against `POST /api/operations/gate/scan`).
  - Full station directories + `station_navigation_nodes/edges` synced via `ETag` / `schemaVersion`.
  - Last-known `train_run` telemetry + `lastEventSeq` cursor + explicit provenance (`telemetrySource`, `runMode`, `isIllustrative`).
- **Explicit Offline UX & Stale Indicators:** Every live screen (`LiveJourney`, `PlatformBoarding`, `StationNavigation`, `QrTicket`) reads immediately from local store with zero infinite spinners (`catch` -> show cached snapshot + `"Offline — synced HH:MM"` badge).
- **Idempotent Action Outbox Queue:** Lightweight user actions (`markNotificationRead`, `markAllRead`, `arriveStation`, `requestAssistance`) append to an `AsyncStorage` `offline_mutation_queue` with client-generated UUID `idempotencyKey` and flush in FIFO order upon network/WS recovery.
- **Global HTTP 401 Handler:** `MahsrApiClient` handles unexpected 401 responses consistently across all screens by clearing token and redirecting cleanly to sign-in.

### 6.10 Actionable Smart Notifications

Every notification persisted by `communication` contains structured localization & navigation fields:
```typescript
interface SmartNotification {
  id: string;
  eventType: NotificationEventType;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
  title: string;              // English fallback
  body: string;               // English fallback
  templateKey: string;        // e.g. 'notif.platform_changed'
  metadata: Record<string, string | number | boolean>; // Typed template interpolation variables
  action?: {
    type: 'OPEN_TICKET_QR' | 'OPEN_LIVE_JOURNEY' | 'OPEN_STATION_NAV' | 'OPEN_RECOVERY_OFFER' | 'OPEN_PLATFORM_BOARDING';
    labelKey: string;         // e.g. 'action.view_gate_route'
    params: Record<string, string | number>;
  };
  dedupeKey: string;          // ALWAYS scoped by trainRunId, e.g. `PLATFORM_CHANGED:${trainRunId}:${bookingId}:PF${p}:${gate}`
}
```
- **Server-Side Preference Enforcement:** Before creating notifications, `CommunicationService` checks `users.notification_prefs` (`boardingAlerts`, `platformChanges`, `delayAlerts`, `arrivalAlerts`, `departureReminder`) except mandatory safety/cancellation alerts (`CRITICAL`), while still persisting audit logs.
- **Native Localization Without Regex:** `mobile/` interpolates `templateKey` + `metadata` directly via `i18next` (`en`, `hi`, `gu`, `mr`), completely retiring fragile English string regex matching in `notificationFormatter.ts`.

### 6.11 Expiring Journey-Sharing Links

Allows passengers to share real-time progress with family/pickups safely (`modules/journey-sharing`):
- **Schema (`journey_share_links`):** `id UUID PK`, `booking_id UUID FK`, `created_by_user_id UUID FK`, `token_hash CHAR(64) UNIQUE NOT NULL` (SHA-256 of 32-byte URL-safe random token — plaintext token shown only once on creation), `expires_at TIMESTAMPTZ NOT NULL`, `revoked_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ`.
- **Lifecycle:** Passenger calls `POST /api/bookings/:id/share-link` (`expiresInHours` capped at trip completion + 2h); receives `https://<host>/track/<token>`. Passenger can revoke immediately (`DELETE /api/share-links/:id`).
- **Strict Privacy Projection (`GET /api/share/:token`):** Public, rate-limited endpoint returning **only** train number, route stations (`MUM -> SRT`), scheduled/estimated ETA, current train km/progress/delay, destination arrival platform, and run status—strictly stripping passenger names, phone, email, ID last4, seat numbers, booking ref, and QR payload!
- **Realtime:** Authenticated/scoped Socket.IO room `share:<tokenHash>` pushes only progress/delay/ETA updates until `expires_at` or `revoked_at`.

### 6.12 Optional Context-Aware AI Assistant

Designed as a strictly **optional, isolated, non-authoritative** module (`modules/ai-assistant`):
- **Feature Flag (`AI_ASSISTANT_ENABLED=false` default):** When disabled, `/api/assistant/*` returns `503 FEATURE_DISABLED` cleanly; zero core passenger, booking, or operations workflow depends on it.
- **Read-Only Tool Execution Boundary:** Runs an allow-listed tool dispatcher calling read-only facades (`CorridorCatalog`, `StationNavigation`, `IRailwayDataProvider`, and `userId`-verified `Reservation` reads). Cannot execute state-changing mutations (`cancel`, `book`, `platformChange`, `simulatorControl`).
- **Context & Privacy Guards:** Strips PII (passport/Aadhaar last4, emails, tokens) before sending prompts to any external LLM endpoint; enforces per-user rate limiting and deterministic timeouts (`<= 8s`).

---

## 7. Database Architecture, Security & Concurrency Guarantees

### 7.1 Target Core Entity-Relationship Extensions (Migrations `004`–`006`)

```mermaid
erDiagram
    schedules ||--o{ train_runs : instantiates
    simulation_clock ||--o{ train_runs : drives_sandbox
    train_runs ||--|{ train_run_stops : has_stops
    stations ||--o{ train_run_stops : at_station

    train_runs ||--o{ bookings : fulfills
    bookings ||--|{ booking_seat_segments : occupies
    seats ||--o{ booking_seat_segments : reserved_for

    train_runs ||--o{ seat_locks : holds
    seat_locks ||--|{ seat_lock_segments : locks
    seats ||--o{ seat_lock_segments : held_for

    bookings ||--o{ journey_recovery_offers : offered
    train_runs ||--o{ journey_recovery_offers : candidate
    bookings ||--o{ journey_share_links : shares

    stations ||--o{ station_navigation_nodes : maps
    station_navigation_nodes ||--o{ station_navigation_edges : connects

    domain_outbox_events ||--o{ processed_domain_events : consumed_by
```

### 7.2 PostgreSQL Concurrency & Locking Protocol (Zero App-Only Race Protection)

| Critical Operation | Database-Level Protection Mechanism | Why App-Only Checks Fail |
|---|---|---|
| **Seat Segment Locking (`/lock-seats`) & Segment Booking Creation (`POST /bookings`) — Common Transactional Lock Protocol** | Both `/lock-seats` and `POST /bookings` execute the exact same PostgreSQL lock sequence inside `withTransaction`:<br>1. Delete expired locks (`DELETE FROM seat_locks WHERE expires_at <= NOW()`).<br>2. Lock `train_runs WHERE id = $1 FOR UPDATE`.<br>3. Lock target seats in deterministic ascending order (`SELECT id FROM seats WHERE id = ANY($1) ORDER BY id ASC FOR UPDATE`).<br>4. Mutate `seat_lock_segments` / `booking_seat_segments` relying on `PRIMARY KEY (train_run_id, seat_id, segment_index)` to physically exclude overlapping segments at PostgreSQL level. | Separate locking rules or lock orders between `/lock-seats` and `POST /bookings` risk lock-vs-booking overwrites and deadlocks; app-level `SELECT` checks fail under parallel load. |
| **Gate Boarding Scan (`/gate/scan`)** | Transaction locks `bookings WHERE ... FOR UPDATE OF b` AND locks `train_run_stops WHERE train_run_id = $1 AND station_id = b.origin_station_id FOR UPDATE`, verifies `boarding_window_status IN ('OPEN', 'CLOSING_SOON')`, enforces FSM transition `-> BOARDING -> ONBOARD`. | Prevents duplicate QR scans across parallel gate terminals and prevents boarding after `TRAIN_STOP_DEPARTED` closes the gate. |
| **Platform Reassignment (`/platforms/assign`)** | Single transaction locks `stations WHERE id = $1 FOR UPDATE`, evaluates 25-min headway conflict across active `train_run_stops` on `run_date`, updates `train_run_stops.assigned_platform/gate`, updates unboarded bookings originating at that stop, and emits outbox event. | Currently conflict check + `train_stops` update occur outside `triggerPlatformChange`'s tx, allowing concurrent assignments to collide. |
| **OTP Attempt Verification (`/otp/verify`)** | Transaction locks latest active `otp_challenges WHERE phone = $1 FOR UPDATE`, increments `attempts`, marks `consumed_at = NOW()` atomically (`AND consumed_at IS NULL`). | Concurrent brute-force verify calls currently bypass `max_attempts = 5` and can double-consume one OTP. |
| **Outbox Event Dispatch** | Dispatcher runs `SELECT ... FROM domain_outbox_events WHERE ... FOR UPDATE SKIP LOCKED`. | Guarantees multi-worker safety and eliminates duplicate WS dispatch races. |
| **Simulator Tick vs. Operator Control** | Every tick and operator mutation acquires `SELECT ... FROM train_runs WHERE id = $1 FOR UPDATE` (plus `simulation_clock FOR UPDATE` when advancing global clock) inside `withTransaction`. | Eliminates lost updates between `2000ms` tick interval and manual `delay`/`reset`/`advance` calls. |

### 7.3 Security Hardening Specifications

1. **Socket.IO Authentication Middleware (`socketServer.ts`):**
   - Require `socket.handshake.auth.token` (or `Authorization: Bearer ...` header); verify via `verifyAuthToken()` + `token_version` DB check inside `io.use()`.
   - Server assigns rooms strictly from verified JWT claims (`socket.join('user:' + user.userId)`, and `'operations'` only if `user.role === 'OPERATIONS_ADMIN'`). Remove client-controllable `?role` query parsing and arbitrary `subscribe:user`.
2. **QR Validation Split & Authoritative Gate Scan:**
   - Remove public state-mutating behavior from `POST /api/tickets/validate`.
   - Owner preview self-check (`POST /api/tickets/validate` -> target `POST /api/tickets/:ticketId/verify-signature`) requires `requireAuth`, checks `booking.user_id === req.user.userId || OPERATIONS_ADMIN`, and verifies HMAC strictly **read-only**.
   - Offline-cached QR payloads on mobile are presentation-only; **authoritative gate validation and boarding (`validated_at`, `boarding_records`, `-> ONBOARD`) stay exclusively online on `POST /api/operations/gate/scan`** (`OPERATIONS_ADMIN`-only).
3. **Production Secret & Token Revocation:**
   - If `env.nodeEnv === 'production'`, throw startup fatal error when `JWT_SECRET` or `QR_SIGNING_SECRET` is unset or matches dev defaults (`mahsr_dev_jwt_secret_change_in_production`).
   - Add `users.token_version INT NOT NULL DEFAULT 1`; embed `tv` claim in JWT and validate `token_version` on auth/password/logout-all flows (`auth.ts` + `jwt.ts`).
4. **Phone Verification Integrity:**
   - Enforce normalized `E.164` uniqueness via unique index on `users(phone) WHERE phone IS NOT NULL`.
   - `PATCH /api/auth/preferences` automatically sets `phone_verified = FALSE` whenever `phone` changes.
5. **Input Boundary Hardening:**
   - Apply Express param middleware checking UUID v4 format for `:id`, `:bookingId`, `:offerId` and positive integers for `:scheduleId`, `:trainRunId` returning `400 VALIDATION_ERROR` instead of PostgreSQL `22P02` HTTP `500` leaks.
   - Retry booking reference generation up to 5 times on `23505` collision (`booking_ref`).

---

## 8. Architecture Decision Records (ADRs)

| ADR | Decision | Rationale | Trade-off Accepted |
|---|---|---|---|
| **ADR-01** | Keep a **Modular Event-Driven Monolith** rather than microservices. | Current team velocity, local single-host dev workflow (`PostgreSQL + Node + Expo`), and atomic cross-table transactions (`seat_locks + bookings + outbox`) are faster and simpler without distributed 2PC/Saga overhead. | Requires discipline enforcing acyclic module boundaries and `repository.ts` table ownership in CI/lint rules. |
| **ADR-02** | Model segment occupancy with **`booking_seat_segments (train_run_id, seat_id, segment_index)`** instead of `btree_gist` range exclusion. | Works identically on every stock PostgreSQL installation (including Windows dev boxes) with zero custom extension privileges; 12 stations = max 11 integer segments per train seat. | Slightly more rows per multi-stop booking (`<= 11` tiny rows/seat), negligible index cost and instant `DELETE` on cancel. |
| **ADR-03** | Use a **PostgreSQL Transactional Outbox** (`domain_outbox_events`) + `LISTEN/NOTIFY` instead of Redis/Kafka initially. | Eliminates pre-commit phantom WS events and solves delivery reliability using PostgreSQL already in the stack—zero new infra dependencies for mobile USB or hackathon deployments. | If horizontal multi-node WebSocket scale-out is needed later, add `@socket.io/redis-adapter` beneath `Communication` without changing domain code. |
| **ADR-04** | Separate **`run_mode` (`LIVE` vs `SANDBOX`)** on `train_runs` instead of mutating live schedules during resets. | Allows operators/demos to start, speed up (`120x–600x`), inject delays, and cleanly reset sandbox runs without corrupting real-date passenger bookings or exhausting `dedupe_key`s. | Operations UI must visually badge when inspecting `SANDBOX` vs `LIVE` runs (`Simulated Env` clarity retained). |
| **ADR-05** | Prioritize **Phase 0 Security & Integrity Fixes** prior to any module refactoring. | Public mutating `/tickets/validate`, unauthenticated Socket.IO rooms, and `500` param leaks expose live vulnerabilities regardless of internal module shape. | Minor temporary edits touch legacy `routes/*.ts` before Phase 1 extracts them into `modules/*`. |

---

## 9. Incremental Migration Roadmap, Acceptance Criteria & Regression Tests

### Phase 0: Critical Security Fixes & Contract Alignment *(Priority 1 — Zero Schema Migration)*
- **Scope:** Harden existing routes/sockets/env and resolve cross-client contract mismatches before refactoring folders.
- **Key Deliverables:**
  1. Socket.IO `io.use()` JWT handshake verification; reject unauthenticated sockets; ignore untrusted `?role` / `subscribe:user`.
  2. Protect `POST /api/tickets/validate` (`requireAuth` + ownership check + zero `validated_at` mutation) or split clearly from `POST /api/operations/gate/scan`.
  3. Production fatal guard for `JWT_SECRET`/`QR_SIGNING_SECRET`, reset `phone_verified = FALSE` on phone edit, UUID/`:scheduleId` param validators, `GET /api/operations/trains` returning `boardingGate`, server-side aggregate `/api/operations/analytics` (fixing 50-row report truncation), remove `'DEPARTED'` filter in `SimulatorPage.tsx` and dead event labels in `LiveOperationsMonitorPage.tsx`.
- **Acceptance Criteria:**
  - Unauthenticated WS connection or attempt to join another user's / `operations` room fails handshake with `Unauthorized`.
  - Unauthenticated `POST /api/tickets/validate` returns `401`; authenticated owner check does not alter `tickets.validated_at`.
  - Malformed `:scheduleId` (`abc`) and non-UUID `:id` (`not-a-uuid`) return `400` across all routers, zero HTTP `500`s.
  - `OperationsReportsPage` renders exact KPIs matching total DB bookings (>50 bookings seeded).
- **Regression Tests Required:**
  - `backend`: Socket.IO auth integration test (`socket.io-client` rejecting missing/forged token & passenger trying `role=OPERATIONS_ADMIN`); negative param tests (`400`); ticket `/validate` RBAC & non-mutation assertion; `phone_verified` reset test.
  - `web`: Initialize `Vitest` + React Testing Library; unit tests for `QrScannerPage` gate prefix formatting and `SimulatorPage` phase filter options.

### Phase 1: Shared `@pravaha/contracts` & Backend Module Extraction *(Code Structure Only)*
- **Scope:** Introduce `packages/contracts`, extract `modules/<domain>/{routes,service,repository}.ts`, add `token_version` & `users.phone` unique index (`004_security_and_indexes.sql`), eliminate N+1 booking queries.
- **Acceptance Criteria:**
  - Zero raw `pool.query` / `query(` calls inside any `backend/src/modules/*/routes.ts`.
  - Zero duplicated 12-station or fare/GST math hardcoded in `web/` or `mobile/` UI code (sourced via API / `@pravaha/contracts`).
  - `GET /api/bookings` executes bounded constant queries (`<= 3` queries regardless of booking count).
- **Regression Tests Required:**
  - `backend`: Full existing `api.test.ts`, `operations.test.ts`, `otp.test.ts`, `firebaseAuth.test.ts` pass against modularized endpoints; boundary dependency script/ESLint test verifying zero illegal cross-module imports; booking query count test (`N=20` bookings).
  - `mobile`: Initialize `Jest` + React Native Testing Library smoke tests validating Metro resolution of `@pravaha/contracts` and `apiClient` 401 signout behavior.

### Phase 2: Transactional Outbox, Row Locking & `IRailwayDataProvider` Seam
- **Scope:** Add `005_domain_outbox.sql`, build `OutboxDispatcher`, implement `IRailwayDataProvider`, extract `JourneyLifecycle` subscriber out of `trainSimulator.ts`, and enforce `FOR UPDATE` locking on `/lock-seats`, `/platforms/assign`, and `/otp/verify`.
- **Acceptance Criteria:**
  - Rolled-back DB transactions never emit Socket.IO events (`NOTIFICATION_CREATED`, `BOOKING_UPDATED`).
  - Concurrent `POST /api/bookings/lock-seats` requests for the same seat: strictly 1 succeeds (`200`), concurrent contenders fail cleanly (`409`) without overwriting locks.
  - `trainSimulator.ts` contains **zero** SQL references to `bookings`, `tickets`, `boarding_records`, or `notifications`.
- **Regression Tests Required:**
  - `backend`: Forced tx-rollback test proving outbox + WS silence; `Promise.all` concurrency test (`10` simultaneous `lock-seats`, `10` simultaneous `gate/scan`, `10` simultaneous `otp/verify`); WS reconnect `afterSeq` delta catch-up integration test.

### Phase 3: Run-Scoped Virtual Engine (`train_runs`), Centralized Clock & Segment-Aware Seats
- **Scope:** Add `006_train_runs_and_segments.sql` (`simulation_clock`, `train_runs`, `train_run_stops`, `booking_seat_segments`, `seat_lock_segments`); rewrite kinematics & stop progression; implement segment seat overlap queries & stop-level boarding windows.
- **Acceptance Criteria:**
  - Booking seat `C1-10` on `MUM -> VPI` leaves the exact same seat `C1-10` `AVAILABLE` and bookable for `SRT -> SBR` on the same `(schedule_id, travel_date)`, while rejecting `THN -> BRC` (`409`).
  - Starting/advancing `train_run` for `today` leaves `tomorrow` bookings strictly in `BOOKED` / `NOT_OPEN` boarding state.
  - Intermediate passenger (`MUM -> SRT`) receives `DESTINATION_APPROACHING` before Surat and transitions `COMPLETED` on arrival at Surat; intermediate passenger (`SRT -> SBR`) successfully opens gate boarding and scans onboard when train halts at Surat even after train departed Mumbai.
  - Resetting a `SANDBOX` simulation creates/resets isolated sandbox state cleanly without blocking re-notifications (`dedupe_key` scoped by `train_run_id`).
- **Regression Tests Required:**
  - `backend`: Multi-leg segment overlap & cancellation release test suite; multi-date isolation test (`today` run vs `tomorrow` booking); high-speed `240x` tick test confirming intermediate halts & `APPROACHING` are never skipped; platform change at `SRT` isolated from `MUM`.

### Phase 4: Orchestration, Dynamic Navigation, Recovery, Offline Mobile & Expiring Share Links
- **Scope:** Build `JourneyOrchestration`, `DynamicStationNavigation` (`station_navigation_nodes/edges`), `JourneyRecovery`, actionable multilingual smart notifications, `OfflineSyncQueue`, and `JourneySharing` (`007_nav_recovery_share.sql`).
- **Acceptance Criteria:**
  - Switching stations in `StationNavigationScreen` dynamically updates indoor graph, step-free route (`accessibility_prefs.stepFreeRouteOnly`), and live `train_run_stops` platform/gate rather than sticking to origin booking data.
  - Triggering `delayMinutes >= 30` generates `JOURNEY_RECOVERY_OFFER`; accepting atomically frees delayed segments and issues valid signed QR for downstream train segments.
  - Share link exposes zero passenger PII/QR signatures and returns `410 GONE` past expiry or revocation.
  - Turning off network on mobile allows immediate viewing of cached QR ticket, live cached journey snapshot, step-free indoor map, and replays queued read/arrive actions cleanly once reconnected.
- **Regression Tests Required:**
  - `backend`: Step-free pathfinding tests (`STAIRS` excluded); recovery acceptance atomic seat-swap test; share-link token entropy, PII exclusion & expiry tests; server notification preference suppression tests.
  - `mobile` & `web`: E2E/UI state tests for offline QR rendering + action queue replay, localized notification metadata formatting (`en/hi/gu/mr`), and public share view rendering.

### Phase 5: Observability Hardening & Optional Context-Aware AI Assistant
- **Scope:** Add `/health/live`, `/health/ready` (checking PG pool, WS engine, Outbox lag, `IRailwayDataProvider` status), structured JSON correlation logs, full server-side SLA reports, and optional feature-flagged `ai-assistant` module (`AI_ASSISTANT_ENABLED=false` default).
- **Acceptance Criteria:**
  - System operates with 100% parity when `AI_ASSISTANT_ENABLED=false`.
  - When enabled, AI tool calls strictly enforce caller `userId` ownership and cannot mutate bookings, platforms, or simulator states.
- **Regression Tests Required:**
  - `backend`: Health probe failure simulation tests; AI RBAC boundary tests (user A cannot query user B's PNR/journey; mutation tool attempts rejected).

### Implementation Progress & Actual Module Structure (Current State)

- **Phase 0 (Completed — Commit `d6d41a3`):** Socket.IO JWT handshake and authorized rooms, authenticated/read-only `/api/tickets/validate`, production startup secret guards, `phone_verified` reset on phone updates, strict route/simulator parameter validation, `boardingGate` + server-side `/api/operations/analytics`, and mobile HTTP 401 session handling.
- **Phase 1 (Implemented — Modular Monolith & Shared Contracts, Zero Schema Migration):**
  - Created `packages/contracts/` (`@pravaha/contracts`) compiling dual CJS/ESM + `.d.ts` outputs (`dist/cjs/`, `dist/esm/`) plus `./schemas` entrypoints consumed across `backend/` (Node.js), `web/` (Vite ESM), and `mobile/` (Expo Metro via `mobile/metro.config.js` `watchFolders` + `unstable_enableSymlinks`).
  - Extracted 7 active backend modules under `backend/src/modules/` with barrel `index.ts` facades, acyclic cross-module imports, and thin HTTP `*.routes.ts` controllers containing zero `db/pool` SQL calls:
    - `identity-access/` (`auth.routes.ts`, `auth.service.ts`, `auth.repository.ts`, `firebaseAuth.ts`, `smsProvider.ts`)
    - `corridor-catalog/` (`stations.routes.ts`, `trains.routes.ts`, `catalog.service.ts`, `catalog.repository.ts`)
    - `reservation-ticketing/` (`bookings.routes.ts`, `tickets.routes.ts`, `reservation.service.ts`, `reservation.repository.ts`, `qrTicket.ts`) — includes single-query `json_agg` hydration for `GET /api/bookings` eliminating N+1 queries.
    - `railway-operations/` (`operations.routes.ts`, `fleet.service.ts`, `platformDispatch.service.ts`, `gateControl.service.ts`, `opsRegistry.service.ts`, `announcements.service.ts`, `operations.repository.ts`)
    - `virtual-railway-engine/` (`simulator.routes.ts`, `trainSimulator.ts`)
    - `journey-lifecycle/` (`journeyState.ts`)
    - `communication/` (`notifications.routes.ts`, `notification.service.ts`)
  - Shared backend runtime infrastructure remains cleanly at `backend/src/{config,db,middleware,realtime,routes/docs.ts}`.
  - Removed verified dead code (`vitest` devDependency from `backend/package.json`, unused `env.simulatorSpeedMultiplier` / `SIMULATOR_SPEED_MULTIPLIER`, duplicate `backend/src/types/domain.ts`, legacy flat route/service files, `"MAHSR Connect"` copy in simulator arrival notification) and honored `PREF_TOAST_ALERTS_KEY` inside `web/src/context/OperationsContext.tsx`.
  - Added automated regression tests in `backend/src/__tests__/architecture_phase1.test.ts`, `web/src/__tests__/contracts_and_clients.test.ts`, and `mobile/src/__tests__/contracts_and_clients.test.ts`.
  - **Deferred per Roadmap Scope:** DB schema migrations (`token_version`, `domain_outbox_events`, `train_runs`, segment seat-occupancy tables), `IRailwayDataProvider`, and Phases 2–5 feature modules remain scheduled for Phases 2+.

- **Phase 2 (Implemented — Core Railway Infrastructure, Concurrency & Virtual Railway Engine v2):**
  - Applied [004_phase2_core_infrastructure.sql](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/src/db/migrations/004_phase2_core_infrastructure.sql) and updated [seed.ts](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/src/db/seed.ts), introducing:
    - Authoritative environment clocks (`simulation_clock` for `'LIVE'` and `'SANDBOX'`), date/mode-specific `train_runs` and `train_run_stops` (with non-destructive backfill of all existing bookings, locks, and events).
    - Segment-level occupancy and unified locking tables (`booking_seat_segments` and `seat_lock_segments` with `PRIMARY KEY (train_run_id, seat_id, segment_index)`) + `bookings.idempotency_key` partial unique index and `idempotency_payload_hash` (`409` on key reuse with modified payload).
    - Durable transactional outbox (`domain_outbox_events` with `dispatch_seq` commit-ordered replay cursor + `pg_notify`) and idempotent consumer tracking (`processed_domain_events`).
  - **Concurrency Control (`reservation-ticketing`, `corridor-catalog`, `db/pool.ts`):**
    - Unified locking order (`train_runs FOR UPDATE` -> expired lock purge -> deterministic `seats ORDER BY id ASC FOR UPDATE` -> `bookings FOR UPDATE` on cancel) across locks, confirmations, expirations, and cancellations via `withTransactionRetry` (deadlock retry + HTTP `409` uniqueness conflict handling).
    - Non-overlapping segments share seats concurrently, overlapping segments collide in PostgreSQL constraints, temporary locks convert atomically into bookings without holding long DB transactions, and booking cancellations release `booking_seat_segments`.
  - **Reliable Event Architecture (`backend/src/realtime/`):**
    - Implemented [domainEventBus.ts](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/src/realtime/domainEventBus.ts), [outbox.ts](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/src/realtime/outbox.ts) (`OutboxDispatcher` using `LISTEN/NOTIFY` + `FOR UPDATE SKIP LOCKED`, bounded exponential backoff retries, `DEAD_LETTER`), and authorized replay endpoint `/api/realtime/events` (`afterSeq` recovery ordered by `dispatch_seq` so retried out-of-sequence events remain replayable while enforcing JWT room boundaries).
    - Eliminated pre-commit business Socket.IO emissions across notifications, bookings, gate scans, announcements, and railway engine mutations; separated ephemeral telemetry (`emitScheduleTelemetry`) from durable outbox events.
  - **Virtual Railway Engine v2 & Replaceable Provider Seam:**
    - Implemented `IRailwayDataProvider`, `VirtualRailwayProvider`, and `LiveFeedProviderStub` under `backend/src/providers/railway/`.
    - Refactored [trainSimulator.ts](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/src/modules/virtual-railway-engine/trainSimulator.ts) to manage centralized environment clocks, simultaneous multi-run execution, stop-level delay propagation, non-skipping sub-step arrival/departure milestones, run-specific platform overrides, and isolated `SANDBOX` resets with **zero** direct mutations to `bookings`, `tickets`, or `notifications`.
    - Decoupled passenger state reactions into idempotent [journeySubscribers.ts](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/src/modules/journey-lifecycle/journeySubscribers.ts) (stop-specific destination approach/completion) and updated [gateControl.service.ts](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/src/modules/railway-operations/gateControl.service.ts) to enforce origin station matching and per-stop boarding windows.
  - **Client Alignment & Verification:** Updated `web/` and `mobile/` clients for segment seat queries, idempotent booking confirmation, replay cursor tracking on reconnect, and `trainRunId`/`telemetrySource` awareness; verified via [phase2_infrastructure.test.ts](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/src/__tests__/phase2_infrastructure.test.ts).

- **Phase 3 (Implemented — Journey Intelligence & Passenger Experience):**
  - Applied additive, non-destructive [005_phase3_journey_intelligence.sql](file:///e:/Hackathons/NavUtkarsh/MAHASR-CONNECT-/backend/src/db/migrations/005_phase3_journey_intelligence.sql) adding `station_navigation_nodes`, `station_navigation_edges`, `bookings.current_checkpoint`, `journey_recommendations`, `journey_recovery_offers`, `journey_share_links`, and actionable notification columns on `notifications`.
  - **3A — Station Navigation (`backend/src/modules/station-navigation/`):** Multi-level (`z_level`) illustrative graphs across all 12 stations (`ENTRANCE`, `SECURITY`, `TICKET_VERIFICATION`, `BOARDING_GATE`, `PLATFORM`, `COACH_BOARDING`, `ELEVATOR`, `ESCALATOR`, `STAIRS`, `WAITING_AREA`, `ACCESSIBLE_FACILITY`), Dijkstra routing (`stepFree`, `wheelchair`), dynamic platform/gate/coach resolution from `train_run_stops`, closure rerouting, unreachable-path handling, and operations edge controls (`PATCH /api/operations/navigation/edges/:edgeId`).
  - **3B — Journey Orchestration (`backend/src/modules/journey-orchestration/`):** Deterministic non-LLM rule engine, priority resolver, explanation generator, boarding readiness buffer calculation (`ON_TRACK | ATTENTION_REQUIRED | AT_RISK | CRITICAL`), checkpoint updates (`POST /api/bookings/:bookingId/checkpoint`) without fabricated GPS, recommendation deduplication/invalidation, and post-commit domain event reevaluation.
  - **3C — Journey Recovery (`backend/src/modules/journey-recovery/` + `trainSimulator.cancelRun` + `reservationService.executeRecoverySwap`):** Detects `TRAIN_DELAY`, `TRAIN_CANCELLED`, `PLATFORM_CHANGE`, `GATE_CLOSURE`, `PATH_UNAVAILABLE`, `MISSED_BOARDING_WINDOW`, and `INSUFFICIENT_TIME`, ranks candidate alternatives by seats/departure/arrival/accessibility, never mutates bookings automatically, supports explicit passenger-confirmed atomic swaps (`POST /api/recovery/offers/:offerId/accept`), and separates operator-assistance escalations (`POST /api/recovery/offers/:offerId/request-assistance`).
  - **3D — Actionable Smart Notifications (`backend/src/modules/communication/`):** Adds priority (`LOW..CRITICAL`), `templateKey`, typed deep-link `action`, `expiresAt`, stale supersession (`is_stale`), server-side preference enforcement (bypassing opt-outs only for `CRITICAL` safety/cancellation alerts), and template-driven localization in `mobile/src/i18n/notificationFormatter.ts`.
  - **3E — Offline-First Mobile Experience (`mobile/src/services/offlineStore.ts`, `offlineStationRouter.ts`, `AppContext.tsx`):** User-scoped persistent caching (`bookings`, signed QRs, notifications, cached simulations, orchestration, recovery offers, station graphs), stale-data banners, offline Dijkstra wayfinding, FIFO safe idempotent action queue blocking offline booking/payments/gate validation, reconnect replay catch-up (`afterSeq`), and cross-account cache isolation on logout/user switch.
  - **3F — Secure Journey Sharing (`backend/src/modules/journey-sharing/`, `web/src/pages/PublicTrackPage.tsx`):** Cryptographically random 32-byte URL-safe tokens stored only as SHA-256 hashes, expiration, immediate owner revocation, IP rate-limited read-only public endpoint (`GET /api/share/:token`) stripping all PII/QR/booking refs, and `/track/:token` web view labeling simulated movement.
  - **Remaining Phase 4+ / Scope Items:** Native OS background push delivery (FCM/APNs), real external railway feed integration (`EXTERNAL_FEED`), optional isolated AI assistant (`AI_ASSISTANT_ENABLED`), verified architectural CAD station maps, and scheduled visual UI redesign.

---

## 10. Architectural Risks & Mitigations

| Risk | Likelihood / Impact | Mitigation Strategy |
|---|---|---|
| **Mobile Dev Build Breakage When Adding `packages/contracts`** | High / High | Metro bundler often rejects symlinks outside `mobile/` unless `watchFolders` and `nodeModulesPaths` are configured cleanly; pre-compile `packages/contracts` to `dist/` and verify Metro Android USB bundling in Phase 1 CI checks. |
| **Schema Migration Data Continuity on Existing `bookings`** | Medium / High | Migration `006` must backfill `train_runs` and `booking_seat_segments` cleanly from existing `(schedule_id, travel_date, origin_station_id, destination_station_id)` rows inside a guarded migration transaction with pre-check assertions. |
| **Outbox Loop Backpressure Under High `speedMultiplier` (`600x`)** | Medium / Medium | Coalesce high-frequency kinematic position updates (`TRAIN_POSITION_UPDATED`) outside durable lifecycle state events if tick rate exceeds WS client capacity, keeping outbox focused on state transitions, alerts, and stop events. |
| **Migration Scope Creep Into UI Redesign** | Medium / Medium | Gate every phase PR strictly to contract-preserving structural changes and behavioral tests before revisiting UI refinements. |
