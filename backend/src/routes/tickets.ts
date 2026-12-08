import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { requireUuidParam } from '../middleware/validateParams';
import { verifySignedQrTicket } from '../services/qrTicket';

const router = Router();

const validateSchema = z.object({
  qrPayload: z.string().min(10),
});

router.get('/booking/:bookingId', requireAuth, requireUuidParam('bookingId'), async (req, res, next) => {
  try {
    const bookingId = String(req.params.bookingId);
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
      [bookingId, req.user!.userId]
    );

    if (resDb.rowCount === 0) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }

    const r = resDb.rows[0];
    const pax = await query(
      `SELECT full_name, coach_code, seat_number, age, gender FROM passengers WHERE booking_id = $1`,
      [bookingId]
    );

    res.json({
      ticket: {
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
        travelDate: typeof r.travel_date === 'string' ? r.travel_date.slice(0, 10) : r.travel_date.toISOString().slice(0, 10),
        assignedPlatform: r.assigned_platform,
        boardingGate: r.boarding_gate,
        boardingStatus: r.boarding_status,
        passengers: pax.rows.map((p) => ({
          fullName: p.full_name,
          coachCode: p.coach_code,
          seatNumber: p.seat_number,
          age: p.age,
          gender: p.gender,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/validate', requireAuth, async (req, res, next) => {
  try {
    const body = validateSchema.parse(req.body);
    const sigCheck = verifySignedQrTicket(body.qrPayload);

    if (!sigCheck.valid || !sigCheck.data) {
      res.status(400).json({
        valid: false,
        code: sigCheck.tampered ? 'TAMPERED_TICKET' : 'INVALID_TICKET',
        reason: sigCheck.reason || 'Invalid QR ticket',
      });
      return;
    }

    const dbRes = await query(
      `SELECT tk.id, tk.ticket_code, tk.status, tk.qr_signature,
              b.id as booking_id, b.user_id, b.booking_ref, b.journey_state, b.assigned_platform, b.boarding_gate,
              t.train_number, t.train_name
       FROM tickets tk
       JOIN bookings b ON b.id = tk.booking_id
       JOIN schedules s ON s.id = b.schedule_id
       JOIN trains t ON t.id = s.train_id
       WHERE tk.ticket_code = $1`,
      [sigCheck.data.ticketCode]
    );

    if (dbRes.rowCount === 0) {
      res.status(404).json({
        valid: false,
        code: 'INVALID_TICKET',
        reason: 'Ticket not found in PRAVAHA registry',
      });
      return;
    }

    const row = dbRes.rows[0];
    if (req.user!.role !== 'OPERATIONS_ADMIN' && row.user_id !== req.user!.userId) {
      res.status(403).json({
        valid: false,
        code: 'FORBIDDEN',
        error: 'You do not have permission to verify this ticket',
      });
      return;
    }

    if (row.qr_signature !== sigCheck.signature) {
      res.status(400).json({
        valid: false,
        code: 'TAMPERED_TICKET',
        reason: 'Tampered QR ticket: signature mismatch',
      });
      return;
    }

    if (row.status === 'CANCELLED' || row.journey_state === 'CANCELLED') {
      res.status(409).json({
        valid: false,
        code: 'CANCELLED_BOOKING',
        reason: 'Ticket has been cancelled',
        ticketStatus: row.status,
      });
      return;
    }

    // Read-only signature verification: validated_at is mutated exclusively by operator gate scan
    res.json({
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
    });
  } catch (err) {
    next(err);
  }
});

export default router;
