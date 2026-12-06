import {
  Activity,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MonitorCheck,
  QrCode,
  Radio,
  Settings,
  ShieldAlert,
  Split,
  Ticket,
  TrainFront,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import pravahaLogo from '../assets/images/pravaha-logo.jpeg';
import { useOperations } from '../context/OperationsContext';

const NAV_ITEMS = [
  { to: '/', label: 'Overview Dashboard', icon: LayoutDashboard, end: true },
  { to: '/trains', label: 'Train Management', icon: TrainFront },
  { to: '/tracking', label: 'Live Train Tracking', icon: Radio },
  { to: '/platforms', label: 'Platform Management', icon: Split },
  { to: '/bookings', label: 'Passenger Bookings', icon: Ticket },
  { to: '/scanner', label: 'QR Gate Scanner', icon: QrCode },
  { to: '/announcements', label: 'Alerts & Announcements', icon: Megaphone },
  { to: '/monitor', label: 'Live Operations Monitor', icon: MonitorCheck },
  { to: '/reports', label: 'Operations Reports', icon: BarChart3 },
  { to: '/events', label: 'Events & Audit', icon: Activity },
  { to: '/settings', label: 'System Settings', icon: Settings },
];

const ROUTE_TITLES: Record<string, { title: string; subtitle: string; crumb: string }> = {
  '/': {
    title: 'Overview Dashboard',
    subtitle: 'Real-time MAHSR Corridor Telemetry & KPIs',
    crumb: 'Overview Dashboard',
  },
  '/trains': {
    title: 'Train Management',
    subtitle: 'Scheduled Bullet Train Fleet & Timetables',
    crumb: 'Train Management',
  },
  '/tracking': {
    title: 'Live Train Tracking',
    subtitle: 'Illustrative 12-Station Schematic Corridor Monitor',
    crumb: 'Live Train Tracking',
  },
  '/platforms': {
    title: 'Platform Management',
    subtitle: 'Authoritative Station Platform & Gate Control',
    crumb: 'Platform Management',
  },
  '/bookings': {
    title: 'Passenger Bookings',
    subtitle: 'Booking Registry & Journey Lifecycle Status',
    crumb: 'Passenger Bookings',
  },
  '/scanner': {
    title: 'QR Gate Scanner',
    subtitle: 'Cryptographic Boarding Validation Terminal',
    crumb: 'QR Gate Scanner',
  },
  '/announcements': {
    title: 'Alerts & Announcements',
    subtitle: 'Targeted Passenger Communications',
    crumb: 'Alerts & Announcements',
  },
  '/monitor': {
    title: 'Live Operations Monitor',
    subtitle: 'Active Services, Boarding Progress & Simulator Telemetry',
    crumb: 'Live Operations Monitor',
  },
  '/simulator': {
    title: 'Simulator Dispatch Console',
    subtitle: 'Central Backend Demo Clock & Delay Engine',
    crumb: 'Live Operations Monitor / Simulator',
  },
  '/reports': {
    title: 'Operations Reports',
    subtitle: 'Adherence, Platform Utilization & Booking Analytics',
    crumb: 'Operations Reports',
  },
  '/events': {
    title: 'Events & Audit',
    subtitle: 'Persisted System & Operator Audit Trail',
    crumb: 'Events & Audit',
  },
  '/settings': {
    title: 'System Settings',
    subtitle: 'Operator Access, Sync Diagnostics & Corridor Info',
    crumb: 'System Settings',
  },
};

export const ShellLayout: React.FC = () => {
  const {
    user,
    isWsConnected,
    lastUpdateAt,
    isStale,
    toasts,
    dismissToast,
    recentLiveEvents,
    signOut,
  } = useOperations();

  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 820
  );
  const [notifOpen, setNotifOpen] = useState(false);
  const location = useLocation();

  const parts = location.pathname.split('/').filter(Boolean);
  const baseRoute = '/' + (parts[0] || '');
  const meta = ROUTE_TITLES[baseRoute] ?? {
    title: 'Train Operations Detail',
    subtitle: 'PRAVAHA Operations Control Center',
    crumb: 'Operations Detail',
  };
  const breadcrumbText =
    baseRoute === '/trains' && parts[1]
      ? `PRAVAHA / Train Management / Schedule #${parts[1]}`
      : `PRAVAHA / ${meta.crumb}`;

  return (
    <div className="ops-shell">
      <aside className={`ops-sidebar ${collapsed ? 'collapsed' : ''}`}>
        <div className="ops-sidebar-header">
          <div className="ops-brand">
            <div className="ops-brand-badge">
              <img src={pravahaLogo} alt="PRAVAHA logo" className="ops-brand-logo" />
            </div>
            {!collapsed ? (
              <div>
                <div className="ops-brand-title">PRAVAHA</div>
                <div className="ops-brand-sub">HIGH-SPEED RAIL OPERATIONS</div>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            style={{ padding: 6 }}
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>

        <nav className="ops-nav" aria-label="Operations Modules">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `ops-nav-item ${isActive ? 'active' : ''}`}
                title={collapsed ? item.label : undefined}
              >
                <Icon size={18} style={{ flexShrink: 0 }} />
                {!collapsed ? <span>{item.label}</span> : null}
              </NavLink>
            );
          })}
        </nav>

        <div style={{ padding: 12, borderTop: '1px solid var(--border-subtle)' }}>
          {!collapsed ? (
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 10 }}>
              Signed in as <strong style={{ color: 'var(--text-primary)' }}>{user?.fullName}</strong>
              <div style={{ color: 'var(--accent)', marginTop: 2 }}>{user?.role}</div>
            </div>
          ) : null}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ width: '100%' }}
            onClick={signOut}
            title="Sign Out"
          >
            <LogOut size={15} />
            {!collapsed ? <span>Sign Out</span> : null}
          </button>
        </div>
      </aside>

      <div className="ops-main">
        <header className="ops-topbar">
          <div className="ops-topbar-left">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setCollapsed((c) => !c)}
              aria-label="Toggle navigation"
              style={{ padding: 6 }}
            >
              <Menu size={16} />
            </button>
            <div>
              <nav aria-label="Breadcrumb" style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600, letterSpacing: '0.03em' }}>
                {breadcrumbText}
              </nav>
              <div className="ops-page-title">{meta.title}</div>
              <div className="ops-page-subtitle">{meta.subtitle}</div>
            </div>
          </div>

          <div className="ops-topbar-right">
            {isStale ? (
              <span
                className="status-pill"
                style={{
                  color: 'var(--status-delayed)',
                  background: 'var(--status-delayed-bg)',
                  border: '1px solid rgba(245,158,11,0.4)',
                }}
              >
                <ShieldAlert size={13} />
                Stale Sync — Retrying
              </span>
            ) : null}

            <span
              className="status-pill"
              style={{
                color: isWsConnected ? 'var(--status-ontime)' : 'var(--status-delayed)',
                background: isWsConnected ? 'var(--status-ontime-bg)' : 'var(--status-delayed-bg)',
                border: `1px solid ${isWsConnected ? 'rgba(56,211,153,0.35)' : 'rgba(245,158,11,0.35)'}`,
              }}
              title={lastUpdateAt ? `Last update: ${new Date(lastUpdateAt).toLocaleTimeString()}` : ''}
            >
              {isWsConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
              {isWsConnected ? 'WS Live' : 'Polling Fallback'}
            </span>

            {lastUpdateAt ? (
              <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                {new Date(lastUpdateAt).toLocaleTimeString()}
              </span>
            ) : null}

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Live Operational Feed"
              >
                <Bell size={15} />
                <span>{recentLiveEvents.length}</span>
              </button>

              {notifOpen ? (
                <div
                  className="card card-elevated"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 42,
                    width: 340,
                    maxHeight: 360,
                    overflowY: 'auto',
                    zIndex: 50,
                  }}
                >
                  <div className="card-header" style={{ marginBottom: 8 }}>
                    <span className="card-title">Live WebSocket Feed</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setNotifOpen(false)}
                      style={{ padding: 4 }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                  {recentLiveEvents.length === 0 ? (
                    <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      Listening for live train, platform, and boarding events…
                    </p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {recentLiveEvents.slice(0, 10).map((ev, idx) => (
                        <div
                          key={`${ev.eventType}-${ev.timestamp}-${idx}`}
                          style={{
                            padding: 8,
                            borderRadius: 8,
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-subtle)',
                            fontSize: 12,
                          }}
                        >
                          <div style={{ fontWeight: 700, color: 'var(--accent)' }}>{ev.eventType}</div>
                          <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
                            {ev.scheduleId ? `Schedule #${ev.scheduleId} • ` : ''}
                            {new Date(ev.timestamp).toLocaleTimeString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="ops-content">
          <Outlet />
        </main>
      </div>

      {/* Toast Stack */}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => {
          const borderColor =
            t.variant === 'error'
              ? 'var(--status-cancelled)'
              : t.variant === 'warning'
              ? 'var(--status-delayed)'
              : t.variant === 'info'
              ? 'var(--status-boarding)'
              : 'var(--status-ontime)';
          return (
            <div key={t.id} className="toast-item" style={{ borderLeftColor: borderColor }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{t.title}</div>
                {t.description ? (
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                    {t.description}
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
                aria-label="Dismiss notification"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
