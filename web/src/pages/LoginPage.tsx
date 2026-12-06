import { AlertCircle, Lock, ShieldAlert } from 'lucide-react';
import React, { useState } from 'react';
import bulletTrainHero from '../assets/images/bullet-train-hero.jpg';
import pravahaLogo from '../assets/images/pravaha-logo.jpeg';
import { useOperations } from '../context/OperationsContext';

export const LoginPage: React.FC = () => {
  const { signIn, accessDenied, user, signOut } = useOperations();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your operator email and password.');
      return;
    }
    setLoading(true);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  if (accessDenied && user) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          background: 'var(--bg-primary)',
        }}
      >
        <div className="card card-elevated" style={{ maxWidth: 440, width: '100%', textAlign: 'center' }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: 'var(--status-cancelled-bg)',
              color: 'var(--status-cancelled)',
              display: 'grid',
              placeItems: 'center',
              margin: '0 auto 16px',
            }}
          >
            <ShieldAlert size={28} />
          </div>
          <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Access Denied</h1>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 18 }}>
            Signed in as <strong>{user.email || user.fullName}</strong> ({user.role}). The Railway Operations Control Center requires{' '}
            <code className="mono" style={{ color: 'var(--accent)' }}>OPERATIONS_ADMIN</code> authorization enforced by the backend.
          </p>
          <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={signOut}>
            Sign Out & Switch Account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="login-shell">
      <div className="login-grid">
        <div className="login-hero-panel">
          <img
            src={bulletTrainHero}
            alt="PRAVAHA High-Speed Bullet Train on elevated corridor"
          />
          <div className="login-hero-scrim" />
          <div className="login-hero-copy">
            <div className="corridor-live-pill">
              <span className="corridor-live-dot" />
              <span>MUMBAI BKC ↔ SABARMATI • 508 KM</span>
            </div>
            <h2 className="hero-showcase-title">
              High-Speed Rail Digital Operations
            </h2>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              Central command for corridor scheduling, live train telemetry, platform & gate sync, cryptographic QR boarding, and real-time passenger alerts.
            </p>
            <div className="hero-telemetry-glass" style={{ marginTop: 8, alignSelf: 'flex-start' }}>
              <div className="hero-stat-chip">
                <div className="hero-stat-label">Corridor Speed</div>
                <div className="hero-stat-value">320 km/h</div>
              </div>
              <div className="hero-stat-chip">
                <div className="hero-stat-label">Stations</div>
                <div className="hero-stat-value">12 Hubs</div>
              </div>
            </div>
          </div>
        </div>

        <div className="login-form-panel">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
            <div className="ops-brand-badge" style={{ width: 56, height: 42 }}>
              <img src={pravahaLogo} alt="PRAVAHA logo" className="ops-brand-logo" />
            </div>
            <div>
              <h1 style={{ fontSize: 20, fontWeight: 800, letterSpacing: '0.06em', color: 'var(--primary)' }}>
                PRAVAHA
              </h1>
              <p style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 700, letterSpacing: '0.06em' }}>
                HIGH-SPEED RAIL OPERATIONS
              </p>
            </div>
          </div>
          <div className="pravaha-gradient-bar" style={{ marginBottom: 20 }} />

          <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label htmlFor="ops-email" className="field-label">
                Operator Email
              </label>
              <input
                id="ops-email"
                type="email"
                className="input"
                placeholder="operator@mahsr-corridor.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
              />
            </div>

            <div>
              <label htmlFor="ops-password" className="field-label">
                Password
              </label>
              <input
                id="ops-password"
                type="password"
                className="input"
                placeholder="Enter operator password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>

            {error ? (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'var(--status-cancelled-bg)',
                  color: 'var(--status-cancelled)',
                  fontSize: 13,
                }}
              >
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            ) : null}

            <button type="submit" className="btn btn-primary" disabled={loading} style={{ marginTop: 4 }}>
              <Lock size={15} />
              <span>{loading ? 'Authenticating…' : 'Sign In to Control Center'}</span>
            </button>
          </form>

          <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 18, lineHeight: 1.5 }}>
            Connected to shared MAHSR backend & PostgreSQL persistence. Only accounts with{' '}
            <code className="mono">OPERATIONS_ADMIN</code> role are permitted to mutate platform, gate, or simulator state.
          </p>
        </div>
      </div>
    </div>
  );
};
