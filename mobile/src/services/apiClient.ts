import { API_BASE_URL } from '../config/api';
import {
  AccessibilityPrefs,
  AppNotification,
  BookingDetail,
  CoachClass,
  CoachLayout,
  LanguageCode,
  NotificationPrefs,
  SimulationStateSnapshot,
  Station,
  TrainSearchResult,
  UserProfile,
} from '../types/models';

export class ApiError extends Error {
  public readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

class MahsrApiClient {
  private token: string | null = null;

  setToken(token: string | null) {
    this.token = token;
  }

  private async request<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };

    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });

    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { error: text || 'Unexpected server response' };
    }

    if (!res.ok) {
      throw new ApiError(
        (json.error as string) || `Request failed (${res.status})`,
        res.status
      );
    }

    return json as T;
  }

  // Auth
  login(email: string, password: string) {
    return this.request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  register(payload: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    preferredLanguage?: LanguageCode;
  }) {
    return this.request<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  guestSession(fullName?: string, preferredLanguage: LanguageCode = 'en') {
    return this.request<{ token: string; user: UserProfile }>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ fullName, preferredLanguage }),
    });
  }

  getMe() {
    return this.request<{ user: UserProfile }>('/api/auth/me');
  }

  updatePreferences(payload: {
    fullName?: string;
    phone?: string;
    preferredLanguage?: LanguageCode;
    notificationPrefs?: Partial<NotificationPrefs>;
    accessibilityPrefs?: Partial<AccessibilityPrefs>;
  }) {
    return this.request<{ user: UserProfile }>('/api/auth/preferences', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  // Stations
  getStations() {
    return this.request<{ stations: Station[] }>('/api/stations');
  }

  getStation(code: string) {
    return this.request<{ station: Station }>(`/api/stations/${code}`);
  }

  // Trains
  searchTrains(params: {
    from: string;
    to: string;
    date: string;
    passengers: number;
    serviceType?: string;
  }) {
    const qs = new URLSearchParams({
      from: params.from,
      to: params.to,
      date: params.date,
      passengers: String(params.passengers),
      ...(params.serviceType ? { serviceType: params.serviceType } : {}),
    });
    return this.request<{ trains: TrainSearchResult[] }>(`/api/trains/search?${qs.toString()}`);
  }

  getTrainSchedule(scheduleId: number) {
    return this.request<{ schedule: Record<string, unknown> }>(`/api/trains/${scheduleId}`);
  }

  getSeatMap(scheduleId: number, date: string) {
    return this.request<{ scheduleId: number; travelDate: string; coaches: CoachLayout[] }>(
      `/api/trains/${scheduleId}/seats?date=${encodeURIComponent(date)}`
    );
  }

  // Bookings
  lockSeats(scheduleId: number, travelDate: string, seatIds: number[]) {
    return this.request<{ locked: boolean; seatIds: number[]; expiresInSeconds: number }>(
      '/api/bookings/lock-seats',
      {
        method: 'POST',
        body: JSON.stringify({ scheduleId, travelDate, seatIds }),
      }
    );
  }

  createBooking(payload: {
    scheduleId: number;
    originCode: string;
    destinationCode: string;
    travelDate: string;
    coachClass: CoachClass;
    passengers: Array<{
      fullName: string;
      age: number;
      gender: 'MALE' | 'FEMALE' | 'OTHER';
      idType: 'AADHAAR' | 'PASSPORT' | 'PAN' | 'DRIVING_LICENSE';
      idLast4: string;
      seatId: number;
      accessibilityNeed?: boolean;
    }>;
  }) {
    return this.request<{ booking: BookingDetail }>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getBookings() {
    return this.request<{ bookings: BookingDetail[] }>('/api/bookings');
  }

  getBooking(bookingId: string) {
    return this.request<{ booking: BookingDetail }>(`/api/bookings/${bookingId}`);
  }

  arriveAtStation(bookingId: string) {
    return this.request<{ booking: BookingDetail }>(`/api/bookings/${bookingId}/arrive-station`, {
      method: 'POST',
    });
  }

  boardTrain(bookingId: string) {
    return this.request<{ booking: BookingDetail }>(`/api/bookings/${bookingId}/board`, {
      method: 'POST',
    });
  }

  cancelBooking(bookingId: string) {
    return this.request<{ booking: BookingDetail }>(`/api/bookings/${bookingId}/cancel`, {
      method: 'POST',
    });
  }

  requestAssistance(bookingId: string, note: string) {
    return this.request<{ booking: BookingDetail }>(`/api/bookings/${bookingId}/assistance`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  }

  // Tickets
  validateQrTicket(qrPayload: string) {
    return this.request<{ valid: boolean; reason?: string; ticket?: Record<string, unknown> }>(
      '/api/tickets/validate',
      {
        method: 'POST',
        body: JSON.stringify({ qrPayload }),
      }
    );
  }

  // Notifications
  getNotifications() {
    return this.request<{ unreadCount: number; notifications: AppNotification[] }>(
      '/api/notifications'
    );
  }

  markNotificationRead(id: string) {
    return this.request<{ success: boolean }>(`/api/notifications/${id}/read`, {
      method: 'PATCH',
    });
  }

  markAllNotificationsRead() {
    return this.request<{ success: boolean }>('/api/notifications/read-all', {
      method: 'POST',
    });
  }

  // Simulator
  getSimulatorStatus(scheduleId: number) {
    return this.request<{ simulation: SimulationStateSnapshot; recentEvents: unknown[] }>(
      `/api/simulator/status/${scheduleId}`
    );
  }

  startSimulator(scheduleId: number, speedMultiplier?: number) {
    return this.request<{ simulation: SimulationStateSnapshot }>(
      `/api/simulator/${scheduleId}/start`,
      {
        method: 'POST',
        body: JSON.stringify({ speedMultiplier }),
      }
    );
  }

  pauseSimulator(scheduleId: number) {
    return this.request<{ simulation: SimulationStateSnapshot }>(
      `/api/simulator/${scheduleId}/pause`,
      { method: 'POST' }
    );
  }

  resetSimulator(scheduleId: number) {
    return this.request<{ simulation: SimulationStateSnapshot }>(
      `/api/simulator/${scheduleId}/reset`,
      { method: 'POST' }
    );
  }

  setSimulatorSpeed(scheduleId: number, speedMultiplier: number) {
    return this.request<{ simulation: SimulationStateSnapshot }>(
      `/api/simulator/${scheduleId}/speed`,
      {
        method: 'POST',
        body: JSON.stringify({ speedMultiplier }),
      }
    );
  }

  openBoarding(scheduleId: number) {
    return this.request<{ simulation: SimulationStateSnapshot }>(
      `/api/simulator/${scheduleId}/open-boarding`,
      { method: 'POST' }
    );
  }

  triggerDelay(scheduleId: number, delayMinutes: number, reason?: string) {
    return this.request<{ simulation: SimulationStateSnapshot }>(
      `/api/simulator/${scheduleId}/delay`,
      {
        method: 'POST',
        body: JSON.stringify({ delayMinutes, reason }),
      }
    );
  }

  triggerPlatformChange(scheduleId: number, newPlatform: number, newGate?: string) {
    return this.request<{ simulation: SimulationStateSnapshot }>(
      `/api/simulator/${scheduleId}/platform-change`,
      {
        method: 'POST',
        body: JSON.stringify({ newPlatform, newGate }),
      }
    );
  }

  advanceSimulator(scheduleId: number, deltaSimMinutes: number) {
    return this.request<{ simulation: SimulationStateSnapshot }>(
      `/api/simulator/${scheduleId}/advance`,
      {
        method: 'POST',
        body: JSON.stringify({ deltaSimMinutes }),
      }
    );
  }
}

export const apiClient = new MahsrApiClient();
