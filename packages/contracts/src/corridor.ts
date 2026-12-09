import type { TrainPhase } from './enums.js';

/** Authoritative MAHSR corridor parameters shared across backend, web, and mobile. */
export const CORRIDOR_CONSTANTS = {
  corridorName: 'Mumbai–Ahmedabad High-Speed Rail (MAHSR)',
  brandName: 'PRAVAHA',
  totalDistanceKm: 508.2,
  minSegmentKm: 21,
  minDistanceRatio: 0.22,
  minStandardFareInr: 350,
  fareRoundingStepInr: 50,
  convenienceFeePerPaxInr: 45,
  gstRate: 0.05,
  totalCorridorStations: 12,
  maxPlatformCount: 6,
  headwayConflictMinutes: 25,
  approachProgressThreshold: 0.85,
  approachEtaThresholdMin: 12,
  boardingCloseProgressThreshold: 0.05,
  seatLockTtlMinutes: 5,
  maxPassengersPerBooking: 12,
  qrTicketPrefix: 'MAHSR1.',
} as const;

export const COACH_ORDER = ['B1', 'E1', 'E2', 'C1', 'C2', 'C3'] as const;

export const TRAIN_PHASES: readonly TrainPhase[] = [
  'SCHEDULED',
  'BOARDING',
  'EN_ROUTE',
  'APPROACHING',
  'ARRIVED',
] as const;

export const SIMULATOR_SPEED_PRESETS = [1, 10, 30, 60, 120, 240, 600] as const;

export const SIMULATOR_BOUNDS = {
  minSpeedMultiplier: 1,
  maxSpeedMultiplier: 600,
  minDelayMinutes: 1,
  maxDelayMinutes: 180,
  minAdvanceMinutes: 0.1,
  maxAdvanceMinutes: 300,
} as const;
