import { LogOut, ShieldCheck, Wifi, WifiOff } from 'lucide-react';
import React from 'react';
import { StatusPill } from '../components/StatusPill';
import { ENV } from '../config/env';
import { useOperations } from '../context/OperationsContext';

export const SettingsPage: React.FC = () => {
  const { user, isWsConnected, lastUpdateAt, stations, signOut } = useOperations();

  return (
    <div className="grid-2">
      <div className="card card-elevated" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <span className="card-title">Operator Profile & Authorization</span>
          <StatusPill label={user?.role || 'UNKNOWN'} tone="accent" />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13.5 }}>
          <div>
            <strong>Full Name:</strong> {user?.fullName}
          </div>
          <div>
            <strong>Email:</strong> <span className="mono">{user?.email || '—'}</span>
          </div>
          <div>
            <strong>User ID:</strong> <span className="mono" style={{ fontSize: 12 }}>{user?.id}</span>
          </div>
          <div>
            <strong>Permissions:</strong> Backend-enforced <code className="mono">OPERATIONS_ADMIN</code> RBAC on all <code className="mono">/api/operations/*</code> routes.
          </div>
        </div>

        <button type="button" className="btn btn-danger" onClick={signOut} style={{ marginTop: 8 }}>
          <LogOut size={15} /> Sign Out of Operations Portal
        </button>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <span className="card-title">Shared Ecosystem Diagnostics</span>
          {isWsConnected ? <Wifi size={18} color="var(--status-ontime)" /> : <WifiOff size={18} color="var(--status-delayed)" />}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
          <div>
            <strong>WebSocket Endpoint:</strong> <span className="mono">{ENV.wsUrl}</span>
          </div>
          <div>
            <strong>Connection Status:</strong>{' '}
            <span style={{ color: isWsConnected ? 'var(--status-ontime)' : 'var(--status-delayed)' }}>
              {isWsConnected ? 'Connected (Room: operations)' : 'Disconnected (REST Fallback Active)'}
            </span>
          </div>
          <div>
            <strong>Last Event Sync:</strong>{' '}
            <span className="mono">{lastUpdateAt ? new Date(lastUpdateAt).toLocaleString() : 'Initial Fetch'}</span>
          </div>
          <div>
            <strong>Authoritative Stations Loaded:</strong> <span className="mono">{stations.length} / 12</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, color: 'var(--text-secondary)' }}>
            <ShieldCheck size={16} color="var(--accent)" />
            <span>
              Passenger mobile app and operations web share identical PostgreSQL tables, simulator clock, and QR signing keys.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
