import type {
  BoardingStatus,
  CoachClass,
  Direction,
  JourneyState,
  LanguageCode,
  NotificationEventType,
  OperationsEventType,
  RunMode,
  ServiceType,
  StopBoardingWindow,
  StopStatus,
  TelemetrySource,
  TrainPhase,
  UserRole,
} from './enums.js';

export interface NotificationPrefs {
  departureReminder: boolean;
  boardingAlerts: boolean;
  platformChanges: boolean;
  delayAlerts: boolean;
  arrivalAlerts: boolean;
}

export interface AccessibilityPrefs {
  wheelchairAssistance: boolean;
  stepFreeRouteOnly: boolean;
  visualHighContrast: boolean;
  audioGuidance: boolean;
}

export interface ApiErrorEnvelope {
  error: string;
  code?: string;
  details?: unknown;
  retryAfterSeconds?: number;
  remainingAttempts?: number;
}

export interface StationFacility {
  id: string;
  name: string;
  zone: 'ENTRY' | 'SECURITY' | 'CONCOURSE' | 'PLATFORM';
  level: string;
  accessible: boolean;
}

export interface StationDto {
  id?: number;
  code: string;
  name: string;
  shortName: string;
  city: string;
  state: string;
  sequenceOrder: number;
  kmFromMumbai: number;
  isUnderground: boolean;
  latitude?: number;
  longitude?: number;
  platformCount: number;
  defaultBoardingGatePrefix: string;
  tagline?: string;
  parkingInfo?: {
    levels: string;
    evChargingBays: number;
    accessibleSpaces: number;
    pickupZone: string;
  };
  taxiInfo?: {
    bayLocation: string;
    appCabPickup: string;
    metroLink: string;
  };
  facilities?: StationFacility[];
  accessibilityNotes?: string;
}

export interface SimulationClockDto {
  environment: RunMode;
  activeRunDate: string;
  simMinutesSinceMidnight: number;
  speedMultiplier: number;
  isRunning: boolean;
  version: number;
  updatedAt: string;
}

export interface TrainRunStopSnapshot {
  id?: number;
  stopSequence: number;
  stationId: number;
  stationCode: string;
  stationName: string;
  scheduledArrivalMin: number;
  scheduledDepartureMin: number;
  estimatedArrivalMin: number;
  estimatedDepartureMin: number;
  actualArrivalMin?: number | null;
  actualDepartureMin?: number | null;
  assignedPlatform: number;
  assignedGate: string;
  boardingWindowStatus: StopBoardingWindow;
  stopStatus: StopStatus;
  distanceKm: number;
}

export interface RailwayRunSnapshot {
  trainRunId: number;
  scheduleId: number;
  trainId: number;
  trainNumber: string;
  trainName: string;
  runDate: string;
  runMode: RunMode;
  isRunning: boolean;
  speedMultiplier: number;
  elapsedSimMinutes: number;
  progressRatio: number;
  currentKm: number;
  currentSpeedKmh: number;
  currentStationCode: string | null;
  nextStationCode: string | null;
  etaNextStationMin: number;
  etaDestinationMin: number;
  delayMinutes: number;
  activePlatform: number;
  boardingStatus: BoardingStatus;
  phase: TrainPhase;
  telemetrySource: TelemetrySource;
  isSimulated: boolean;
  stops?: TrainRunStopSnapshot[];
  updatedAt: string;
}

export interface SimulationStateSnapshot {
  trainRunId?: number;
  runDate?: string;
  runMode?: RunMode;
  telemetrySource?: TelemetrySource;
  isSimulated?: boolean;
  scheduleId: number;
  trainId: number;
  trainNumber: string;
  trainName: string;
  isRunning: boolean;
  speedMultiplier: number;
  elapsedSimMinutes: number;
  progressRatio: number;
  currentKm: number;
  currentSpeedKmh: number;
  currentStationCode: string | null;
  nextStationCode: string | null;
  etaNextStationMin: number;
  etaDestinationMin: number;
  delayMinutes: number;
  activePlatform: number;
  boardingStatus: BoardingStatus;
  phase: TrainPhase;
  stops?: TrainRunStopSnapshot[];
  updatedAt: string;
}

export interface OpsAnalyticsResponse {
  bookingSummary: {
    totalRecords: number;
    nonCancelledCount: number;
    totalRevenueInr: number;
    byJourneyState: Record<string, number>;
  };
  eventSummary: {
    totalEvents: number;
    byEventType: Record<string, number>;
  };
  generatedAt: string;
}

export interface UserSummaryDto {
  id: string;
  email: string | null;
  phone: string | null;
  phoneVerified?: boolean;
  fullName: string;
  isGuest?: boolean;
  role: UserRole;
  preferredLanguage: LanguageCode;
  notificationPrefs?: NotificationPrefs;
  accessibilityPrefs?: AccessibilityPrefs;
  createdAt?: string | Date;
}

export interface TrainSummaryContract {
  scheduleId: number;
  trainId: number;
  trainNumber: string;
  trainName: string;
  serviceType: ServiceType | string;
  direction: Direction;
  coachClass?: CoachClass;
  journeyState?: JourneyState;
  notificationEventType?: NotificationEventType;
  opsEventType?: OperationsEventType;
}
