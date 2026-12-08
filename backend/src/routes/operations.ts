import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { requireAuth, requireOperations } from '../middleware/auth';
import { requireIntParam, requireUuidParam } from '../middleware/validateParams';
import { emitOperationsEvent, emitUserEvent, getSocketServer } from '../realtime/socketServer';
import { transitionBookingState } from '../services/journeyState';
import { createNotification, NotificationEventType } from '../services/notificationService';
import { verifySignedQrTicket } from '../services/qrTicket';
import { trainSimulator } from '../services/trainSimulator';
import { JourneyState } from '../types/domain';

const router = Router();

// All Operations Control Center endpoints require authenticated OPERATIONS_ADMIN
router.use(requireAuth, requireOperations);

function parseTimeMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  return (h || 0) * 60 + (m || 0);
}

/**
 * GET /api/operations/overview
 * Real-time operational KPIs, train activity, upcoming departures, platform occupancy, recent events, and alerts.
 */
router.get('/overview', async (_req, res, next) => {
  try {
    const trainsRes = await query<{
      schedule_id: number;
      train_id: number;
      train_number: string;
      train_name: string;
      service_type: string;
      direction: string;
      departure_time_ist: string;
      arrival_time_ist: string;
      duration_minutes: number;
      origin_code: string;
      origin_name: string;
      dest_code: string;
      dest_name: string;
      origin_platform: number;
      origin_gate: string;
      is_running: boolean;
      speed_multiplier: number;
      progress_ratio: string;
      current_km: string;
      current_speed_kmh: number;
      current_station_code: string | null;
      next_station_code: string | null;
      eta_next_station_min: string;
      eta_destination_min: string;
      delay_minutes: number;
      active_platform: number;
      boarding_status: string;
      phase: string;
      sim_updated_at: Date;
    }>(
      `SELECT
         s.id as schedule_id, t.id as train_id, t.train_number, t.train_name, t.service_type, t.direction,
         s.departure_time_ist, s.arrival_time_ist, s.duration_minutes,
         r.origin_station_code as origin_code, orig.name as origin_name,
         r.destination_station_code as dest_code, dest.name as dest_name,
         ts_orig.default_platform as origin_platform, ts_orig.default_gate as origin_gate,
         ss.is_running, ss.speed_multiplier, ss.progress_ratio, ss.current_km, ss.current_speed_kmh,
         ss.current_station_code, ss.next_station_code, ss.eta_next_station_min, ss.eta_destination_min,
         ss.delay_minutes, ss.active_platform, ss.boarding_status, ss.phase, ss.updated_at as sim_updated_at
       FROM schedules s
       JOIN trains t ON t.id = s.train_id
       JOIN routes r ON r.id = t.route_id
       JOIN stations orig ON orig.code = r.origin_station_code
       JOIN stations dest ON dest.code = r.destination_station_code
       LEFT JOIN train_stops ts_orig ON ts_orig.schedule_id = s.id AND ts_orig.station_id = orig.id
       LEFT JOIN simulation_states ss ON ss.schedule_id = s.id
       ORDER BY s.departure_time_ist ASC`
    );

    const bookingsStatsRes = await query<{
      total_bookings: string;
      active_bookings: string;
      completed_bookings: string;
      onboard_bookings: string;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE journey_state != 'CANCELLED') as total_bookings,
         COUNT(*) FILTER (WHERE journey_state NOT IN ('COMPLETED', 'CANCELLED')) as active_bookings,
         COUNT(*) FILTER (WHERE journey_state = 'COMPLETED') as completed_bookings,
         COUNT(*) FILTER (WHERE journey_state IN ('ONBOARD', 'ARRIVING')) as onboard_bookings
       FROM bookings`
    );

    const platformsSummaryRes = await query<{
      total_platforms: string;
      occupied_platforms: string;
    }>(
      `SELECT
         COUNT(*) as total_platforms,
         COUNT(*) FILTER (
           WHERE EXISTS (
             SELECT 1 FROM train_stops ts
             JOIN simulation_states ss ON ss.schedule_id = ts.schedule_id
             WHERE ts.station_id = p.station_id
               AND ts.default_platform = p.platform_number
               AND ss.phase IN ('BOARDING', 'EN_ROUTE', 'APPROACHING')
           )
         ) as occupied_platforms
       FROM platforms p`
    );

    const eventsRes = await query(
      `SELECT se.id, se.schedule_id, se.train_id, t.train_number, t.train_name,
              se.event_type, se.payload, se.triggered_by, se.created_at
       FROM simulation_events se
       JOIN trains t ON t.id = se.train_id
       ORDER BY se.created_at DESC
       LIMIT 25`
    );

    const trains = trainsRes.rows.map((r) => ({
      scheduleId: r.schedule_id,
      trainId: r.train_id,
      trainNumber: r.train_number,
      trainName: r.train_name,
      serviceType: r.service_type,
      direction: r.direction,
      departureTime: r.departure_time_ist,
      arrivalTime: r.arrival_time_ist,
      durationMinutes: r.duration_minutes,
      originCode: r.origin_code,
      originName: r.origin_name,
      destinationCode: r.dest_code,
      destinationName: r.dest_name,
      assignedPlatform: r.active_platform ?? r.origin_platform ?? 1,
      boardingGate: r.origin_gate,
      simulation: {
        isRunning: Boolean(r.is_running),
        speedMultiplier: r.speed_multiplier ?? 120,
        progressRatio: Number(r.progress_ratio ?? 0),
        currentKm: Number(r.current_km ?? 0),
        currentSpeedKmh: r.current_speed_kmh ?? 0,
        currentStationCode: r.current_station_code,
        nextStationCode: r.next_station_code,
        etaNextStationMin: Number(r.eta_next_station_min ?? 0),
        etaDestinationMin: Number(r.eta_destination_min ?? r.duration_minutes),
        delayMinutes: r.delay_minutes ?? 0,
        activePlatform: r.active_platform ?? 1,
        boardingStatus: r.boarding_status ?? 'NOT_STARTED',
        phase: r.phase ?? 'SCHEDULED',
        updatedAt: r.sim_updated_at?.toISOString() ?? new Date().toISOString(),
      },
    }));

    const totalScheduledTrains = trains.length;
    const activeTrains = trains.filter(
      (t) => t.simulation.isRunning || ['BOARDING', 'EN_ROUTE', 'APPROACHING'].includes(t.simulation.phase)
    ).length;
    const delayedTrains = trains.filter((t) => t.simulation.delayMinutes > 0).length;
    const onTimeTrains = totalScheduledTrains - delayedTrains;
    const boardingTrains = trains.filter((t) => t.simulation.boardingStatus === 'OPEN').length;
    const completedJourneys = trains.filter((t) => t.simulation.phase === 'ARRIVED').length;

    const totalPlatforms = parseInt(platformsSummaryRes.rows[0]?.total_platforms || '42', 10);
    const occupiedPlatforms = parseInt(platformsSummaryRes.rows[0]?.occupied_platforms || '0', 10);
    const bStats = bookingsStatsRes.rows[0];

    const alerts = trains
      .filter((t) => t.simulation.delayMinutes > 0 || t.simulation.boardingStatus === 'OPEN')
      .map((t) => ({
        id: `alert-${t.scheduleId}`,
        scheduleId: t.scheduleId,
        trainNumber: t.trainNumber,
        severity: t.simulation.delayMinutes > 0 ? 'WARNING' : 'INFO',
        title:
          t.simulation.delayMinutes > 0
            ? `Train ${t.trainNumber} Delayed +${t.simulation.delayMinutes}m`
            : `Train ${t.trainNumber} Boarding Open (PF ${t.assignedPlatform})`,
        detail:
          t.simulation.delayMinutes > 0
            ? `Next: ${t.simulation.nextStationCode ?? t.destinationCode} • ETA ${Math.round(t.simulation.etaDestinationMin)} min`
            : `${t.originCode} → ${t.destinationCode} • Departs ${t.departureTime}`,
      }));

    res.json({
      kpis: {
        totalScheduledTrains,
        activeTrains,
        onTimeTrains,
        delayedTrains,
        boardingTrains,
        completedJourneys,
        passengerBookings: parseInt(bStats?.total_bookings || '0', 10),
        activePassengerBookings: parseInt(bStats?.active_bookings || '0', 10),
        onboardPassengers: parseInt(bStats?.onboard_bookings || '0', 10),
        completedBookings: parseInt(bStats?.completed_bookings || '0', 10),
        occupiedPlatforms,
        totalPlatforms,
        platformOccupancyPct: totalPlatforms > 0 ? Math.round((occupiedPlatforms / totalPlatforms) * 100) : 0,
      },
      trains,
      alerts,
      recentEvents: eventsRes.rows.map((e) => ({
        id: e.id,
        scheduleId: e.schedule_id,
        trainId: e.train_id,
        trainNumber: e.train_number,
        trainName: e.train_name,
        eventType: e.event_type,
        payload: e.payload,
        triggeredBy: e.triggered_by,
        createdAt: e.created_at,
      })),
      serverTimestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/operations/trains
 */
router.get('/trains', async (_req, res, next) => {
  try {
    const rowsRes = await query(
      `SELECT
         s.id as schedule_id, t.id as train_id, t.train_number, t.train_name, t.service_type,
         t.direction, t.total_coaches, t.max_speed_kmh,
         s.departure_time_ist, s.arrival_time_ist, s.duration_minutes,
         r.origin_station_code as origin_code, orig.name as origin_name,
         r.destination_station_code as dest_code, dest.name as dest_name,
         ts_orig.default_platform as origin_platform, ts_orig.default_gate as origin_gate,
         ss.is_running, ss.speed_multiplier, ss.elapsed_sim_minutes, ss.progress_ratio,
         ss.current_km, ss.current_speed_kmh, ss.current_station_code, ss.next_station_code,
         ss.eta_next_station_min, ss.eta_destination_min, ss.delay_minutes,
         ss.active_platform, ss.boarding_status, ss.phase, ss.updated_at as sim_updated_at,
         (SELECT COUNT(*) FROM bookings b WHERE b.schedule_id = s.id AND b.journey_state != 'CANCELLED') as booking_count,
         (SELECT COUNT(*) FROM train_stops ts WHERE ts.schedule_id = s.id) as stops_count
       FROM schedules s
       JOIN trains t ON t.id = s.train_id
       JOIN routes r ON r.id = t.route_id
       JOIN stations orig ON orig.code = r.origin_station_code
       JOIN stations dest ON dest.code = r.destination_station_code
       LEFT JOIN train_stops ts_orig ON ts_orig.schedule_id = s.id AND ts_orig.station_id = orig.id
       LEFT JOIN simulation_states ss ON ss.schedule_id = s.id
       ORDER BY s.departure_time_ist ASC`
    );

    res.json({
      trains: rowsRes.rows.map((r) => ({
        scheduleId: r.schedule_id,
        trainId: r.train_id,
        trainNumber: r.train_number,
        trainName: r.train_name,
        serviceType: r.service_type,
        direction: r.direction,
        totalCoaches: r.total_coaches,
        maxSpeedKmh: r.max_speed_kmh,
        departureTime: r.departure_time_ist,
        arrivalTime: r.arrival_time_ist,
        durationMinutes: r.duration_minutes,
        originCode: r.origin_code,
        originName: r.origin_name,
        destinationCode: r.dest_code,
        destinationName: r.dest_name,
        assignedPlatform: r.active_platform ?? r.origin_platform ?? 1,
        boardingGate: r.origin_gate,
        stopsCount: parseInt(r.stops_count, 10),
        bookingCount: parseInt(r.booking_count, 10),
        simulation: {
          scheduleId: r.schedule_id,
          trainId: r.train_id,
          trainNumber: r.train_number,
          trainName: r.train_name,
          isRunning: r.is_running,
          speedMultiplier: r.speed_multiplier,
          elapsedSimMinutes: Number(r.elapsed_sim_minutes),
          progressRatio: Number(r.progress_ratio),
          currentKm: Number(r.current_km),
          currentSpeedKmh: r.current_speed_kmh,
          currentStationCode: r.current_station_code,
          nextStationCode: r.next_station_code,
          etaNextStationMin: Number(r.eta_next_station_min),
          etaDestinationMin: Number(r.eta_destination_min),
          delayMinutes: r.delay_minutes,
          activePlatform: r.active_platform,
          boardingStatus: r.boarding_status,
          phase: r.phase,
          updatedAt: r.sim_updated_at?.toISOString(),
        },
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/operations/trains/:scheduleId
 */
router.get('/trains/:scheduleId', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    if (Number.isNaN(scheduleId)) {
      res.status(400).json({ error: 'Invalid scheduleId' });
      return;
    }

    const schedRes = await query(
      `SELECT s.*, t.train_number, t.train_name, t.service_type, t.direction, t.max_speed_kmh, t.total_coaches,
              r.name as route_name, r.total_distance_km, r.origin_station_code, r.destination_station_code
       FROM schedules s
       JOIN trains t ON t.id = s.train_id
       JOIN routes r ON r.id = t.route_id
       WHERE s.id = $1`,
      [scheduleId]
    );
    if (schedRes.rowCount === 0) {
      res.status(404).json({ error: 'Train schedule not found' });
      return;
    }
    const s = schedRes.rows[0];

    const [stopsRes, coachesRes, bookingStatsRes, eventsRes, simulation] = await Promise.all([
      query(
        `SELECT ts.stop_sequence, st.id as station_id, st.code, st.name, st.short_name, st.city,
                st.is_underground, ts.scheduled_arrival, ts.scheduled_departure,
                ts.arrival_offset_min, ts.departure_offset_min, ts.default_platform, ts.default_gate,
                ts.halt_minutes, ts.distance_km
         FROM train_stops ts
         JOIN stations st ON st.id = ts.station_id
         WHERE ts.schedule_id = $1
         ORDER BY ts.stop_sequence ASC`,
        [scheduleId]
      ),
      query(
        `SELECT c.id, c.coach_code, c.coach_class, c.seat_count, c.layout_type, c.position_index,
                COUNT(p.id) FILTER (WHERE b.id IS NOT NULL AND b.journey_state != 'CANCELLED') as occupied_count
         FROM coaches c
         LEFT JOIN seats se ON se.coach_id = c.id
         LEFT JOIN passengers p ON p.seat_id = se.id
         LEFT JOIN bookings b ON b.id = p.booking_id AND b.schedule_id = $2
         WHERE c.train_id = $1
         GROUP BY c.id
         ORDER BY c.position_index ASC`,
        [s.train_id, scheduleId]
      ),
      query(
        `SELECT journey_state, COUNT(*) as cnt
         FROM bookings WHERE schedule_id = $1
         GROUP BY journey_state`,
        [scheduleId]
      ),
      query(
        `SELECT id, event_type, payload, triggered_by, created_at
         FROM simulation_events
         WHERE schedule_id = $1
         ORDER BY created_at DESC LIMIT 20`,
        [scheduleId]
      ),
      trainSimulator.getSnapshot(scheduleId),
    ]);

    const stateCounts: Record<string, number> = {};
    for (const row of bookingStatsRes.rows) {
      stateCounts[row.journey_state] = parseInt(row.cnt, 10);
    }

    res.json({
      train: {
        scheduleId: s.id,
        trainId: s.train_id,
        trainNumber: s.train_number,
        trainName: s.train_name,
        serviceType: s.service_type,
        direction: s.direction,
        routeName: s.route_name,
        originCode: s.origin_station_code,
        destinationCode: s.destination_station_code,
        totalDistanceKm: Number(s.total_distance_km),
        maxSpeedKmh: s.max_speed_kmh,
        totalCoaches: s.total_coaches,
        departureTime: s.departure_time_ist,
        arrivalTime: s.arrival_time_ist,
        durationMinutes: s.duration_minutes,
        stops: stopsRes.rows.map((r) => ({
          stopSequence: r.stop_sequence,
          stationId: r.station_id,
          code: r.code,
          name: r.name,
          shortName: r.short_name,
          scheduledArrival: r.scheduled_arrival,
          scheduledDeparture: r.scheduled_departure,
          platform: r.default_platform,
          gate: r.default_gate,
          haltMinutes: r.halt_minutes,
          distanceKm: Number(r.distance_km),
        })),
        coaches: coachesRes.rows.map((c) => ({
          id: c.id,
          coachCode: c.coach_code,
          coachClass: c.coach_class,
          seatCount: c.seat_count,
          occupiedCount: parseInt(c.occupied_count, 10),
          layoutType: c.layout_type,
          positionIndex: c.position_index,
        })),
        bookingSummary: stateCounts,
        recentEvents: eventsRes.rows,
        simulation,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/operations/platforms?stationCode=MUM
 */
router.get('/platforms', async (req, res, next) => {
  try {
    const stationCode =
      typeof req.query.stationCode === 'string' && req.query.stationCode.trim()
        ? req.query.stationCode.trim().toUpperCase()
        : 'MUM';

    const stRes = await query(
      `SELECT id, code, name, short_name, city, state, platform_count, is_underground, default_boarding_gate_prefix
       FROM stations WHERE code = $1`,
      [stationCode]
    );
    if (stRes.rowCount === 0) {
      res.status(404).json({ error: `Station ${stationCode} not found` });
      return;
    }
    const station = stRes.rows[0];

    const platformsRes = await query(
      `SELECT id, platform_number, boarding_gate, status
       FROM platforms WHERE station_id = $1 ORDER BY platform_number ASC`,
      [station.id]
    );

    const stopsRes = await query(
      `SELECT ts.schedule_id, ts.default_platform, ts.default_gate, ts.scheduled_arrival, ts.scheduled_departure,
              t.train_number, t.train_name, t.direction, t.service_type,
              ss.boarding_status, ss.phase, ss.delay_minutes, ss.active_platform,
              (SELECT COUNT(*) FROM bookings b WHERE b.schedule_id = ts.schedule_id AND b.journey_state != 'CANCELLED') as booking_count
       FROM train_stops ts
       JOIN schedules s ON s.id = ts.schedule_id
       JOIN trains t ON t.id = s.train_id
       LEFT JOIN simulation_states ss ON ss.schedule_id = ts.schedule_id
       WHERE ts.station_id = $1
       ORDER BY ts.scheduled_departure ASC`,
      [station.id]
    );

    const assignments = stopsRes.rows.map((r) => ({
      scheduleId: r.schedule_id,
      trainNumber: r.train_number,
      trainName: r.train_name,
      direction: r.direction,
      serviceType: r.service_type,
      platformNumber: r.default_platform,
      gate: r.default_gate,
      arrivalTime: r.scheduled_arrival,
      departureTime: r.scheduled_departure,
      boardingStatus: r.boarding_status ?? 'NOT_STARTED',
      phase: r.phase ?? 'SCHEDULED',
      delayMinutes: r.delay_minutes ?? 0,
      bookingCount: parseInt(r.booking_count, 10),
    }));

    const platforms = platformsRes.rows.map((p) => {
      const assignedTrains = assignments.filter((a) => a.platformNumber === p.platform_number);
      const activeTrain =
        assignedTrains.find((t) => ['BOARDING', 'EN_ROUTE', 'APPROACHING'].includes(t.phase)) ??
        assignedTrains[0] ??
        null;
      return {
        id: p.id,
        platformNumber: p.platform_number,
        boardingGate: p.boarding_gate,
        status: p.status,
        assignedTrains,
        activeTrain,
        occupancyPct: activeTrain ? Math.min(100, activeTrain.bookingCount * 15) : 0,
      };
    });

    res.json({
      station: {
        id: station.id,
        code: station.code,
        name: station.name,
        shortName: station.short_name,
        platformCount: station.platform_count,
        isUnderground: station.is_underground,
        gatePrefix: station.default_boarding_gate_prefix,
      },
      platforms,
      stationTrains: assignments,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/operations/platforms/assign
 * Authoritative platform assignment change with conflict detection, DB persistence,
 * passenger booking/navigation updates, notification delivery, and Socket.IO broadcast.
 */
router.post('/platforms/assign', async (req, res, next) => {
  try {
    const body = z
      .object({
        scheduleId: z.number().int().positive(),
        stationCode: z.string().min(2).max(10),
        newPlatform: z.number().int().min(1).max(6),
        newGate: z.string().max(24).optional(),
      })
      .parse(req.body);

    const stationCode = body.stationCode.toUpperCase();
    const stRes = await query<{
      id: number;
      code: string;
      name: string;
      platform_count: number;
      default_boarding_gate_prefix: string;
    }>(
      `SELECT id, code, name, platform_count, default_boarding_gate_prefix
       FROM stations WHERE code = $1`,
      [stationCode]
    );
    if (stRes.rowCount === 0) {
      res.status(404).json({ error: `Station ${stationCode} not found` });
      return;
    }
    const station = stRes.rows[0];
    if (body.newPlatform > station.platform_count) {
      res.status(400).json({
        error: `${station.name} only has ${station.platform_count} platforms (requested Platform ${body.newPlatform})`,
      });
      return;
    }

    const stopRes = await query<{
      id: number;
      default_platform: number;
      scheduled_departure: string;
      train_number: string;
    }>(
      `SELECT ts.id, ts.default_platform, ts.scheduled_departure, t.train_number
       FROM train_stops ts
       JOIN schedules s ON s.id = ts.schedule_id
       JOIN trains t ON t.id = s.train_id
       WHERE ts.schedule_id = $1 AND ts.station_id = $2`,
      [body.scheduleId, station.id]
    );
    if (stopRes.rowCount === 0) {
      res.status(400).json({
        error: `Train schedule #${body.scheduleId} does not stop at ${station.name}`,
      });
      return;
    }
    const currentStop = stopRes.rows[0];

    if (currentStop.default_platform === body.newPlatform) {
      res.status(400).json({
        error: `Train ${currentStop.train_number} is already assigned to Platform ${body.newPlatform} at ${station.name}`,
      });
      return;
    }

    // Platform conflict check: reject if another active train departs from the same station & platform within ±25 min
    const targetDepMin = parseTimeMinutes(currentStop.scheduled_departure);
    const conflictRes = await query<{
      schedule_id: number;
      train_number: string;
      scheduled_departure: string;
    }>(
      `SELECT ts.schedule_id, t.train_number, ts.scheduled_departure
       FROM train_stops ts
       JOIN schedules s ON s.id = ts.schedule_id
       JOIN trains t ON t.id = s.train_id
       LEFT JOIN simulation_states ss ON ss.schedule_id = ts.schedule_id
       WHERE ts.station_id = $1
         AND ts.default_platform = $2
         AND ts.schedule_id != $3
         AND COALESCE(ss.phase, 'SCHEDULED') != 'ARRIVED'`,
      [station.id, body.newPlatform, body.scheduleId]
    );

    const conflict = conflictRes.rows.find(
      (c) => Math.abs(parseTimeMinutes(c.scheduled_departure) - targetDepMin) <= 25
    );
    if (conflict) {
      res.status(409).json({
        error: `Platform conflict at ${station.name} Platform ${body.newPlatform}: Train ${conflict.train_number} is scheduled at ${conflict.scheduled_departure} (within 25 min headway)`,
      });
      return;
    }

    const resolvedGate =
      body.newGate?.trim() || `${station.default_boarding_gate_prefix}-${body.newPlatform}`;

    await query(
      `UPDATE train_stops SET default_platform = $3, default_gate = $4
       WHERE schedule_id = $1 AND station_id = $2`,
      [body.scheduleId, station.id, body.newPlatform, resolvedGate]
    );

    const simulation = await trainSimulator.triggerPlatformChange(
      body.scheduleId,
      body.newPlatform,
      resolvedGate,
      `OPERATOR:${req.user!.userId}`,
      stationCode
    );

    res.json({
      success: true,
      stationCode,
      scheduleId: body.scheduleId,
      newPlatform: body.newPlatform,
      newGate: resolvedGate,
      simulation,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/operations/bookings
 * Searchable, filterable, paginated booking registry with masked PII.
 */
router.get('/bookings', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawScheduleId = req.query.scheduleId !== undefined ? String(req.query.scheduleId).trim() : '';
    if (rawScheduleId && !/^[1-9]\d*$/.test(rawScheduleId)) {
      res.status(400).json({ error: 'Invalid scheduleId query parameter', code: 'INVALID_PARAMETER' });
      return;
    }
    const scheduleId = rawScheduleId ? parseInt(rawScheduleId, 10) : null;
    const originCode = typeof req.query.originCode === 'string' ? req.query.originCode.trim().toUpperCase() : '';
    const destinationCode =
      typeof req.query.destinationCode === 'string' ? req.query.destinationCode.trim().toUpperCase() : '';
    const journeyState =
      typeof req.query.journeyState === 'string' ? req.query.journeyState.trim().toUpperCase() : '';
    const boardingStatus =
      typeof req.query.boardingStatus === 'string' ? req.query.boardingStatus.trim().toUpperCase() : '';
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(50, Math.max(5, parseInt(String(req.query.limit || '20'), 10) || 20));
    const offset = (page - 1) * limit;

    const sortColumns: Record<string, string> = {
      created_at: 'b.created_at',
      travel_date: 'b.travel_date',
      booking_ref: 'b.booking_ref',
      journey_state: 'b.journey_state',
    };
    const sortByKey = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'created_at';
    const orderCol = sortColumns[sortByKey] ?? 'b.created_at';
    const orderDir = req.query.sortDir === 'asc' ? 'ASC' : 'DESC';

    const whereClauses: string[] = [];
    const params: unknown[] = [];

    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      whereClauses.push(
        `(b.booking_ref ILIKE $${idx} OR EXISTS (SELECT 1 FROM passengers p WHERE p.booking_id = b.id AND p.full_name ILIKE $${idx}))`
      );
    }
    if (scheduleId && !Number.isNaN(scheduleId)) {
      params.push(scheduleId);
      whereClauses.push(`b.schedule_id = $${params.length}`);
    }
    if (originCode) {
      params.push(originCode);
      whereClauses.push(`orig.code = $${params.length}`);
    }
    if (destinationCode) {
      params.push(destinationCode);
      whereClauses.push(`dest.code = $${params.length}`);
    }
    if (journeyState && journeyState !== 'ALL') {
      params.push(journeyState);
      whereClauses.push(`b.journey_state = $${params.length}`);
    }
    if (boardingStatus && boardingStatus !== 'ALL') {
      params.push(boardingStatus);
      whereClauses.push(`COALESCE(ss.boarding_status, b.boarding_status) = $${params.length}`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRes = await query<{ total: string }>(
      `SELECT COUNT(*) as total
       FROM bookings b
       JOIN stations orig ON orig.id = b.origin_station_id
       JOIN stations dest ON dest.id = b.destination_station_id
       LEFT JOIN simulation_states ss ON ss.schedule_id = b.schedule_id
       ${whereSql}`,
      params
    );

    params.push(limit, offset);
    const rowsRes = await query(
      `SELECT
         b.id, b.booking_ref, b.schedule_id, b.travel_date, b.coach_class, b.journey_state,
         b.total_fare_inr, b.assigned_platform, b.boarding_gate,
         COALESCE(ss.boarding_status, b.boarding_status) as effective_boarding_status,
         b.payment_status, b.assistance_requested, b.created_at,
         t.train_number, t.train_name,
         orig.code as origin_code, orig.name as origin_name,
         dest.code as destination_code, dest.name as destination_name,
         tk.ticket_code, tk.status as ticket_status,
         (
           SELECT json_agg(json_build_object(
             'id', p.id,
             'fullName', p.full_name,
             'age', p.age,
             'gender', p.gender,
             'idLast4', p.id_last4,
             'coachCode', p.coach_code,
             'seatNumber', p.seat_number,
             'accessibilityNeed', p.accessibility_need
           ) ORDER BY p.coach_code, p.seat_number)
           FROM passengers p WHERE p.booking_id = b.id
         ) as passengers
       FROM bookings b
       JOIN schedules s ON s.id = b.schedule_id
       JOIN trains t ON t.id = s.train_id
       JOIN stations orig ON orig.id = b.origin_station_id
       JOIN stations dest ON dest.id = b.destination_station_id
       LEFT JOIN tickets tk ON tk.booking_id = b.id
       LEFT JOIN simulation_states ss ON ss.schedule_id = b.schedule_id
       ${whereSql}
       ORDER BY ${orderCol} ${orderDir}, b.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const total = parseInt(countRes.rows[0]?.total || '0', 10);
    res.json({
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      bookings: rowsRes.rows.map((r) => ({
        id: r.id,
        bookingRef: r.booking_ref,
        scheduleId: r.schedule_id,
        trainNumber: r.train_number,
        trainName: r.train_name,
        originCode: r.origin_code,
        originName: r.origin_name,
        destinationCode: r.destination_code,
        destinationName: r.destination_name,
        travelDate: typeof r.travel_date === 'string' ? r.travel_date.slice(0, 10) : r.travel_date.toISOString().slice(0, 10),
        coachClass: r.coach_class,
        journeyState: r.journey_state,
        boardingStatus: r.effective_boarding_status,
        assignedPlatform: r.assigned_platform,
        boardingGate: r.boarding_gate,
        totalFareInr: r.total_fare_inr,
        paymentStatus: r.payment_status,
        assistanceRequested: r.assistance_requested,
        ticketCode: r.ticket_code,
        ticketStatus: r.ticket_status,
        passengers: r.passengers ?? [],
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/operations/bookings/:id
 */
router.get('/bookings/:id', requireUuidParam('id'), async (req, res, next) => {
  try {
    const bookingId = String(req.params.id);
    const bRes = await query(
      `SELECT b.*, t.train_number, t.train_name,
              orig.code as origin_code, orig.name as origin_name, ts_from.scheduled_departure as departure_time,
              dest.code as destination_code, dest.name as destination_name, ts_to.scheduled_arrival as arrival_time,
              tk.ticket_code, tk.status as ticket_status, tk.issued_at, tk.validated_at
       FROM bookings b
       JOIN schedules s ON s.id = b.schedule_id
       JOIN trains t ON t.id = s.train_id
       JOIN stations orig ON orig.id = b.origin_station_id
       JOIN stations dest ON dest.id = b.destination_station_id
       JOIN train_stops ts_from ON ts_from.schedule_id = b.schedule_id AND ts_from.station_id = b.origin_station_id
       JOIN train_stops ts_to ON ts_to.schedule_id = b.schedule_id AND ts_to.station_id = b.destination_station_id
       LEFT JOIN tickets tk ON tk.booking_id = b.id
       WHERE b.id = $1`,
      [bookingId]
    );
    if (bRes.rowCount === 0) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const r = bRes.rows[0];
    const [paxRes, histRes, boardRes] = await Promise.all([
      query(
        `SELECT id, full_name, age, gender, id_type, id_last4, coach_code, seat_number, passenger_fare_inr, accessibility_need
         FROM passengers WHERE booking_id = $1`,
        [bookingId]
      ),
      query(
        `SELECT from_state, to_state, reason, triggered_by, created_at
         FROM journey_state_history WHERE booking_id = $1 ORDER BY created_at ASC`,
        [bookingId]
      ),
      query(
        `SELECT boarded_at, gate_scanned, platform_used, verified_by
         FROM boarding_records WHERE booking_id = $1 ORDER BY boarded_at DESC`,
        [bookingId]
      ),
    ]);

    res.json({
      booking: {
        id: r.id,
        bookingRef: r.booking_ref,
        scheduleId: r.schedule_id,
        trainNumber: r.train_number,
        trainName: r.train_name,
        originCode: r.origin_code,
        originName: r.origin_name,
        departureTime: r.departure_time,
        destinationCode: r.destination_code,
        destinationName: r.destination_name,
        arrivalTime: r.arrival_time,
        travelDate: typeof r.travel_date === 'string' ? r.travel_date.slice(0, 10) : r.travel_date.toISOString().slice(0, 10),
        coachClass: r.coach_class,
        journeyState: r.journey_state,
        boardingStatus: r.boarding_status,
        assignedPlatform: r.assigned_platform,
        boardingGate: r.boarding_gate,
        totalFareInr: r.total_fare_inr,
        assistanceRequested: r.assistance_requested,
        assistanceNote: r.assistance_note,
        ticket: r.ticket_code
          ? {
              ticketCode: r.ticket_code,
              status: r.ticket_status,
              issuedAt: r.issued_at,
              validatedAt: r.validated_at,
            }
          : null,
        passengers: paxRes.rows.map((p) => ({
          id: p.id,
          fullName: p.full_name,
          age: p.age,
          gender: p.gender,
          idType: p.id_type,
          idLast4: p.id_last4,
          coachCode: p.coach_code,
          seatNumber: p.seat_number,
          fareInr: p.passenger_fare_inr,
          accessibilityNeed: p.accessibility_need,
        })),
        journeyHistory: histRes.rows,
        boardingRecords: boardRes.rows,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/operations/gate/scan
 * Operator QR Gate Scanner validation & atomic passenger boarding.
 */
router.post('/gate/scan', async (req, res, next) => {
  try {
    const body = z
      .object({
        qrPayload: z.string().optional(),
        bookingRef: z.string().optional(),
        expectedScheduleId: z.number().int().positive().optional(),
        gateId: z.string().max(30).optional(),
        autoOpenBoarding: z.boolean().optional(),
      })
      .refine((v) => Boolean(v.qrPayload?.trim() || v.bookingRef?.trim()), {
        message: 'Provide either a QR ticket payload or a booking reference',
      })
      .parse(req.body);

    let bookingLookupCol: 'booking_ref' | 'ticket_code' = 'booking_ref';
    let bookingLookupVal = body.bookingRef?.trim().toUpperCase() || '';
    let verifiedSignature: string | undefined;

    if (body.qrPayload?.trim()) {
      const qrCheck = verifySignedQrTicket(body.qrPayload.trim());
      if (!qrCheck.valid || !qrCheck.data) {
        res.status(400).json({
          valid: false,
          code: qrCheck.tampered ? 'TAMPERED_TICKET' : 'INVALID_TICKET',
          message: qrCheck.reason || 'Invalid QR ticket payload',
        });
        return;
      }
      bookingLookupCol = 'ticket_code';
      bookingLookupVal = qrCheck.data.ticketCode;
      verifiedSignature = qrCheck.signature;
    }

    const found = await withTransaction(async (client) => {
      const bRes = await client.query<{
        booking_id: string;
        booking_ref: string;
        user_id: string;
        schedule_id: number;
        journey_state: JourneyState;
        assigned_platform: number;
        boarding_gate: string;
        boarding_status: string;
        sim_boarding_status: string | null;
        train_id: number;
        train_number: string;
        train_name: string;
        origin_code: string;
        dest_code: string;
        ticket_id: string;
        ticket_code: string;
        ticket_status: string;
        qr_signature: string;
      }>(
        `SELECT
           b.id as booking_id, b.booking_ref, b.user_id, b.schedule_id, b.journey_state,
           b.assigned_platform, b.boarding_gate, b.boarding_status,
           ss.boarding_status as sim_boarding_status,
           t.id as train_id, t.train_number, t.train_name,
           orig.code as origin_code, dest.code as dest_code,
           tk.id as ticket_id, tk.ticket_code, tk.status as ticket_status, tk.qr_signature
         FROM bookings b
         JOIN schedules s ON s.id = b.schedule_id
         JOIN trains t ON t.id = s.train_id
         JOIN stations orig ON orig.id = b.origin_station_id
         JOIN stations dest ON dest.id = b.destination_station_id
         JOIN tickets tk ON tk.booking_id = b.id
         LEFT JOIN simulation_states ss ON ss.schedule_id = b.schedule_id
         WHERE ${bookingLookupCol === 'ticket_code' ? 'tk.ticket_code = $1' : 'b.booking_ref = $1'}
         FOR UPDATE OF b`,
        [bookingLookupVal]
      );

      if (bRes.rowCount === 0) {
        return { outcome: 'INVALID_TICKET' as const, message: 'Ticket or booking reference not found' };
      }
      const b = bRes.rows[0];

      if (verifiedSignature && b.qr_signature !== verifiedSignature) {
        return {
          outcome: 'TAMPERED_TICKET' as const,
          message: 'Tampered QR ticket: cryptographic signature mismatch',
          row: b,
        };
      }

      if (b.journey_state === 'CANCELLED' || b.ticket_status === 'CANCELLED') {
        return { outcome: 'CANCELLED_BOOKING' as const, message: `Booking ${b.booking_ref} has been cancelled`, row: b };
      }

      if (body.expectedScheduleId && b.schedule_id !== body.expectedScheduleId) {
        return {
          outcome: 'WRONG_TRAIN' as const,
          message: `Ticket is for Train ${b.train_number} (${b.origin_code}→${b.dest_code}), not the selected gate train`,
          row: b,
        };
      }

      if (['ONBOARD', 'ARRIVING', 'COMPLETED'].includes(b.journey_state)) {
        return {
          outcome: 'ALREADY_BOARDED' as const,
          message: `Passenger already boarded (${b.journey_state}) — duplicate gate scan blocked`,
          row: b,
        };
      }

      const effectiveBoarding = b.sim_boarding_status || b.boarding_status;
      if (effectiveBoarding === 'NOT_STARTED') {
        if (body.autoOpenBoarding) {
          await client.query(
            `UPDATE simulation_states
             SET boarding_status = 'OPEN',
                 phase = CASE WHEN phase = 'SCHEDULED' THEN 'BOARDING' ELSE phase END,
                 updated_at = NOW()
             WHERE schedule_id = $1`,
            [b.schedule_id]
          );
        } else {
          return {
            outcome: 'NOT_ELIGIBLE_FOR_BOARDING' as const,
            message: `Boarding has not opened yet for Train ${b.train_number}. Open boarding first.`,
            row: b,
          };
        }
      } else if (effectiveBoarding === 'COMPLETED') {
        return {
          outcome: 'NOT_ELIGIBLE_FOR_BOARDING' as const,
          message: `Boarding gate is closed for Train ${b.train_number} (train has already departed).`,
          row: b,
        };
      }

      // Transition cleanly through BOARDING -> ONBOARD
      if (b.journey_state === 'BOOKED' || b.journey_state === 'AT_STATION') {
        await transitionBookingState(
          client,
          b.booking_id,
          'BOARDING',
          'Validated at operator QR boarding gate',
          `OPERATOR:${req.user!.userId}`
        );
      }

      await transitionBookingState(
        client,
        b.booking_id,
        'ONBOARD',
        `Boarded via Operator Gate ${body.gateId || b.boarding_gate}`,
        `OPERATOR:${req.user!.userId}`
      );

      const usedGate = body.gateId?.trim() || b.boarding_gate;
      await client.query(
        `UPDATE bookings SET boarding_status = 'COMPLETED', updated_at = NOW() WHERE id = $1`,
        [b.booking_id]
      );
      await client.query(`UPDATE tickets SET validated_at = NOW() WHERE id = $1`, [b.ticket_id]);
      await client.query(
        `INSERT INTO boarding_records (booking_id, ticket_id, gate_scanned, platform_used, verified_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [b.booking_id, b.ticket_id, usedGate, b.assigned_platform, `OPS_SCAN:${req.user!.userId}`]
      );
      await client.query(
        `INSERT INTO simulation_events (schedule_id, train_id, event_type, payload, triggered_by)
         VALUES ($1, $2, 'PASSENGER_BOARDED', $3, $4)`,
        [
          b.schedule_id,
          b.train_id,
          JSON.stringify({ bookingRef: b.booking_ref, gate: usedGate, platform: b.assigned_platform }),
          `OPERATOR:${req.user!.userId}`,
        ]
      );

      const paxRes = await client.query<{ full_name: string; coach_code: string; seat_number: string }>(
        `SELECT full_name, coach_code, seat_number FROM passengers WHERE booking_id = $1`,
        [b.booking_id]
      );

      const seatSummary = paxRes.rows.map((p) => `${p.coach_code}-${p.seat_number}`).join(', ');
      await createNotification(
        {
          userId: b.user_id,
          bookingId: b.booking_id,
          trainId: b.train_id,
          eventType: 'PASSENGER_BOARDED',
          title: `Boarded • Train ${b.train_number}`,
          body: `Gate ${usedGate} verified your QR pass (${seatSummary || b.booking_ref}). Live Journey Mode is now active.`,
          metadata: {
            scheduleId: b.schedule_id,
            bookingRef: b.booking_ref,
            trainNumber: b.train_number,
            seatSummary: seatSummary || b.booking_ref,
            platform: b.assigned_platform,
            gate: usedGate,
            journeyState: 'ONBOARD',
          },
          dedupeKey: `PASSENGER_BOARDED:${b.booking_id}`,
        },
        client
      );

      return {
        outcome: 'VALID_BOARDED' as const,
        message: `Boarding approved for ${b.booking_ref} • Train ${b.train_number}`,
        row: b,
        usedGate,
        passengers: paxRes.rows,
      };
    });

    if (found.outcome !== 'VALID_BOARDED') {
      const status =
        found.outcome === 'INVALID_TICKET' || found.outcome === 'TAMPERED_TICKET'
          ? 400
          : found.outcome === 'WRONG_TRAIN' || found.outcome === 'CANCELLED_BOOKING' || found.outcome === 'ALREADY_BOARDED' || found.outcome === 'NOT_ELIGIBLE_FOR_BOARDING'
          ? 409
          : 400;
      res.status(status).json({
        valid: false,
        code: found.outcome,
        message: found.message,
        bookingRef: found.row?.booking_ref,
        trainNumber: found.row?.train_number,
        journeyState: found.row?.journey_state,
      });
      return;
    }

    const b = found.row;
    emitOperationsEvent(
      'PASSENGER_BOARDED',
      {
        bookingId: b.booking_id,
        bookingRef: b.booking_ref,
        scheduleId: b.schedule_id,
        platform: b.assigned_platform,
        gate: found.usedGate,
      },
      b.schedule_id
    );
    emitUserEvent(b.user_id, 'PASSENGER_BOARDED', {
      bookingId: b.booking_id,
      journeyState: 'ONBOARD',
      platform: b.assigned_platform,
    });

    res.json({
      valid: true,
      code: 'VALID_TICKET',
      message: found.message,
      ticket: {
        ticketCode: b.ticket_code,
        bookingId: b.booking_id,
        bookingRef: b.booking_ref,
        trainNumber: b.train_number,
        trainName: b.train_name,
        originCode: b.origin_code,
        destinationCode: b.dest_code,
        assignedPlatform: b.assigned_platform,
        boardingGate: found.usedGate,
        journeyState: 'ONBOARD',
        passengers: found.passengers,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/operations/announcements & POST /api/operations/announcements
 */
router.get('/announcements', async (_req, res, next) => {
  try {
    const rows = await query(
      `SELECT oa.*, t.train_number, t.train_name
       FROM operational_announcements oa
       LEFT JOIN schedules s ON s.id = oa.schedule_id
       LEFT JOIN trains t ON t.id = s.train_id
       ORDER BY oa.created_at DESC
       LIMIT 50`
    );
    res.json({
      announcements: rows.rows.map((r) => ({
        id: r.id,
        title: r.title,
        message: r.message,
        announcementType: r.announcement_type,
        scheduleId: r.schedule_id,
        trainNumber: r.train_number,
        trainName: r.train_name,
        stationCode: r.station_code,
        targetAudience: r.target_audience,
        priority: r.priority,
        deliveredCount: r.delivered_count,
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/announcements', async (req, res, next) => {
  try {
    const body = z
      .object({
        title: z.string().min(3).max(160),
        message: z.string().min(5).max(800),
        announcementType: z.enum([
          'PLATFORM_CHANGED',
          'TRAIN_DELAYED',
          'BOARDING_STARTED',
          'BOARDING_GATE',
          'TRAIN_CANCELLED',
          'DESTINATION_APPROACHING',
          'GENERAL',
        ]),
        scheduleId: z.number().int().positive().nullable().optional(),
        stationCode: z.string().max(10).nullable().optional(),
        targetAudience: z.enum([
          'TRAIN_PASSENGERS',
          'STATION_PASSENGERS',
          'PLATFORM_AFFECTED',
          'DELAY_AFFECTED',
        ]),
        priority: z.enum(['NORMAL', 'HIGH', 'CRITICAL']).default('NORMAL'),
      })
      .refine(
        (v) => {
          if (v.targetAudience === 'TRAIN_PASSENGERS') return Boolean(v.scheduleId);
          if (v.targetAudience === 'STATION_PASSENGERS') return Boolean(v.stationCode);
          if (v.targetAudience === 'PLATFORM_AFFECTED') return Boolean(v.scheduleId || v.stationCode);
          return true;
        },
        { message: 'Targeted announcement requires matching train or station selection' }
      )
      .parse(req.body);

    const notifTypeMap: Record<string, NotificationEventType> = {
      PLATFORM_CHANGED: 'PLATFORM_CHANGED',
      TRAIN_DELAYED: 'TRAIN_DELAYED',
      BOARDING_STARTED: 'BOARDING_STARTED',
      BOARDING_GATE: 'BOARDING_STARTED',
      TRAIN_CANCELLED: 'TRAIN_DELAYED',
      DESTINATION_APPROACHING: 'DESTINATION_APPROACHING',
      GENERAL: 'DEPARTURE_REMINDER',
    };

    const result = await withTransaction(async (client) => {
      // Determine strictly matching affected bookings (never broadcast blindly to unrelated users)
      const conditions: string[] = [`b.journey_state NOT IN ('COMPLETED', 'CANCELLED')`];
      const params: unknown[] = [];

      if (body.scheduleId) {
        params.push(body.scheduleId);
        conditions.push(`b.schedule_id = $${params.length}`);
      }
      if (body.stationCode) {
        params.push(body.stationCode.toUpperCase());
        conditions.push(`(orig.code = $${params.length} OR dest.code = $${params.length})`);
      }
      if (body.targetAudience === 'DELAY_AFFECTED') {
        conditions.push(`COALESCE(ss.delay_minutes, 0) > 0`);
      }

      const targetsRes = await client.query<{
        id: string;
        user_id: string;
        schedule_id: number;
        train_id: number;
      }>(
        `SELECT DISTINCT ON (b.user_id, b.id) b.id, b.user_id, b.schedule_id, s.train_id
         FROM bookings b
         JOIN schedules s ON s.id = b.schedule_id
         JOIN stations orig ON orig.id = b.origin_station_id
         JOIN stations dest ON dest.id = b.destination_station_id
         LEFT JOIN simulation_states ss ON ss.schedule_id = b.schedule_id
         WHERE ${conditions.join(' AND ')}`,
        params
      );

      const announcementRes = await client.query<{ id: string; created_at: Date }>(
        `INSERT INTO operational_announcements (
          title, message, announcement_type, schedule_id, station_code, target_audience, priority, created_by_user_id
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        RETURNING id, created_at`,
        [
          body.title.trim(),
          body.message.trim(),
          body.announcementType,
          body.scheduleId ?? null,
          body.stationCode ? body.stationCode.toUpperCase() : null,
          body.targetAudience,
          body.priority,
          req.user!.userId,
        ]
      );
      const announcementId = announcementRes.rows[0].id;

      let deliveredCount = 0;
      for (const target of targetsRes.rows) {
        const created = await createNotification(
          {
            userId: target.user_id,
            bookingId: target.id,
            trainId: target.train_id,
            eventType: notifTypeMap[body.announcementType] ?? 'DEPARTURE_REMINDER',
            title: body.title.trim(),
            body: body.message.trim(),
            metadata: {
              announcementId,
              announcementType: body.announcementType,
              priority: body.priority,
              stationCode: body.stationCode ?? null,
            },
            dedupeKey: `ANNOUNCEMENT:${announcementId}:${target.id}`,
          },
          client
        );
        if (created.created) deliveredCount += 1;
      }

      await client.query(
        `UPDATE operational_announcements SET delivered_count = $2 WHERE id = $1`,
        [announcementId, deliveredCount]
      );

      if (body.scheduleId) {
        const schedTrain = await client.query<{ train_id: number }>(
          'SELECT train_id FROM schedules WHERE id = $1',
          [body.scheduleId]
        );
        if (schedTrain.rowCount && schedTrain.rowCount > 0) {
          await client.query(
            `INSERT INTO simulation_events (schedule_id, train_id, event_type, payload, triggered_by)
             VALUES ($1, $2, $3, $4, $5)`,
            [
              body.scheduleId,
              schedTrain.rows[0].train_id,
              `ANNOUNCEMENT_${body.announcementType}`,
              JSON.stringify({ title: body.title, deliveredCount, priority: body.priority }),
              `OPERATOR:${req.user!.userId}`,
            ]
          );
        }
      }

      return {
        id: announcementId,
        ...body,
        deliveredCount,
        createdAt: announcementRes.rows[0].created_at,
      };
    });

    const io = getSocketServer();
    if (io) {
      io.to('operations').emit('mahsr:event', {
        eventType: 'OPERATIONAL_ANNOUNCEMENT',
        timestamp: new Date().toISOString(),
        payload: { announcement: result },
      });
    }

    res.status(201).json({ announcement: result });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/operations/analytics
 * Server-side PostgreSQL aggregations across all bookings and events (avoids client-side pagination truncation).
 */
router.get('/analytics', async (_req, res, next) => {
  try {
    const [bookingAggRes, bookingRevenueRes, eventAggRes] = await Promise.all([
      query<{ journey_state: string; count: string }>(
        `SELECT journey_state, COUNT(*) as count FROM bookings GROUP BY journey_state`
      ),
      query<{ total_records: string; non_cancelled_count: string; total_revenue_inr: string }>(
        `SELECT
           COUNT(*) as total_records,
           COUNT(*) FILTER (WHERE journey_state != 'CANCELLED') as non_cancelled_count,
           COALESCE(SUM(total_fare_inr) FILTER (WHERE journey_state != 'CANCELLED'), 0) as total_revenue_inr
         FROM bookings`
      ),
      query<{ event_type: string; count: string }>(
        `SELECT event_type, COUNT(*) as count FROM simulation_events GROUP BY event_type`
      ),
    ]);

    const bookingByState: Record<string, number> = {};
    for (const row of bookingAggRes.rows) {
      bookingByState[row.journey_state] = parseInt(row.count, 10);
    }

    const eventCounts: Record<string, number> = {};
    let totalEventsCount = 0;
    for (const row of eventAggRes.rows) {
      const cnt = parseInt(row.count, 10);
      eventCounts[row.event_type] = cnt;
      totalEventsCount += cnt;
    }

    const revRow = bookingRevenueRes.rows[0];
    res.json({
      bookingSummary: {
        totalRecords: parseInt(revRow?.total_records || '0', 10),
        nonCancelledCount: parseInt(revRow?.non_cancelled_count || '0', 10),
        totalRevenueInr: parseInt(revRow?.total_revenue_inr || '0', 10),
        byJourneyState: bookingByState,
      },
      eventSummary: {
        totalEvents: totalEventsCount,
        byEventType: eventCounts,
      },
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/operations/events
 * Operational Event Audit Log
 */
router.get('/events', async (req, res, next) => {
  try {
    const rawScheduleId = req.query.scheduleId !== undefined ? String(req.query.scheduleId).trim() : '';
    if (rawScheduleId && !/^[1-9]\d*$/.test(rawScheduleId)) {
      res.status(400).json({ error: 'Invalid scheduleId query parameter', code: 'INVALID_PARAMETER' });
      return;
    }
    const scheduleId = rawScheduleId ? parseInt(rawScheduleId, 10) : null;
    const eventType = typeof req.query.eventType === 'string' ? req.query.eventType.trim() : '';

    const clauses: string[] = [];
    const params: unknown[] = [];

    if (scheduleId && !Number.isNaN(scheduleId)) {
      params.push(scheduleId);
      clauses.push(`se.schedule_id = $${params.length}`);
    }
    if (eventType && eventType !== 'ALL') {
      params.push(eventType);
      clauses.push(`se.event_type = $${params.length}`);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = await query(
      `SELECT se.id, se.schedule_id, se.train_id, t.train_number, t.train_name,
              se.event_type, se.payload, se.triggered_by, se.created_at
       FROM simulation_events se
       JOIN trains t ON t.id = se.train_id
       ${where}
       ORDER BY se.created_at DESC
       LIMIT 100`,
      params
    );

    res.json({
      events: rows.rows.map((e) => ({
        id: e.id,
        scheduleId: e.schedule_id,
        trainId: e.train_id,
        trainNumber: e.train_number,
        trainName: e.train_name,
        eventType: e.event_type,
        payload: e.payload,
        triggeredBy: e.triggered_by,
        createdAt: e.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

const opsSimStartSchema = z
  .object({
    speedMultiplier: z.number().int().min(1).max(600).optional(),
  })
  .optional()
  .default({});

/**
 * Role-protected Operations Simulator Endpoints (OPERATIONS_ADMIN enforced)
 */
router.post('/simulator/:scheduleId/start', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const body = opsSimStartSchema.parse(req.body);
    const simulation = await trainSimulator.startSimulation(scheduleId, body.speedMultiplier);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/simulator/:scheduleId/pause', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const simulation = await trainSimulator.pauseSimulation(scheduleId);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/simulator/:scheduleId/reset', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const simulation = await trainSimulator.resetSimulation(scheduleId);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/simulator/:scheduleId/speed', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const { speedMultiplier } = z
      .object({ speedMultiplier: z.number().int().min(1).max(600) })
      .parse(req.body);
    const simulation = await trainSimulator.setSpeedMultiplier(scheduleId, speedMultiplier);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/simulator/:scheduleId/open-boarding', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const simulation = await trainSimulator.openBoarding(
      scheduleId,
      `OPERATOR:${req.user!.userId}`
    );
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/simulator/:scheduleId/delay', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const body = z
      .object({
        delayMinutes: z.number().int().min(1).max(180),
        reason: z.string().trim().max(180).optional(),
      })
      .parse(req.body);
    const simulation = await trainSimulator.triggerDelay(
      scheduleId,
      body.delayMinutes,
      body.reason,
      `OPERATOR:${req.user!.userId}`
    );
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

router.post('/simulator/:scheduleId/advance', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const { deltaSimMinutes } = z
      .object({ deltaSimMinutes: z.number().min(0.1).max(300) })
      .parse(req.body);
    const simulation = await trainSimulator.advanceSimulation(scheduleId, deltaSimMinutes);
    res.json({ simulation });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/operations/simulator/:scheduleId/trigger-approach
 * Deterministically advances a train to the APPROACHING phase (~88% of schedule duration)
 * if it is not already there, using the central Train Simulator Engine.
 */
router.post('/simulator/:scheduleId/trigger-approach', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const snap = await trainSimulator.getSnapshot(scheduleId);
    if (!snap) {
      res.status(404).json({ error: 'Schedule simulation not found' });
      return;
    }

    const schedRes = await query<{ duration_minutes: number }>(
      'SELECT duration_minutes FROM schedules WHERE id = $1',
      [scheduleId]
    );
    const totalDur = schedRes.rows[0]?.duration_minutes ?? 127;
    const targetElapsed = Math.round(totalDur * 0.88);
    const delta = Math.max(0.5, targetElapsed - snap.elapsedSimMinutes);

    const updated = await trainSimulator.advanceSimulation(scheduleId, delta);
    res.json({ simulation: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
