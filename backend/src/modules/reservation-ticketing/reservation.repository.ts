import { CoachClass } from '@pravaha/contracts';
import { PoolClient } from 'pg';
import { query } from '../../db/pool';

export interface HydratedBookingRow {
  id: string;
  booking_ref: string;
  user_id: string;
  schedule_id: number;
  origin_station_id: number;
  destination_station_id: number;
  travel_date: string | Date;
  coach_class: CoachClass;
  journey_state: string;
  total_fare_inr: number;
  fare_breakdown: unknown;
  assigned_platform: number;
  boarding_gate: string;
  boarding_status: string;
  payment_status: string;
  assistance_requested: boolean;
  assistance_note: string | null;
  created_at: Date;
  updated_at: Date;
  train_id: number;
  train_number: string;
  train_name: string;
  service_type: string;
  direction: string;
  origin_code: string;
  origin_name: string;
  origin_city: string;
  destination_code: string;
  destination_name: string;
  destination_city: string;
  departure_time: string;
  from_dep_offset: number;
  arrival_time: string;
  to_arr_offset: number;
  ticket_id: string | null;
  ticket_code: string | null;
  qr_payload: string | null;
  qr_signature: string | null;
  ticket_status: string | null;
  issued_at: Date | null;
  passengers: Array<Record<string, unknown>> | null;
  journey_history: Array<Record<string, unknown>> | null;
}

const BOOKING_AGGREGATE_SQL = `
  SELECT
    b.*,
    t.id as train_id, t.train_number, t.train_name, t.service_type, t.direction,
    orig.code as origin_code, orig.name as origin_name, orig.city as origin_city,
    dest.code as destination_code, dest.name as destination_name, dest.city as destination_city,
    ts_from.scheduled_departure as departure_time,
    ts_from.departure_offset_min as from_dep_offset,
    ts_to.scheduled_arrival as arrival_time,
    ts_to.arrival_offset_min as to_arr_offset,
    tk.id as ticket_id, tk.ticket_code, tk.qr_payload, tk.qr_signature, tk.status as ticket_status, tk.issued_at,
    COALESCE((
      SELECT json_agg(
        json_build_object(
          'id', p.id,
          'fullName', p.full_name,
          'age', p.age,
          'gender', p.gender,
          'idType', p.id_type,
          'idLast4', p.id_last4,
          'seatId', p.seat_id,
          'coachCode', p.coach_code,
          'coachPosition', c.position_index,
          'seatNumber', p.seat_number,
          'passengerFareInr', p.passenger_fare_inr,
          'accessibilityNeed', p.accessibility_need
        )
        ORDER BY p.coach_code ASC, p.seat_number ASC
      )
      FROM passengers p
      JOIN seats se ON se.id = p.seat_id
      JOIN coaches c ON c.id = se.coach_id
      WHERE p.booking_id = b.id
    ), '[]'::json) as passengers,
    COALESCE((
      SELECT json_agg(
        json_build_object(
          'fromState', jsh.from_state,
          'toState', jsh.to_state,
          'reason', jsh.reason,
          'triggeredBy', jsh.triggered_by,
          'createdAt', jsh.created_at
        )
        ORDER BY jsh.created_at ASC
      )
      FROM journey_state_history jsh
      WHERE jsh.booking_id = b.id
    ), '[]'::json) as journey_history
  FROM bookings b
  JOIN schedules s ON s.id = b.schedule_id
  JOIN trains t ON t.id = s.train_id
  JOIN stations orig ON orig.id = b.origin_station_id
  JOIN stations dest ON dest.id = b.destination_station_id
  JOIN train_stops ts_from ON ts_from.schedule_id = b.schedule_id AND ts_from.station_id = b.origin_station_id
  JOIN train_stops ts_to ON ts_to.schedule_id = b.schedule_id AND ts_to.station_id = b.destination_station_id
  LEFT JOIN tickets tk ON tk.booking_id = b.id
`;

export class ReservationRepository {
  async findHydratedBookingsByUser(userId: string): Promise<HydratedBookingRow[]> {
    const res = await query<HydratedBookingRow>(
      `${BOOKING_AGGREGATE_SQL}
       WHERE b.user_id = $1
       ORDER BY b.created_at DESC`,
      [userId]
    );
    return res.rows;
  }

  async findHydratedBookingById(bookingId: string, userId?: string): Promise<HydratedBookingRow | null> {
    const res = await query<HydratedBookingRow>(
      `${BOOKING_AGGREGATE_SQL}
       WHERE b.id = $1 ${userId ? 'AND b.user_id = $2' : ''}`,
      userId ? [bookingId, userId] : [bookingId]
    );
    return res.rowCount ? res.rows[0] : null;
  }

  async purgeExpiredLocks(client: PoolClient): Promise<void> {
    await client.query('DELETE FROM seat_locks WHERE expires_at <= NOW()');
  }

  async findBookedSeatNumbers(
    client: PoolClient,
    scheduleId: number,
    travelDate: string,
    seatIds: number[]
  ): Promise<string[]> {
    const booked = await client.query<{ seat_number: string }>(
      `SELECT se.seat_number
       FROM passengers p
       JOIN bookings b ON b.id = p.booking_id
       JOIN seats se ON se.id = p.seat_id
       WHERE b.schedule_id = $1
         AND b.travel_date = $2::date
         AND b.journey_state != 'CANCELLED'
         AND p.seat_id = ANY($3::int[])`,
      [scheduleId, travelDate, seatIds]
    );
    return booked.rows.map((r) => r.seat_number);
  }

  async findOtherUserLockedSeats(
    client: PoolClient,
    scheduleId: number,
    travelDate: string,
    seatIds: number[],
    userId: string
  ): Promise<number[]> {
    const locked = await client.query<{ seat_id: number }>(
      `SELECT seat_id FROM seat_locks
       WHERE schedule_id = $1 AND travel_date = $2::date
         AND seat_id = ANY($3::int[])
         AND locked_by_user_id != $4
         AND expires_at > NOW()`,
      [scheduleId, travelDate, seatIds, userId]
    );
    return locked.rows.map((r) => r.seat_id);
  }

  async replaceUserSeatLocks(
    client: PoolClient,
    scheduleId: number,
    travelDate: string,
    seatIds: number[],
    userId: string
  ): Promise<void> {
    await client.query(
      `DELETE FROM seat_locks
       WHERE schedule_id = $1 AND travel_date = $2::date AND locked_by_user_id = $3`,
      [scheduleId, travelDate, userId]
    );

    for (const seatId of seatIds) {
      await client.query(
        `INSERT INTO seat_locks (schedule_id, travel_date, seat_id, locked_by_user_id, expires_at)
         VALUES ($1, $2::date, $3, $4, NOW() + INTERVAL '5 minutes')
         ON CONFLICT (schedule_id, travel_date, seat_id)
         DO UPDATE SET locked_by_user_id = EXCLUDED.locked_by_user_id, expires_at = EXCLUDED.expires_at`,
        [scheduleId, travelDate, seatId, userId]
      );
    }
  }

  async findTicketWithBookingByBookingId(bookingId: string, userId: string) {
    const resDb = await query(
      `SELECT
         tk.*,
         b.booking_ref, b.journey_state, b.assigned_platform, b.boarding_gate, b.boarding_status, b.travel_date,
         t.train_number, t.train_name,
         orig.code as origin_code, orig.name as origin_name, ts_from.scheduled_departure as departure_time,
         dest.code as destination_code, dest.name as destination_name, ts_to.scheduled_arrival as arrival_time
       FROM tickets tk
       JOIN bookings b ON b.id = tk.booking_id
       JOIN schedules s ON s.id = b.schedule_id
       JOIN trains t ON t.id = s.train_id
       JOIN stations orig ON orig.id = b.origin_station_id
       JOIN stations dest ON dest.id = b.destination_station_id
       JOIN train_stops ts_from ON ts_from.schedule_id = b.schedule_id AND ts_from.station_id = b.origin_station_id
       JOIN train_stops ts_to ON ts_to.schedule_id = b.schedule_id AND ts_to.station_id = b.destination_station_id
       WHERE tk.booking_id = $1 AND b.user_id = $2`,
      [bookingId, userId]
    );
    if (resDb.rowCount === 0) return null;

    const pax = await query(
      `SELECT full_name, coach_code, seat_number, age, gender FROM passengers WHERE booking_id = $1`,
      [bookingId]
    );
    return { row: resDb.rows[0], passengers: pax.rows };
  }

  async findTicketByCodeForVerification(ticketCode: string) {
    const dbRes = await query(
      `SELECT tk.id, tk.ticket_code, tk.status, tk.qr_signature,
              b.id as booking_id, b.user_id, b.booking_ref, b.journey_state, b.assigned_platform, b.boarding_gate,
              t.train_number, t.train_name
       FROM tickets tk
       JOIN bookings b ON b.id = tk.booking_id
       JOIN schedules s ON s.id = b.schedule_id
       JOIN trains t ON t.id = s.train_id
       WHERE tk.ticket_code = $1`,
      [ticketCode]
    );
    return dbRes.rowCount ? dbRes.rows[0] : null;
  }
}

export const reservationRepository = new ReservationRepository();
