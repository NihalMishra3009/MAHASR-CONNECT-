import React from 'react';

export type StatusTone = 'ontime' | 'boarding' | 'delayed' | 'cancelled' | 'completed' | 'accent';

const TONE_MAP: Record<StatusTone, { color: string; bg: string; border: string }> = {
  ontime: {
    color: 'var(--status-ontime)',
    bg: 'var(--status-ontime-bg)',
    border: 'var(--status-ontime-border)',
  },
  boarding: {
    color: 'var(--status-boarding)',
    bg: 'var(--status-boarding-bg)',
    border: 'var(--status-boarding-border)',
  },
  delayed: {
    color: 'var(--status-delayed)',
    bg: 'var(--status-delayed-bg)',
    border: 'var(--status-delayed-border)',
  },
  cancelled: {
    color: 'var(--status-cancelled)',
    bg: 'var(--status-cancelled-bg)',
    border: 'var(--status-cancelled-border)',
  },
  completed: {
    color: 'var(--status-completed)',
    bg: 'var(--status-completed-bg)',
    border: 'var(--status-completed-border)',
  },
  accent: {
    color: 'var(--primary)',
    bg: 'var(--surface-tint)',
    border: 'rgba(48, 34, 158, 0.25)',
  },
};

export function toneFromSim(phase: string, delayMinutes = 0, boardingStatus = 'NOT_STARTED'): StatusTone {
  if (phase === 'CANCELLED') return 'cancelled';
  if (delayMinutes > 0) return 'delayed';
  if (boardingStatus === 'OPEN' || phase === 'BOARDING') return 'boarding';
  if (phase === 'ARRIVED') return 'completed';
  if (phase === 'APPROACHING') return 'delayed';
  return 'ontime';
}

export function toneFromJourneyState(state: string): StatusTone {
  switch (state) {
    case 'CANCELLED':
      return 'cancelled';
    case 'COMPLETED':
      return 'completed';
    case 'BOARDING':
    case 'AT_STATION':
      return 'boarding';
    case 'ARRIVING':
      return 'delayed';
    default:
      return 'ontime';
  }
}

export const StatusPill: React.FC<{
  label: string;
  tone?: StatusTone;
  pulse?: boolean;
}> = ({ label, tone = 'ontime', pulse = false }) => {
  const { color, bg, border } = TONE_MAP[tone];
  return (
    <span
      className="status-pill"
      style={{
        color,
        background: bg,
        border: `1px solid ${border}`,
      }}
    >
      {pulse ? <span className="status-dot" style={{ background: color }} /> : null}
      {label}
    </span>
  );
};
