import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { requireAuth, requireOperations } from '../middleware/auth';
import { requireUuidParam } from '../middleware/validateParams';
import { emitOperationsEvent, emitUserEvent } from '../realtime/socketServer';
import { transitionBookingState } from '../services/journeyState';
import { createNotification } from '../services/notificationService';
import { createSignedQrTicket } from '../services/qrTicket';
import { trainSimulator } from '../services/trainSimulator';

const router = Router();

const lockSeatsSchema = z.object({
  scheduleId: z.number().int().positive(),
  travelDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  seatIds: z.array(z.number().int().positive()).min(1).max(6),
});

const createBookingSchema = z.object({
  scheduleId: z.number().int().positive(),
  originCode: z.string().min(2).max(10),
  destinationCode: z.string().min(2).max(10),
  travelDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  coachClass: z.enum(['BUSINESS', 'EXECUTIVE', 'STANDARD']),
  passengers: z
    .array(
      z.object({
        fullName: z.string().min(2).max(120),
        age: z.number().int().min(1).max(120),
        gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
        idType: z.enum(['AADHAAR', 'PASSPORT', 'PAN', 'DRIVING_LICENSE']).default('AADHAAR'),
        idLast4: z.string().regex(/^\d{4}$/).default('0000'),
        seatId: z.number().int().positive(),
        accessibilityNeed: z.boolean().default(false),
      })
    )
    .min(1)
    .max(6),
});

function generateBookingRef(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'MH';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

async function fetchBookingDetail(bookingId: string, userId?: string) {
  const bRes = await query(
    `SELECT
       b.*,
       t.id as train_id, t.train_number, t.train_name, t.service_type, t.direction,
       orig.code as origin_code, orig.name as origin_name, orig.city as origin_city,
       dest.code as destination_code, dest.name as destination_name, dest.city as destination_city,
       ts_from.scheduled_departure as departure_time,
       ts_from.departure_offset_min as from_dep_offset,
       ts_to.scheduled_arrival as arrival_time,
       ts_to.arrival_offset_min as to_arr_offset,
       tk.id as ticket_id, tk.ticket_code, tk.qr_payload, tk.qr_signature, tk.status as ticket_status, tk.issued_at
     FROM bookings b
     JOIN schedules s ON s.id = b.schedule_id
     JOIN trains t ON t.id = s.train_id
     JOIN stations orig ON orig.id = b.origin_station_id
     JOIN stations dest ON dest.id = b.destination_station_id
     JOIN train_stops ts_from ON ts_from.schedule_id = b.schedule_id AND ts_from.station_id = b.origin_station_id
     JOIN train_stops ts_to ON ts_to.schedule_id = b.schedule_id AND ts_to.station_id = b.destination_station_id
     LEFT JOIN tickets tk ON tk.booking_id = b.id
     WHERE b.id = $1 ${userId ? 'AND b.user_id = $2' : ''}`,
    userId ? [bookingId, userId] : [bookingId]
  );

  if (bRes.rowCount === 0) return null;
  const r = bRes.rows[0];

  const paxRes = await query(
    `SELECT p.*, c.position_index as coach_position
     FROM passengers p
     JOIN seats se ON se.id = p.seat_id
     JOIN coaches c ON c.id = se.coach_id
     WHERE p.booking_id = $1
     ORDER BY p.coach_code ASC, p.seat_number ASC`,
    [bookingId]
  );

  const historyRes = await query(
    `SELECT from_state, to_state, reason, triggered_by, created_at
     FROM journey_state_history
     WHERE booking_id = $1
     ORDER BY created_at ASC`,
    [bookingId]
  );

  const sim = await trainSimulator.getSnapshot(r.schedule_id);

  return {
    id: r.id,
    bookingRef: r.booking_ref,
    userId: r.user_id,
    scheduleId: r.schedule_id,
    trainId: r.train_id,
    trainNumber: r.train_number,
    trainName: r.train_name,
    serviceType: r.service_type,
    direction: r.direction,
    travelDate: typeof r.travel_date === 'string' ? r.travel_date.slice(0, 10) : r.travel_date.toISOString().slice(0, 10),
    origin: {
      code: r.origin_code,
      name: r.origin_name,
      city: r.origin_city,
      departureTime: r.departure_time,
    },
    destination: {
      code: r.destination_code,
      name: r.destination_name,
      city: r.destination_city,
      arrivalTime: r.arrival_time,
    },
    durationMinutes: Number(r.to_arr_offset) - Number(r.from_dep_offset),
    coachClass: r.coach_class,
    journeyState: r.journey_state,
    totalFareInr: r.total_fare_inr,
    fareBreakdown: r.fare_breakdown,
    assignedPlatform: r.assigned_platform,
    boardingGate: r.boarding_gate,
    boardingStatus: sim?.boardingStatus ?? r.boarding_status,
    paymentStatus: r.payment_status,
    assistanceRequested: r.assistance_requested,
    assistanceNote: r.assistance_note,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    passengers: paxRes.rows.map((p) => ({
      id: p.id,
      fullName: p.full_name,
      age: p.age,
      gender: p.gender,
      idType: p.id_type,
      idLast4: p.id_last4,
      seatId: p.seat_id,
      coachCode: p.coach_code,
      coachPosition: p.coach_position,
      seatNumber: p.seat_number,
      passengerFareInr: p.passenger_fare_inr,
      accessibilityNeed: p.accessibility_need,
    })),
    ticket: r.ticket_id
      ? {
          id: r.ticket_id,
          ticketCode: r.ticket_code,
          qrPayload: r.qr_payload,
          qrSignature: r.qr_signature,
          status: r.ticket_status,
          issuedAt: r.issued_at,
        }
      : null,
    journeyHistory: historyRes.rows.map((h) => ({
      fromState: h.from_state,
      toState: h.to_state,
      reason: h.reason,
      triggeredBy: h.triggered_by,
      createdAt: h.created_at,
    })),
    simulation: sim,
  };
}

router.post('/lock-seats', requireAuth, async (req, res, next) => {
  try {
    const body = lockSeatsSchema.parse(req.body);
    const userId = req.user!.userId;

    await withTransaction(async (client) => {
      await client.query('DELETE FROM seat_locks WHERE expires_at <= NOW()');

      // Check existing bookings for these seats
      const booked = await client.query<{ seat_number: string }>(
        `SELECT se.seat_number
         FROM passengers p
         JOIN bookings b ON b.id = p.booking_id
         JOIN seats se ON se.id = p.seat_id
         WHERE b.schedule_id = $1
           AND b.travel_date = $2::date
           AND b.journey_state != 'CANCELLED'
           AND p.seat_id = ANY($3::int[])`,
        [body.scheduleId, body.travelDate, body.seatIds]
      );
      if (booked.rowCount && booked.rowCount > 0) {
        const err = new Error(
          `Seat(s) already occupied: ${booked.rows.map((r) => r.seat_number).join(', ')}`
        ) as Error & { statusCode?: number };
        err.statusCode = 409;
        throw err;
      }

      // Check locks by other users
      const locked = await client.query<{ seat_id: number }>(
        `SELECT seat_id FROM seat_locks
         WHERE schedule_id = $1 AND travel_date = $2::date
           AND seat_id = ANY($3::int[])
           AND locked_by_user_id != $4
           AND expires_at > NOW()`,
        [body.scheduleId, body.travelDate, body.seatIds, userId]
      );
      if (locked.rowCount && locked.rowCount > 0) {
        const err = new Error('One or more selected seats are currently held by another passenger') as Error & {
          statusCode?: number;
        };
        err.statusCode = 409;
        throw err;
      }

      // Release previous locks by this user for this schedule/date and lock the new selection for 5 minutes
      await client.query(
        `DELETE FROM seat_locks
         WHERE schedule_id = $1 AND travel_date = $2::date AND locked_by_user_id = $3`,
        [body.scheduleId, body.travelDate, userId]
      );

      for (const seatId of body.seatIds) {
        await client.query(
          `INSERT INTO seat_locks (schedule_id, travel_date, seat_id, locked_by_user_id, expires_at)
           VALUES ($1, $2::date, $3, $4, NOW() + INTERVAL '5 minutes')
           ON CONFLICT (schedule_id, travel_date, seat_id)
           DO UPDATE SET locked_by_user_id = EXCLUDED.locked_by_user_id, expires_at = EXCLUDED.expires_at`,
          [body.scheduleId, body.travelDate, seatId, userId]
        );
      }
    });

    res.json({
      locked: true,
      seatIds: body.seatIds,
      expiresInSeconds: 300,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const body = createBookingSchema.parse(req.body);
    const userId = req.user!.userId;
    const originCode = body.originCode.toUpperCase();
    const destCode = body.destinationCode.toUpperCase();

    if (originCode === destCode) {
      res.status(400).json({ error: 'Origin and destination cannot be the same' });
      return;
    }

    const seatIds = body.passengers.map((p) => p.seatId);
    if (new Set(seatIds).size !== seatIds.length) {
      res.status(400).json({ error: 'Duplicate seat assignments in passenger list' });
      return;
    }

    const bookingId = await withTransaction(async (client) => {
      // Lock schedule row to serialize concurrent booking writes for this schedule
      const schedRes = await client.query<{
        id: number;
        train_id: number;
        train_number: string;
        train_name: string;
        base_fare_standard: number;
        base_fare_executive: number;
        base_fare_business: number;
      }>(
        `SELECT s.id, s.train_id, t.train_number, t.train_name,
                s.base_fare_standard, s.base_fare_executive, s.base_fare_business
         FROM schedules s
         JOIN trains t ON t.id = s.train_id
         WHERE s.id = $1 FOR UPDATE`,
        [body.scheduleId]
      );
      if (schedRes.rowCount === 0) {
        const err = new Error('Schedule not found') as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }
      const sched = schedRes.rows[0];

      // Validate origin & destination stops on this schedule
      const stopsRes = await client.query<{
        station_id: number;
        code: string;
        stop_sequence: number;
        default_platform: number;
        default_gate: string;
        distance_km: string;
      }>(
        `SELECT ts.station_id, st.code, ts.stop_sequence, ts.default_platform, ts.default_gate, ts.distance_km
         FROM train_stops ts
         JOIN stations st ON st.id = ts.station_id
         WHERE ts.schedule_id = $1 AND st.code IN ($2, $3)`,
        [body.scheduleId, originCode, destCode]
      );
      const fromStop = stopsRes.rows.find((s) => s.code === originCode);
      const toStop = stopsRes.rows.find((s) => s.code === destCode);
      if (!fromStop || !toStop || fromStop.stop_sequence >= toStop.stop_sequence) {
        const err = new Error('Selected train does not operate between these stations in this direction') as Error & {
          statusCode?: number;
        };
        err.statusCode = 400;
        throw err;
      }

      // Clean expired locks
      await client.query('DELETE FROM seat_locks WHERE expires_at <= NOW()');

      // Verify seats exist on this train and match seats metadata
      const seatInfoRes = await client.query<{
        seat_id: number;
        coach_code: string;
        coach_class: 'BUSINESS' | 'EXECUTIVE' | 'STANDARD';
        seat_number: string;
      }>(
        `SELECT se.id as seat_id, c.coach_code, c.coach_class, se.seat_number
         FROM seats se
         JOIN coaches c ON c.id = se.coach_id
         WHERE c.train_id = $1 AND se.id = ANY($2::int[])`,
        [sched.train_id, seatIds]
      );
      if (seatInfoRes.rowCount !== seatIds.length) {
        const err = new Error('One or more selected seats do not belong to this train') as Error & {
          statusCode?: number;
        };
        err.statusCode = 400;
        throw err;
      }
      const seatMap = new Map(seatInfoRes.rows.map((s) => [s.seat_id, s]));

      // Verify none are already booked
      const alreadyBooked = await client.query<{ seat_number: string }>(
        `SELECT se.seat_number
         FROM passengers p
         JOIN bookings b ON b.id = p.booking_id
         JOIN seats se ON se.id = p.seat_id
         WHERE b.schedule_id = $1
           AND b.travel_date = $2::date
           AND b.journey_state != 'CANCELLED'
           AND p.seat_id = ANY($3::int[])`,
        [body.scheduleId, body.travelDate, seatIds]
      );
      if (alreadyBooked.rowCount && alreadyBooked.rowCount > 0) {
        const err = new Error(
          `Seat(s) already booked: ${alreadyBooked.rows.map((r) => r.seat_number).join(', ')}`
        ) as Error & { statusCode?: number };
        err.statusCode = 409;
        throw err;
      }

      // Verify none are locked by another user
      const lockedOther = await client.query<{ seat_id: number }>(
        `SELECT seat_id FROM seat_locks
         WHERE schedule_id = $1 AND travel_date = $2::date
           AND seat_id = ANY($3::int[])
           AND locked_by_user_id != $4
           AND expires_at > NOW()`,
        [body.scheduleId, body.travelDate, seatIds, userId]
      );
      if (lockedOther.rowCount && lockedOther.rowCount > 0) {
        const err = new Error('One or more seats are locked by another passenger') as Error & {
          statusCode?: number;
        };
        err.statusCode = 409;
        throw err;
      }

      // Compute illustrative segment fare
      const segmentKm = Math.max(21, Math.abs(Number(toStop.distance_km) - Number(fromStop.distance_km)));
      const distanceRatio = Math.max(0.22, Math.min(1, segmentKm / 508.2));
      const fareByClass = {
        STANDARD: sched.base_fare_standard,
        EXECUTIVE: sched.base_fare_executive,
        BUSINESS: sched.base_fare_business,
      };
      const perSeatFare = (cls: 'BUSINESS' | 'EXECUTIVE' | 'STANDARD') =>
        Math.max(350, Math.round((fareByClass[cls] * distanceRatio) / 50) * 50);

      let baseTotal = 0;
      const seatFares = body.passengers.map((p) => {
        const info = seatMap.get(p.seatId)!;
        const fare = perSeatFare(info.coach_class);
        baseTotal += fare;
        return { passenger: p, info, fare };
      });

      const convenienceFee = 45 * body.passengers.length;
      const gstInr = Math.round(baseTotal * 0.05);
      const totalFareInr = baseTotal + convenienceFee + gstInr;

      const simState = await client.query<{ active_platform: number; boarding_status: string }>(
        `SELECT active_platform, boarding_status FROM simulation_states WHERE schedule_id = $1`,
        [body.scheduleId]
      );
      const assignedPlatform = fromStop.default_platform;
      const boardingGate = `${fromStop.default_gate.split('-').slice(0, 2).join('-')}-${assignedPlatform}`;
      const boardingStatus = simState.rows[0]?.boarding_status ?? 'NOT_STARTED';

      const bookingRef = generateBookingRef();
      const bRes = await client.query<{ id: string }>(
        `INSERT INTO bookings (
          booking_ref, user_id, schedule_id, origin_station_id, destination_station_id,
          travel_date, coach_class, journey_state, total_fare_inr, fare_breakdown,
          assigned_platform, boarding_gate, boarding_status, payment_status
        ) VALUES ($1,$2,$3,$4,$5,$6::date,$7,'BOOKED',$8,$9,$10,$11,$12,'CONFIRMED')
        RETURNING id`,
        [
          bookingRef,
          userId,
          body.scheduleId,
          fromStop.station_id,
          toStop.station_id,
          body.travelDate,
          body.coachClass,
          totalFareInr,
          JSON.stringify({
            baseFareTotal: baseTotal,
            convenienceFee,
            gstInr,
            totalFareInr,
            isIllustrative: true,
          }),
          assignedPlatform,
          boardingGate,
          boardingStatus,
        ]
      );
      const newBookingId = bRes.rows[0].id;

      const seatLabels: string[] = [];
      for (const item of seatFares) {
        seatLabels.push(`${item.info.coach_code}-${item.info.seat_number}`);
        await client.query(
          `INSERT INTO passengers (
            booking_id, full_name, age, gender, id_type, id_last4,
            seat_id, coach_code, seat_number, passenger_fare_inr, accessibility_need
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [
            newBookingId,
            item.passenger.fullName.trim(),
            item.passenger.age,
            item.passenger.gender,
            item.passenger.idType,
            item.passenger.idLast4,
            item.passenger.seatId,
            item.info.coach_code,
            item.info.seat_number,
            item.fare,
            item.passenger.accessibilityNeed,
          ]
        );
      }

      // Release locks for these seats
      await client.query(
        `DELETE FROM seat_locks
         WHERE schedule_id = $1 AND travel_date = $2::date AND seat_id = ANY($3::int[])`,
        [body.scheduleId, body.travelDate, seatIds]
      );

      // Generate cryptographic QR Ticket
      const ticketCode = `TKT-${bookingRef}`;
      const issuedAt = new Date().toISOString();
      const { qrPayload, qrSignature } = createSignedQrTicket({
        v: 1,
        ticketCode,
        bookingRef,
        trainNumber: sched.train_number,
        originCode,
        destinationCode: destCode,
        travelDate: body.travelDate,
        seats: seatLabels,
        issuedAt,
      });

      await client.query(
        `INSERT INTO tickets (booking_id, ticket_code, qr_payload, qr_signature, status, issued_at)
         VALUES ($1, $2, $3, $4, 'VALID', $5)`,
        [newBookingId, ticketCode, qrPayload, qrSignature, issuedAt]
      );

      // Initial journey state history
      await client.query(
        `INSERT INTO journey_state_history (booking_id, from_state, to_state, reason, triggered_by)
         VALUES ($1, NULL, 'BOOKED', 'Booking confirmed & QR ticket issued', 'PASSENGER')`,
        [newBookingId]
      );

      // Notification
      await createNotification(
        {
          userId,
          bookingId: newBookingId,
          trainId: sched.train_id,
          eventType: 'BOOKING_CONFIRMED',
          title: `Booking Confirmed • ${bookingRef}`,
          body: `Your seats (${seatLabels.join(', ')}) on Train ${sched.train_number} (${originCode} → ${destCode}) are confirmed.`,
          metadata: {
            bookingRef,
            trainNumber: sched.train_number,
            originCode,
            destCode,
            seats: seatLabels,
          },
          dedupeKey: `BOOKING_CONFIRMED:${newBookingId}`,
        },
        client
      );

      return newBookingId;
    });

    const detail = await fetchBookingDetail(bookingId, userId);
    res.status(201).json({ booking: detail });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const listRes = await query<{ id: string }>(
      `SELECT id FROM bookings WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.user!.userId]
    );
    const bookings = [];
    for (const row of listRes.rows) {
      const detail = await fetchBookingDetail(row.id, req.user!.userId);
      if (detail) bookings.push(detail);
    }
    res.json({ bookings });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, requireUuidParam('id'), async (req, res, next) => {
  try {
    const detail = await fetchBookingDetail(String(req.params.id), req.user!.userId);
    if (!detail) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    res.json({ booking: detail });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/arrive-station', requireAuth, requireUuidParam('id'), async (req, res, next) => {
  try {
    const bookingId = String(req.params.id);
    const userId = req.user!.userId;
    const own = await query('SELECT id FROM bookings WHERE id = $1 AND user_id = $2', [
      bookingId,
      userId,
    ]);
    if (own.rowCount === 0) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }

    await withTransaction(async (client) => {
      await transitionBookingState(
        client,
        bookingId,
        'AT_STATION',
        'Passenger arrived at origin station concourse',
        'PASSENGER'
      );
    });

    const detail = await fetchBookingDetail(bookingId, userId);
    emitUserEvent(userId, 'BOOKING_UPDATED', { booking: detail });
    res.json({ booking: detail });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/board', requireAuth, requireOperations, requireUuidParam('id'), async (req, res, next) => {
  try {
    const bookingId = String(req.params.id);

    const result = await withTransaction(async (client) => {
      const bRes = await client.query<{
        id: string;
        user_id: string;
        schedule_id: number;
        journey_state: string;
        assigned_platform: number;
        boarding_gate: string;
        boarding_status: string;
        sim_boarding_status: string;
        train_id: number;
        train_number: string;
      }>(
        `SELECT b.id, b.user_id, b.schedule_id, b.journey_state, b.assigned_platform, b.boarding_gate, b.boarding_status,
                ss.boarding_status as sim_boarding_status, t.id as train_id, t.train_number
         FROM bookings b
         JOIN schedules s ON s.id = b.schedule_id
         JOIN trains t ON t.id = s.train_id
         LEFT JOIN simulation_states ss ON ss.schedule_id = b.schedule_id
         WHERE b.id = $1
         FOR UPDATE OF b`,
        [bookingId]
      );

      if (bRes.rowCount === 0) {
        const err = new Error('Booking not found') as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }

      const b = bRes.rows[0];
      const effectiveBoardingStatus = b.sim_boarding_status || b.boarding_status;

      if (effectiveBoardingStatus === 'NOT_STARTED') {
        const err = new Error(
          'Boarding has not opened yet for this train. Open boarding first in Operations Control.'
        ) as Error & { statusCode?: number };
        err.statusCode = 409;
        throw err;
      }

      // If still BOOKED or AT_STATION while sim boarding is OPEN, transition through BOARDING first
      if (b.journey_state === 'BOOKED' || b.journey_state === 'AT_STATION') {
        await transitionBookingState(
          client,
          bookingId,
          'BOARDING',
          'Gate boarding active for passenger',
          'BOARDING_GATE'
        );
      }

      await transitionBookingState(
        client,
        bookingId,
        'ONBOARD',
        `Boarded via Platform ${b.assigned_platform}, Gate ${b.boarding_gate}`,
        `OPERATOR:${req.user!.userId}`
      );

      await client.query(
        `UPDATE bookings SET boarding_status = 'COMPLETED', updated_at = NOW() WHERE id = $1`,
        [bookingId]
      );

      const ticketRes = await client.query<{ id: string }>(
        `SELECT id FROM tickets WHERE booking_id = $1`,
        [bookingId]
      );
      if (ticketRes.rowCount && ticketRes.rowCount > 0) {
        await client.query(
          `INSERT INTO boarding_records (booking_id, ticket_id, gate_scanned, platform_used, verified_by)
           VALUES ($1, $2, $3, $4, $5)`,
          [bookingId, ticketRes.rows[0].id, b.boarding_gate, b.assigned_platform, `OPS_GATE:${req.user!.userId}`]
        );
      }

      return b;
    });

    const detail = await fetchBookingDetail(bookingId, result.user_id);
    emitOperationsEvent(
      'PASSENGER_BOARDED',
      {
        bookingId,
        scheduleId: result.schedule_id,
        platform: result.assigned_platform,
      },
      result.schedule_id
    );
    emitUserEvent(result.user_id, 'PASSENGER_BOARDED', { booking: detail });

    res.json({ booking: detail });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', requireAuth, requireUuidParam('id'), async (req, res, next) => {
  try {
    const bookingId = String(req.params.id);
    const userId = req.user!.userId;

    await withTransaction(async (client) => {
      const own = await client.query('SELECT id FROM bookings WHERE id = $1 AND user_id = $2', [
        bookingId,
        userId,
      ]);
      if (own.rowCount === 0) {
        const err = new Error('Booking not found') as Error & { statusCode?: number };
        err.statusCode = 404;
        throw err;
      }

      await transitionBookingState(
        client,
        bookingId,
        'CANCELLED',
        'Cancelled by passenger',
        'PASSENGER'
      );

      await client.query(
        `UPDATE tickets SET status = 'CANCELLED' WHERE booking_id = $1`,
        [bookingId]
      );
    });

    const detail = await fetchBookingDetail(bookingId, userId);
    emitUserEvent(userId, 'BOOKING_UPDATED', { booking: detail });
    res.json({ booking: detail });
  } catch (err) {
    next(err);
  }
});

const assistanceSchema = z.object({
  note: z.string().trim().min(1).max(240).optional(),
});

router.post('/:id/assistance', requireAuth, requireUuidParam('id'), async (req, res, next) => {
  try {
    const bookingId = String(req.params.id);
    const userId = req.user!.userId;
    const body = assistanceSchema.parse(req.body ?? {});
    const note = body.note || 'Wheelchair & step-free escort requested';

    const updated = await query(
      `UPDATE bookings
       SET assistance_requested = TRUE, assistance_note = $3, updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [bookingId, userId, note]
    );
    if (updated.rowCount === 0) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }

    const detail = await fetchBookingDetail(bookingId, userId);
    res.json({ booking: detail });
  } catch (err) {
    next(err);
  }
});

export default router;
