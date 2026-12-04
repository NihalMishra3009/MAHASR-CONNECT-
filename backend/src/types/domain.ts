export type JourneyState =
  | 'BOOKED'
  | 'AT_STATION'
  | 'BOARDING'
  | 'ONBOARD'
  | 'ARRIVING'
  | 'COMPLETED'
  | 'CANCELLED';

export type BoardingStatus = 'NOT_STARTED' | 'OPEN' | 'COMPLETED';

export type CoachClass = 'BUSINESS' | 'EXECUTIVE' | 'STANDARD';

export type RealtimeEventType =
  | 'TRAIN_POSITION_UPDATED'
  | 'TRAIN_DELAYED'
  | 'PLATFORM_CHANGED'
  | 'BOARDING_STARTED'
  | 'PASSENGER_BOARDED'
  | 'DESTINATION_APPROACHING'
  | 'JOURNEY_COMPLETED';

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
  phase: 'SCHEDULED' | 'BOARDING' | 'EN_ROUTE' | 'APPROACHING' | 'ARRIVED';
  updatedAt: string;
}
