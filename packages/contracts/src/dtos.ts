import type {
  BoardingStatus,
  CoachClass,
  Direction,
  JourneyState,
  LanguageCode,
  NotificationEventType,
  OperationsEventType,
  ServiceType,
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

export interface SimulationStateSnapshot {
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
