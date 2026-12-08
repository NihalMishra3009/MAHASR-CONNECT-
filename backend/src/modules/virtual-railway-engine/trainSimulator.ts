import { BoardingStatus, JourneyState, SimulationStateSnapshot } from '@pravaha/contracts';
import { env } from '../../config/env';
import { pool, query, withTransaction } from '../../db/pool';
import { emitScheduleEvent, emitUserEvent } from '../../realtime/socketServer';
import { transitionBookingState } from '../journey-lifecycle';
import { createNotification } from '../communication';

interface StopRow {
  stop_sequence: number;
  station_id: number;
  station_code: string;
  station_name: string;
  arrival_offset_min: number;
  departure_offset_min: number;
  default_platform: number;
  default_gate: string;
  distance_km: string;
}

interface SimStateRow {
  schedule_id: number;
  train_id: number;
  train_number: string;
  train_name: string;
  duration_minutes: number;
  is_running: boolean;
  speed_multiplier: number;
  elapsed_sim_minutes: string;
  progress_ratio: string;
  current_km: string;
  current_speed_kmh: number;
  current_station_code: string | null;
  next_station_code: string | null;
  eta_next_station_min: string;
  eta_destination_min: string;
  delay_minutes: number;
  active_platform: number;
  boarding_status: BoardingStatus;
  phase: 'SCHEDULED' | 'BOARDING' | 'EN_ROUTE' | 'APPROACHING' | 'ARRIVED';
  updated_at: Date;
}

function toSnapshot(row: SimStateRow): SimulationStateSnapshot {
  return {
    scheduleId: row.schedule_id,
    trainId: row.train_id,
    trainNumber: row.train_number,
    trainName: row.train_name,
    isRunning: row.is_running,
    speedMultiplier: row.speed_multiplier,
    elapsedSimMinutes: Number(row.elapsed_sim_minutes),
    progressRatio: Number(row.progress_ratio),
    currentKm: Number(row.current_km),
    currentSpeedKmh: row.current_speed_kmh,
    currentStationCode: row.current_station_code,
    nextStationCode: row.next_station_code,
    etaNextStationMin: Number(row.eta_next_station_min),
    etaDestinationMin: Number(row.eta_destination_min),
    delayMinutes: row.delay_minutes,
    activePlatform: row.active_platform,
    boardingStatus: row.boarding_status,
    phase: row.phase,
    updatedAt: row.updated_at.toISOString(),
  };
}

export class TrainSimulatorEngine {
  private timer: NodeJS.Timeout | null = null;
  private isTicking = false;

  startLoop(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.tickAllRunning();
    }, env.simulatorTickMs);
  }

  stopLoop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async getSnapshot(scheduleId: number): Promise<SimulationStateSnapshot | null> {
    const res = await query<SimStateRow>(
      `SELECT ss.*, t.train_number, t.train_name, s.duration_minutes
       FROM simulation_states ss
       JOIN trains t ON t.id = ss.train_id
       JOIN schedules s ON s.id = ss.schedule_id
       WHERE ss.schedule_id = $1`,
      [scheduleId]
    );
    if (res.rowCount === 0) return null;
    return toSnapshot(res.rows[0]);
  }

  private async getStops(scheduleId: number): Promise<StopRow[]> {
    const res = await query<StopRow>(
      `SELECT ts.stop_sequence, ts.station_id, st.code as station_code, st.name as station_name,
              ts.arrival_offset_min, ts.departure_offset_min, ts.default_platform, ts.default_gate, ts.distance_km
       FROM train_stops ts
       JOIN stations st ON st.id = ts.station_id
       WHERE ts.schedule_id = $1
       ORDER BY ts.stop_sequence ASC`,
      [scheduleId]
    );
    return res.rows;
  }

  /**
   * Computes deterministic train position, speed, next station, and ETAs
   * strictly from elapsed simulation time + route stop offsets + active delay.
   */
  private computeKinematics(
    stops: StopRow[],
    elapsedSimMinutes: number,
    delayMinutes: number,
    totalDurationMinutes: number
  ) {
    const totalKm = Number(stops[stops.length - 1]?.distance_km ?? 508.2);
    const effectiveDuration = Math.max(1, totalDurationMinutes);
    const clampedElapsed = Math.max(0, Math.min(elapsedSimMinutes, effectiveDuration));
    const progressRatio = Number((clampedElapsed / effectiveDuration).toFixed(4));

    if (clampedElapsed <= 0) {
      return {
        progressRatio: 0,
        currentKm: 0,
        currentSpeedKmh: 0,
        currentStationCode: stops[0]?.station_code ?? null,
        nextStationCode: stops[1]?.station_code ?? stops[0]?.station_code ?? null,
        etaNextStationMin: Number(((stops[1]?.arrival_offset_min ?? 15) + delayMinutes).toFixed(1)),
        etaDestinationMin: Number((effectiveDuration + delayMinutes).toFixed(1)),
      };
    }

    if (clampedElapsed >= effectiveDuration) {
      const last = stops[stops.length - 1];
      return {
        progressRatio: 1,
        currentKm: totalKm,
        currentSpeedKmh: 0,
        currentStationCode: last?.station_code ?? null,
        nextStationCode: last?.station_code ?? null,
        etaNextStationMin: 0,
        etaDestinationMin: 0,
      };
    }

    // Find segment between stops
    let currentStationCode = stops[0].station_code;
    let nextStationCode = stops[stops.length - 1].station_code;
    let currentKm = 0;
    let currentSpeedKmh = 300;
    let etaNextStationMin = 0;

    for (let i = 0; i < stops.length - 1; i++) {
      const cur = stops[i];
      const nxt = stops[i + 1];
      const curKm = Number(cur.distance_km);
      const nxtKm = Number(nxt.distance_km);

      // Halting at station cur
      if (clampedElapsed >= cur.arrival_offset_min && clampedElapsed < cur.departure_offset_min) {
        currentStationCode = cur.station_code;
        nextStationCode = nxt.station_code;
        currentKm = curKm;
        currentSpeedKmh = 0;
        etaNextStationMin = Number((nxt.arrival_offset_min - clampedElapsed + delayMinutes).toFixed(1));
        break;
      }

      // Cruising between cur and nxt
      if (clampedElapsed >= cur.departure_offset_min && clampedElapsed <= nxt.arrival_offset_min) {
        const segTime = Math.max(1, nxt.arrival_offset_min - cur.departure_offset_min);
        const segFrac = (clampedElapsed - cur.departure_offset_min) / segTime;
        currentKm = Number((curKm + (nxtKm - curKm) * segFrac).toFixed(2));
        currentStationCode = segFrac < 0.15 ? cur.station_code : `${cur.station_code}→${nxt.station_code}`;
        nextStationCode = nxt.station_code;
        // Deterministic acceleration/cruising/braking speed curve peaking at 320 km/h
        const curve = Math.sin(Math.PI * Math.min(1, Math.max(0.08, segFrac)));
        currentSpeedKmh = Math.round(140 + 180 * curve);
        etaNextStationMin = Number(Math.max(0, nxt.arrival_offset_min - clampedElapsed + delayMinutes).toFixed(1));
        break;
      }
    }

    const etaDestinationMin = Number(
      Math.max(0, effectiveDuration - clampedElapsed + delayMinutes).toFixed(1)
    );

    return {
      progressRatio,
      currentKm,
      currentSpeedKmh,
      currentStationCode,
      nextStationCode,
      etaNextStationMin,
      etaDestinationMin,
    };
  }

  async startSimulation(scheduleId: number, speedMultiplier?: number): Promise<SimulationStateSnapshot> {
    const stops = await this.getStops(scheduleId);
    const current = await this.getSnapshot(scheduleId);
    if (!current) throw new Error(`Schedule ${scheduleId} simulation state not found`);

    const speed = speedMultiplier ?? current.speedMultiplier;
    const boardingStatus: BoardingStatus =
      current.boardingStatus === 'NOT_STARTED' ? 'OPEN' : current.boardingStatus;

    await query(
      `UPDATE simulation_states
       SET is_running = TRUE,
           speed_multiplier = $2,
           boarding_status = $3,
           phase = CASE WHEN progress_ratio >= 1 THEN 'ARRIVED' WHEN progress_ratio > 0 THEN phase ELSE 'EN_ROUTE' END,
           updated_at = NOW()
       WHERE schedule_id = $1`,
      [scheduleId, speed, boardingStatus]
    );

    // Ensure any BOOKED/AT_STATION/BOARDING tickets on this schedule can board if boarding just opened
    if (current.boardingStatus === 'NOT_STARTED') {
      await this.openBoarding(scheduleId, 'SIMULATOR_START');
    }

    const updated = (await this.getSnapshot(scheduleId))!;
    emitScheduleEvent(scheduleId, 'TRAIN_POSITION_UPDATED', {
      simulation: updated,
      stopsCount: stops.length,
    });
    return updated;
  }

  async pauseSimulation(scheduleId: number): Promise<SimulationStateSnapshot> {
    await query(
      `UPDATE simulation_states SET is_running = FALSE, updated_at = NOW() WHERE schedule_id = $1`,
      [scheduleId]
    );
    const snap = await this.getSnapshot(scheduleId);
    if (!snap) throw new Error(`Schedule ${scheduleId} not found`);
    emitScheduleEvent(scheduleId, 'TRAIN_POSITION_UPDATED', { simulation: snap });
    return snap;
  }

  async setSpeedMultiplier(scheduleId: number, speedMultiplier: number): Promise<SimulationStateSnapshot> {
    await query(
      `UPDATE simulation_states SET speed_multiplier = $2, updated_at = NOW() WHERE schedule_id = $1`,
      [scheduleId, speedMultiplier]
    );
    const snap = (await this.getSnapshot(scheduleId))!;
    emitScheduleEvent(scheduleId, 'TRAIN_POSITION_UPDATED', { simulation: snap });
    return snap;
  }

  async resetSimulation(scheduleId: number): Promise<SimulationStateSnapshot> {
    const stops = await this.getStops(scheduleId);
    const first = stops[0];
    const second = stops[1] ?? stops[0];
    const totalDur = stops[stops.length - 1]?.arrival_offset_min ?? 127;

    await query(
      `UPDATE simulation_states
       SET is_running = FALSE,
           elapsed_sim_minutes = 0,
           progress_ratio = 0,
           current_km = 0,
           current_speed_kmh = 0,
           current_station_code = $2,
           next_station_code = $3,
           eta_next_station_min = $4,
           eta_destination_min = $5,
           delay_minutes = 0,
           active_platform = $6,
           boarding_status = 'NOT_STARTED',
           phase = 'SCHEDULED',
           updated_at = NOW()
       WHERE schedule_id = $1`,
      [
        scheduleId,
        first?.station_code ?? 'MUM',
        second?.station_code ?? 'THN',
        second?.arrival_offset_min ?? 15,
        totalDur,
        first?.default_platform ?? 1,
      ]
    );

    const snap = (await this.getSnapshot(scheduleId))!;
    emitScheduleEvent(scheduleId, 'TRAIN_POSITION_UPDATED', { simulation: snap });
    return snap;
  }

  async openBoarding(scheduleId: number, triggeredBy = 'OPERATIONS'): Promise<SimulationStateSnapshot> {
    const snap = await this.getSnapshot(scheduleId);
    if (!snap) throw new Error(`Schedule ${scheduleId} not found`);

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE simulation_states
         SET boarding_status = 'OPEN',
             phase = CASE WHEN phase = 'SCHEDULED' THEN 'BOARDING' ELSE phase END,
             updated_at = NOW()
         WHERE schedule_id = $1`,
        [scheduleId]
      );

      await client.query(
        `INSERT INTO simulation_events (schedule_id, train_id, event_type, payload, triggered_by)
         VALUES ($1, $2, 'BOARDING_STARTED', $3, $4)`,
        [scheduleId, snap.trainId, JSON.stringify({ platform: snap.activePlatform }), triggeredBy]
      );

      // Update active bookings that are BOOKED or AT_STATION -> BOARDING
      const bookings = await client.query<{
        id: string;
        user_id: string;
        booking_ref: string;
        journey_state: JourneyState;
        assigned_platform: number;
        boarding_gate: string;
      }>(
        `SELECT id, user_id, booking_ref, journey_state, assigned_platform, boarding_gate
         FROM bookings
         WHERE schedule_id = $1 AND journey_state IN ('BOOKED', 'AT_STATION')`,
        [scheduleId]
      );

      for (const b of bookings.rows) {
        await client.query(
          `UPDATE bookings SET boarding_status = 'OPEN', updated_at = NOW() WHERE id = $1`,
          [b.id]
        );
        await transitionBookingState(
          client,
          b.id,
          'BOARDING',
          'Boarding gates opened for train departure',
          triggeredBy
        );

        await createNotification(
          {
            userId: b.user_id,
            bookingId: b.id,
            trainId: snap.trainId,
            eventType: 'BOARDING_STARTED',
            title: `Boarding Open • Train ${snap.trainNumber}`,
            body: `Platform ${b.assigned_platform} (${b.boarding_gate}) is now open for boarding. Keep your QR ticket ready.`,
            metadata: {
              scheduleId,
              bookingRef: b.booking_ref,
              trainNumber: snap.trainNumber,
              platform: b.assigned_platform,
              gate: b.boarding_gate,
            },
            dedupeKey: `BOARDING_STARTED:${b.id}`,
          },
          client
        );

        emitUserEvent(b.user_id, 'BOOKING_UPDATED', {
          bookingId: b.id,
          journeyState: 'BOARDING',
          boardingStatus: 'OPEN',
        });
      }
    });

    const updated = (await this.getSnapshot(scheduleId))!;
    emitScheduleEvent(scheduleId, 'BOARDING_STARTED', { simulation: updated });
    return updated;
  }

  async triggerDelay(
    scheduleId: number,
    delayMinutes: number,
    reason = 'Signal clearance speed restriction',
    triggeredBy = 'OPERATIONS'
  ): Promise<SimulationStateSnapshot> {
    const snap = await this.getSnapshot(scheduleId);
    if (!snap) throw new Error(`Schedule ${scheduleId} not found`);

    const stops = await this.getStops(scheduleId);
    const schedRes = await query<{ duration_minutes: number }>(
      'SELECT duration_minutes FROM schedules WHERE id = $1',
      [scheduleId]
    );
    const totalDur = schedRes.rows[0]?.duration_minutes ?? 127;
    const kin = this.computeKinematics(stops, snap.elapsedSimMinutes, delayMinutes, totalDur);

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE simulation_states
         SET delay_minutes = $2,
             eta_next_station_min = $3,
             eta_destination_min = $4,
             updated_at = NOW()
         WHERE schedule_id = $1`,
        [scheduleId, delayMinutes, kin.etaNextStationMin, kin.etaDestinationMin]
      );

      await client.query(
        `INSERT INTO simulation_events (schedule_id, train_id, event_type, payload, triggered_by)
         VALUES ($1, $2, 'TRAIN_DELAYED', $3, $4)`,
        [scheduleId, snap.trainId, JSON.stringify({ delayMinutes, reason }), triggeredBy]
      );

      const bookings = await client.query<{ id: string; user_id: string; booking_ref: string }>(
        `SELECT id, user_id, booking_ref FROM bookings
         WHERE schedule_id = $1 AND journey_state NOT IN ('COMPLETED', 'CANCELLED')`,
        [scheduleId]
      );

      for (const b of bookings.rows) {
        await createNotification(
          {
            userId: b.user_id,
            bookingId: b.id,
            trainId: snap.trainId,
            eventType: 'TRAIN_DELAYED',
            title: `Schedule Update • +${delayMinutes} min Delay`,
            body: `Train ${snap.trainNumber} (${snap.trainName}) is running ${delayMinutes} min behind schedule. Reason: ${reason}.`,
            metadata: {
              scheduleId,
              trainNumber: snap.trainNumber,
              trainName: snap.trainName,
              delayMinutes,
              reason,
              etaDestinationMin: kin.etaDestinationMin,
            },
            dedupeKey: `TRAIN_DELAYED:${b.id}:${delayMinutes}`,
          },
          client
        );
      }
    });

    const updated = (await this.getSnapshot(scheduleId))!;
    emitScheduleEvent(scheduleId, 'TRAIN_DELAYED', {
      simulation: updated,
      delayMinutes,
      reason,
    });
    return updated;
  }

  async triggerPlatformChange(
    scheduleId: number,
    newPlatform: number,
    newGate?: string,
    triggeredBy = 'OPERATIONS',
    stationCode?: string
  ): Promise<SimulationStateSnapshot> {
    const snap = await this.getSnapshot(scheduleId);
    if (!snap) throw new Error(`Schedule ${scheduleId} not found`);

    const gateLabel = newGate || `G-${newPlatform}`;
    const normalizedStation = stationCode?.trim().toUpperCase();

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE simulation_states
         SET active_platform = $2, updated_at = NOW()
         WHERE schedule_id = $1`,
        [scheduleId, newPlatform]
      );

      await client.query(
        `INSERT INTO simulation_events (schedule_id, train_id, event_type, payload, triggered_by)
         VALUES ($1, $2, 'PLATFORM_CHANGED', $3, $4)`,
        [
          scheduleId,
          snap.trainId,
          JSON.stringify({
            newPlatform,
            newGate: gateLabel,
            stationCode: normalizedStation ?? null,
          }),
          triggeredBy,
        ]
      );

      const bookings = await client.query<{
        id: string;
        user_id: string;
        booking_ref: string;
        origin_code: string;
      }>(
        `SELECT b.id, b.user_id, b.booking_ref, st.default_boarding_gate_prefix as origin_code
         FROM bookings b
         JOIN stations st ON st.id = b.origin_station_id
         WHERE b.schedule_id = $1
           AND b.journey_state NOT IN ('ONBOARD', 'ARRIVING', 'COMPLETED', 'CANCELLED')
           AND ($2::text IS NULL OR st.code = $2)`,
        [scheduleId, normalizedStation ?? null]
      );

      for (const b of bookings.rows) {
        const resolvedGate = newGate || `${b.origin_code}-${newPlatform}`;
        await client.query(
          `UPDATE bookings
           SET assigned_platform = $2, boarding_gate = $3, updated_at = NOW()
           WHERE id = $1`,
          [b.id, newPlatform, resolvedGate]
        );

        await createNotification(
          {
            userId: b.user_id,
            bookingId: b.id,
            trainId: snap.trainId,
            eventType: 'PLATFORM_CHANGED',
            title: `Platform Changed → Platform ${newPlatform}`,
            body: `Train ${snap.trainNumber} now departs from Platform ${newPlatform} (Gate ${resolvedGate}). Station navigation has been updated.`,
            metadata: {
              scheduleId,
              bookingRef: b.booking_ref,
              trainNumber: snap.trainNumber,
              newPlatform,
              newGate: resolvedGate,
            },
            dedupeKey: `PLATFORM_CHANGED:${b.id}:${newPlatform}:${resolvedGate}`,
          },
          client
        );

        emitUserEvent(b.user_id, 'BOOKING_UPDATED', {
          bookingId: b.id,
          assignedPlatform: newPlatform,
          boardingGate: resolvedGate,
        });
      }
    });

    const updated = (await this.getSnapshot(scheduleId))!;
    emitScheduleEvent(scheduleId, 'PLATFORM_CHANGED', {
      simulation: updated,
      newPlatform,
      newGate: gateLabel,
    });
    return updated;
  }

  /**
   * Advances simulation deterministically by `deltaSimMinutes` (used by background tick & tests).
   */
  async advanceSimulation(
    scheduleId: number,
    deltaSimMinutes: number
  ): Promise<SimulationStateSnapshot> {
    const snap = await this.getSnapshot(scheduleId);
    if (!snap) throw new Error(`Schedule ${scheduleId} not found`);

    const stops = await this.getStops(scheduleId);
    const schedRes = await query<{ duration_minutes: number }>(
      'SELECT duration_minutes FROM schedules WHERE id = $1',
      [scheduleId]
    );
    const totalDur = schedRes.rows[0]?.duration_minutes ?? 127;

    const nextElapsed = Math.min(totalDur, snap.elapsedSimMinutes + Math.max(0, deltaSimMinutes));
    const kin = this.computeKinematics(stops, nextElapsed, snap.delayMinutes, totalDur);

    let nextPhase: SimulationStateSnapshot['phase'] = 'EN_ROUTE';
    let nextBoardingStatus: BoardingStatus = snap.boardingStatus === 'NOT_STARTED' ? 'OPEN' : snap.boardingStatus;
    let isRunning = snap.isRunning;

    if (kin.progressRatio >= 1) {
      nextPhase = 'ARRIVED';
      nextBoardingStatus = 'COMPLETED';
      isRunning = false;
    } else if (kin.progressRatio >= 0.85 || kin.etaDestinationMin <= 12) {
      nextPhase = 'APPROACHING';
      nextBoardingStatus = 'COMPLETED';
    } else if (kin.progressRatio > 0.05) {
      nextBoardingStatus = 'COMPLETED';
    }

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE simulation_states
         SET elapsed_sim_minutes = $2,
             progress_ratio = $3,
             current_km = $4,
             current_speed_kmh = $5,
             current_station_code = $6,
             next_station_code = $7,
             eta_next_station_min = $8,
             eta_destination_min = $9,
             boarding_status = $10,
             phase = $11,
             is_running = $12,
             updated_at = NOW()
         WHERE schedule_id = $1`,
        [
          scheduleId,
          nextElapsed,
          kin.progressRatio,
          kin.currentKm,
          kin.currentSpeedKmh,
          kin.currentStationCode,
          kin.nextStationCode,
          kin.etaNextStationMin,
          kin.etaDestinationMin,
          nextBoardingStatus,
          nextPhase,
          isRunning,
        ]
      );

      // Handle DESTINATION_APPROACHING event
      if (nextPhase === 'APPROACHING' && snap.phase !== 'APPROACHING') {
        await client.query(
          `INSERT INTO simulation_events (schedule_id, train_id, event_type, payload)
           VALUES ($1, $2, 'DESTINATION_APPROACHING', $3)`,
          [scheduleId, snap.trainId, JSON.stringify({ nextStationCode: kin.nextStationCode, etaMin: kin.etaDestinationMin })]
        );

        const onboardBookings = await client.query<{
          id: string;
          user_id: string;
          dest_name: string;
          dest_code: string;
        }>(
          `SELECT b.id, b.user_id, st.name as dest_name, st.code as dest_code
           FROM bookings b
           JOIN stations st ON st.id = b.destination_station_id
           WHERE b.schedule_id = $1 AND b.journey_state = 'ONBOARD'`,
          [scheduleId]
        );

        for (const b of onboardBookings.rows) {
          await transitionBookingState(
            client,
            b.id,
            'ARRIVING',
            `Approaching destination ${b.dest_name}`,
            'TRAIN_SIMULATOR'
          );
          await createNotification(
            {
              userId: b.user_id,
              bookingId: b.id,
              trainId: snap.trainId,
              eventType: 'DESTINATION_APPROACHING',
              title: `Approaching ${b.dest_name}`,
              body: `Train ${snap.trainNumber} will arrive at ${b.dest_name} in ~${Math.max(1, Math.round(kin.etaDestinationMin))} min. Please prepare your belongings.`,
              metadata: {
                scheduleId,
                trainNumber: snap.trainNumber,
                destCode: b.dest_code,
                destName: b.dest_name,
                etaDestinationMin: kin.etaDestinationMin,
              },
              dedupeKey: `DESTINATION_APPROACHING:${b.id}`,
            },
            client
          );
          emitUserEvent(b.user_id, 'BOOKING_UPDATED', { bookingId: b.id, journeyState: 'ARRIVING' });
        }
      }

      // Handle JOURNEY_COMPLETED event
      if (nextPhase === 'ARRIVED' && snap.phase !== 'ARRIVED') {
        await client.query(
          `INSERT INTO simulation_events (schedule_id, train_id, event_type, payload)
           VALUES ($1, $2, 'JOURNEY_COMPLETED', $3)`,
          [scheduleId, snap.trainId, JSON.stringify({ arrivedAt: new Date().toISOString() })]
        );

        const activeBookings = await client.query<{
          id: string;
          user_id: string;
          dest_name: string;
          dest_code: string;
        }>(
          `SELECT b.id, b.user_id, st.name as dest_name, st.code as dest_code
           FROM bookings b
           JOIN stations st ON st.id = b.destination_station_id
           WHERE b.schedule_id = $1 AND b.journey_state IN ('ONBOARD', 'ARRIVING')`,
          [scheduleId]
        );

        for (const b of activeBookings.rows) {
          await transitionBookingState(
            client,
            b.id,
            'COMPLETED',
            `Train arrived at ${b.dest_name}`,
            'TRAIN_SIMULATOR'
          );
          await client.query(
            `UPDATE tickets SET status = 'USED' WHERE booking_id = $1 AND status = 'VALID'`,
            [b.id]
          );
          await createNotification(
            {
              userId: b.user_id,
              bookingId: b.id,
              trainId: snap.trainId,
              eventType: 'JOURNEY_COMPLETED',
              title: `Arrived at ${b.dest_name}`,
              body: `Thank you for riding PRAVAHA on Train ${snap.trainNumber}. Your journey is now complete.`,
              metadata: {
                scheduleId,
                trainNumber: snap.trainNumber,
                destCode: b.dest_code,
                destName: b.dest_name,
              },
              dedupeKey: `JOURNEY_COMPLETED:${b.id}`,
            },
            client
          );
          emitUserEvent(b.user_id, 'BOOKING_UPDATED', { bookingId: b.id, journeyState: 'COMPLETED' });
        }
      }
    });

    const updated = (await this.getSnapshot(scheduleId))!;
    emitScheduleEvent(scheduleId, 'TRAIN_POSITION_UPDATED', { simulation: updated });
    if (nextPhase === 'APPROACHING' && snap.phase !== 'APPROACHING') {
      emitScheduleEvent(scheduleId, 'DESTINATION_APPROACHING', { simulation: updated });
    }
    if (nextPhase === 'ARRIVED' && snap.phase !== 'ARRIVED') {
      emitScheduleEvent(scheduleId, 'JOURNEY_COMPLETED', { simulation: updated });
    }
    return updated;
  }

  /** Returns the latest simulation lifecycle events recorded for a train schedule. */
  async getRecentEvents(scheduleId: number, limit = 20) {
    const eventsRes = await query(
      `SELECT id, event_type, payload, triggered_by, created_at
       FROM simulation_events
       WHERE schedule_id = $1
       ORDER BY created_at DESC LIMIT $2`,
      [scheduleId, limit]
    );
    return eventsRes.rows;
  }

  /** Fast-forwards a running or paused simulation to the destination approach point (~88% duration). */
  async triggerApproach(scheduleId: number): Promise<SimulationStateSnapshot | null> {
    const snap = await this.getSnapshot(scheduleId);
    if (!snap) return null;

    const schedRes = await query<{ duration_minutes: number }>(
      'SELECT duration_minutes FROM schedules WHERE id = $1',
      [scheduleId]
    );
    const totalDur = schedRes.rows[0]?.duration_minutes ?? 127;
    const targetElapsed = Math.round(totalDur * 0.88);
    const delta = Math.max(0.5, targetElapsed - snap.elapsedSimMinutes);

    return this.advanceSimulation(scheduleId, delta);
  }

  private async tickAllRunning(): Promise<void> {
    if (this.isTicking) return;
    this.isTicking = true;
    try {
      const res = await pool.query<{ schedule_id: number; speed_multiplier: number }>(
        `SELECT schedule_id, speed_multiplier FROM simulation_states WHERE is_running = TRUE`
      );
      for (const row of res.rows) {
        const deltaMin = (env.simulatorTickMs / 60000) * row.speed_multiplier;
        await this.advanceSimulation(row.schedule_id, deltaMin);
      }
    } catch (err) {
      console.error('[Simulator] Tick error:', err);
    } finally {
      this.isTicking = false;
    }
  }
}

export const trainSimulator = new TrainSimulatorEngine();
