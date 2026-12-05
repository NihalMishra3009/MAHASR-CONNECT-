import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  QrCode,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { StatusPill } from '../components/StatusPill';
import { useOperations } from '../context/OperationsContext';
import { ApiError, opsApi } from '../services/apiClient';
import { GateScanResponse } from '../types/operations';

interface ScanHistoryEntry {
  id: string;
  input: string;
  code: string;
  valid: boolean;
  message: string;
  timestamp: string;
}

export const QrScannerPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { pushToast } = useOperations();

  const [manualInput, setManualInput] = useState('');
  const [expectedScheduleId, setExpectedScheduleId] = useState<string>('');
  const [gateId, setGateId] = useState('');
  const [autoOpenBoarding, setAutoOpenBoarding] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<GateScanResponse | null>(null);
  const [history, setHistory] = useState<ScanHistoryEntry[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScannedRef = useRef<string>('');

  const trainsQuery = useQuery({
    queryKey: ['ops', 'trains'],
    queryFn: () => opsApi.getTrains(),
  });

  const scanMutation = useMutation({
    mutationFn: (payload: { qrPayload?: string; bookingRef?: string }) =>
      opsApi.scanGateTicket({
        ...payload,
        expectedScheduleId: expectedScheduleId ? Number(expectedScheduleId) : undefined,
        gateId: gateId.trim() || undefined,
        autoOpenBoarding,
      }),
    onSuccess: (res, vars) => {
      setLastResult(res);
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          input: vars.bookingRef || res.ticket?.bookingRef || 'QR_TICKET',
          code: res.code,
          valid: true,
          message: res.message,
          timestamp: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 14),
      ]);
      void queryClient.invalidateQueries({ queryKey: ['ops'] });
      pushToast({ title: 'VALID TICKET — Passenger Boarded', description: res.message, variant: 'success' });
    },
    onError: (err, vars) => {
      const apiErr = err as ApiError;
      const code = apiErr.code || 'INVALID_TICKET';
      const payload = apiErr.payload || {};
      const resObj: GateScanResponse = {
        valid: false,
        code,
        message: apiErr.message,
        bookingRef: payload.bookingRef as string | undefined,
        trainNumber: payload.trainNumber as string | undefined,
      };
      setLastResult(resObj);
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          input: vars.bookingRef || 'QR_SCAN',
          code,
          valid: false,
          message: apiErr.message,
          timestamp: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 14),
      ]);
      pushToast({ title: code.replace(/_/g, ' '), description: apiErr.message, variant: 'error' });
    },
  });

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera API is unavailable in this browser context. Use manual QR/booking ref validation.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
        const scanLoop = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = jsQR(imgData.data, imgData.width, imgData.height);
              if (decoded?.data && decoded.data !== lastScannedRef.current && !scanMutation.isPending) {
                lastScannedRef.current = decoded.data;
                scanMutation.mutate({ qrPayload: decoded.data });
                setTimeout(() => {
                  lastScannedRef.current = '';
                }, 3000);
              }
            }
          }
          if (streamRef.current) {
            rafRef.current = requestAnimationFrame(scanLoop);
          }
        };
        rafRef.current = requestAnimationFrame(scanLoop);
      });
    } catch (err) {
      setCameraError(
        `Camera access denied or unavailable (${(err as Error).message}). Use manual QR payload or booking reference entry below.`
      );
      setCameraActive(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = manualInput.trim();
    if (!val) return;
    if (val.startsWith('MAHSR1.')) {
      scanMutation.mutate({ qrPayload: val });
    } else {
      scanMutation.mutate({ bookingRef: val });
    }
  };

  return (
    <div className="grid-2">
      {/* Left: Camera Preview + Manual Entry */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="card card-elevated">
          <div className="card-header">
            <span className="card-title">Gate Terminal Configuration</span>
            <StatusPill
              label={cameraActive ? 'Camera Active' : 'Standby'}
              tone={cameraActive ? 'ontime' : 'completed'}
              pulse={cameraActive}
            />
          </div>

          <div className="grid-2" style={{ gap: 12, marginBottom: 14 }}>
            <div>
              <label htmlFor="gate-train" className="field-label">
                Gate Train Filter (Optional)
              </label>
              <select
                id="gate-train"
                className="select"
                value={expectedScheduleId}
                onChange={(e) => setExpectedScheduleId(e.target.value)}
              >
                <option value="">Any Corridor Train</option>
                {(trainsQuery.data?.trains ?? []).map((t) => (
                  <option key={t.scheduleId} value={t.scheduleId}>
                    #{t.trainNumber} {t.trainName} ({t.originCode}→{t.destinationCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="gate-id" className="field-label">
                Gate Identifier
              </label>
              <input
                id="gate-id"
                className="input"
                placeholder="e.g. G-BKC-2"
                value={gateId}
                onChange={(e) => setGateId(e.target.value)}
              />
            </div>
          </div>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 13,
              color: 'var(--text-secondary)',
              marginBottom: 14,
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={autoOpenBoarding}
              onChange={(e) => setAutoOpenBoarding(e.target.checked)}
            />
            Auto-open boarding on train if currently NOT_STARTED (optional gate override)
          </label>

          {/* Camera Viewport */}
          <div
            style={{
              height: 250,
              borderRadius: 12,
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-strong)',
              position: 'relative',
              overflow: 'hidden',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            {cameraActive ? (
              <>
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
                <div
                  style={{
                    position: 'absolute',
                    width: 170,
                    height: 170,
                    border: '2px solid var(--accent)',
                    borderRadius: 16,
                    boxShadow: '0 0 0 9999px rgba(9,14,22,0.45)',
                    pointerEvents: 'none',
                  }}
                />
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: 20 }}>
                <CameraOff size={34} color="var(--text-muted)" style={{ marginBottom: 8 }} />
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>Camera Preview Offline</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                  {cameraError || 'Click "Enable Camera Scanner" or validate manually below.'}
                </div>
              </div>
            )}
            <canvas ref={canvasRef} style={{ display: 'none' }} />
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
            {cameraActive ? (
              <button type="button" className="btn btn-danger" onClick={stopCamera}>
                <CameraOff size={15} /> Stop Camera
              </button>
            ) : (
              <button type="button" className="btn btn-secondary" onClick={() => void startCamera()}>
                <Camera size={15} /> Enable Camera Scanner
              </button>
            )}
          </div>
        </div>

        {/* Manual QR / Booking Ref Lookup */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">Manual Ticket / Booking Reference Validation</span>
          </div>
          <form onSubmit={handleManualSubmit} style={{ display: 'flex', gap: 10 }}>
            <input
              className="input mono"
              placeholder="Paste MAHSR1.... QR payload or Booking Ref (e.g. MH8X2K9P)"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={scanMutation.isPending || !manualInput.trim()}
              style={{ whiteSpace: 'nowrap' }}
            >
              <QrCode size={15} /> {scanMutation.isPending ? 'Checking…' : 'Validate & Board'}
            </button>
          </form>
        </div>
      </div>

      {/* Right: Validation Outcome & Recent Scan History */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div
          className="card card-elevated"
          style={{
            borderColor: lastResult
              ? lastResult.valid
                ? 'var(--status-ontime)'
                : 'var(--status-cancelled)'
              : 'var(--border-subtle)',
          }}
        >
          <div className="card-header">
            <span className="card-title">Gate Validation Result</span>
            {lastResult ? (
              <StatusPill
                label={lastResult.code.replace(/_/g, ' ')}
                tone={lastResult.valid ? 'ontime' : 'cancelled'}
              />
            ) : null}
          </div>

          {!lastResult ? (
            <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-secondary)' }}>
              <ShieldAlert size={30} color="var(--text-muted)" style={{ marginBottom: 8 }} />
              <div>Ready to validate passenger QR tickets against the backend registry.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {lastResult.valid ? (
                  <CheckCircle2 size={28} color="var(--status-ontime)" />
                ) : (
                  <XCircle size={28} color="var(--status-cancelled)" />
                )}
                <div>
                  <div style={{ fontSize: 16, fontWeight: 800 }}>
                    {lastResult.code.replace(/_/g, ' ')}
                  </div>
                  <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                    {lastResult.message}
                  </div>
                </div>
              </div>

              {lastResult.ticket ? (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 13,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div>
                    <strong>Booking Ref:</strong> <span className="mono">{lastResult.ticket.bookingRef}</span> •{' '}
                    <strong>Train #{lastResult.ticket.trainNumber}</strong>
                  </div>
                  <div>
                    <strong>Route:</strong> {lastResult.ticket.originCode} → {lastResult.ticket.destinationCode} •{' '}
                    <strong>PF {lastResult.ticket.assignedPlatform}</strong> ({lastResult.ticket.boardingGate})
                  </div>
                  <div>
                    <strong>Passengers Boarded:</strong>{' '}
                    {lastResult.ticket.passengers
                      .map((p) => `${p.full_name} (${p.coach_code}-${p.seat_number})`)
                      .join(', ')}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <span className="card-title">Recent Gate Scans ({history.length})</span>
          </div>
          {history.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No scans recorded in this operator session yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {history.map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: '9px 12px',
                    borderRadius: 8,
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <div>
                    <div className="mono" style={{ fontSize: 12.5, fontWeight: 700 }}>
                      {item.input}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{item.message}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <StatusPill
                      label={item.code.replace(/_/g, ' ')}
                      tone={item.valid ? 'ontime' : 'cancelled'}
                    />
                    <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>
                      {item.timestamp}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
