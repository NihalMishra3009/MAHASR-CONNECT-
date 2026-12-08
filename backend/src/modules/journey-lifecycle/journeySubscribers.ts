import { JourneyState } from '@pravaha/contracts';
import { domainEventBus, DispatchedDomainEvent } from '../../realtime/domainEventBus';
import { enqueueOutboxEvent } from '../../realtime/outbox';
import { createNotification } from '../communication';
import { transitionBookingState } from './journeyState';

let registered = false;

/**
 * Registers idempotent post-commit DomainEventBus consumers owned by JourneyLifecycle.
 * Keeps `virtual-railway-engine` decoupled from bookings, tickets, and notifications.
 */
export function ensureJourneyLifecycleConsumersRegistered(): void {
  if (registered) return;
  registered = true;

  domainEventBus.registerConsumer(
    'journey-lifecycle-subscriber',
    [
      'RAILWAY_BOARDING_WINDOW_CHANGED',
      'RAILWAY_PLATFORM_REASSIGNED',
      'RAILWAY_RUN_DELAY_UPDATED',
      'RAILWAY_RUN_STOP_APPROACHING',
      'RAILWAY_RUN_STOP_ARRIVED',
    ],
    async (event: DispatchedDomainEvent, client) => {
      const p = event.payload;
      const trainRunId = Number(p.trainRunId);
      const scheduleId = Number(p.scheduleId);
      const trainId = Number(p.trainId);
      const trainNumber = String(p.trainNumber ?? '');
      const trainName = String(p.trainName ?? '');
      const resetEpoch = Number(p.sandboxResetCount ?? 0);

      if (!Number.isFinite(trainRunId) || trainRunId <= 0) return;

      if (event.eventType === 'RAILWAY_BOARDING_WINDOW_CHANGED') {
        const windowStatus = String(p.windowStatus);
        const stopSequence = Number(p.stopSequence ?? 1);
        const platform = Number(p.platform ?? 1);
        const gate = String(p.gate ?? `G-${platform}`);
        const stationCode = String(p.stationCode ?? '');

        if (windowStatus !== 'OPEN' && windowStatus !== 'CLOSING_SOON') return;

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
           WHERE train_run_id = $1
             AND COALESCE(origin_stop_sequence, 1) = $2
             AND journey_state IN ('BOOKED', 'AT_STATION')
           FOR UPDATE`,
          [trainRunId, stopSequence]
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
            `Boarding gates opened at ${stationCode || 'origin'}`,
            String(p.triggeredBy ?? 'RAILWAY_ENGINE')
          );

          await createNotification(
            {
              userId: b.user_id,
              bookingId: b.id,
              trainId,
              eventType: 'BOARDING_STARTED',
              title: `Boarding Open • Train ${trainNumber}`,
              body: `Platform ${b.assigned_platform} (${b.boarding_gate}) is now open for boarding. Keep your QR ticket ready.`,
              metadata: {
                scheduleId,
                trainRunId,
                bookingRef: b.booking_ref,
                trainNumber,
                stationCode,
                platform: b.assigned_platform,
                gate: b.boarding_gate,
              },
              dedupeKey: `BOARDING_STARTED:${trainRunId}:${resetEpoch}:${b.id}`,
            },
            client
          );

          await enqueueOutboxEvent(client, {
            aggregateType: 'BOOKING',
            aggregateId: b.id,
            eventType: 'BOOKING_UPDATED',
            targetRooms: [`user:${b.user_id}`],
            payload: {
              bookingId: b.id,
              userId: b.user_id,
              trainRunId,
              scheduleId,
              journeyState: 'BOARDING',
              boardingStatus: 'OPEN',
              platform,
              gate,
            },
          });
        }
        return;
      }

      if (event.eventType === 'RAILWAY_PLATFORM_REASSIGNED') {
        const stopSequence = p.stopSequence !== undefined ? Number(p.stopSequence) : null;
        const stationCode = typeof p.stationCode === 'string' ? p.stationCode.toUpperCase() : null;
        const newPlatform = Number(p.newPlatform);
        const newGate = typeof p.newGate === 'string' ? p.newGate : undefined;

        const bookings = await client.query<{
          id: string;
          user_id: string;
          booking_ref: string;
          gate_prefix: string;
        }>(
          `SELECT b.id, b.user_id, b.booking_ref, st.default_boarding_gate_prefix as gate_prefix
           FROM bookings b
           JOIN stations st ON st.id = b.origin_station_id
           WHERE b.train_run_id = $1
             AND b.journey_state NOT IN ('ONBOARD', 'ARRIVING', 'COMPLETED', 'CANCELLED')
             AND ($2::int IS NULL OR b.origin_stop_sequence = $2)
             AND ($3::text IS NULL OR st.code = $3)
           FOR UPDATE OF b`,
          [trainRunId, stopSequence, stationCode]
        );

        for (const b of bookings.rows) {
          const resolvedGate = newGate || `${b.gate_prefix}-${newPlatform}`;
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
              trainId,
              eventType: 'PLATFORM_CHANGED',
              title: `Platform Changed → Platform ${newPlatform}`,
              body: `Train ${trainNumber} now departs from Platform ${newPlatform} (Gate ${resolvedGate}). Station navigation has been updated.`,
              metadata: {
                scheduleId,
                trainRunId,
                bookingRef: b.booking_ref,
                trainNumber,
                stationCode,
                newPlatform,
                newGate: resolvedGate,
              },
              dedupeKey: `PLATFORM_CHANGED:${trainRunId}:${resetEpoch}:${b.id}:PF${newPlatform}:${resolvedGate}`,
            },
            client
          );

          await enqueueOutboxEvent(client, {
            aggregateType: 'BOOKING',
            aggregateId: b.id,
            eventType: 'BOOKING_UPDATED',
            targetRooms: [`user:${b.user_id}`],
            payload: {
              bookingId: b.id,
              userId: b.user_id,
              trainRunId,
              scheduleId,
              assignedPlatform: newPlatform,
              boardingGate: resolvedGate,
            },
          });
        }
        return;
      }

      if (event.eventType === 'RAILWAY_RUN_DELAY_UPDATED') {
        const delayMinutes = Number(p.delayMinutes ?? 0);
        const reason = String(p.reason ?? 'Operational speed restriction');
        const etaDestinationMin = Number(p.etaDestinationMin ?? 0);

        const bookings = await client.query<{
          id: string;
          user_id: string;
          booking_ref: string;
        }>(
          `SELECT id, user_id, booking_ref
           FROM bookings
           WHERE train_run_id = $1 AND journey_state NOT IN ('COMPLETED', 'CANCELLED')`,
          [trainRunId]
        );

        for (const b of bookings.rows) {
          await createNotification(
            {
              userId: b.user_id,
              bookingId: b.id,
              trainId,
              eventType: 'TRAIN_DELAYED',
              title: `Schedule Update • +${delayMinutes} min Delay`,
              body: `Train ${trainNumber} (${trainName}) is running ${delayMinutes} min behind schedule. Reason: ${reason}.`,
              metadata: {
                scheduleId,
                trainRunId,
                trainNumber,
                trainName,
                delayMinutes,
                reason,
                etaDestinationMin,
              },
              dedupeKey: `TRAIN_DELAYED:${trainRunId}:${resetEpoch}:${b.id}:${delayMinutes}`,
            },
            client
          );
        }
        return;
      }

      if (event.eventType === 'RAILWAY_RUN_STOP_APPROACHING') {
        const stopSequence = Number(p.stopSequence);
        const stationCode = String(p.stationCode ?? '');
        const stationName = String(p.stationName ?? stationCode);
        const etaMin = Number(p.etaMin ?? 5);

        // Passenger-specific destination proximity: only bookings alighting at THIS stopSequence transition to ARRIVING!
        const onboardBookings = await client.query<{
          id: string;
          user_id: string;
        }>(
          `SELECT id, user_id
           FROM bookings
           WHERE train_run_id = $1
             AND destination_stop_sequence = $2
             AND journey_state = 'ONBOARD'
           FOR UPDATE`,
          [trainRunId, stopSequence]
        );

        for (const b of onboardBookings.rows) {
          await transitionBookingState(
            client,
            b.id,
            'ARRIVING',
            `Approaching destination ${stationName}`,
            'JOURNEY_LIFECYCLE'
          );

          await createNotification(
            {
              userId: b.user_id,
              bookingId: b.id,
              trainId,
              eventType: 'DESTINATION_APPROACHING',
              title: `Approaching ${stationName}`,
              body: `Train ${trainNumber} will arrive at ${stationName} in ~${Math.max(1, Math.round(etaMin))} min. Please prepare your belongings.`,
              metadata: {
                scheduleId,
                trainRunId,
                trainNumber,
                destCode: stationCode,
                destName: stationName,
                stopSequence,
                etaDestinationMin: etaMin,
              },
              dedupeKey: `DESTINATION_APPROACHING:${trainRunId}:${resetEpoch}:${b.id}`,
            },
            client
          );

          await enqueueOutboxEvent(client, {
            aggregateType: 'BOOKING',
            aggregateId: b.id,
            eventType: 'BOOKING_UPDATED',
            targetRooms: [`user:${b.user_id}`],
            payload: {
              bookingId: b.id,
              userId: b.user_id,
              trainRunId,
              scheduleId,
              journeyState: 'ARRIVING',
              stationCode,
            },
          });
        }
        return;
      }

      if (event.eventType === 'RAILWAY_RUN_STOP_ARRIVED') {
        const stopSequence = Number(p.stopSequence);
        const stationCode = String(p.stationCode ?? '');
        const stationName = String(p.stationName ?? stationCode);

        // Passenger-specific completion: only passengers whose destination is THIS stop complete here!
        const activeBookings = await client.query<{
          id: string;
          user_id: string;
        }>(
          `SELECT id, user_id
           FROM bookings
           WHERE train_run_id = $1
             AND destination_stop_sequence = $2
             AND journey_state IN ('ONBOARD', 'ARRIVING')
           FOR UPDATE`,
          [trainRunId, stopSequence]
        );

        for (const b of activeBookings.rows) {
          await transitionBookingState(
            client,
            b.id,
            'COMPLETED',
            `Train arrived at ${stationName}`,
            'JOURNEY_LIFECYCLE'
          );
          await client.query(
            `UPDATE tickets SET status = 'USED' WHERE booking_id = $1 AND status = 'VALID'`,
            [b.id]
          );

          await createNotification(
            {
              userId: b.user_id,
              bookingId: b.id,
              trainId,
              eventType: 'JOURNEY_COMPLETED',
              title: `Arrived at ${stationName}`,
              body: `Thank you for riding PRAVAHA on Train ${trainNumber}. Your journey to ${stationName} is now complete.`,
              metadata: {
                scheduleId,
                trainRunId,
                trainNumber,
                destCode: stationCode,
                destName: stationName,
                stopSequence,
              },
              dedupeKey: `JOURNEY_COMPLETED:${trainRunId}:${resetEpoch}:${b.id}`,
            },
            client
          );

          await enqueueOutboxEvent(client, {
            aggregateType: 'BOOKING',
            aggregateId: b.id,
            eventType: 'BOOKING_UPDATED',
            targetRooms: [`user:${b.user_id}`],
            payload: {
              bookingId: b.id,
              userId: b.user_id,
              trainRunId,
              scheduleId,
              journeyState: 'COMPLETED',
              stationCode,
            },
          });
        }
      }
    }
  );
}
