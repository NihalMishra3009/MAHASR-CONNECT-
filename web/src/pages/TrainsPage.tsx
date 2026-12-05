import { useQuery } from '@tanstack/react-query';
import { Search, TrainFront } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import coachInterior from '../assets/images/coach-interior.jpg';
import { StatusPill, toneFromSim } from '../components/StatusPill';
import { opsApi } from '../services/apiClient';

export const TrainsPage: React.FC = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [direction, setDirection] = useState<'ALL' | 'NORTHBOUND' | 'SOUTHBOUND'>('ALL');
  const [serviceType, setServiceType] = useState<'ALL' | 'LIMITED_STOP' | 'ALL_STOP' | 'EXPRESS_SHUTTLE'>('ALL');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['ops', 'trains'],
    queryFn: () => opsApi.getTrains(),
    refetchInterval: 8000,
  });

  const filtered = useMemo(() => {
    const list = data?.trains ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((t) => {
      if (direction !== 'ALL' && t.direction !== direction) return false;
      if (serviceType !== 'ALL' && t.serviceType !== serviceType) return false;
      if (!q) return true;
      return (
        t.trainNumber.toLowerCase().includes(q) ||
        t.trainName.toLowerCase().includes(q) ||
        t.originCode.toLowerCase().includes(q) ||
        t.destinationCode.toLowerCase().includes(q)
      );
    });
  }, [data?.trains, search, direction, serviceType]);

  return (
    <>
      <div className="visual-banner">
        <img
          src={coachInterior}
          alt="MAHSR Bullet Train Passenger Cabin"
          className="visual-banner-img"
        />
        <div className="visual-banner-scrim" />
        <div className="visual-banner-content">
          <div>
            <div className="corridor-live-pill" style={{ marginBottom: 6 }}>
              <span>HIGH-SPEED FLEET OPERATIONS</span>
            </div>
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>
              Mumbai–Ahmedabad Shinkansen-Class Corridor Fleet
            </h2>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              Standard, Executive & Business Coach Configurations • Live Schedule & Delay Synchronization
            </p>
          </div>
          <div className="hero-stat-chip">
            <div className="hero-stat-label">Scheduled Fleet</div>
            <div className="hero-stat-value">{data?.trains?.length ?? 0} Trains</div>
          </div>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 240px' }}>
          <Search
            size={15}
            color="var(--text-muted)"
            style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            className="input"
            style={{ paddingLeft: 36 }}
            placeholder="Search train number, name, or corridor code…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="select"
          style={{ width: 170 }}
          value={direction}
          onChange={(e) => setDirection(e.target.value as typeof direction)}
        >
          <option value="ALL">All Directions</option>
          <option value="NORTHBOUND">Northbound (MUM→SBR)</option>
          <option value="SOUTHBOUND">Southbound (SBR→MUM)</option>
        </select>

        <select
          className="select"
          style={{ width: 180 }}
          value={serviceType}
          onChange={(e) => setServiceType(e.target.value as typeof serviceType)}
        >
          <option value="ALL">All Service Types</option>
          <option value="LIMITED_STOP">Limited Stop</option>
          <option value="EXPRESS_SHUTTLE">Express Shuttle</option>
          <option value="ALL_STOP">All 12 Stops</option>
        </select>
      </div>

      <div className="card">
        <div className="card-header">
          <span className="card-title">MAHSR Fleet Schedule & Live Status ({filtered.length})</span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Click any train row to inspect timetable, coaches, and bookings
          </span>
        </div>

        {isLoading ? (
          <div className="skeleton" style={{ height: 280 }} />
        ) : error ? (
          <div>
            <p style={{ color: 'var(--status-cancelled)', marginBottom: 10 }}>
              {(error as Error).message}
            </p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void refetch()}>
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)' }}>No trains match your filter criteria.</p>
        ) : (
          <div className="table-wrap">
            <table className="ops-table">
              <thead>
                <tr>
                  <th>Train #</th>
                  <th>Train Name</th>
                  <th>Service Type</th>
                  <th>Source</th>
                  <th>Destination</th>
                  <th>Departure</th>
                  <th>Arrival</th>
                  <th>Location</th>
                  <th>Next Station</th>
                  <th>ETA</th>
                  <th>Delay</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => {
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
                      <td className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <TrainFront size={14} /> {t.trainNumber}
                        </span>
                      </td>
                      <td style={{ fontWeight: 600 }}>{t.trainName}</td>
                      <td>
                        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {t.serviceType.replace('_', ' ')}
                        </span>
                      </td>
                      <td>{t.originName} ({t.originCode})</td>
                      <td>{t.destinationName} ({t.destinationCode})</td>
                      <td className="mono">{t.departureTime}</td>
                      <td className="mono">{t.arrivalTime}</td>
                      <td className="mono">{t.simulation.currentStationCode || t.originCode}</td>
                      <td className="mono">{t.simulation.nextStationCode || t.destinationCode}</td>
                      <td className="mono">{Math.round(t.simulation.etaDestinationMin)}m</td>
                      <td
                        className="mono"
                        style={{
                          color: t.simulation.delayMinutes > 0 ? 'var(--status-delayed)' : 'var(--text-muted)',
                          fontWeight: t.simulation.delayMinutes > 0 ? 700 : 400,
                        }}
                      >
                        {t.simulation.delayMinutes > 0 ? `+${t.simulation.delayMinutes}m` : '0m'}
                      </td>
                      <td>
                        <StatusPill
                          label={t.simulation.phase.replace('_', ' ')}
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
        )}
      </div>
    </>
  );
};
