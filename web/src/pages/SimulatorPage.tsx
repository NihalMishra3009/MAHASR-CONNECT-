import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Clock,
  FastForward,
  Flag,
  Pause,
  Play,
  RotateCcw,
  Zap,
} from 'lucide-react';
import React, { useState } from 'react';
import { ConfirmModal } from '../components/ConfirmModal';
import { StatusPill, toneFromSim } from '../components/StatusPill';
import { useOperations } from '../context/OperationsContext';
import { opsApi } from '../services/apiClient';

export const SimulatorPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { pushToast } = useOperations();

  const [selectedScheduleId, setSelectedScheduleId] = useState<number>(1);
  const [delayMinutes, setDelayMinutes] = useState<number>(10);
  const [delayReason, setDelayReason] = useState('Signal clearance speed restriction');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const trainsQuery = useQuery({
    queryKey: ['ops', 'trains'],
    queryFn: () => opsApi.getTrains(),
    refetchInterval: 3000,
  });

  const eventsQuery = useQuery({
    queryKey: ['ops', 'events', { scheduleId: selectedScheduleId }],
    queryFn: () => opsApi.getEvents({ scheduleId: selectedScheduleId }),
    refetchInterval: 4000,
  });

  const trains = trainsQuery.data?.trains ?? [];
  const selectedTrain =
    trains.find((t) => t.scheduleId === selectedScheduleId) ?? trains[0] ?? null;

  const simMut = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => {
      setResetConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['ops'] });
    },
    onError: (err) => {
      setResetConfirmOpen(false);
      pushToast({
        title: 'Simulator Command Failed',
        description: (err as Error).message,
        variant: 'error',
      });
    },
  });

  return (
    <>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
        <div>
          <label htmlFor="sim-train" className="field-label">
            Target Train Schedule (Single Backend Source of Truth)
          </label>
          <select
            id="sim-train"
            className="select"
            style={{ width: 340 }}
            value={selectedTrain?.scheduleId ?? selectedScheduleId}
            onChange={(e) => setSelectedScheduleId(Number(e.target.value))}
          >
            {trains.map((t) => (
              <option key={t.scheduleId} value={t.scheduleId}>
                #{t.trainNumber} {t.trainName} ({t.originCode}→{t.destinationCode} • {t.departureTime})
              </option>
            ))}
          </select>
        </div>

        {selectedTrain ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <StatusPill
              label={selectedTrain.simulation.isRunning ? 'SIMULATOR RUNNING' : 'PAUSED'}
              tone={selectedTrain.simulation.isRunning ? 'ontime' : 'completed'}
              pulse={selectedTrain.simulation.isRunning}
            />
            <StatusPill
              label={selectedTrain.simulation.phase.replace('_', ' ')}
              tone={toneFromSim(
                selectedTrain.simulation.phase,
                selectedTrain.simulation.delayMinutes,
                selectedTrain.simulation.boardingStatus
              )}
            />
          </div>
        ) : null}
      </div>

      {selectedTrain ? (
        <div className="grid-2">
          {/* Live Telemetry + Lifecycle Controls */}
          <div className="card card-elevated" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card-header" style={{ marginBottom: 0 }}>
              <span className="card-title">
                Train #{selectedTrain.trainNumber} Demo Clock & Kinematics
              </span>
              <span className="mono" style={{ fontSize: 12, color: 'var(--accent)' }}>
                {selectedTrain.simulation.speedMultiplier}× Accelerated
              </span>
            </div>

            <div className="kpi-grid">
              <div className="kpi-card">
                <span className="kpi-label">Progress</span>
                <span className="kpi-value mono">{Math.round(selectedTrain.simulation.progressRatio * 100)}%</span>
                <span className="kpi-meta">{selectedTrain.simulation.currentKm.toFixed(1)} km</span>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Speed</span>
                <span className="kpi-value mono" style={{ color: 'var(--accent)' }}>
                  {selectedTrain.simulation.currentSpeedKmh}
                </span>
                <span className="kpi-meta">km/h</span>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Next Station</span>
                <span className="kpi-value mono" style={{ fontSize: 20 }}>
                  {selectedTrain.simulation.nextStationCode || selectedTrain.destinationCode}
                </span>
                <span className="kpi-meta">ETA {Math.round(selectedTrain.simulation.etaNextStationMin)}m</span>
              </div>
              <div className="kpi-card">
                <span className="kpi-label">Dest ETA</span>
                <span className="kpi-value mono" style={{ fontSize: 20 }}>
                  {Math.round(selectedTrain.simulation.etaDestinationMin)}m
                </span>
                <span className="kpi-meta">
                  PF {selectedTrain.simulation.activePlatform} • {selectedTrain.simulation.boardingStatus}
                </span>
              </div>
            </div>

            {/* Primary Clock Buttons */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {selectedTrain.simulation.isRunning ? (
                <button
                  type="button"
                  className="btn btn-warning"
                  disabled={simMut.isPending}
                  onClick={() =>
                    simMut.mutate(() => opsApi.pauseSimulator(selectedTrain.scheduleId))
                  }
                >
                  <Pause size={15} /> Pause
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={simMut.isPending || selectedTrain.simulation.phase === 'ARRIVED'}
                  onClick={() =>
                    simMut.mutate(() =>
                      opsApi.startSimulator(
                        selectedTrain.scheduleId,
                        selectedTrain.simulation.speedMultiplier
                      )
                    )
                  }
                >
                  <Play size={15} /> {selectedTrain.simulation.progressRatio > 0 ? 'Resume' : 'Start Run'}
                </button>
              )}

              <button
                type="button"
                className="btn btn-secondary"
                disabled={simMut.isPending}
                onClick={() =>
                  simMut.mutate(() => opsApi.openBoarding(selectedTrain.scheduleId))
                }
              >
                <Zap size={15} /> Open Boarding
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                disabled={simMut.isPending || selectedTrain.simulation.phase === 'ARRIVED'}
                onClick={() =>
                  simMut.mutate(() => opsApi.advanceSimulator(selectedTrain.scheduleId, 20))
                }
              >
                <FastForward size={15} /> Advance +20m
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                disabled={simMut.isPending || selectedTrain.simulation.phase === 'ARRIVED'}
                onClick={() =>
                  simMut.mutate(() => opsApi.triggerApproach(selectedTrain.scheduleId))
                }
              >
                <Flag size={15} /> Trigger Approach
              </button>

              <button
                type="button"
                className="btn btn-danger"
                disabled={simMut.isPending}
                onClick={() => setResetConfirmOpen(true)}
              >
                <RotateCcw size={15} /> Reset
              </button>
            </div>

            {/* Speed Multiplier */}
            <div>
              <span className="field-label">Demo Clock Speed Multiplier</span>
              <div style={{ display: 'flex', gap: 8 }}>
                {[1, 60, 120, 240].map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className={`btn btn-sm ${
                      selectedTrain.simulation.speedMultiplier === sp ? 'btn-primary' : 'btn-secondary'
                    }`}
                    disabled={simMut.isPending}
                    onClick={() =>
                      simMut.mutate(() => opsApi.setSimulatorSpeed(selectedTrain.scheduleId, sp))
                    }
                  >
                    {sp}×
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Delay Injection + Recent Simulator Events */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="card">
              <div className="card-header">
                <span className="card-title">Inject Schedule Delay</span>
                <Clock size={16} color="var(--status-delayed)" />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="grid-2" style={{ gap: 10 }}>
                  <div>
                    <label htmlFor="sim-delay" className="field-label">
                      Delay (Minutes)
                    </label>
                    <input
                      id="sim-delay"
                      type="number"
                      min={1}
                      max={180}
                      className="input"
                      value={delayMinutes}
                      onChange={(e) => setDelayMinutes(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <label htmlFor="sim-reason" className="field-label">
                      Operational Reason
                    </label>
                    <input
                      id="sim-reason"
                      className="input"
                      value={delayReason}
                      onChange={(e) => setDelayReason(e.target.value)}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-warning"
                  disabled={simMut.isPending || delayMinutes < 1}
                  onClick={() =>
                    simMut.mutate(() =>
                      opsApi.triggerDelay(selectedTrain.scheduleId, delayMinutes, delayReason)
                    )
                  }
                >
                  Apply +{delayMinutes}m Delay & Notify Passengers
                </button>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <span className="card-title">Recent Events for Train #{selectedTrain.trainNumber}</span>
              </div>
              {!eventsQuery.data?.events.length ? (
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  No events recorded for this train yet.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
                  {eventsQuery.data.events.slice(0, 10).map((ev) => (
                    <div
                      key={ev.id}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: 'var(--bg-secondary)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 12,
                      }}
                    >
                      <div>
                        <span className="mono" style={{ color: 'var(--accent)', fontWeight: 700 }}>
                          {ev.eventType}
                        </span>
                        <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
                          {ev.triggeredBy} • {JSON.stringify(ev.payload)}
                        </div>
                      </div>
                      <span className="mono" style={{ color: 'var(--text-secondary)' }}>
                        {new Date(ev.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmModal
        open={resetConfirmOpen}
        title="Confirm Simulator Reset"
        description={
          selectedTrain
            ? `Reset Train #${selectedTrain.trainNumber} (${selectedTrain.trainName}) back to 0% scheduled origin state?`
            : ''
        }
        confirmLabel="Reset Simulation"
        variant="danger"
        loading={simMut.isPending}
        onConfirm={() => {
          if (selectedTrain) {
            simMut.mutate(() => opsApi.resetSimulator(selectedTrain.scheduleId));
          }
        }}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </>
  );
};
