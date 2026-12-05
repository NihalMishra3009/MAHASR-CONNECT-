# MAHSR Connect

**Integrated Digital Passenger Platform for Mumbai–Ahmedabad High-Speed Rail (MAHSR)**  
*NavUtkarsh × Leo Hackathon 2026 — Problem Statement 01*

MAHSR Connect delivers one connected passenger journey across the 12-station Mumbai–Ahmedabad High-Speed Rail corridor:

`PLAN → BOOK → NAVIGATE → BOARD → TRAVEL → ARRIVE`

> **Illustrative Data Notice:** No official operational timetable, fare table, coach configuration, or as-built station architectural layout is assumed. All schedules, fares, and station floor plans in this application are clearly labelled illustrative prototype data for demonstration.

---

## Official 12-Station Corridor Order

1. **Mumbai (BKC)** (`MUM`) — Underground Terminus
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
12. **Sabarmati** (`SBR`)

---

## Repository Structure

- `backend/` — Node.js + TypeScript + Express + Socket.IO + PostgreSQL 17 API, Train Simulator, Journey State Engine, and HMAC-SHA256 QR Ticket Verification
- `mobile/` — React Native + Expo SDK 58 + TypeScript + React Navigation + Reanimated v4 Passenger Mobile App (13 complete screens)
- `web/` — React + Vite + TypeScript Railway Operations Control Center (9 integrated operational modules)

---

## Quick Start

### 1. Database Setup (PostgreSQL)

Ensure PostgreSQL is running and create the database:

```bash
psql -U postgres -c "CREATE DATABASE mahsr_connect;"
```

Copy `backend/.env.example` to `backend/.env` and adjust `DATABASE_URL` if needed, then run migrations & seed:

```bash
npm run db:migrate
npm run db:seed
```

### 2. Start Backend Server

```bash
npm run dev:backend
```

Backend listens on `http://0.0.0.0:4000` (API docs at `http://localhost:4000/api/docs`).

### 3. Start Passenger Mobile App (Expo)

```bash
npm run start:mobile
```

- **iPhone (Expo Go):** Scan the QR code using the iOS Camera / Expo Go app on the same Wi-Fi network. `mobile/src/config/api.ts` automatically resolves the Expo host LAN IP to `http://<LAN-IP>:4000` (or set `EXPO_PUBLIC_API_URL` in `mobile/.env`).
- **Android (Expo Go or Emulator):** Scan the QR code in Expo Go, or press `a` for Android Emulator (`10.0.2.2:4000`).

### 4. Start Operations Control Center (Web)

```bash
npm run dev:web
```

Open `http://localhost:5173` in your browser and sign in with an `OPERATIONS_ADMIN` account.

### 5. Verification Commands

```bash
npm run typecheck:backend
npm run typecheck:mobile
npm run typecheck:web
npm run build:backend
npm run build:web
npm run test:backend
```
