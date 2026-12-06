import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Radio,
  RefreshCw,
  Split,
  TrainFront,
} from 'lucide-react';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import bulletTrainHero from '../assets/images/bullet-train-hero.jpg';
import stationConcourse from '../assets/images/station-concourse.jpg';
import { StatusPill, toneFromSim } from '../components/StatusPill';
import { opsApi } from '../services/apiClient';

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['ops', 'overview'],
    queryFn: () => opsApi.getOverview(),
    refetchInterval: 10000,
  });

  if (isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="kpi-grid">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ height: 102 }} />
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
          Unable to load Operations Overview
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

  const { kpis, trains, alerts, recentEvents } = data;

  const kpiCards = [
    { label: 'Scheduled Trains', value: kpis.totalScheduledTrains, meta: 'Full 12-station corridor', color: 'var(--text-primary)' },
    { label: 'Active Trains', value: kpis.activeTrains, meta: 'Boarding / En-route / Approaching', color: 'var(--accent)' },
    { label: 'On-Time Services', value: kpis.onTimeTrains, meta: 'Zero active delay', color: 'var(--status-ontime)' },
    { label: 'Delayed Trains', value: kpis.delayedTrains, meta: 'Active schedule delay', color: kpis.delayedTrains > 0 ? 'var(--status-delayed)' : 'var(--text-primary)' },
    { label: 'Boarding Now', value: kpis.boardingTrains, meta: 'Open gate boarding', color: 'var(--status-boarding)' },
    { label: 'Completed Runs', value: kpis.completedJourneys, meta: 'Arrived at terminus', color: 'var(--status-completed)' },
    { label: 'Passenger Bookings', value: kpis.passengerBookings, meta: `${kpis.onboardPassengers} onboard now`, color: 'var(--accent)' },
    { label: 'Platform Occupancy', value: `${kpis.platformOccupancyPct}%`, meta: `${kpis.occupiedPlatforms} / ${kpis.totalPlatforms} platforms`, color: 'var(--status-boarding)' },
  ];

  const chartData = trains.map((t) => ({
    name: t.trainNumber,
    progress: Math.round(t.simulation.progressRatio * 100),
    delay: t.simulation.delayMinutes,
  }));

  return (
    <>
      {/* Flagship Bullet Train Corridor Hero */}
      <section className="hero-showcase" aria-label="MAHSR Corridor Hero">
        <img
          src={bulletTrainHero}
          alt="PRAVAHA High-Speed Bullet Train on MAHSR elevated corridor"
          className="hero-showcase-img"
        />
        <div className="hero-showcase-scrim" />
        <div className="hero-showcase-body">
          <div className="hero-showcase-copy">
            <div className="corridor-live-pill">
              <span className="corridor-live-dot" />
              <span>MUMBAI BKC ↔ SABARMATI • 508 KM HIGH-SPEED CORRIDOR</span>
            </div>
            <h1 className="hero-showcase-title">
              PRAVAHA Operations Control Centre
            </h1>
            <p className="hero-showcase-subtitle">
              Unified live dispatch for {kpis.totalScheduledTrains} corridor bullet trains — coordinating train status, station platforms, digital QR boarding, and real-time passenger updates.
            </p>
            <div className="hero-showcase-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate('/tracking')}
              >
                <Radio size={15} /> Live Corridor Map
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/trains')}
              >
                <TrainFront size={15} /> Manage Fleet
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/platforms')}
              >
                <Split size={15} /> Platform Control
              </button>
            </div>
          </div>

          <div className="hero-telemetry-glass">
            <div className="hero-stat-chip">
              <div className="hero-stat-label">Active Services</div>
              <div className="hero-stat-value">
                {kpis.activeTrains} / {kpis.totalScheduledTrains}
              </div>
            </div>
            <div className="hero-stat-chip">
              <div className="hero-stat-label">On-Time Rate</div>
              <div className="hero-stat-value">
                {kpis.totalScheduledTrains > 0
                  ? `${Math.round((kpis.onTimeTrains / kpis.totalScheduledTrains) * 100)}%`
                  : '100%'}
              </div>
            </div>
            <div className="hero-stat-chip">
              <div className="hero-stat-label">Passengers</div>
              <div className="hero-stat-value">{kpis.passengerBookings}</div>
            </div>
          </div>
        </div>
      </section>

      {/* 8 Real Backend KPI Cards */}
      <div className="kpi-grid">
        {kpiCards.map((k) => (
          <div key={k.label} className="kpi-card">
            <span className="kpi-label">{k.label}</span>
            <span className="kpi-value" style={{ color: k.color }}>
              {k.value}
            </span>
            <span className="kpi-meta">{k.meta}</span>
          </div>
        ))}
      </div>

      {/* Active Alerts & Corridor Progress Chart */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <span className="card-title">Active Operational Alerts</span>
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {alerts.length} active
            </span>
          </div>
          {alerts.length === 0 ? (
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              All 8 corridor services operating normally with zero active delays or warnings.
            </p>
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
                  <ArrowRight size={16} color="var(--text-muted)" />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <span className="card-title">Corridor Progress & Delay Snapshot</span>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>% Route Complete</span>
          </div>
          <div style={{ width: '100%', height: 210 }}>
            <ResponsiveContainer>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e3549" />
                <XAxis dataKey="name" stroke="#9aaab8" fontSize={11} />
                <YAxis stroke="#9aaab8" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    background: '#203448',
                    border: '1px solid #2c4b66',
                    borderRadius: 8,
                    color: '#f0f4f8',
                  }}
                />
                <Bar dataKey="progress" name="Progress %" fill="#69d6b0" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Train Activity & Upcoming Departures */}
      <div className="card">
        <div className="card-header">
          <span className="card-title">Live Train Activity & Departures</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => navigate('/trains')}
          >
            View All Trains <ArrowRight size={14} />
          </button>
        </div>

        <div className="table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>Train</th>
                <th>Corridor</th>
                <th>Departure</th>
                <th>Platform</th>
                <th>Location</th>
                <th>Next Stop</th>
                <th>ETA Dest</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {trains.map((t) => {
                const tone = toneFromSim(
                  t.simulation.phase,
                  t.simulation.delayMinutes,
                  t.simulation.boardingStatus
                );
                const statusLabel =
                  t.simulation.delayMinutes > 0
                    ? `Delayed +${t.simulation.delayMinutes}m`
                    : t.simulation.boardingStatus === 'OPEN'
                    ? 'Boarding'
                    : t.simulation.phase.replace('_', ' ');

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
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.direction}</div>
                    </td>
                    <td className="mono">{t.departureTime}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/platforms?station=${t.originCode}`);
                        }}
                      >
                        PF {t.assignedPlatform}
                      </button>
                    </td>
                    <td className="mono">{t.simulation.currentStationCode || t.originCode}</td>
                    <td className="mono">{t.simulation.nextStationCode || t.destinationCode}</td>
                    <td className="mono">{Math.round(t.simulation.etaDestinationMin)}m</td>
                    <td>
                      <StatusPill label={statusLabel} tone={tone} pulse={t.simulation.isRunning} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Platform Overview Cards */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="visual-banner" style={{ borderRadius: 0, border: 'none', borderBottom: '1px solid var(--border-subtle)', minHeight: 108 }}>
          <img
            src={stationConcourse}
            alt="MAHSR High-Speed Rail Station Concourse and Platforms"
            className="visual-banner-img"
          />
          <div className="visual-banner-scrim" />
          <div className="visual-banner-content">
            <div>
              <div className="card-title" style={{ fontSize: 16 }}>
                Platform Overview (Terminals & Key Hubs)
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                Authoritative platform & boarding gate status across 12 corridor hubs
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => navigate('/platforms')}
            >
              Open Platform Control <ArrowRight size={14} />
            </button>
          </div>
        </div>
        <div className="grid-3" style={{ gap: 12, padding: 18 }}>
          {(['MUM', 'SRT', 'VDD', 'ADI', 'SBR', 'THN'] as const).map((code) => {
            const stationTrains = trains.filter((t) => t.originCode === code);
            const activeTrain = stationTrains[0];
            return (
              <div
                key={code}
                onClick={() => navigate(`/platforms?station=${code}`)}
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                    {code}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {activeTrain
                      ? `Train #${activeTrain.trainNumber} • PF ${activeTrain.assignedPlatform}`
                      : 'Intermediate Corridor Hub'}
                  </div>
                </div>
                <StatusPill
                  label={activeTrain ? activeTrain.simulation.boardingStatus : 'MONITORED'}
                  tone={
                    activeTrain?.simulation.boardingStatus === 'OPEN' ? 'boarding' : 'ontime'
                  }
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Operational Events */}
      <div className="card">
        <div className="card-header">
          <span className="card-title">Recent Operational & Simulator Events</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => navigate('/events')}
          >
            Full Audit Log <ArrowRight size={14} />
          </button>
        </div>

        {recentEvents.length === 0 ? (
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            No operational events logged yet. Trigger boarding, platform changes, or simulator ticks to view live audit records.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {recentEvents.slice(0, 8).map((ev) => (
              <div
                key={ev.id}
                onClick={() => navigate(`/trains/${ev.scheduleId}`)}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  cursor: 'pointer',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Clock size={15} color="var(--accent)" />
                  <div>
                    <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)' }}>
                      {ev.eventType}
                    </span>
                    <span style={{ marginLeft: 8, fontSize: 13 }}>
                      Train {ev.trainNumber} ({ev.trainName})
                    </span>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      Source: {ev.triggeredBy} • {JSON.stringify(ev.payload)}
                    </div>
                  </div>
                </div>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                  {new Date(ev.createdAt).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
};
