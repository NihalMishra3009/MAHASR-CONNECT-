import { CORRIDOR_CONSTANTS } from '@pravaha/contracts';
import { query } from '../../db/pool';
import { trainSimulator } from '../virtual-railway-engine';

function parseTimeMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  return (h || 0) * 60 + (m || 0);
}

function createHttpError(message: string, statusCode: number): Error & { statusCode: number } {
  const err = new Error(message) as Error & { statusCode: number };
  err.statusCode = statusCode;
  return err;
}

export class PlatformDispatchService {
  async getPlatforms(rawStationCode?: string) {
    const stationCode =
      rawStationCode && rawStationCode.trim() ? rawStationCode.trim().toUpperCase() : 'MUM';

    const stRes = await query(
      `SELECT id, code, name, short_name, city, state, platform_count, is_underground, default_boarding_gate_prefix
       FROM stations WHERE code = $1`,
      [stationCode]
    );
    if (stRes.rowCount === 0) {
      throw createHttpError(`Station ${stationCode} not found`, 404);
    }
    const station = stRes.rows[0];

    const [platformsRes, stopsRes] = await Promise.all([
      query(
        `SELECT id, platform_number, boarding_gate, status
         FROM platforms WHERE station_id = $1 ORDER BY platform_number ASC`,
        [station.id]
      ),
      query(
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
      ),
    ]);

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

    return {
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
    };
  }

  async assignPlatform(
    body: { scheduleId: number; stationCode: string; newPlatform: number; newGate?: string },
    operatorUserId: string
  ) {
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
      throw createHttpError(`Station ${stationCode} not found`, 404);
    }
    const station = stRes.rows[0];

    if (body.newPlatform > station.platform_count) {
      throw createHttpError(
        `${station.name} only has ${station.platform_count} platforms (requested Platform ${body.newPlatform})`,
        400
      );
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
      throw createHttpError(`Train schedule #${body.scheduleId} does not stop at ${station.name}`, 400);
    }
    const currentStop = stopRes.rows[0];

    if (currentStop.default_platform === body.newPlatform) {
      throw createHttpError(
        `Train ${currentStop.train_number} is already assigned to Platform ${body.newPlatform} at ${station.name}`,
        400
      );
    }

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
      (c) =>
        Math.abs(parseTimeMinutes(c.scheduled_departure) - targetDepMin) <=
        CORRIDOR_CONSTANTS.headwayConflictMinutes
    );
    if (conflict) {
      throw createHttpError(
        `Platform conflict at ${station.name} Platform ${body.newPlatform}: Train ${conflict.train_number} is scheduled at ${conflict.scheduled_departure} (within ${CORRIDOR_CONSTANTS.headwayConflictMinutes} min headway)`,
        409
      );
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
      `OPERATOR:${operatorUserId}`,
      stationCode
    );

    return {
      success: true,
      stationCode,
      scheduleId: body.scheduleId,
      newPlatform: body.newPlatform,
      newGate: resolvedGate,
      simulation,
    };
  }
}

export const platformDispatchService = new PlatformDispatchService();
