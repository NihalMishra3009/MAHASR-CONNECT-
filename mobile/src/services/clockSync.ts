import type { SimulationClockDto } from '@pravaha/contracts';
import type { SimulationStateSnapshot } from '../types/models';

export function formatClockIst(simMinutesSinceMidnight?: number | null): string {
  if (simMinutesSinceMidnight === null || simMinutesSinceMidnight === undefined) {
    return '--:-- IST';
  }
  const clamped = Math.max(0, Math.min(1439, Math.floor(simMinutesSinceMidnight)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm} IST`;
}

/**
 * Accepts only monotonically newer authoritative simulation clock snapshots
 * (never lets stale HTTP responses or out-of-order WS frames regress the clock).
 */
const IS_DEV = typeof __DEV__ !== 'undefined' && __DEV__;

export function reconcileClockSnapshot(
  prev: SimulationClockDto | null,
  incoming: SimulationClockDto
): SimulationClockDto {
  if (!prev) {
    if (IS_DEV) {
      console.log(
        `[MobileDiag:ClockSync] ACCEPT_INITIAL env=${incoming.environment} ver=${incoming.version} min=${incoming.simMinutesSinceMidnight} speed=${incoming.speedMultiplier}x running=${incoming.isRunning}`
      );
    }
    return incoming;
  }
  if (incoming.environment !== prev.environment) return incoming;
  if (incoming.version < prev.version) {
    if (IS_DEV) {
      console.log(
        `[MobileDiag:ClockSync] REJECT_LOWER_VER prev=${prev.version} inc=${incoming.version}`
      );
    }
    return prev;
  }
  if (incoming.version === prev.version) {
    const prevMs = Date.parse(prev.updatedAt);
    const incMs = Date.parse(incoming.updatedAt);
    if (Number.isFinite(prevMs) && Number.isFinite(incMs) && incMs < prevMs) {
      if (IS_DEV) {
        console.log(
          `[MobileDiag:ClockSync] REJECT_OLDER_TS prev=${prev.updatedAt} inc=${incoming.updatedAt}`
        );
      }
      return prev;
    }
    if (
      incoming.activeRunDate === prev.activeRunDate &&
      incoming.isRunning === prev.isRunning &&
      incoming.speedMultiplier === prev.speedMultiplier &&
      incoming.simMinutesSinceMidnight < prev.simMinutesSinceMidnight
    ) {
      if (IS_DEV) {
        console.log(
          `[MobileDiag:ClockSync] REJECT_REGRESS_MIN prev=${prev.simMinutesSinceMidnight} inc=${incoming.simMinutesSinceMidnight}`
        );
      }
      return prev;
    }
  }
  if (IS_DEV) {
    console.log(
      `[MobileDiag:ClockSync] ACCEPT_NEXT ver=${prev.version}->${incoming.version} min=${incoming.simMinutesSinceMidnight} speed=${incoming.speedMultiplier}x running=${incoming.isRunning}`
    );
  }
  return incoming;
}

export function normalizeRunId(id?: number | string | null): number | null {
  if (id === null || id === undefined) return null;
  const n = typeof id === 'number' ? id : parseInt(String(id), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Reconciles train run telemetry safely:
 * - Rejects frames belonging to a different `trainRunId` when a passenger booking pins a specific run.
 * - Rejects stale out-of-order updates based on `updatedAt` timestamp and monotonic run progression.
 */
export function reconcileRunSimulation(
  prev: SimulationStateSnapshot | undefined,
  incoming: SimulationStateSnapshot,
  pinnedTrainRunId?: number | string | null
): SimulationStateSnapshot | undefined {
  const pinnedNum = normalizeRunId(pinnedTrainRunId);
  const incomingNum = normalizeRunId(incoming.trainRunId);
  if (pinnedNum && incomingNum && incomingNum !== pinnedNum) {
    if (IS_DEV) {
      console.log(
        `[MobileDiag:RunSync] REJECT_PIN_MISMATCH pinned=${pinnedNum} incoming=${incomingNum}`
      );
    }
    return prev;
  }

  const normalizedIncoming: SimulationStateSnapshot =
    incomingNum && incoming.trainRunId !== incomingNum
      ? { ...incoming, trainRunId: incomingNum }
      : incoming;

  if (!prev) {
    if (IS_DEV) {
      console.log(
        `[MobileDiag:RunSync] ACCEPT_INITIAL run=${normalizedIncoming.trainRunId} date=${normalizedIncoming.runDate} elapsed=${normalizedIncoming.elapsedSimMinutes} km=${normalizedIncoming.currentKm} speed=${normalizedIncoming.speedMultiplier}x`
      );
    }
    return normalizedIncoming;
  }

  const prevRunNum = normalizeRunId(prev.trainRunId);
  if (prevRunNum && incomingNum && prevRunNum !== incomingNum) {
    return normalizedIncoming;
  }

  const prevMs = Date.parse(prev.updatedAt);
  const incMs = Date.parse(normalizedIncoming.updatedAt);
  if (Number.isFinite(prevMs) && Number.isFinite(incMs) && incMs < prevMs) {
    if (IS_DEV) {
      console.log(
        `[MobileDiag:RunSync] REJECT_OLDER_TS run=${incomingNum} prev=${prev.updatedAt} inc=${normalizedIncoming.updatedAt}`
      );
    }
    return prev;
  }

  const isReset = normalizedIncoming.phase === 'SCHEDULED' && normalizedIncoming.elapsedSimMinutes === 0;
  if (
    !isReset &&
    prev.phase !== 'SCHEDULED' &&
    normalizedIncoming.elapsedSimMinutes < prev.elapsedSimMinutes
  ) {
    if (IS_DEV) {
      console.log(
        `[MobileDiag:RunSync] REJECT_BACKWARD_ELAPSED run=${incomingNum} prev=${prev.elapsedSimMinutes} inc=${normalizedIncoming.elapsedSimMinutes}`
      );
    }
    return prev;
  }

  if (IS_DEV) {
    console.log(
      `[MobileDiag:RunSync] ACCEPT_UPDATE run=${incomingNum} elapsed=${normalizedIncoming.elapsedSimMinutes} km=${normalizedIncoming.currentKm} speed=${normalizedIncoming.speedMultiplier}x phase=${normalizedIncoming.phase}`
    );
  }
  return normalizedIncoming;
}
