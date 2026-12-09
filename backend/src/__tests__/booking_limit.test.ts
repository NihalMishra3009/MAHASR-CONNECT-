import { CORRIDOR_CONSTANTS } from '@pravaha/contracts';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../app';
import { pool, query } from '../db/pool';

const app = createApp();
const isolatedTravelDate = '2032-11-15';

describe('Configurable 12-Passenger Booking Limit & Atomic Seat Allocation', () => {
  let tokenA = '';
  let userIdA = '';
  let tokenB = '';
  let userIdB = '';
  let scheduleId = 0;
  let standardSeatIds: number[] = [];

  before(async () => {
    const guestA = await request(app)
      .post('/api/auth/guest')
      .send({ fullName: 'Limit Test Passenger A', preferredLanguage: 'en' });
    assert.equal(guestA.status, 201);
    tokenA = guestA.body.token;
    userIdA = guestA.body.user.id;

    const guestB = await request(app)
      .post('/api/auth/guest')
      .send({ fullName: 'Limit Test Passenger B', preferredLanguage: 'en' });
    assert.equal(guestB.status, 201);
    tokenB = guestB.body.token;
    userIdB = guestB.body.user.id;

    const search = await request(app)
      .get(`/api/trains/search?from=MUM&to=SBR&date=${isolatedTravelDate}&passengers=12`);
    assert.equal(search.status, 200);
    assert.ok(search.body.trains.length > 0);
    scheduleId = search.body.trains[0].scheduleId;

    const seatMap = await request(app)
      .get(`/api/trains/${scheduleId}/seats?date=${isolatedTravelDate}&from=MUM&to=SBR`);
    assert.equal(seatMap.status, 200);
    const stdCoach = seatMap.body.coaches.find(
      (c: { coachClass: string }) => c.coachClass === 'STANDARD'
    );
    assert.ok(stdCoach && stdCoach.seats.length >= 40);
    standardSeatIds = stdCoach.seats
      .filter((s: { status: string }) => s.status === 'AVAILABLE')
      .map((s: { id: number }) => s.id);
    assert.ok(standardSeatIds.length >= 30);
  });

  after(async () => {
    await query('DELETE FROM bookings WHERE user_id = ANY($1::uuid[])', [[userIdA, userIdB]]);
    await query('DELETE FROM seat_locks WHERE locked_by_user_id = ANY($1::uuid[])', [
      [userIdA, userIdB],
    ]);
    await query(
      "DELETE FROM users WHERE id = ANY($1::uuid[]) OR full_name IN ('Limit Test Passenger A', 'Limit Test Passenger B')",
      [[userIdA, userIdB]]
    );
    await pool.end();
  });

  for (const count of [1, 6, 7, 12]) {
    it(`accepts search, lock, and atomic confirmed booking for ${count} passenger(s)`, async () => {
      assert.equal(CORRIDOR_CONSTANTS.maxPassengersPerBooking, 12);

      const searchRes = await request(app)
        .get(`/api/trains/search?from=MUM&to=SBR&date=${isolatedTravelDate}&passengers=${count}`);
      assert.equal(searchRes.status, 200);

      const offset = count === 1 ? 0 : count === 6 ? 1 : count === 7 ? 7 : 14;
      const picked = standardSeatIds.slice(offset, offset + count);
      assert.equal(picked.length, count);

      const lockRes = await request(app)
        .post('/api/bookings/lock-seats')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          scheduleId,
          travelDate: isolatedTravelDate,
          seatIds: picked,
          originCode: 'MUM',
          destinationCode: 'SBR',
        });
      assert.equal(lockRes.status, 200);
      assert.equal(lockRes.body.locked, true);

      const bookRes = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          scheduleId,
          originCode: 'MUM',
          destinationCode: 'SBR',
          travelDate: isolatedTravelDate,
          coachClass: 'STANDARD',
          idempotencyKey: `limit-test-${count}-${Date.now()}`,
          passengers: picked.map((seatId, idx) => ({
            fullName: `Traveler ${count}-${idx + 1}`,
            age: 26 + idx,
            gender: idx % 2 === 0 ? 'MALE' : 'FEMALE',
            idType: 'AADHAAR',
            idLast4: String(1000 + idx),
            seatId,
            accessibilityNeed: false,
          })),
        });
      assert.equal(bookRes.status, 201);
      assert.equal(bookRes.body.booking.paymentStatus, 'CONFIRMED');
      assert.equal(bookRes.body.booking.passengers.length, count);
    });
  }

  it('rejects 13 passengers and prevents partial seat allocation on conflicting 12-seat group', async () => {
    const search13 = await request(app)
      .get(`/api/trains/search?from=MUM&to=SBR&date=${isolatedTravelDate}&passengers=13`);
    assert.equal(search13.status, 400);

    const tooManySeats = standardSeatIds.slice(26, 39);
    assert.equal(tooManySeats.length, 13);

    const lock13 = await request(app)
      .post('/api/bookings/lock-seats')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        scheduleId,
        travelDate: isolatedTravelDate,
        seatIds: tooManySeats,
        originCode: 'MUM',
        destinationCode: 'SBR',
      });
    assert.equal(lock13.status, 400);

    // Pick 1 already-booked seat from User A + 11 free seats -> User B must fail atomically with 0 partial bookings
    const mixedSeats = [standardSeatIds[0], ...standardSeatIds.slice(26, 37)];
    assert.equal(mixedSeats.length, 12);

    const beforeBookingsB = await request(app)
      .get('/api/bookings')
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(beforeBookingsB.status, 200);
    assert.equal(beforeBookingsB.body.bookings.length, 0);

    const conflictBook = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        scheduleId,
        originCode: 'MUM',
        destinationCode: 'SBR',
        travelDate: isolatedTravelDate,
        coachClass: 'STANDARD',
        idempotencyKey: `limit-conflict-${Date.now()}`,
        passengers: mixedSeats.map((seatId, idx) => ({
          fullName: `Conflict Pax ${idx + 1}`,
          age: 30,
          gender: 'OTHER',
          idType: 'AADHAAR',
          idLast4: '9999',
          seatId,
          accessibilityNeed: false,
        })),
      });
    assert.equal(conflictBook.status, 409);

    const afterBookingsB = await request(app)
      .get('/api/bookings')
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(afterBookingsB.status, 200);
    assert.equal(afterBookingsB.body.bookings.length, 0);
  });
});
