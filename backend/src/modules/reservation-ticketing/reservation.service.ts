import crypto from 'crypto';
import {
  CoachClass,
  computeBookingFareBreakdown,
  computeCoachClassFareInr,
  computeDistanceRatio,
  computeSegmentKm,
  CORRIDOR_CONSTANTS,
  UserRole,
} from '@pravaha/contracts';
import { query, withTransaction } from '../../db/pool';
import { emitOperationsEvent, emitUserEvent } from '../../realtime/socketServer';
import { transitionBookingState } from '../journey-lifecycle';
import { createNotification } from '../communication';
import { trainSimulator } from '../virtual-railway-engine';
import { createSignedQrTicket, verifySignedQrTicket } from './qrTicket';
import { HydratedBookingRow, reservationRepository } from './reservation.repository';

function createHttpError(message: string, statusCode: number): Error & { statusCode: number } {
  const err = new Error(message) as Error & { statusCode: number };
  err.statusCode = statusCode;
  return err;
}

function generateBookingRef(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'MH';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

function serializeHydratedBooking(r: HydratedBookingRow, sim: Awaited<ReturnType<typeof trainSimulator.getSnapshot>>) {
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
    travelDate:
      typeof r.travel_date === 'string'
        ? r.travel_date.slice(0, 10)
        : r.travel_date.toISOString().slice(0, 10),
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
    passengers: r.passengers ?? [],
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
    journeyHistory: r.journey_history ?? [],
    simulation: sim,
  };
}

export class ReservationService {
  async lockSeats(userId: string, payload: { scheduleId: number; travelDate: string; seatIds: number[] }) {
    await withTransaction(async (client) => {
      await reservationRepository.purgeExpiredLocks(client);

      const bookedSeats = await reservationRepository.findBookedSeatNumbers(
        client,
        payload.scheduleId,
        payload.travelDate,
        payload.seatIds
      );
      if (bookedSeats.length > 0) {
        throw createHttpError(`Seat(s) already occupied: ${bookedSeats.join(', ')}`, 409);
      }

      const lockedByOthers = await reservationRepository.findOtherUserLockedSeats(
        client,
        payload.scheduleId,
        payload.travelDate,
        payload.seatIds,
        userId
      );
      if (lockedByOthers.length > 0) {
        throw createHttpError('One or more selected seats are currently held by another passenger', 409);
      }

      await reservationRepository.replaceUserSeatLocks(
        client,
        payload.scheduleId,
        payload.travelDate,
        payload.seatIds,
        userId
      );
    });

    return {
      locked: true,
      seatIds: payload.seatIds,
      expiresInSeconds: CORRIDOR_CONSTANTS.seatLockTtlMinutes * 60,
    };
  }

  async createBooking(
    userId: string,
    payload: {
      scheduleId: number;
      originCode: string;
      destinationCode: string;
      travelDate: string;
      coachClass: CoachClass;
      passengers: Array<{
        fullName: string;
        age: number;
        gender: 'MALE' | 'FEMALE' | 'OTHER';
        idType: 'AADHAAR' | 'PASSPORT' | 'PAN' | 'DRIVING_LICENSE';
        idLast4: string;
        seatId: number;
        accessibilityNeed: boolean;
      }>;
    }
  ) {
    const originCode = payload.originCode.toUpperCase();
    const destCode = payload.destinationCode.toUpperCase();

    if (originCode === destCode) {
      throw createHttpError('Origin and destination cannot be the same', 400);
    }

    const seatIds = payload.passengers.map((p) => p.seatId);
    if (new Set(seatIds).size !== seatIds.length) {
      throw createHttpError('Duplicate seat assignments in passenger list', 400);
    }

    const bookingId = await withTransaction(async (client) => {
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
        [payload.scheduleId]
      );
      if (schedRes.rowCount === 0) {
        throw createHttpError('Schedule not found', 404);
      }
      const sched = schedRes.rows[0];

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
        [payload.scheduleId, originCode, destCode]
      );
      const fromStop = stopsRes.rows.find((s) => s.code === originCode);
      const toStop = stopsRes.rows.find((s) => s.code === destCode);
      if (!fromStop || !toStop || fromStop.stop_sequence >= toStop.stop_sequence) {
        throw createHttpError('Selected train does not operate between these stations in this direction', 400);
      }

      await reservationRepository.purgeExpiredLocks(client);

      const seatInfoRes = await client.query<{
        seat_id: number;
        coach_code: string;
        coach_class: CoachClass;
        seat_number: string;
      }>(
        `SELECT se.id as seat_id, c.coach_code, c.coach_class, se.seat_number
         FROM seats se
         JOIN coaches c ON c.id = se.coach_id
         WHERE c.train_id = $1 AND se.id = ANY($2::int[])`,
        [sched.train_id, seatIds]
      );
      if (seatInfoRes.rowCount !== seatIds.length) {
        throw createHttpError('One or more selected seats do not belong to this train', 400);
      }
      const seatMap = new Map(seatInfoRes.rows.map((s) => [s.seat_id, s]));

      const bookedSeats = await reservationRepository.findBookedSeatNumbers(
        client,
        payload.scheduleId,
        payload.travelDate,
        seatIds
      );
      if (bookedSeats.length > 0) {
        throw createHttpError(`Seat(s) already booked: ${bookedSeats.join(', ')}`, 409);
      }

      const lockedOther = await reservationRepository.findOtherUserLockedSeats(
        client,
        payload.scheduleId,
        payload.travelDate,
        seatIds,
        userId
      );
      if (lockedOther.length > 0) {
        throw createHttpError('One or more seats are locked by another passenger', 409);
      }

      const segmentKm = computeSegmentKm(Number(fromStop.distance_km), Number(toStop.distance_km));
      const distanceRatio = computeDistanceRatio(segmentKm);
      const fareByClass: Record<CoachClass, number> = {
        STANDARD: sched.base_fare_standard,
        EXECUTIVE: sched.base_fare_executive,
        BUSINESS: sched.base_fare_business,
      };

      const seatFares = payload.passengers.map((p) => {
        const info = seatMap.get(p.seatId)!;
        const fare = computeCoachClassFareInr(fareByClass[info.coach_class], distanceRatio);
        return { passenger: p, info, fare };
      });
      const fareBreakdown = computeBookingFareBreakdown(seatFares.map((s) => s.fare));

      const simState = await client.query<{ active_platform: number; boarding_status: string }>(
        `SELECT active_platform, boarding_status FROM simulation_states WHERE schedule_id = $1`,
        [payload.scheduleId]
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
          payload.scheduleId,
          fromStop.station_id,
          toStop.station_id,
          payload.travelDate,
          payload.coachClass,
          fareBreakdown.totalFareInr,
          JSON.stringify(fareBreakdown),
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

      await client.query(
        `DELETE FROM seat_locks
         WHERE schedule_id = $1 AND travel_date = $2::date AND seat_id = ANY($3::int[])`,
        [payload.scheduleId, payload.travelDate, seatIds]
      );

      const ticketCode = `TKT-${bookingRef}`;
      const issuedAt = new Date().toISOString();
      const { qrPayload, qrSignature } = createSignedQrTicket({
        v: 1,
        ticketCode,
        bookingRef,
        trainNumber: sched.train_number,
        originCode,
        destinationCode: destCode,
        travelDate: payload.travelDate,
        seats: seatLabels,
        issuedAt,
      });

      await client.query(
        `INSERT INTO tickets (booking_id, ticket_code, qr_payload, qr_signature, status, issued_at)
         VALUES ($1, $2, $3, $4, 'VALID', $5)`,
        [newBookingId, ticketCode, qrPayload, qrSignature, issuedAt]
      );

      await client.query(
        `INSERT INTO journey_state_history (booking_id, from_state, to_state, reason, triggered_by)
         VALUES ($1, NULL, 'BOOKED', 'Booking confirmed & QR ticket issued', 'PASSENGER')`,
        [newBookingId]
      );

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

    return this.getBookingDetail(bookingId, userId);
  }

  async listUserBookings(userId: string) {
    const rows = await reservationRepository.findHydratedBookingsByUser(userId);
    const scheduleIds = Array.from(new Set(rows.map((r) => r.schedule_id)));
    const simEntries = await Promise.all(
      scheduleIds.map(async (sid) => [sid, await trainSimulator.getSnapshot(sid)] as const)
    );
    const simMap = new Map(simEntries);
    return rows.map((r) => serializeHydratedBooking(r, simMap.get(r.schedule_id) ?? null));
  }

  async getBookingDetail(bookingId: string, userId?: string) {
    const row = await reservationRepository.findHydratedBookingById(bookingId, userId);
    if (!row) return null;
    const sim = await trainSimulator.getSnapshot(row.schedule_id);
    return serializeHydratedBooking(row, sim);
  }

  async arriveAtStation(bookingId: string, userId: string) {
    const own = await query('SELECT id FROM bookings WHERE id = $1 AND user_id = $2', [bookingId, userId]);
    if (own.rowCount === 0) return null;

    await withTransaction(async (client) => {
      await transitionBookingState(
        client,
        bookingId,
        'AT_STATION',
        'Passenger arrived at origin station concourse',
        'PASSENGER'
      );
    });

    const detail = await this.getBookingDetail(bookingId, userId);
    emitUserEvent(userId, 'BOOKING_UPDATED', { booking: detail });
    return detail;
  }

  async boardBooking(bookingId: string, operatorUserId: string) {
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
        throw createHttpError('Booking not found', 404);
      }

      const b = bRes.rows[0];
      const effectiveBoardingStatus = b.sim_boarding_status || b.boarding_status;
      if (effectiveBoardingStatus === 'NOT_STARTED') {
        throw createHttpError(
          'Boarding has not opened yet for this train. Open boarding first in Operations Control.',
          409
        );
      }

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
        `OPERATOR:${operatorUserId}`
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
          [bookingId, ticketRes.rows[0].id, b.boarding_gate, b.assigned_platform, `OPS_GATE:${operatorUserId}`]
        );
      }

      return b;
    });

    const detail = await this.getBookingDetail(bookingId, result.user_id);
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
    return detail;
  }

  async cancelBooking(bookingId: string, userId: string) {
    await withTransaction(async (client) => {
      const own = await client.query('SELECT id FROM bookings WHERE id = $1 AND user_id = $2', [
        bookingId,
        userId,
      ]);
      if (own.rowCount === 0) {
        throw createHttpError('Booking not found', 404);
      }

      await transitionBookingState(
        client,
        bookingId,
        'CANCELLED',
        'Cancelled by passenger',
        'PASSENGER'
      );

      await client.query(`UPDATE tickets SET status = 'CANCELLED' WHERE booking_id = $1`, [bookingId]);
    });

    const detail = await this.getBookingDetail(bookingId, userId);
    emitUserEvent(userId, 'BOOKING_UPDATED', { booking: detail });
    return detail;
  }

  async requestAssistance(bookingId: string, userId: string, note?: string) {
    const resolvedNote = note || 'Wheelchair & step-free escort requested';
    const updated = await query(
      `UPDATE bookings
       SET assistance_requested = TRUE, assistance_note = $3, updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [bookingId, userId, resolvedNote]
    );
    if (updated.rowCount === 0) return null;
    return this.getBookingDetail(bookingId, userId);
  }

  async getTicketForBooking(bookingId: string, userId: string) {
    const found = await reservationRepository.findTicketWithBookingByBookingId(bookingId, userId);
    if (!found) return null;
    const { row: r, passengers } = found;
    return {
      id: r.id,
      ticketCode: r.ticket_code,
      bookingId: r.booking_id,
      bookingRef: r.booking_ref,
      qrPayload: r.qr_payload,
      qrSignature: r.qr_signature,
      status: r.status,
      journeyState: r.journey_state,
      trainNumber: r.train_number,
      trainName: r.train_name,
      originCode: r.origin_code,
      originName: r.origin_name,
      departureTime: r.departure_time,
      destinationCode: r.destination_code,
      destinationName: r.destination_name,
      arrivalTime: r.arrival_time,
      travelDate:
        typeof r.travel_date === 'string'
          ? r.travel_date.slice(0, 10)
          : r.travel_date.toISOString().slice(0, 10),
      assignedPlatform: r.assigned_platform,
      boardingGate: r.boarding_gate,
      boardingStatus: r.boarding_status,
      passengers: passengers.map((p) => ({
        fullName: p.full_name,
        coachCode: p.coach_code,
        seatNumber: p.seat_number,
        age: p.age,
        gender: p.gender,
      })),
    };
  }

  async verifyTicketReadOnly(qrPayload: string, caller: { userId: string; role: UserRole }) {
    const sigCheck = verifySignedQrTicket(qrPayload);
    if (!sigCheck.valid || !sigCheck.data) {
      return {
        status: 400,
        body: {
          valid: false,
          code: sigCheck.tampered ? 'TAMPERED_TICKET' : 'INVALID_TICKET',
          reason: sigCheck.reason || 'Invalid QR ticket',
        },
      };
    }

    const row = await reservationRepository.findTicketByCodeForVerification(sigCheck.data.ticketCode);
    if (!row) {
      return {
        status: 404,
        body: {
          valid: false,
          code: 'INVALID_TICKET',
          reason: 'Ticket not found in PRAVAHA registry',
        },
      };
    }

    if (caller.role !== 'OPERATIONS_ADMIN' && row.user_id !== caller.userId) {
      return {
        status: 403,
        body: {
          valid: false,
          code: 'FORBIDDEN',
          error: 'You do not have permission to verify this ticket',
        },
      };
    }

    if (row.qr_signature !== sigCheck.signature) {
      return {
        status: 400,
        body: {
          valid: false,
          code: 'TAMPERED_TICKET',
          reason: 'Tampered QR ticket: signature mismatch',
        },
      };
    }

    if (row.status === 'CANCELLED' || row.journey_state === 'CANCELLED') {
      return {
        status: 409,
        body: {
          valid: false,
          code: 'CANCELLED_BOOKING',
          reason: 'Ticket has been cancelled',
          ticketStatus: row.status,
        },
      };
    }

    return {
      status: 200,
      body: {
        valid: true,
        readOnly: true,
        ticket: {
          ticketCode: row.ticket_code,
          bookingId: row.booking_id,
          bookingRef: row.booking_ref,
          status: row.status,
          journeyState: row.journey_state,
          trainNumber: row.train_number,
          trainName: row.train_name,
          assignedPlatform: row.assigned_platform,
          boardingGate: row.boarding_gate,
          claims: sigCheck.data,
        },
      },
    };
  }
}

export const reservationService = new ReservationService();
