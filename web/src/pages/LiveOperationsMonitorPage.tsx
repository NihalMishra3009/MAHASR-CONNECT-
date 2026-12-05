import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Radio,
  RefreshCw,
  ShieldCheck,
  Split,
  TrainFront,
  Wifi,
  WifiOff,
} from 'lucide-react';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import stationConcourse from '../assets/images/station-concourse.jpg';
import { StatusPill, toneFromSim } from '../components/StatusPill';
import { useOperations } from '../context/OperationsContext';
import { opsApi } from '../services/apiClient';
import { SimulatorPage } from './SimulatorPage';

export const LiveOperationsMonitorPage: React.FC = () => {
  const navigate = useNavigate();
  const { isWsConnected, isStale, lastUpdateAt, recentLiveEvents } = useOperations();
  const [showSimulatorDeck, setShowSimulatorDeck] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['ops', 'overview'],
    queryFn: () => opsApi.getOverview(),
    refetchInterval: 4000,
  });

  if (isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="skeleton" style={{ height: 132 }} />
        <div className="kpi-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ height: 100 }} />
          ))}
        </div>
        <div className="skeleton" style={{ height: 320 }} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card" style={{ borderColor: 'var(--status-cancelled)' }}>
        <h2 style={{ fontSize: 16, marginBottom: 8, color: 'var(--status-cancelled)' }}>
          Unable to load Live Operations Monitor
        </h2>
        <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 14 }}>
          {(error as Error)?.message || 'Backend connection error'}
        </p>
        <button type="button" className="btn btn-secondary" onClick={() => void refetch()}>
          <RefreshCw size={15} /> Retry
        </button>
      </div>
    );
  }

  const { kpis, trains, alerts, recentEvents, serverTimestamp } = data;
  const delayedServices = trains.filter((t) => t.simulation.delayMinutes > 0);
  const boardingServices = trains.filter((t) => t.simulation.boardingStatus === 'OPEN');
  const activeServices = trains.filter(
    (t) => t.simulation.isRunning || ['BOARDING', 'EN_ROUTE', 'APPROACHING'].includes(t.simulation.phase)
  );

  return (
    <>
      {/* Operational Health Visual Header */}
      <div className="visual-banner">
        <img
          src={stationConcourse}
          alt="MAHSR High-Speed Rail Operational Dispatch Concourse"
          className="visual-banner-img"
        />
        <div className="visual-banner-scrim" />
        <div className="visual-banner-content">
          <div>
            <div className="corridor-live-pill" style={{ marginBottom: 6 }}>
              <span className="corridor-live-dot" />
              <span>REAL-TIME OPERATIONS MONITOR • SIMULATOR TELEMETRY</span>
            </div>
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>
              Corridor Operational Health & Live Service Telemetry
            </h2>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              Live fleet dispatch, platform utilization, passenger boarding state, and backend system stream.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`btn btn-sm ${showSimulatorDeck ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setShowSimulatorDeck((v) => !v)}
            >
              <Cpu size={14} />
              {showSimulatorDeck ? 'Hide Simulator Controls' : 'Open Simulator Controls'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => navigate('/tracking')}
            >
              <Radio size={14} /> Corridor Schematic
            </button>
          </div>
        </div>
      </div>

      {/* Optional Embedded Train Simulator Dispatch Controls */}
      {showSimulatorDeck ? (
        <div
          className="card card-elevated"
          style={{ borderColor: 'var(--accent-border)', display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <div className="card-header" style={{ marginBottom: 0 }}>
            <span className="card-title">Shared Backend Simulator & Delay Control Console</span>
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--accent)' }}>
              SYNCED TO /api/operations/simulator/*
            </span>
          </div>
          <SimulatorPage />
        </div>
      ) : null}

      {/* Operational Health & Boarding KPIs */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Active Services</span>
          <span className="kpi-value" style={{ color: 'var(--accent)' }}>
            {kpis.activeTrains} / {kpis.totalScheduledTrains}
          </span>
          <span className="kpi-meta">{activeServices.length} running or in boarding window</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Platform Occupancy</span>
          <span className="kpi-value" style={{ color: 'var(--status-boarding)' }}>
            {kpis.platformOccupancyPct}%
          </span>
          <span className="kpi-meta">
            {kpis.occupiedPlatforms} / {kpis.totalPlatforms} platforms active
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Boarding Progress</span>
          <span className="kpi-value" style={{ color: 'var(--status-ontime)' }}>
            {boardingServices.length} Open
          </span>
          <span className="kpi-meta">
            {kpis.onboardPassengers} onboard • {kpis.activePassengerBookings} active tickets
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">Operational Health</span>
          <span
            className="kpi-value"
            style={{
              fontSize: 20,
              color:
                delayedServices.length > 0
                  ? 'var(--status-delayed)'
                  : isWsConnected && !isStale
                  ? 'var(--status-ontime)'
                  : 'var(--status-boarding)',
            }}
          >
            {delayedServices.length > 0
              ? `${delayedServices.length} Delayed`
              : isWsConnected && !isStale
              ? 'NOMINAL'
              : 'DEGRADED SYNC'}
          </span>
          <span className="kpi-meta">
            {isWsConnected ? 'WebSocket live' : 'REST polling active'} •{' '}
            {new Date(serverTimestamp).toLocaleTimeString()}
          </span>
        </div>
      </div>

      {/* Delayed Services & System Health Matrix */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <span className="card-title">Delayed Services & Active Alerts</span>
            <StatusPill
              label={delayedServices.length > 0 ? `${delayedServices.length} DELAYED` : 'ALL ON TIME'}
              tone={delayedServices.length > 0 ? 'delayed' : 'ontime'}
            />
          </div>

          {alerts.length === 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-secondary)', fontSize: 13.5 }}>
              <CheckCircle2 size={18} color="var(--status-ontime)" />
              <span>All corridor trains are maintaining scheduled timing with zero active delays.</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {alerts.map((a) => (
                <div
                  key={a.id}
                  onClick={() => navigate(`/trains/${a.scheduleId}`)}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: 'var(--bg-secondary)',
                    border: `1px solid ${a.severity === 'WARNING' ? 'rgba(245,158,11,0.4)' : 'rgba(56,189,248,0.35)'}`,
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <AlertTriangle
                      size={18}
                      color={a.severity === 'WARNING' ? 'var(--status-delayed)' : 'var(--status-boarding)'}
                    />
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>{a.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{a.detail}</div>
                    </div>
                  </div>
                  <ArrowRight size={15} color="var(--text-muted)" />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <span className="card-title">Subsystem Connectivity & Sync Health</span>
            {isWsConnected ? (
              <Wifi size={17} color="var(--status-ontime)" />
            ) : (
              <WifiOff size={17} color="var(--status-delayed)" />
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, background: 'var(--bg-secondary)' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Operations API & PostgreSQL</span>
              <StatusPill label="CONNECTED" tone="ontime" />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, background: 'var(--bg-secondary)' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Socket.IO Realtime Channel</span>
              <StatusPill
                label={isWsConnected && !isStale ? 'STREAMING' : 'FALLBACK POLLING'}
                tone={isWsConnected && !isStale ? 'ontime' : 'delayed'}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, background: 'var(--bg-secondary)' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Last Telemetry Sync</span>
              <span className="mono" style={{ fontSize: 12 }}>
                {lastUpdateAt ? new Date(lastUpdateAt).toLocaleTimeString() : new Date(serverTimestamp).toLocaleTimeString()}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: 12, marginTop: 2 }}>
              <ShieldCheck size={15} color="var(--accent)" />
              <span>Telemetry reflects simulated train clock speeds and shared passenger booking state.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Active Train Services Telemetry Table */}
      <div className="card">
        <div className="card-header">
          <span className="card-title">Live Train Services & Boarding Status ({trains.length})</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/platforms')}>
              <Split size={14} /> Platform Control
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>Service</th>
                <th>Corridor</th>
                <th>Phase / Sim</th>
                <th>Speed (Sim)</th>
                <th>Progress</th>
                <th>Platform & Gate</th>
                <th>Next Station</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {trains.map((t) => {
                const pct = Math.round(t.simulation.progressRatio * 100);
                const tone = toneFromSim(
                  t.simulation.phase,
                  t.simulation.delayMinutes,
                  t.simulation.boardingStatus
                );
                return (
                  <tr
                    key={t.scheduleId}
                    className="clickable"
                    onClick={() => navigate(`/trains/${t.scheduleId}`)}
                  >
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <TrainFront size={16} color="var(--accent)" />
                        <div>
                          <div className="mono" style={{ fontWeight: 700 }}>{t.trainNumber}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{t.trainName}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span style={{ fontWeight: 600 }}>{t.originCode} → {t.destinationCode}</span>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Dep {t.departureTime}</div>
                    </td>
                    <td>
                      <span className="mono" style={{ fontSize: 12 }}>
                        {t.simulation.isRunning ? 'RUNNING' : 'PAUSED'} • {t.simulation.phase}
                      </span>
                    </td>
                    <td className="mono">{t.simulation.currentSpeedKmh} km/h</td>
                    <td style={{ minWidth: 130 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ flex: 1, height: 6, background: 'var(--bg-secondary)', borderRadius: 4, overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: 'var(--accent)' }} />
                        </div>
                        <span className="mono" style={{ fontSize: 11.5 }}>{pct}%</span>
                      </div>
                    </td>
                    <td className="mono">
                      PF {t.assignedPlatform} • {t.boardingGate || '—'}
                    </td>
                    <td className="mono">
                      {t.simulation.nextStationCode || t.destinationCode} ({Math.round(t.simulation.etaNextStationMin)}m)
                    </td>
                    <td>
                      <StatusPill
                        label={
                          t.simulation.delayMinutes > 0
                            ? `Delayed +${t.simulation.delayMinutes}m`
                            : t.simulation.boardingStatus === 'OPEN'
                            ? 'Boarding Open'
                            : t.simulation.phase.replace('_', ' ')
                        }
                        tone={tone}
                        pulse={t.simulation.isRunning}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live WebSocket + Persisted System Events */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <span className="card-title">Recent Persisted System Events</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/events')}>
              Full Audit <ArrowRight size={14} />
            </button>
          </div>
          {recentEvents.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              No persisted events yet. Run simulator steps, boarding scans, or platform updates.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {recentEvents.slice(0, 6).map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => navigate(`/trains/${ev.scheduleId}`)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '9px 11px',
                    borderRadius: 9,
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    cursor: 'pointer',
                    gap: 10,
                  }}
                >
                  <div>
                    <div className="mono" style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)' }}>
                      {ev.eventType} • #{ev.trainNumber}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      Source: {ev.triggeredBy}
                    </div>
                  </div>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {new Date(ev.createdAt).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <span className="card-title">Live WebSocket Event Stream</span>
            <Activity size={16} color="var(--accent)" />
          </div>
          {recentLiveEvents.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Listening for live Socket.IO broadcasts (`simulation:tick`, `platform:changed`, `gate:scanned`).
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {recentLiveEvents.slice(0, 6).map((ev, idx) => (
                <div
                  key={`${ev.eventType}-${ev.timestamp}-${idx}`}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '9px 11px',
                    borderRadius: 9,
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 12,
                  }}
                >
                  <span className="mono" style={{ color: 'var(--accent)', fontWeight: 700 }}>
                    {ev.eventType}
                  </span>
                  <span className="mono" style={{ color: 'var(--text-muted)' }}>
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
