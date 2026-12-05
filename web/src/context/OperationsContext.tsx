import { useQueryClient } from '@tanstack/react-query';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { opsApi } from '../services/apiClient';
import { opsRealtime, RealtimeEventEnvelope } from '../services/realtimeClient';
import { OperatorUser, Station } from '../types/operations';

const TOKEN_STORAGE_KEY = 'mahsr_ops_token';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error';
}

interface OperationsContextValue {
  isHydrating: boolean;
  token: string | null;
  user: OperatorUser | null;
  accessDenied: boolean;
  stations: Station[];
  isWsConnected: boolean;
  lastUpdateAt: string | null;
  isStale: boolean;
  toasts: ToastMessage[];
  recentLiveEvents: RealtimeEventEnvelope[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => void;
}

const OperationsContext = createContext<OperationsContextValue | undefined>(undefined);

export const OperationsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [isHydrating, setIsHydrating] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<OperatorUser | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [stations, setStations] = useState<Station[]>([]);
  const [isWsConnected, setIsWsConnected] = useState(false);
  const [lastUpdateAt, setLastUpdateAt] = useState<string | null>(null);
  const [isStale, setIsStale] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [recentLiveEvents, setRecentLiveEvents] = useState<RealtimeEventEnvelope[]>([]);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const signOut = useCallback(() => {
    opsRealtime.disconnect();
    opsApi.setToken(null);
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setAccessDenied(false);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    opsApi.setUnauthorizedHandler(() => {
      signOut();
      pushToast({
        title: 'Session Expired',
        description: 'Please sign in again with an Operations Control account.',
        variant: 'warning',
      });
    });
    return () => opsApi.setUnauthorizedHandler(null);
  }, [signOut, pushToast]);

  // Hydrate auth & 12-station configuration from shared backend
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        try {
          const stRes = await opsApi.getStations();
          if (active) setStations(stRes.stations);
        } catch {
          // handled on pages if backend down
        }

        const saved = localStorage.getItem(TOKEN_STORAGE_KEY);
        if (saved) {
          opsApi.setToken(saved);
          try {
            const me = await opsApi.getMe();
            if (!active) return;
            setToken(saved);
            setUser(me.user);
            setAccessDenied(me.user.role !== 'OPERATIONS_ADMIN');
          } catch {
            localStorage.removeItem(TOKEN_STORAGE_KEY);
            opsApi.setToken(null);
          }
        }
      } finally {
        if (active) setIsHydrating(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Realtime WebSocket synchronization + stale detection + reconnection refresh
  useEffect(() => {
    if (!user || user.role !== 'OPERATIONS_ADMIN') {
      opsRealtime.disconnect();
      return;
    }

    const unsubStatus = opsRealtime.onStatusChange((connected) => {
      setIsWsConnected(connected);
      if (connected) {
        setIsStale(false);
        setLastUpdateAt(new Date().toISOString());
        void queryClient.invalidateQueries({ queryKey: ['ops'] });
      }
    });

    const unsubEvents = opsRealtime.onEvent((env) => {
      setLastUpdateAt(env.timestamp || new Date().toISOString());
      setIsStale(false);
      setRecentLiveEvents((prev) => [env, ...prev].slice(0, 30));

      // Invalidate relevant authoritative queries so UI stays synced without inventing local state
      void queryClient.invalidateQueries({ queryKey: ['ops', 'overview'] });
      void queryClient.invalidateQueries({ queryKey: ['ops', 'trains'] });
      void queryClient.invalidateQueries({ queryKey: ['ops', 'events'] });

      if (env.scheduleId) {
        void queryClient.invalidateQueries({ queryKey: ['ops', 'train', env.scheduleId] });
      }
      if (env.eventType === 'PLATFORM_CHANGED') {
        void queryClient.invalidateQueries({ queryKey: ['ops', 'platforms'] });
        void queryClient.invalidateQueries({ queryKey: ['ops', 'bookings'] });
      }
      if (env.eventType === 'PASSENGER_BOARDED' || env.eventType === 'BOARDING_STARTED' || env.eventType === 'JOURNEY_COMPLETED') {
        void queryClient.invalidateQueries({ queryKey: ['ops', 'bookings'] });
        void queryClient.invalidateQueries({ queryKey: ['ops', 'platforms'] });
      }
    });

    opsRealtime.connect(user.id);

    // Stale detection & fallback polling if WS disconnects
    const interval = setInterval(() => {
      if (!opsRealtime.isConnected()) {
        setIsStale(true);
        void queryClient.invalidateQueries({ queryKey: ['ops', 'overview'] });
      }
    }, 6000);

    return () => {
      unsubStatus();
      unsubEvents();
      clearInterval(interval);
    };
  }, [user, queryClient]);

  const signIn = useCallback(async (email: string, password: string) => {
    const res = await opsApi.login(email, password);
    opsApi.setToken(res.token);
    localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
    setToken(res.token);
    setUser(res.user);
    setAccessDenied(res.user.role !== 'OPERATIONS_ADMIN');
    setLastUpdateAt(new Date().toISOString());
  }, []);

  return (
    <OperationsContext.Provider
      value={{
        isHydrating,
        token,
        user,
        accessDenied,
        stations,
        isWsConnected,
        lastUpdateAt,
        isStale,
        toasts,
        recentLiveEvents,
        pushToast,
        dismissToast,
        signIn,
        signOut,
      }}
    >
      {children}
    </OperationsContext.Provider>
  );
};

export function useOperations(): OperationsContextValue {
  const ctx = useContext(OperationsContext);
  if (!ctx) throw new Error('useOperations must be used inside OperationsProvider');
  return ctx;
}
