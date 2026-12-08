import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { FALLBACK_MAHSR_STATIONS } from '../constants/stations';
import { setI18nLanguage } from '../i18n';
import { ApiError, apiClient } from '../services/apiClient';
import { signOutFirebaseSilently } from '../services/firebasePhoneAuth';
import { realtimeClient, RealtimeEnvelope } from '../services/realtimeClient';
import {
  AccessibilityPrefs,
  AppNotification,
  BookingDetail,
  LanguageCode,
  NotificationPrefs,
  RecentSearch,
  SimulationStateSnapshot,
  Station,
  UserProfile,
} from '../types/models';

const STORAGE_TOKEN_KEY = 'mahsr_auth_token';
const STORAGE_USER_KEY = 'mahsr_user_profile';
const STORAGE_RECENT_SEARCHES_KEY = 'mahsr_recent_searches';
const STORAGE_LANG_KEY = 'mahsr_language';

async function readSecureToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return AsyncStorage.getItem(STORAGE_TOKEN_KEY);
  }
  const secure = await SecureStore.getItemAsync(STORAGE_TOKEN_KEY);
  if (secure) return secure;
  // Seamless migration from legacy AsyncStorage token on app update
  const legacy = await AsyncStorage.getItem(STORAGE_TOKEN_KEY);
  if (legacy) {
    await SecureStore.setItemAsync(STORAGE_TOKEN_KEY, legacy);
    await AsyncStorage.removeItem(STORAGE_TOKEN_KEY);
    return legacy;
  }
  return null;
}

async function writeSecureToken(token: string): Promise<void> {
  if (Platform.OS === 'web') {
    await AsyncStorage.setItem(STORAGE_TOKEN_KEY, token);
    return;
  }
  await SecureStore.setItemAsync(STORAGE_TOKEN_KEY, token);
}

async function clearSecureToken(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_TOKEN_KEY);
  if (Platform.OS !== 'web') {
    await SecureStore.deleteItemAsync(STORAGE_TOKEN_KEY);
  }
}

interface AppContextValue {
  isHydrating: boolean;
  token: string | null;
  user: UserProfile | null;
  language: LanguageCode;
  stations: Station[];
  bookings: BookingDetail[];
  activeBooking: BookingDetail | null;
  selectedBookingId: string | null;
  setSelectedBookingId: (id: string | null) => void;
  justBoardedBookingId: string | null;
  clearJustBoarded: () => void;
  simulationBySchedule: Record<number, SimulationStateSnapshot>;
  notifications: AppNotification[];
  unreadCount: number;
  recentSearches: RecentSearch[];
  isRealtimeConnected: boolean;
  bannerNotification: AppNotification | null;
  dismissBanner: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    preferredLanguage?: LanguageCode;
  }) => Promise<void>;
  requestPhoneOtp: (phone: string) => Promise<{
    sent: boolean;
    expiresInSeconds: number;
    resendCooldownSeconds: number;
  }>;
  verifyPhoneOtp: (payload: {
    phone: string;
    otp: string;
    fullName?: string;
  }) => Promise<void>;
  authenticateWithFirebasePhoneToken: (idToken: string, fullName?: string) => Promise<void>;
  continueAsGuest: (fullName?: string, lang?: LanguageCode) => Promise<void>;
  signOut: () => Promise<void>;
  setLanguage: (lang: LanguageCode) => Promise<void>;
  updatePreferences: (payload: {
    fullName?: string;
    phone?: string;
    preferredLanguage?: LanguageCode;
    notificationPrefs?: Partial<NotificationPrefs>;
    accessibilityPrefs?: Partial<AccessibilityPrefs>;
  }) => Promise<void>;
  refreshBookings: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  refreshSimulation: (scheduleId: number) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  addRecentSearch: (search: RecentSearch) => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isHydrating, setIsHydrating] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [language, setLanguageState] = useState<LanguageCode>('en');
  const [stations, setStations] = useState<Station[]>(FALLBACK_MAHSR_STATIONS);
  const [bookings, setBookings] = useState<BookingDetail[]>([]);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [simulationBySchedule, setSimulationBySchedule] = useState<
    Record<number, SimulationStateSnapshot>
  >({});
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentSearches, setRecentSearches] = useState<RecentSearch[]>([]);
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const [bannerNotification, setBannerNotification] = useState<AppNotification | null>(null);
  const [justBoardedBookingId, setJustBoardedBookingId] = useState<string | null>(null);

  const seenBannerIds = useRef<Set<string>>(new Set());
  const prevBookingStatesRef = useRef<Map<string, string>>(new Map());
  const hasHydratedBookingsRef = useRef(false);

  const refreshBookings = useCallback(async () => {
    if (!apiClient) return;
    try {
      const res = await apiClient.getBookings();
      const prevMap = prevBookingStatesRef.current;

      if (hasHydratedBookingsRef.current) {
        for (const b of res.bookings) {
          const prevState = prevMap.get(b.id);
          if (
            prevState &&
            ['BOOKED', 'AT_STATION', 'BOARDING'].includes(prevState) &&
            b.journeyState === 'ONBOARD'
          ) {
            setSelectedBookingId(b.id);
            setJustBoardedBookingId(b.id);
          }
        }
      }

      const nextMap = new Map<string, string>();
      for (const b of res.bookings) {
        nextMap.set(b.id, b.journeyState);
      }
      prevBookingStatesRef.current = nextMap;
      hasHydratedBookingsRef.current = true;

      setBookings(res.bookings);
      const sims: Record<number, SimulationStateSnapshot> = {};
      for (const b of res.bookings) {
        if (b.simulation) {
          sims[b.scheduleId] = b.simulation;
        }
        realtimeClient.subscribeSchedule(b.scheduleId);
      }
      setSimulationBySchedule((prev) => ({ ...prev, ...sims }));
    } catch {
      // Keep last known bookings if offline
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await apiClient.getNotifications();
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // Ignore transient errors
    }
  }, []);

  const refreshSimulation = useCallback(async (scheduleId: number) => {
    try {
      const res = await apiClient.getSimulatorStatus(scheduleId);
      setSimulationBySchedule((prev) => ({
        ...prev,
        [scheduleId]: res.simulation,
      }));
    } catch {
      // Ignore
    }
  }, []);

  // Initial hydration
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [storedToken, storedUserRaw, storedSearches, storedLang] = await Promise.all([
          readSecureToken(),
          AsyncStorage.getItem(STORAGE_USER_KEY),
          AsyncStorage.getItem(STORAGE_RECENT_SEARCHES_KEY),
          AsyncStorage.getItem(STORAGE_LANG_KEY),
        ]);

        if (storedSearches && mounted) {
          try {
            setRecentSearches(JSON.parse(storedSearches));
          } catch {
            // ignore
          }
        }
        if (storedLang && mounted) {
          const validLang = storedLang as LanguageCode;
          setLanguageState(validLang);
          setI18nLanguage(validLang);
        }

        // Load official 12 stations from backend
        try {
          const stRes = await apiClient.getStations();
          if (mounted && stRes.stations.length === 12) {
            setStations(stRes.stations);
          }
        } catch {
          // fallback already loaded
        }

        if (storedToken) {
          apiClient.setToken(storedToken);
          try {
            const meRes = await apiClient.getMe();
            if (mounted) {
              setToken(storedToken);
              setUser(meRes.user);
              const resolvedLang = (storedLang as LanguageCode) || meRes.user.preferredLanguage;
              setLanguageState(resolvedLang);
              setI18nLanguage(resolvedLang);
              await AsyncStorage.setItem(STORAGE_USER_KEY, JSON.stringify(meRes.user));
              await Promise.all([refreshBookings(), refreshNotifications()]);
            }
          } catch (err) {
            if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
              await clearSecureToken();
              await AsyncStorage.removeItem(STORAGE_USER_KEY);
              apiClient.setToken(null);
            } else if (storedUserRaw && mounted) {
              try {
                const cachedUser = JSON.parse(storedUserRaw) as UserProfile;
                setToken(storedToken);
                setUser(cachedUser);
              } catch {
                await clearSecureToken();
                apiClient.setToken(null);
              }
            }
          }
        }
      } finally {
        if (mounted) setIsHydrating(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [refreshBookings, refreshNotifications]);

  // Realtime WebSocket connection + reconnection + fallback polling
  useEffect(() => {
    const unsubConn = realtimeClient.addConnectionListener((connected) => {
      setIsRealtimeConnected(connected);
      if (connected && token) {
        const seq = realtimeClient.getLastEventSeq();
        if (seq > 0) {
          void apiClient
            .getReplayEvents(seq)
            .then((replay) => {
              if (replay.latestSeq > seq) {
                realtimeClient.advanceEventSeq(replay.latestSeq);
              }
            })
            .catch(() => {
              // ignore replay fallback race; full refresh runs immediately below
            });
        }
        // Resync last-known state upon reconnection
        void refreshBookings();
        void refreshNotifications();
      }
    });

    const unsubEvents = realtimeClient.addEventListener((env: RealtimeEnvelope) => {
      if (env.payload?.simulation) {
        const sim = env.payload.simulation as SimulationStateSnapshot;
        setSimulationBySchedule((prev) => ({
          ...prev,
          [sim.scheduleId]: sim,
        }));
      }

      if (env.eventType === 'NOTIFICATION_CREATED' && env.payload?.notification) {
        const notif = env.payload.notification as AppNotification;
        setNotifications((prev) => {
          if (prev.some((n) => n.id === notif.id)) return prev;
          return [notif, ...prev];
        });
        setUnreadCount((c) => c + 1);
        if (!seenBannerIds.current.has(notif.id)) {
          seenBannerIds.current.add(notif.id);
          setBannerNotification(notif);
        }
      }

      if (
        env.eventType === 'BOOKING_UPDATED' ||
        env.eventType === 'PASSENGER_BOARDED' ||
        env.eventType === 'PLATFORM_CHANGED' ||
        env.eventType === 'BOARDING_STARTED' ||
        env.eventType === 'DESTINATION_APPROACHING' ||
        env.eventType === 'JOURNEY_COMPLETED'
      ) {
        void refreshBookings();
        void refreshNotifications();
      }
    });

    if (token && user?.id) {
      realtimeClient.connect(token);
    } else {
      realtimeClient.disconnect();
    }

    // Fallback polling when WebSocket is unavailable or reconnecting
    const pollInterval = setInterval(() => {
      if (token && !realtimeClient.getConnected()) {
        void refreshBookings();
        void refreshNotifications();
      }
    }, 6000);

    return () => {
      unsubConn();
      unsubEvents();
      clearInterval(pollInterval);
    };
  }, [user?.id, token, refreshBookings, refreshNotifications]);

  const applyAuthSession = useCallback(
    async (newToken: string, newUser: UserProfile) => {
      apiClient.setToken(newToken);
      await writeSecureToken(newToken);
      await AsyncStorage.setItem(STORAGE_USER_KEY, JSON.stringify(newUser));
      await AsyncStorage.setItem(STORAGE_LANG_KEY, newUser.preferredLanguage);
      setToken(newToken);
      setUser(newUser);
      setLanguageState(newUser.preferredLanguage);
      setI18nLanguage(newUser.preferredLanguage);
      await Promise.all([refreshBookings(), refreshNotifications()]);
    },
    [refreshBookings, refreshNotifications]
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      const res = await apiClient.login(email, password);
      await applyAuthSession(res.token, res.user);
    },
    [applyAuthSession]
  );

  const register = useCallback(
    async (payload: {
      email: string;
      password: string;
      fullName: string;
      phone?: string;
      preferredLanguage?: LanguageCode;
    }) => {
      const res = await apiClient.register(payload);
      await applyAuthSession(res.token, res.user);
    },
    [applyAuthSession]
  );

  const requestPhoneOtp = useCallback(async (phone: string) => {
    return apiClient.requestPhoneOtp(phone);
  }, []);

  const verifyPhoneOtp = useCallback(
    async (payload: { phone: string; otp: string; fullName?: string }) => {
      const res = await apiClient.verifyPhoneOtp({
        ...payload,
        preferredLanguage: language,
      });
      await applyAuthSession(res.token, res.user);
    },
    [applyAuthSession, language]
  );

  const authenticateWithFirebasePhoneToken = useCallback(
    async (idToken: string, fullName?: string) => {
      const res = await apiClient.authenticateWithFirebasePhone({
        idToken,
        fullName,
        preferredLanguage: language,
      });
      await applyAuthSession(res.token, res.user);
    },
    [applyAuthSession, language]
  );

  const continueAsGuest = useCallback(
    async (fullName?: string, lang?: LanguageCode) => {
      const res = await apiClient.guestSession(fullName, lang ?? language);
      await applyAuthSession(res.token, res.user);
    },
    [applyAuthSession, language]
  );

  const signOut = useCallback(async () => {
    realtimeClient.disconnect();
    apiClient.setToken(null);
    await signOutFirebaseSilently();
    await clearSecureToken();
    await AsyncStorage.removeItem(STORAGE_USER_KEY);
    setToken(null);
    setUser(null);
    setBookings([]);
    setNotifications([]);
    setUnreadCount(0);
    setSelectedBookingId(null);
    setJustBoardedBookingId(null);
    prevBookingStatesRef.current.clear();
    hasHydratedBookingsRef.current = false;
  }, []);

  const handlingUnauthorizedRef = useRef(false);
  useEffect(() => {
    handlingUnauthorizedRef.current = false;
  }, [token]);

  useEffect(() => {
    apiClient.setUnauthorizedHandler(() => {
      if (handlingUnauthorizedRef.current) return;
      handlingUnauthorizedRef.current = true;
      void signOut();
    });
    return () => apiClient.setUnauthorizedHandler(null);
  }, [signOut]);

  const setLanguage = useCallback(
    async (lang: LanguageCode) => {
      setLanguageState(lang);
      setI18nLanguage(lang);
      await AsyncStorage.setItem(STORAGE_LANG_KEY, lang);
      if (token) {
        try {
          const res = await apiClient.updatePreferences({ preferredLanguage: lang });
          setUser(res.user);
          await AsyncStorage.setItem(STORAGE_USER_KEY, JSON.stringify(res.user));
        } catch {
          // local pref saved
        }
      }
    },
    [token]
  );

  const updatePreferences = useCallback(
    async (payload: {
      fullName?: string;
      phone?: string;
      preferredLanguage?: LanguageCode;
      notificationPrefs?: Partial<NotificationPrefs>;
      accessibilityPrefs?: Partial<AccessibilityPrefs>;
    }) => {
      const res = await apiClient.updatePreferences(payload);
      setUser(res.user);
      await AsyncStorage.setItem(STORAGE_USER_KEY, JSON.stringify(res.user));
      if (payload.preferredLanguage) {
        setLanguageState(payload.preferredLanguage);
        setI18nLanguage(payload.preferredLanguage);
        await AsyncStorage.setItem(STORAGE_LANG_KEY, payload.preferredLanguage);
      }
    },
    []
  );

  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      await apiClient.markNotificationRead(id);
    } catch {
      // ignore
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await apiClient.markAllNotificationsRead();
    } catch {
      // ignore
    }
  }, []);

  const addRecentSearch = useCallback(async (search: RecentSearch) => {
    setRecentSearches((prev) => {
      const filtered = prev.filter(
        (s) => !(s.fromCode === search.fromCode && s.toCode === search.toCode)
      );
      const updated = [search, ...filtered].slice(0, 5);
      void AsyncStorage.setItem(STORAGE_RECENT_SEARCHES_KEY, JSON.stringify(updated));
      return updated;
    });
  }, []);

  const activeBooking = useMemo(() => {
    if (selectedBookingId) {
      const found = bookings.find((b) => b.id === selectedBookingId);
      if (found) return found;
    }
    return (
      bookings.find(
        (b) => b.journeyState !== 'CANCELLED' && b.journeyState !== 'COMPLETED'
      ) ??
      bookings[0] ??
      null
    );
  }, [bookings, selectedBookingId]);

  const value: AppContextValue = {
    isHydrating,
    token,
    user,
    language,
    stations,
    bookings,
    activeBooking,
    selectedBookingId,
    setSelectedBookingId,
    justBoardedBookingId,
    clearJustBoarded: () => setJustBoardedBookingId(null),
    simulationBySchedule,
    notifications,
    unreadCount,
    recentSearches,
    isRealtimeConnected,
    bannerNotification,
    dismissBanner: () => setBannerNotification(null),
    signIn,
    register,
    requestPhoneOtp,
    verifyPhoneOtp,
    authenticateWithFirebasePhoneToken,
    continueAsGuest,
    signOut,
    setLanguage,
    updatePreferences,
    refreshBookings,
    refreshNotifications,
    refreshSimulation,
    markNotificationRead,
    markAllNotificationsRead,
    addRecentSearch,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
