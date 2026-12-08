import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { optionalAuth } from '../middleware/auth';
import { requireIntParam } from '../middleware/validateParams';
import { trainSimulator } from '../services/trainSimulator';

const router = Router();

const searchQuerySchema = z.object({
  from: z.string().min(2).max(10),
  to: z.string().min(2).max(10),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  passengers: z.coerce.number().int().min(1).max(6).default(1),
  serviceType: z.enum(['ALL', 'LIMITED_STOP', 'ALL_STOP', 'EXPRESS_SHUTTLE']).optional(),
});

router.get('/search', async (req, res, next) => {
  try {
    const parsed = searchQuerySchema.parse(req.query);
    const fromCode = parsed.from.toUpperCase();
    const toCode = parsed.to.toUpperCase();
    const travelDate = parsed.date || new Date().toISOString().slice(0, 10);

    if (fromCode === toCode) {
      res.status(400).json({ error: 'Origin and destination stations cannot be the same' });
      return;
    }

    const stationRes = await query<{ id: number; code: string; name: string; sequence_order: number }>(
      `SELECT id, code, name, sequence_order FROM stations WHERE code IN ($1, $2)`,
      [fromCode, toCode]
    );
    const fromSt = stationRes.rows.find((s) => s.code === fromCode);
    const toSt = stationRes.rows.find((s) => s.code === toCode);

    if (!fromSt || !toSt) {
      res.status(404).json({ error: 'Invalid MAHSR station code supplied' });
      return;
    }

    // Determine direction from corridor sequence order
    const direction = toSt.sequence_order > fromSt.sequence_order ? 'NORTHBOUND' : 'SOUTHBOUND';

    const schedulesRes = await query(
      `SELECT
         s.id as schedule_id,
         t.id as train_id,
         t.train_number,
         t.train_name,
         t.service_type,
         t.direction,
         t.max_speed_kmh,
         s.base_fare_standard,
         s.base_fare_executive,
         s.base_fare_business,
         s.is_illustrative,
         ts_from.stop_sequence as from_seq,
         ts_from.scheduled_departure as origin_departure,
         ts_from.departure_offset_min as from_dep_offset,
         ts_from.default_platform as origin_platform,
         ts_from.default_gate as origin_gate,
         ts_from.distance_km as from_km,
         ts_to.stop_sequence as to_seq,
         ts_to.scheduled_arrival as dest_arrival,
         ts_to.arrival_offset_min as to_arr_offset,
         ts_to.distance_km as to_km
       FROM schedules s
       JOIN trains t ON t.id = s.train_id
       JOIN train_stops ts_from ON ts_from.schedule_id = s.id AND ts_from.station_id = $1
       JOIN train_stops ts_to ON ts_to.schedule_id = s.id AND ts_to.station_id = $2
       WHERE t.direction = $3
         AND ts_from.stop_sequence < ts_to.stop_sequence
         AND ($4::text = 'ALL' OR t.service_type = $4)
       ORDER BY ts_from.scheduled_departure ASC`,
      [fromSt.id, toSt.id, direction, parsed.serviceType || 'ALL']
    );

    const results = [];
    for (const row of schedulesRes.rows) {
      const durationMin = Number(row.to_arr_offset) - Number(row.from_dep_offset);
      const segmentKm = Math.max(21, Math.abs(Number(row.to_km) - Number(row.from_km)));
      const distanceRatio = Math.max(0.22, Math.min(1, segmentKm / 508.2));

      // Illustrative fare scaling by distance ratio (rounded to nearest 50 INR)
      const round50 = (v: number) => Math.max(350, Math.round((v * distanceRatio) / 50) * 50);

      // Intermediate stops between from_seq and to_seq
      const stopsRes = await query(
        `SELECT ts.stop_sequence, st.code, st.name, st.short_name,
                ts.scheduled_arrival, ts.scheduled_departure, ts.halt_minutes, ts.default_platform
         FROM train_stops ts
         JOIN stations st ON st.id = ts.station_id
         WHERE ts.schedule_id = $1
           AND ts.stop_sequence >= $2
           AND ts.stop_sequence <= $3
         ORDER BY ts.stop_sequence ASC`,
        [row.schedule_id, row.from_seq, row.to_seq]
      );

      // Seat availability by class for this schedule + date
      const availRes = await query<{
        coach_class: 'BUSINESS' | 'EXECUTIVE' | 'STANDARD';
        total_seats: string;
        booked_seats: string;
      }>(
        `SELECT
           c.coach_class,
           COUNT(se.id) as total_seats,
           COUNT(DISTINCT p.seat_id) FILTER (
             WHERE b.id IS NOT NULL AND b.journey_state != 'CANCELLED'
           ) as booked_seats
         FROM coaches c
         JOIN seats se ON se.coach_id = c.id
         LEFT JOIN passengers p ON p.seat_id = se.id
         LEFT JOIN bookings b ON b.id = p.booking_id AND b.schedule_id = $1 AND b.travel_date = $2::date
         WHERE c.train_id = $3
         GROUP BY c.coach_class`,
        [row.schedule_id, travelDate, row.train_id]
      );

      const classes: Record<string, { fareInr: number; availableSeats: number; totalSeats: number }> = {
        STANDARD: { fareInr: round50(row.base_fare_standard), availableSeats: 0, totalSeats: 0 },
        EXECUTIVE: { fareInr: round50(row.base_fare_executive), availableSeats: 0, totalSeats: 0 },
        BUSINESS: { fareInr: round50(row.base_fare_business), availableSeats: 0, totalSeats: 0 },
      };

      let totalAvailable = 0;
      for (const a of availRes.rows) {
        const total = parseInt(a.total_seats, 10);
        const booked = parseInt(a.booked_seats, 10);
        const avail = Math.max(0, total - booked);
        totalAvailable += avail;
        if (classes[a.coach_class]) {
          classes[a.coach_class].availableSeats = avail;
          classes[a.coach_class].totalSeats = total;
        }
      }

      results.push({
        scheduleId: row.schedule_id,
        trainId: row.train_id,
        trainNumber: row.train_number,
        trainName: row.train_name,
        serviceType: row.service_type,
        direction: row.direction,
        maxSpeedKmh: row.max_speed_kmh,
        travelDate,
        origin: {
          code: fromSt.code,
          name: fromSt.name,
          departureTime: row.origin_departure,
          platform: row.origin_platform,
          gate: row.origin_gate,
        },
        destination: {
          code: toSt.code,
          name: toSt.name,
          arrivalTime: row.dest_arrival,
        },
        durationMinutes: durationMin,
        distanceKm: Number(segmentKm.toFixed(1)),
        intermediateStopsCount: Math.max(0, stopsRes.rows.length - 2),
        stops: stopsRes.rows.map((st) => ({
          stopSequence: st.stop_sequence,
          code: st.code,
          name: st.name,
          shortName: st.short_name,
          arrivalTime: st.scheduled_arrival,
          departureTime: st.scheduled_departure,
          haltMinutes: st.halt_minutes,
          platform: st.default_platform,
        })),
        classes,
        totalAvailableSeats: totalAvailable,
        meetsPassengerCount: totalAvailable >= parsed.passengers,
        isIllustrative: row.is_illustrative,
        disclaimer: 'Illustrative schedule & sample fare for PRAVAHA corridor demonstration.',
      });
    }

    res.json({
      query: { from: fromCode, to: toCode, date: travelDate, passengers: parsed.passengers, direction },
      count: results.length,
      trains: results,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:scheduleId', requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    if (Number.isNaN(scheduleId)) {
      res.status(400).json({ error: 'Invalid scheduleId' });
      return;
    }

    const schedRes = await query(
      `SELECT s.*, t.train_number, t.train_name, t.service_type, t.direction, t.max_speed_kmh, t.total_coaches,
              r.name as route_name, r.total_distance_km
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

    const stopsRes = await query(
      `SELECT ts.stop_sequence, st.id as station_id, st.code, st.name, st.short_name, st.city,
              st.is_underground, ts.scheduled_arrival, ts.scheduled_departure,
              ts.arrival_offset_min, ts.departure_offset_min, ts.default_platform, ts.default_gate,
              ts.halt_minutes, ts.distance_km
       FROM train_stops ts
       JOIN stations st ON st.id = ts.station_id
       WHERE ts.schedule_id = $1
       ORDER BY ts.stop_sequence ASC`,
      [scheduleId]
    );

    const coachesRes = await query(
      `SELECT id, coach_code, coach_class, seat_count, layout_type, position_index
       FROM coaches WHERE train_id = $1 ORDER BY position_index ASC`,
      [s.train_id]
    );

    const sim = await trainSimulator.getSnapshot(scheduleId);

    res.json({
      schedule: {
        scheduleId: s.id,
        trainId: s.train_id,
        trainNumber: s.train_number,
        trainName: s.train_name,
        serviceType: s.service_type,
        direction: s.direction,
        routeName: s.route_name,
        totalDistanceKm: Number(s.total_distance_km),
        maxSpeedKmh: s.max_speed_kmh,
        totalCoaches: s.total_coaches,
        departureTime: s.departure_time_ist,
        arrivalTime: s.arrival_time_ist,
        durationMinutes: s.duration_minutes,
        fares: {
          STANDARD: s.base_fare_standard,
          EXECUTIVE: s.base_fare_executive,
          BUSINESS: s.base_fare_business,
        },
        isIllustrative: s.is_illustrative,
        disclaimer: 'Illustrative timetable and fare figures — not official NHSRCL operating schedules.',
        stops: stopsRes.rows.map((r) => ({
          stopSequence: r.stop_sequence,
          stationId: r.station_id,
          code: r.code,
          name: r.name,
          shortName: r.short_name,
          city: r.city,
          isUnderground: r.is_underground,
          scheduledArrival: r.scheduled_arrival,
          scheduledDeparture: r.scheduled_departure,
          arrivalOffsetMin: r.arrival_offset_min,
          departureOffsetMin: r.departure_offset_min,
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
          layoutType: c.layout_type,
          positionIndex: c.position_index,
        })),
        simulation: sim,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:scheduleId/seats', optionalAuth, requireIntParam('scheduleId'), async (req, res, next) => {
  try {
    const scheduleId = parseInt(String(req.params.scheduleId), 10);
    const travelDate =
      (typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : new Date().toISOString().slice(0, 10));

    const schedRes = await query<{ train_id: number }>(
      'SELECT train_id FROM schedules WHERE id = $1',
      [scheduleId]
    );
    if (schedRes.rowCount === 0) {
      res.status(404).json({ error: 'Schedule not found' });
      return;
    }
    const trainId = schedRes.rows[0].train_id;

    // Clean expired locks first
    await query('DELETE FROM seat_locks WHERE expires_at <= NOW()');

    const coachesRes = await query(
      `SELECT id, coach_code, coach_class, seat_count, layout_type, position_index
       FROM coaches WHERE train_id = $1 ORDER BY position_index ASC`,
      [trainId]
    );

    const seatsRes = await query(
      `SELECT
         se.id,
         se.coach_id,
         se.seat_number,
         se.row_num,
         se.col_letter,
         se.seat_type,
         se.is_accessible,
         EXISTS (
           SELECT 1 FROM passengers p
           JOIN bookings b ON b.id = p.booking_id
           WHERE p.seat_id = se.id
             AND b.schedule_id = $1
             AND b.travel_date = $2::date
             AND b.journey_state != 'CANCELLED'
         ) as is_booked,
         sl.locked_by_user_id,
         sl.expires_at
       FROM seats se
       JOIN coaches c ON c.id = se.coach_id
       LEFT JOIN seat_locks sl ON sl.seat_id = se.id
         AND sl.schedule_id = $1
         AND sl.travel_date = $2::date
         AND sl.expires_at > NOW()
       WHERE c.train_id = $3
       ORDER BY c.position_index ASC, se.row_num ASC, se.col_letter ASC`,
      [scheduleId, travelDate, trainId]
    );

    const currentUserId = req.user?.userId;
    const seatsByCoach = new Map<number, unknown[]>();
    for (const row of seatsRes.rows) {
      const lockedByOther =
        Boolean(row.locked_by_user_id) && row.locked_by_user_id !== currentUserId;
      const status = row.is_booked || lockedByOther ? 'OCCUPIED' : 'AVAILABLE';
      const list = seatsByCoach.get(row.coach_id) ?? [];
      list.push({
        id: row.id,
        seatNumber: row.seat_number,
        rowNum: row.row_num,
        colLetter: row.col_letter,
        seatType: row.seat_type,
        isAccessible: row.is_accessible,
        status,
        lockedByMe: Boolean(row.locked_by_user_id) && row.locked_by_user_id === currentUserId,
      });
      seatsByCoach.set(row.coach_id, list);
    }

    res.json({
      scheduleId,
      travelDate,
      coaches: coachesRes.rows.map((c) => ({
        id: c.id,
        coachCode: c.coach_code,
        coachClass: c.coach_class,
        seatCount: c.seat_count,
        layoutType: c.layout_type,
        positionIndex: c.position_index,
        seats: seatsByCoach.get(c.id) ?? [],
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
