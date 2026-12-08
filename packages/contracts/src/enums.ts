export type UserRole = 'PASSENGER' | 'OPERATIONS_ADMIN';

export type LanguageCode = 'en' | 'hi' | 'gu' | 'mr';

export type JourneyState =
  | 'BOOKED'
  | 'AT_STATION'
  | 'BOARDING'
  | 'ONBOARD'
  | 'ARRIVING'
  | 'COMPLETED'
  | 'CANCELLED';

export type BoardingStatus = 'NOT_STARTED' | 'OPEN' | 'COMPLETED';

export type TrainPhase =
  | 'SCHEDULED'
  | 'BOARDING'
  | 'EN_ROUTE'
  | 'DWELLING'
  | 'APPROACHING'
  | 'ARRIVED'
  | 'CANCELLED';

export type RunMode = 'LIVE' | 'SANDBOX';

export type TelemetrySource = 'VIRTUAL_ENGINE' | 'EXTERNAL_FEED';

export type StopStatus = 'PENDING' | 'APPROACHING' | 'DWELLING' | 'DEPARTED' | 'SKIPPED';

export type StopBoardingWindow = 'NOT_OPEN' | 'OPEN' | 'CLOSING_SOON' | 'CLOSED';

export type OutboxStatus = 'PENDING' | 'DISPATCHED' | 'FAILED' | 'DEAD_LETTER';

export type CoachClass = 'BUSINESS' | 'EXECUTIVE' | 'STANDARD';

export type ServiceType = 'LIMITED_STOP' | 'ALL_STOP' | 'EXPRESS_SHUTTLE';

export type Direction = 'NORTHBOUND' | 'SOUTHBOUND';

export type Gender = 'MALE' | 'FEMALE' | 'OTHER';

export type PassengerIdType = 'AADHAAR' | 'PASSPORT' | 'PAN' | 'DRIVING_LICENSE';

export type TicketStatus = 'VALID' | 'USED' | 'CANCELLED';

export type NotificationEventType =
  | 'DEPARTURE_REMINDER'
  | 'BOARDING_STARTED'
  | 'PASSENGER_BOARDED'
  | 'PLATFORM_CHANGED'
  | 'TRAIN_DELAYED'
  | 'DESTINATION_APPROACHING'
  | 'JOURNEY_COMPLETED'
  | 'BOOKING_CONFIRMED';

export type RealtimeEventType =
  | 'TRAIN_POSITION_UPDATED'
  | 'TRAIN_DELAYED'
  | 'PLATFORM_CHANGED'
  | 'BOARDING_STARTED'
  | 'PASSENGER_BOARDED'
  | 'DESTINATION_APPROACHING'
  | 'JOURNEY_COMPLETED';

export type OperationsEventType = RealtimeEventType | 'OPERATIONAL_ANNOUNCEMENT';

export type AnnouncementPriority = 'NORMAL' | 'HIGH' | 'CRITICAL';

export type ApiErrorCode =
  | 'INVALID_PARAMETER'
  | 'INVALID_PHONE_NUMBER'
  | 'FORBIDDEN'
  | 'UNAUTHORIZED'
  | 'TAMPERED_TICKET'
  | 'INVALID_TICKET'
  | 'CANCELLED_BOOKING'
  | 'WRONG_TRAIN'
  | 'ALREADY_BOARDED'
  | 'NOT_ELIGIBLE_FOR_BOARDING'
  | 'VALIDATION_ERROR'
  | 'INTERNAL_ERROR';
