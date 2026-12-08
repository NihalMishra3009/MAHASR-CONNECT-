import { CORRIDOR_CONSTANTS } from '@pravaha/contracts';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Radio, TrainFront } from 'lucide-react';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StatusPill, toneFromSim } from '../components/StatusPill';
import { useOperations } from '../context/OperationsContext';
import { opsApi } from '../services/apiClient';

export const LiveTrackingPage: React.FC = () => {
  const navigate = useNavigate();
  const { stations, lastUpdateAt, isStale } = useOperations();
  const [selectedScheduleId, setSelectedScheduleId] = useState<number | null>(null);

  const { data, isLoading, error, dataUpdatedAt } = useQuery({
    queryKey: ['ops', 'trains'],
    queryFn: () => opsApi.getTrains(),
    refetchInterval: 4000,
  });

  const trains = data?.trains ?? [];
  const selectedTrain =
    trains.find((t) => t.scheduleId === selectedScheduleId) ?? trains[0] ?? null;

  const totalKm = stations[stations.length - 1]?.kmFromMumbai || CORRIDOR_CONSTANTS.totalDistanceKm;

  return (
    <>
      {/* Schematic Disclaimer + Sync Timestamp */}
      <div
        className="card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          borderColor: isStale ? 'var(--status-delayed-border)' : 'var(--border-subtle)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Radio size={18} color={isStale ? 'var(--status-delayed)' : 'var(--accent)'} />
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>
              Illustrative Schematic Corridor Map (Not a Geographical GPS Map)
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              All train positions, speeds, and ETAs are driven strictly by the central backend simulator.
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {isStale ? (
            <StatusPill label="Stale Connection" tone="delayed" />
          ) : (
            <StatusPill label="Synced with Backend" tone="ontime" pulse />
          )}
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Updated: {new Date(lastUpdateAt || dataUpdatedAt || Date.now()).toLocaleTimeString()}
          </span>
        </div>
      </div>

      {/* 12-Station Interactive Corridor Schematic */}
      <div className="card card-elevated">
        <div className="card-header">
          <span className="card-title">
            Mumbai (BKC) ↔ Sabarmati Corridor ({stations.length} Official Stations • {CORRIDOR_CONSTANTS.totalDistanceKm} km)
          </span>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Top Track: Northbound (MUM → SBR) • Bottom Track: Southbound (SBR → MUM)
          </span>
        </div>

        {isLoading ? (
          <div className="skeleton" style={{ height: 260 }} />
        ) : error ? (
          <p style={{ color: 'var(--status-cancelled)' }}>{(error as Error).message}</p>
        ) : (
          <div style={{ overflowX: 'auto', paddingBottom: 12 }}>
            <div style={{ minWidth: 960, padding: '26px 28px', position: 'relative' }}>
              {/* Northbound Rail Line */}
              <div style={{ marginBottom: 42, position: 'relative' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', marginBottom: 18 }}>
                  NORTHBOUND → (MUMBAI BKC TO SABARMATI)
                </div>
                <div
                  style={{
                    height: 6,
                    borderRadius: 3,
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-strong)',
                    position: 'relative',
                  }}
                >
                  {trains
                    .filter((t) => t.direction === 'NORTHBOUND')
                    .map((t) => {
                      const pct = Math.max(0, Math.min(100, t.simulation.progressRatio * 100));
                      const isSel = selectedTrain?.scheduleId === t.scheduleId;
                      const delayed = t.simulation.delayMinutes > 0;
                      return (
                        <button
                          key={t.scheduleId}
                          type="button"
                          onClick={() => setSelectedScheduleId(t.scheduleId)}
                          title={`Train ${t.trainNumber}: ${t.simulation.currentKm} km (${Math.round(pct)}%)`}
                          style={{
                            position: 'absolute',
                            left: `${pct}%`,
                            top: '50%',
                            transform: 'translate(-50%, -50%)',
                            background: delayed
                              ? 'var(--status-delayed)'
                              : isSel
                              ? 'var(--accent)'
                              : 'var(--status-boarding)',
                            color: '#ffffff',
                            border: isSel ? '2px solid var(--text-primary)' : '1px solid #ffffff',
                            borderRadius: 999,
                            padding: '4px 9px',
                            fontSize: 11,
                            fontWeight: 800,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            cursor: 'pointer',
                            transition: 'left 550ms ease-out',
                            zIndex: isSel ? 12 : 6,
                            boxShadow: '0 4px 12px rgba(16,16,53,0.18)',
                          }}
                        >
                          <TrainFront size={12} />
                          <span className="mono">{t.trainNumber}</span>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* 12 Station Nodes */}
              <div
                style={{
                  position: 'relative',
                  height: 74,
                  marginBottom: 24,
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: 12,
                    height: 2,
                    background: 'var(--border-subtle)',
                  }}
                />
                {stations.map((st) => {
                  const leftPct = (st.kmFromMumbai / totalKm) * 100;
                  return (
                    <div
                      key={st.code}
                      style={{
                        position: 'absolute',
                        left: `${leftPct}%`,
                        top: 4,
                        transform: 'translateX(-50%)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        width: 78,
                      }}
                    >
                      <div
                        style={{
                          width: 14,
                          height: 14,
                          borderRadius: '50%',
                          background: st.isUnderground ? 'var(--status-boarding)' : 'var(--bg-secondary)',
                          border: '2px solid var(--accent)',
                        }}
                      />
                      <span className="mono" style={{ fontSize: 11, fontWeight: 700, marginTop: 6 }}>
                        {st.code}
                      </span>
                      <span
                        style={{
                          fontSize: 10,
                          color: 'var(--text-secondary)',
                          textAlign: 'center',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {st.shortName}
                      </span>
                      <span className="mono" style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                        {st.kmFromMumbai}km
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Southbound Rail Line */}
              <div style={{ marginTop: 18, position: 'relative' }}>
                <div
                  style={{
                    height: 6,
                    borderRadius: 3,
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-strong)',
                    position: 'relative',
                  }}
                >
                  {trains
                    .filter((t) => t.direction === 'SOUTHBOUND')
                    .map((t) => {
                      // Southbound moves from Sabarmati (100%) toward Mumbai (0%)
                      const pct = Math.max(0, Math.min(100, (1 - t.simulation.progressRatio) * 100));
                      const isSel = selectedTrain?.scheduleId === t.scheduleId;
                      const delayed = t.simulation.delayMinutes > 0;
                      return (
                        <button
                          key={t.scheduleId}
                          type="button"
                          onClick={() => setSelectedScheduleId(t.scheduleId)}
                          title={`Train ${t.trainNumber}: ${t.simulation.currentKm} km (${Math.round(t.simulation.progressRatio * 100)}%)`}
                          style={{
                            position: 'absolute',
                            left: `${pct}%`,
                            top: '50%',
                            transform: 'translate(-50%, -50%)',
                            background: delayed
                              ? 'var(--status-delayed)'
                              : isSel
                              ? 'var(--accent)'
                              : 'var(--status-boarding)',
                            color: '#ffffff',
                            border: isSel ? '2px solid var(--text-primary)' : '1px solid #ffffff',
                            borderRadius: 999,
                            padding: '4px 9px',
                            fontSize: 11,
                            fontWeight: 800,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            cursor: 'pointer',
                            transition: 'left 550ms ease-out',
                            zIndex: isSel ? 12 : 6,
                            boxShadow: '0 4px 12px rgba(16,16,53,0.18)',
                          }}
                        >
                          <span className="mono">{t.trainNumber}</span>
                          <TrainFront size={12} />
                        </button>
                      );
                    })}
                </div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--status-boarding)', marginTop: 18 }}>
                  ← SOUTHBOUND (SABARMATI TO MUMBAI BKC)
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Selected Train Telemetry & Fleet Cards */}
      {selectedTrain ? (
        <div className="card">
          <div className="card-header">
            <div>
              <span className="card-title">
                Selected Train Telemetry: #{selectedTrain.trainNumber} • {selectedTrain.trainName}
              </span>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                {selectedTrain.originName} → {selectedTrain.destinationName} ({selectedTrain.direction})
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <StatusPill
                label={selectedTrain.simulation.phase.replace('_', ' ')}
                tone={toneFromSim(
                  selectedTrain.simulation.phase,
                  selectedTrain.simulation.delayMinutes,
                  selectedTrain.simulation.boardingStatus
                )}
                pulse={selectedTrain.simulation.isRunning}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigate(`/trains/${selectedTrain.scheduleId}`)}
              >
                Inspect Train <ArrowRight size={14} />
              </button>
            </div>
          </div>

          <div className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">Progress</span>
              <span className="kpi-value mono">{Math.round(selectedTrain.simulation.progressRatio * 100)}%</span>
              <span className="kpi-meta">{selectedTrain.simulation.currentKm.toFixed(1)} km covered</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Live Speed</span>
              <span className="kpi-value mono" style={{ color: 'var(--accent)' }}>
                {selectedTrain.simulation.currentSpeedKmh} km/h
              </span>
              <span className="kpi-meta">{selectedTrain.simulation.speedMultiplier}× Demo Clock</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Current / Next Station</span>
              <span className="kpi-value mono" style={{ fontSize: 20 }}>
                {selectedTrain.simulation.currentStationCode || selectedTrain.originCode} →{' '}
                {selectedTrain.simulation.nextStationCode || selectedTrain.destinationCode}
              </span>
              <span className="kpi-meta">
                Next ETA: {Math.round(selectedTrain.simulation.etaNextStationMin)} min
              </span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Destination ETA & Delay</span>
              <span
                className="kpi-value mono"
                style={{
                  fontSize: 22,
                  color:
                    selectedTrain.simulation.delayMinutes > 0
                      ? 'var(--status-delayed)'
                      : 'var(--status-ontime)',
                }}
              >
                {Math.round(selectedTrain.simulation.etaDestinationMin)} min
              </span>
              <span className="kpi-meta">
                {selectedTrain.simulation.delayMinutes > 0 ? (
                  <span style={{ color: 'var(--status-delayed)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <AlertTriangle size={12} /> +{selectedTrain.simulation.delayMinutes}m delay
                  </span>
                ) : (
                  'Operating on schedule'
                )}
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
};
