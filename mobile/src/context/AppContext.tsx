import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  JourneyOrchestrationSnapshot,
  JourneyRecoveryOfferDto,
  JourneyShareLinkDto,
  PassengerCheckpoint,
} from '@pravaha/contracts';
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
import { evaluateDataFreshness, OfflineStore } from '../services/offlineStore';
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

const offlineSecureAdapter =
  Platform.OS === 'web'
    ? undefined
    : {
        getItem: (key: string) => SecureStore.getItemAsync(key),
        setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
        removeItem: (key: string) => SecureStore.deleteItemAsync(key),
      };

const offlineStore = new OfflineStore(AsyncStorage, offlineSecureAdapter);

export { offlineStore };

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
  isOnline: boolean;
  isStaleData: boolean;
  lastSyncedAt: string | null;
  dataFreshnessLabel: string;
  pendingOfflineActionsCount: number;
  orchestrationByBooking: Record<string, JourneyOrchestrationSnapshot>;
  recoveryByBooking: Record<string, JourneyRecoveryOfferDto[]>;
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
  refreshOrchestration: (bookingId: string) => Promise<JourneyOrchestrationSnapshot | null>;
  updateCheckpoint: (
    bookingId: string,
    checkpoint: Exclude<PassengerCheckpoint, 'NONE'>
  ) => Promise<JourneyOrchestrationSnapshot | null>;
  acknowledgeRecommendation: (recommendationId: string, bookingId: string) => Promise<void>;
  refreshRecovery: (bookingId: string) => Promise<JourneyRecoveryOfferDto[]>;
  acceptRecoveryOffer: (offerId: string) => Promise<BookingDetail | null>;
  requestRecoveryAssistance: (offerId: string, bookingId: string, note?: string) => Promise<void>;
  createShareLink: (
    bookingId: string,
    expiresInHours?: number,
    label?: string
  ) => Promise<{
    shareLink: JourneyShareLinkDto;
    shareToken: string;
    shareUrl: string;
    isLocalDevUrl?: boolean;
    urlGuidance?: string;
  }>;
  listShareLinks: (bookingId: string) => Promise<JourneyShareLinkDto[]>;
  revokeShareLink: (shareLinkId: string) => Promise<void>;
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
  const [isOnline, setIsOnline] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pendingOfflineActionsCount, setPendingOfflineActionsCount] = useState(0);
  const [orchestrationByBooking, setOrchestrationByBooking] = useState<
    Record<string, JourneyOrchestrationSnapshot>
  >({});
  const [recoveryByBooking, setRecoveryByBooking] = useState<
    Record<string, JourneyRecoveryOfferDto[]>
  >({});
  const [bannerNotification, setBannerNotification] = useState<AppNotification | null>(null);
  const [justBoardedBookingId, setJustBoardedBookingId] = useState<string | null>(null);

  const seenBannerIds = useRef<Set<string>>(new Set());
  const prevBookingStatesRef = useRef<Map<string, string>>(new Map());
  const hasHydratedBookingsRef = useRef(false);
  const activeUserIdRef = useRef<string | null>(null);
  activeUserIdRef.current = user?.id ?? null;

  const hydrateOfflineSnapshot = useCallback(async (uid: string) => {
    const [cachedBookings, cachedNotifs, cachedSims, cachedOrch, cachedRec, syncMeta, queue] =
      await Promise.all([
        offlineStore.loadBookings(uid),
        offlineStore.loadNotifications(uid),
        offlineStore.loadSimulations(uid),
        offlineStore.loadAllOrchestrations(uid),
        offlineStore.loadAllRecoveryOffers(uid),
        offlineStore.loadSyncMetadata(uid),
        offlineStore.loadMutationQueue(uid),
      ]);

    if (cachedBookings.length > 0) setBookings(cachedBookings);
    if (cachedNotifs.notifications.length > 0) {
      setNotifications(cachedNotifs.notifications);
      setUnreadCount(cachedNotifs.unreadCount);
    }
    if (Object.keys(cachedSims).length > 0) setSimulationBySchedule(cachedSims);
    if (Object.keys(cachedOrch).length > 0) setOrchestrationByBooking(cachedOrch);
    if (Object.keys(cachedRec).length > 0) setRecoveryByBooking(cachedRec);
    if (syncMeta.lastSyncedAt) setLastSyncedAt(syncMeta.lastSyncedAt);
    if (syncMeta.lastEventSeq > 0) realtimeClient.advanceEventSeq(syncMeta.lastEventSeq);
    setPendingOfflineActionsCount(queue.length);
  }, []);

  const refreshBookings = useCallback(async () => {
    if (!apiClient) return;
    try {
      const res = await apiClient.getBookings();
      setIsOnline(true);
      const nowIso = new Date().toISOString();
      setLastSyncedAt(nowIso);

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
      setSimulationBySchedule((prev) => {
        const merged = { ...prev, ...sims };
        if (activeUserIdRef.current) {
          void offlineStore.saveSimulations(activeUserIdRef.current, merged);
        }
        return merged;
      });
      if (activeUserIdRef.current) {
        await offlineStore.saveBookings(activeUserIdRef.current, res.bookings);
        await offlineStore.updateSyncMetadata(activeUserIdRef.current, { lastSyncedAt: nowIso });
      }
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setIsOnline(false);
      }
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await apiClient.getNotifications();
      setIsOnline(true);
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
      if (activeUserIdRef.current) {
        await offlineStore.saveNotifications(
          activeUserIdRef.current,
          res.notifications,
          res.unreadCount
        );
      }
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setIsOnline(false);
      }
    }
  }, []);

  const refreshSimulation = useCallback(async (scheduleId: number) => {
    try {
      const res = await apiClient.getSimulatorStatus(scheduleId);
      setIsOnline(true);
      setSimulationBySchedule((prev) => {
        const next = { ...prev, [scheduleId]: res.simulation };
        if (activeUserIdRef.current) {
          void offlineStore.saveSimulations(activeUserIdRef.current, next);
        }
        return next;
      });
    } catch {
      setIsOnline(false);
    }
  }, []);

  const refreshOrchestration = useCallback(
    async (bookingId: string): Promise<JourneyOrchestrationSnapshot | null> => {
      try {
        const res = await apiClient.getBookingOrchestration(bookingId);
        setIsOnline(true);
        setOrchestrationByBooking((prev) => ({ ...prev, [bookingId]: res.orchestration }));
        if (activeUserIdRef.current) {
          await offlineStore.saveOrchestrationSnapshot(
            activeUserIdRef.current,
            bookingId,
            res.orchestration
          );
        }
        return res.orchestration;
      } catch {
        setIsOnline(false);
        return orchestrationByBooking[bookingId] ?? null;
      }
    },
    [orchestrationByBooking]
  );

  const refreshRecovery = useCallback(
    async (bookingId: string): Promise<JourneyRecoveryOfferDto[]> => {
      try {
        const res = await apiClient.getRecoveryOptions(bookingId);
        setIsOnline(true);
        setRecoveryByBooking((prev) => ({ ...prev, [bookingId]: res.offers }));
        if (activeUserIdRef.current) {
          await offlineStore.saveRecoveryOffers(activeUserIdRef.current, bookingId, res.offers);
        }
        return res.offers;
      } catch {
        setIsOnline(false);
        return recoveryByBooking[bookingId] ?? [];
      }
    },
    [recoveryByBooking]
  );

  const flushPendingOfflineActions = useCallback(async () => {
    const uid = activeUserIdRef.current;
    if (!uid) return;
    const outcome = await offlineStore.flushMutationQueue(uid, {
      markNotificationRead: async (id) => {
        await apiClient.markNotificationRead(id);
      },
      markAllNotificationsRead: async () => {
        await apiClient.markAllNotificationsRead();
      },
      updateCheckpoint: async (bookingId, checkpoint, idempotencyKey, clientUpdatedAt) => {
        if (checkpoint === 'NONE') return;
        await apiClient.updateBookingCheckpoint(
          bookingId,
          checkpoint,
          idempotencyKey,
          clientUpdatedAt
        );
      },
      acknowledgeRecommendation: async (recommendationId, idempotencyKey) => {
        await apiClient.acknowledgeRecommendation(recommendationId, idempotencyKey);
      },
      updatePreferences: async (payload) => {
        await apiClient.updatePreferences(payload);
      },
      requestAssistance: async (bookingId, note, idempotencyKey) => {
        await apiClient.requestAssistance(bookingId, note, idempotencyKey);
      },
    });
    setPendingOfflineActionsCount(outcome.remainingQueue.length);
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

        // Load official 12 stations from backend (or fallback to persistent offline cache)
        try {
          const stRes = await apiClient.getStations();
          if (mounted && stRes.stations.length === 12) {
            setStations(stRes.stations);
            void offlineStore.saveStations(stRes.stations);
          }
        } catch {
          const cachedStations = await offlineStore.loadStations();
          if (mounted && cachedStations?.stations.length === 12) {
            setStations(cachedStations.stations);
          }
        }

        if (storedToken) {
          apiClient.setToken(storedToken);
          let cachedUserId: string | null = null;
          if (storedUserRaw && mounted) {
            try {
              const cachedUser = JSON.parse(storedUserRaw) as UserProfile;
              cachedUserId = cachedUser.id;
              setToken(storedToken);
              setUser(cachedUser);
              await hydrateOfflineSnapshot(cachedUser.id);
            } catch {
              // ignore corrupt user cache
            }
          }

          try {
            const meRes = await apiClient.getMe();
            if (mounted) {
              setIsOnline(true);
              if (cachedUserId && cachedUserId !== meRes.user.id) {
                await offlineStore.clearUserCache(cachedUserId);
              }
              await offlineStore.clearOtherUserCaches(meRes.user.id);
              setToken(storedToken);
              setUser(meRes.user);
              const resolvedLang = (storedLang as LanguageCode) || meRes.user.preferredLanguage;
              setLanguageState(resolvedLang);
              setI18nLanguage(resolvedLang);
              await AsyncStorage.setItem(STORAGE_USER_KEY, JSON.stringify(meRes.user));
              await flushPendingOfflineActions();
              await Promise.all([refreshBookings(), refreshNotifications()]);
            }
          } catch (err) {
            if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
              if (cachedUserId) await offlineStore.clearUserCache(cachedUserId);
              await clearSecureToken();
              await AsyncStorage.removeItem(STORAGE_USER_KEY);
              apiClient.setToken(null);
              if (mounted) {
                setToken(null);
                setUser(null);
              }
            } else if (storedUserRaw && mounted) {
              setIsOnline(false);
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
  }, [flushPendingOfflineActions, hydrateOfflineSnapshot, refreshBookings, refreshNotifications]);

  // Realtime WebSocket connection + reconnection + missed-event replay + offline queue flush
  useEffect(() => {
    const unsubConn = realtimeClient.addConnectionListener((connected) => {
      setIsRealtimeConnected(connected);
      if (connected && token && activeUserIdRef.current) {
        setIsOnline(true);
        const uid = activeUserIdRef.current;
        void (async () => {
          await flushPendingOfflineActions();
          const seq = realtimeClient.getLastEventSeq();
          if (seq > 0) {
            try {
              const replay = await apiClient.getReplayEvents(seq);
              if (replay.latestSeq > seq) {
                realtimeClient.advanceEventSeq(replay.latestSeq);
                await offlineStore.updateSyncMetadata(uid, { lastEventSeq: replay.latestSeq });
              }
            } catch {
              // ignore replay fallback race; full refresh runs immediately below
            }
          }
          await Promise.all([refreshBookings(), refreshNotifications()]);
        })();
      }
    });

    const unsubEvents = realtimeClient.addEventListener((env: RealtimeEnvelope) => {
      if (typeof env.eventSeq === 'number' && activeUserIdRef.current) {
        void offlineStore.updateSyncMetadata(activeUserIdRef.current, {
          lastEventSeq: env.eventSeq,
        });
      }

      if (env.payload?.simulation) {
        const sim = env.payload.simulation as SimulationStateSnapshot;
        setSimulationBySchedule((prev) => {
          const next = { ...prev, [sim.scheduleId]: sim };
          if (activeUserIdRef.current) {
            void offlineStore.saveSimulations(activeUserIdRef.current, next);
          }
          return next;
        });
      }

      if (env.eventType === 'NOTIFICATION_CREATED' && env.payload?.notification) {
        const notif = env.payload.notification as AppNotification;
        setNotifications((prev) => {
          if (prev.some((n) => n.id === notif.id)) return prev;
          const nextList = [notif, ...prev];
          if (activeUserIdRef.current) {
            void offlineStore.saveNotifications(activeUserIdRef.current, nextList, unreadCount + 1);
          }
          return nextList;
        });
        setUnreadCount((c) => c + 1);
        if (!seenBannerIds.current.has(notif.id)) {
          seenBannerIds.current.add(notif.id);
          setBannerNotification(notif);
        }
      }

      if (
        env.eventType === 'RECOMMENDATION_UPDATED' ||
        env.eventType === 'RECOVERY_UPDATED' ||
        env.eventType === 'PASSENGER_CHECKPOINT_UPDATED'
      ) {
        const bId =
          typeof env.payload?.bookingId === 'string' ? env.payload.bookingId : undefined;
        if (bId) {
          void refreshOrchestration(bId);
          void refreshRecovery(bId);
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

    // Fallback polling & queue retry when WebSocket is unavailable or reconnecting
    const pollInterval = setInterval(() => {
      if (token && !realtimeClient.getConnected()) {
        void flushPendingOfflineActions();
        void refreshBookings();
        void refreshNotifications();
      }
    }, 6000);

    return () => {
      unsubConn();
      unsubEvents();
      clearInterval(pollInterval);
    };
  }, [
    user?.id,
    token,
    flushPendingOfflineActions,
    refreshBookings,
    refreshNotifications,
    refreshOrchestration,
    refreshRecovery,
    unreadCount,
  ]);

  const applyAuthSession = useCallback(
    async (newToken: string, newUser: UserProfile) => {
      const prevUid = activeUserIdRef.current;
      if (prevUid && prevUid !== newUser.id) {
        await offlineStore.clearUserCache(prevUid);
      }
      await offlineStore.clearOtherUserCaches(newUser.id);
      apiClient.setToken(newToken);
      await writeSecureToken(newToken);
      await AsyncStorage.setItem(STORAGE_USER_KEY, JSON.stringify(newUser));
      await AsyncStorage.setItem(STORAGE_LANG_KEY, newUser.preferredLanguage);
      setToken(newToken);
      setUser(newUser);
      setLanguageState(newUser.preferredLanguage);
      setI18nLanguage(newUser.preferredLanguage);
      await hydrateOfflineSnapshot(newUser.id);
      await Promise.all([refreshBookings(), refreshNotifications()]);
    },
    [hydrateOfflineSnapshot, refreshBookings, refreshNotifications]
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
    const prevUid = activeUserIdRef.current;
    realtimeClient.disconnect();
    apiClient.setToken(null);
    await signOutFirebaseSilently();
    await clearSecureToken();
    await AsyncStorage.removeItem(STORAGE_USER_KEY);
    if (prevUid) {
      await offlineStore.clearUserCache(prevUid);
    }
    setToken(null);
    setUser(null);
    setBookings([]);
    setNotifications([]);
    setSimulationBySchedule({});
    setOrchestrationByBooking({});
    setRecoveryByBooking({});
    setLastSyncedAt(null);
    setPendingOfflineActionsCount(0);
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
      try {
        const res = await apiClient.updatePreferences(payload);
        setIsOnline(true);
        setUser(res.user);
        await AsyncStorage.setItem(STORAGE_USER_KEY, JSON.stringify(res.user));
      } catch (err) {
        if (activeUserIdRef.current && !(err instanceof ApiError && err.status && err.status < 500)) {
          const nextQueue = await offlineStore.enqueueSafeMutation(
            activeUserIdRef.current,
            'UPDATE_PREFERENCES',
            payload as Record<string, unknown>
          );
          setPendingOfflineActionsCount(nextQueue.length);
          setIsOnline(false);
        } else {
          throw err;
        }
      }
      if (payload.preferredLanguage) {
        setLanguageState(payload.preferredLanguage);
        setI18nLanguage(payload.preferredLanguage);
        await AsyncStorage.setItem(STORAGE_LANG_KEY, payload.preferredLanguage);
      }
    },
    []
  );

  const updateCheckpoint = useCallback(
    async (
      bookingId: string,
      checkpoint: Exclude<PassengerCheckpoint, 'NONE'>
    ): Promise<JourneyOrchestrationSnapshot | null> => {
      try {
        const res = await apiClient.updateBookingCheckpoint(bookingId, checkpoint);
        setIsOnline(true);
        setOrchestrationByBooking((prev) => ({ ...prev, [bookingId]: res.orchestration }));
        if (activeUserIdRef.current) {
          await offlineStore.saveOrchestrationSnapshot(
            activeUserIdRef.current,
            bookingId,
            res.orchestration
          );
        }
        void refreshBookings();
        return res.orchestration;
      } catch (err) {
        if (activeUserIdRef.current && !(err instanceof ApiError && err.status && err.status < 500)) {
          const q = await offlineStore.enqueueSafeMutation(
            activeUserIdRef.current,
            'UPDATE_CHECKPOINT',
            { bookingId, checkpoint }
          );
          setPendingOfflineActionsCount(q.length);
          setIsOnline(false);
          const existing = orchestrationByBooking[bookingId];
          if (existing) {
            const optimistic = { ...existing, currentCheckpoint: checkpoint };
            setOrchestrationByBooking((prev) => ({ ...prev, [bookingId]: optimistic }));
            return optimistic;
          }
        }
        return orchestrationByBooking[bookingId] ?? null;
      }
    },
    [orchestrationByBooking, refreshBookings]
  );

  const acknowledgeRecommendation = useCallback(
    async (recommendationId: string, bookingId: string) => {
      try {
        await apiClient.acknowledgeRecommendation(recommendationId);
        setIsOnline(true);
        await refreshOrchestration(bookingId);
      } catch (err) {
        if (activeUserIdRef.current && !(err instanceof ApiError && err.status && err.status < 500)) {
          const q = await offlineStore.enqueueSafeMutation(
            activeUserIdRef.current,
            'ACKNOWLEDGE_RECOMMENDATION',
            { recommendationId }
          );
          setPendingOfflineActionsCount(q.length);
          setIsOnline(false);
        }
      }
    },
    [refreshOrchestration]
  );

  const acceptRecoveryOffer = useCallback(
    async (offerId: string): Promise<BookingDetail | null> => {
      const res = await apiClient.acceptRecoveryOffer(offerId);
      await Promise.all([refreshBookings(), refreshNotifications()]);
      if (res.replacementBooking) {
        setSelectedBookingId(res.replacementBooking.id);
      }
      return res.replacementBooking;
    },
    [refreshBookings, refreshNotifications]
  );

  const requestRecoveryAssistance = useCallback(
    async (offerId: string, bookingId: string, note?: string) => {
      await apiClient.requestRecoveryAssistance(offerId, note);
      await Promise.all([refreshRecovery(bookingId), refreshBookings()]);
    },
    [refreshBookings, refreshRecovery]
  );

  const createShareLink = useCallback(
    (bookingId: string, expiresInHours = 6, label?: string) =>
      apiClient.createShareLink(bookingId, expiresInHours, label),
    []
  );

  const listShareLinks = useCallback(
    async (bookingId: string) => {
      const res = await apiClient.listShareLinks(bookingId);
      return res.shareLinks;
    },
    []
  );

  const revokeShareLink = useCallback(async (shareLinkId: string) => {
    await apiClient.revokeShareLink(shareLinkId);
  }, []);

  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      await apiClient.markNotificationRead(id);
    } catch {
      if (activeUserIdRef.current) {
        const q = await offlineStore.enqueueSafeMutation(
          activeUserIdRef.current,
          'MARK_NOTIFICATION_READ',
          { notificationId: id }
        );
        setPendingOfflineActionsCount(q.length);
        setIsOnline(false);
      }
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await apiClient.markAllNotificationsRead();
    } catch {
      if (activeUserIdRef.current) {
        const q = await offlineStore.enqueueSafeMutation(
          activeUserIdRef.current,
          'MARK_ALL_NOTIFICATIONS_READ',
          {}
        );
        setPendingOfflineActionsCount(q.length);
        setIsOnline(false);
      }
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

  const freshness = useMemo(
    () => evaluateDataFreshness(lastSyncedAt, isOnline),
    [lastSyncedAt, isOnline]
  );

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
    isOnline,
    isStaleData: freshness.isStale,
    lastSyncedAt,
    dataFreshnessLabel: freshness.statusLabel,
    pendingOfflineActionsCount,
    orchestrationByBooking,
    recoveryByBooking,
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
    refreshOrchestration,
    updateCheckpoint,
    acknowledgeRecommendation,
    refreshRecovery,
    acceptRecoveryOffer,
    requestRecoveryAssistance,
    createShareLink,
    listShareLinks,
    revokeShareLink,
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
