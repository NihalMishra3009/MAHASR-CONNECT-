import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ShellLayout } from './components/ShellLayout';
import { OperationsProvider, useOperations } from './context/OperationsContext';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { BookingsPage } from './pages/BookingsPage';
import { EventsAuditPage } from './pages/EventsAuditPage';
import { LiveOperationsMonitorPage } from './pages/LiveOperationsMonitorPage';
import { LiveTrackingPage } from './pages/LiveTrackingPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OperationsReportsPage } from './pages/OperationsReportsPage';
import { OverviewPage } from './pages/OverviewPage';
import { PlatformsPage } from './pages/PlatformsPage';
import { QrScannerPage } from './pages/QrScannerPage';
import { SettingsPage } from './pages/SettingsPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { TrainDetailPage } from './pages/TrainDetailPage';
import { TrainsPage } from './pages/TrainsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 3000,
      refetchOnWindowFocus: false,
    },
  },
});

const AppRoutes: React.FC = () => {
  const { isHydrating, token, user, accessDenied } = useOperations();

  if (isHydrating) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg-primary)' }}>
        <div style={{ textAlign: 'center' }}>
          <div className="ops-brand-badge" style={{ margin: '0 auto 12px', width: 46, height: 46 }}>
            PR
          </div>
          <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
            Connecting to PRAVAHA Operations Control…
          </div>
        </div>
      </div>
    );
  }

  if (!token || !user || accessDenied) {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route element={<ShellLayout />}>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/trains" element={<TrainsPage />} />
        <Route path="/trains/:scheduleId" element={<TrainDetailPage />} />
        <Route path="/tracking" element={<LiveTrackingPage />} />
        <Route path="/platforms" element={<PlatformsPage />} />
        <Route path="/bookings" element={<BookingsPage />} />
        <Route path="/scanner" element={<QrScannerPage />} />
        <Route path="/announcements" element={<AnnouncementsPage />} />
        <Route path="/monitor" element={<LiveOperationsMonitorPage />} />
        <Route path="/reports" element={<OperationsReportsPage />} />
        <Route path="/simulator" element={<SimulatorPage />} />
        <Route path="/events" element={<EventsAuditPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <OperationsProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </OperationsProvider>
    </QueryClientProvider>
  );
};

export default App;
