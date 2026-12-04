import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../app';
import { pool } from '../db/pool';
import { seedDatabase } from '../db/seed';
import { canTransitionJourneyState } from '../services/journeyState';

const app = createApp();

describe('MAHSR Connect Backend API & Engines', () => {
  let token = '';
  let scheduleId = 0;
  let availableSeatId = 0;
  let secondSeatId = 0;
  let bookingId = '';
  let qrPayload = '';

  before(async () => {
    await seedDatabase();
  });

  after(async () => {
    await pool.end();
  });

  it('GET /health returns connected status', async () => {
    const res = await request(app).get('/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.database, 'connected');
  });

  it('GET /api/stations returns exact 12 NHSRCL corridor stations in order', async () => {
    const res = await request(app).get('/api/stations');
    assert.equal(res.status, 200);
    assert.equal(res.body.stationCount, 12);
    const codes = res.body.stations.map((s: { code: string }) => s.code);
    assert.deepEqual(codes, [
      'MUM',
      'THN',
      'VIR',
      'BSR',
      'VAP',
      'BLM',
      'SRT',
      'BRC',
      'VDD',
      'AND',
      'ADI',
      'SBR',
    ]);
  });

  it('POST /api/auth/guest creates guest passenger and persists preferences', async () => {
    const res = await request(app).post('/api/auth/guest').send({
      fullName: 'Test Passenger',
      preferredLanguage: 'en',
    });
    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    token = res.body.token;

    const prefRes = await request(app)
      .patch('/api/auth/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({
        preferredLanguage: 'gu',
        accessibilityPrefs: { stepFreeRouteOnly: true },
      });
    assert.equal(prefRes.status, 200);
    assert.equal(prefRes.body.user.preferredLanguage, 'gu');
    assert.equal(prefRes.body.user.accessibilityPrefs.stepFreeRouteOnly, true);
  });

  it('GET /api/trains/search rejects same origin and destination and returns directional services', async () => {
    const invalid = await request(app).get('/api/trains/search?from=MUM&to=MUM');
    assert.equal(invalid.status, 400);

    const valid = await request(app).get('/api/trains/search?from=MUM&to=SBR&date=2026-12-20');
    assert.equal(valid.status, 200);
    assert.ok(valid.body.trains.length >= 2);
    scheduleId = valid.body.trains[0].scheduleId;

    const sb = await request(app).get('/api/trains/search?from=SBR&to=MUM&date=2026-12-20');
    assert.equal(sb.status, 200);
    assert.equal(sb.body.query.direction, 'SOUTHBOUND');
    assert.ok(sb.body.trains.length >= 2);
  });

  it('Seat locking, booking persistence, duplicate protection, and QR validation work end-to-end', async () => {
    const seatsRes = await request(app)
      .get(`/api/trains/${scheduleId}/seats?date=2026-12-20`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(seatsRes.status, 200);

    const stdCoach = seatsRes.body.coaches.find((c: { coachCode: string }) => c.coachCode === 'C2');
    const availSeats = stdCoach.seats.filter((s: { status: string }) => s.status === 'AVAILABLE');
    availableSeatId = availSeats[0].id;
    secondSeatId = availSeats[1].id;

    // Lock seat
    const lockRes = await request(app)
      .post('/api/bookings/lock-seats')
      .set('Authorization', `Bearer ${token}`)
      .send({ scheduleId, travelDate: '2026-12-20', seatIds: [availableSeatId] });
    assert.equal(lockRes.status, 200);
    assert.equal(lockRes.body.locked, true);

    // Create booking
    const bookRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        scheduleId,
        originCode: 'MUM',
        destinationCode: 'SBR',
        travelDate: '2026-12-20',
        coachClass: 'STANDARD',
        passengers: [
          {
            fullName: 'Test Passenger',
            age: 29,
            gender: 'MALE',
            idType: 'AADHAAR',
            idLast4: '1234',
            seatId: availableSeatId,
          },
        ],
      });
    assert.equal(bookRes.status, 201);
    bookingId = bookRes.body.booking.id;
    qrPayload = bookRes.body.booking.ticket.qrPayload;
    assert.equal(bookRes.body.booking.journeyState, 'BOOKED');
    assert.ok(qrPayload.includes('MAHSR1.'));

    // Duplicate booking for same seat must be rejected with 409
    const dupRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        scheduleId,
        originCode: 'MUM',
        destinationCode: 'SBR',
        travelDate: '2026-12-20',
        coachClass: 'STANDARD',
        passengers: [
          {
            fullName: 'Second Attempt',
            age: 30,
            gender: 'FEMALE',
            idType: 'AADHAAR',
            idLast4: '5678',
            seatId: availableSeatId,
          },
        ],
      });
    assert.equal(dupRes.status, 409);

    // Validate real QR payload
    const validQr = await request(app).post('/api/tickets/validate').send({ qrPayload });
    assert.equal(validQr.status, 200);
    assert.equal(validQr.body.valid, true);

    // Tampered QR payload must be rejected
    const badQr = await request(app)
      .post('/api/tickets/validate')
      .send({ qrPayload: qrPayload.slice(0, -4) + 'dead' });
    assert.equal(badQr.status, 400);
    assert.equal(badQr.body.valid, false);
  });

  it('Journey State Engine & Simulator lifecycle enforce rules, update platform/ETA, and deduplicate notifications', async () => {
    assert.equal(canTransitionJourneyState('BOOKED', 'ONBOARD'), false);
    assert.equal(canTransitionJourneyState('BOARDING', 'ONBOARD'), true);

    await request(app).post(`/api/simulator/${scheduleId}/reset`);

    // Boarding before boarding opens must fail
    const earlyBoard = await request(app)
      .post(`/api/bookings/${bookingId}/board`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(earlyBoard.status, 409);

    // Platform change updates booking and creates notification
    const platRes = await request(app)
      .post(`/api/simulator/${scheduleId}/platform-change`)
      .send({ newPlatform: 4, newGate: 'G-BKC-4' });
    assert.equal(platRes.status, 200);

    // Open boarding -> booking becomes BOARDING
    const openRes = await request(app).post(`/api/simulator/${scheduleId}/open-boarding`);
    assert.equal(openRes.status, 200);

    const bAfterOpen = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(bAfterOpen.body.booking.assignedPlatform, 4);
    assert.equal(bAfterOpen.body.booking.journeyState, 'BOARDING');

    // Now passenger boards -> ONBOARD
    const boardRes = await request(app)
      .post(`/api/bookings/${bookingId}/board`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(boardRes.status, 200);
    assert.equal(boardRes.body.booking.journeyState, 'ONBOARD');

    // Trigger delay -> updates ETA
    const delayRes = await request(app)
      .post(`/api/simulator/${scheduleId}/delay`)
      .send({ delayMinutes: 10, reason: 'Track inspection' });
    assert.equal(delayRes.status, 200);
    assert.equal(delayRes.body.simulation.delayMinutes, 10);

    // Advance simulation near destination -> APPROACHING -> ARRIVING
    const advApproach = await request(app)
      .post(`/api/simulator/${scheduleId}/advance`)
      .send({ deltaSimMinutes: 118 });
    assert.equal(advApproach.status, 200);
    assert.equal(advApproach.body.simulation.phase, 'APPROACHING');

    // Advance simulation to completion -> ARRIVED -> COMPLETED
    const advComplete = await request(app)
      .post(`/api/simulator/${scheduleId}/advance`)
      .send({ deltaSimMinutes: 30 });
    assert.equal(advComplete.status, 200);
    assert.equal(advComplete.body.simulation.phase, 'ARRIVED');

    const bFinal = await request(app)
      .get(`/api/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(bFinal.body.booking.journeyState, 'COMPLETED');

    // Notifications created without duplicates
    const notifRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(notifRes.status, 200);
    const types = notifRes.body.notifications.map((n: { eventType: string }) => n.eventType);
    assert.ok(types.includes('BOOKING_CONFIRMED'));
    assert.ok(types.includes('PLATFORM_CHANGED'));
    assert.ok(types.includes('BOARDING_STARTED'));
    assert.ok(types.includes('TRAIN_DELAYED'));
    assert.ok(types.includes('DESTINATION_APPROACHING'));
    assert.ok(types.includes('JOURNEY_COMPLETED'));
    // Ensure no duplicate BOARDING_STARTED
    assert.equal(types.filter((t: string) => t === 'BOARDING_STARTED').length, 1);

    assert.ok(secondSeatId > 0);

    // Reset simulator so demo starts clean
    await request(app).post(`/api/simulator/${scheduleId}/reset`);
  });
});
