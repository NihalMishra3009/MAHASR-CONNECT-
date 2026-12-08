import type { TFunction } from 'i18next';
import { getStationLocalizedName } from '../constants/stations';
import { AppNotification } from '../types/models';

function str(val: unknown): string {
  return typeof val === 'string' ? val : val !== undefined && val !== null ? String(val) : '';
}

function num(val: unknown): number | undefined {
  if (typeof val === 'number' && !Number.isNaN(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return undefined;
}

/**
 * Formats server-generated notifications in the passenger's active UI language
 * while preserving booking references, train numbers, seat codes, gates, and
 * custom operator announcements verbatim.
 */
export function formatLocalizedNotification(
  n: AppNotification,
  t: TFunction
): { title: string; body: string } {
  const meta = (n.metadata || {}) as Record<string, unknown>;

  if (n.templateKey) {
    const localized = t(`${n.templateKey}.title`, { ...meta, defaultValue: '' });
    const localizedBody = t(`${n.templateKey}.body`, { ...meta, defaultValue: '' });
    if (localized && localizedBody) {
      return { title: localized, body: localizedBody };
    }
  }

  switch (n.eventType) {
    case 'BOOKING_CONFIRMED': {
      const ref = str(meta.bookingRef) || n.title.split('•')[1]?.trim() || '';
      const train =
        str(meta.trainNumber) ||
        n.body.match(/Train\s+(\d+)/)?.[1] ||
        '';
      const seats = Array.isArray(meta.seats)
        ? meta.seats.join(', ')
        : n.body.match(/seats\s+\(([^)]+)\)/)?.[1] || '';
      const routeMatch = n.body.match(/\(([A-Z]{3})\s*→\s*([A-Z]{3})\)/);
      const origin = str(meta.originCode) || routeMatch?.[1] || '';
      const dest = str(meta.destCode) || routeMatch?.[2] || '';
      if (ref && train) {
        return {
          title: t('notifications.templates.BOOKING_CONFIRMED.title', { ref }),
          body: t('notifications.templates.BOOKING_CONFIRMED.body', {
            seats,
            train,
            origin,
            dest,
          }),
        };
      }
      break;
    }

    case 'BOARDING_STARTED': {
      const train =
        str(meta.trainNumber) ||
        n.title.match(/Train\s+(\d+)/)?.[1] ||
        '';
      const platform =
        str(meta.platform) ||
        n.body.match(/Platform\s+(\d+)/)?.[1] ||
        '1';
      const gate =
        str(meta.gate) ||
        n.body.match(/\(([^)]+)\)/)?.[1] ||
        '';
      if (train) {
        return {
          title: t('notifications.templates.BOARDING_STARTED.title', { train }),
          body: t('notifications.templates.BOARDING_STARTED.body', {
            platform,
            gate,
          }),
        };
      }
      break;
    }

    case 'PASSENGER_BOARDED': {
      const train =
        str(meta.trainNumber) ||
        n.title.match(/Train\s+(\d+)/)?.[1] ||
        '';
      const gate =
        str(meta.gate) ||
        n.body.match(/Gate\s+([^\s]+)\s+verified/)?.[1] ||
        '';
      const seats =
        str(meta.seatSummary) ||
        n.body.match(/\(([^)]+)\)/)?.[1] ||
        str(meta.bookingRef);
      if (train && gate) {
        return {
          title: t('notifications.templates.PASSENGER_BOARDED.title', { train }),
          body: t('notifications.templates.PASSENGER_BOARDED.body', {
            gate,
            seats,
          }),
        };
      }
      break;
    }

    case 'PLATFORM_CHANGED': {
      const platform =
        str(meta.newPlatform) ||
        n.title.match(/Platform\s+(\d+)/)?.[1] ||
        '1';
      const gate =
        str(meta.newGate) ||
        n.body.match(/Gate\s+([^)]+)\)/)?.[1] ||
        '';
      const train =
        str(meta.trainNumber) ||
        n.body.match(/Train\s+(\d+)/)?.[1] ||
        '';
      if (train) {
        return {
          title: t('notifications.templates.PLATFORM_CHANGED.title', { platform }),
          body: t('notifications.templates.PLATFORM_CHANGED.body', {
            train,
            platform,
            gate,
          }),
        };
      }
      break;
    }

    case 'TRAIN_DELAYED': {
      const mins =
        num(meta.delayMinutes) ??
        num(n.title.match(/\+(\d+)\s*min/)?.[1]) ??
        0;
      const train =
        str(meta.trainNumber) ||
        n.body.match(/Train\s+(\d+)/)?.[1] ||
        '';
      const trainName =
        str(meta.trainName) ||
        n.body.match(/Train\s+\d+\s+\(([^)]+)\)/)?.[1] ||
        '';
      const rawReason =
        str(meta.reason) ||
        n.body.match(/Reason:\s*(.+)\.$/)?.[1] ||
        '';
      const reason =
        rawReason === 'Signal clearance speed restriction'
          ? t('notifications.delayReasons.defaultReason')
          : rawReason;
      if (train && mins > 0) {
        return {
          title: t('notifications.templates.TRAIN_DELAYED.title', { mins }),
          body: t('notifications.templates.TRAIN_DELAYED.body', {
            train,
            trainName,
            mins,
            reason,
          }),
        };
      }
      break;
    }

    case 'DESTINATION_APPROACHING': {
      const destCode = str(meta.destCode);
      const rawDest =
        str(meta.destName) ||
        n.title.replace(/^Approaching\s+/, '').trim();
      const dest = destCode ? getStationLocalizedName(t, destCode, rawDest) : rawDest;
      const train =
        str(meta.trainNumber) ||
        n.body.match(/Train\s+(\d+)/)?.[1] ||
        '';
      const mins = Math.max(
        1,
        Math.round(
          num(meta.etaDestinationMin) ??
            num(n.body.match(/~(\d+)\s*min/)?.[1]) ??
            1
        )
      );
      if (dest && train) {
        return {
          title: t('notifications.templates.DESTINATION_APPROACHING.title', { dest }),
          body: t('notifications.templates.DESTINATION_APPROACHING.body', {
            train,
            dest,
            mins,
          }),
        };
      }
      break;
    }

    case 'JOURNEY_COMPLETED': {
      const destCode = str(meta.destCode);
      const rawDest =
        str(meta.destName) ||
        n.title.replace(/^Arrived at\s+/, '').trim();
      const dest = destCode ? getStationLocalizedName(t, destCode, rawDest) : rawDest;
      const train =
        str(meta.trainNumber) ||
        n.body.match(/Train\s+(\d+)/)?.[1] ||
        '';
      if (dest && train) {
        return {
          title: t('notifications.templates.JOURNEY_COMPLETED.title', { dest }),
          body: t('notifications.templates.JOURNEY_COMPLETED.body', { train }),
        };
      }
      break;
    }

    default:
      // Custom operator ANNOUNCEMENT or unknown types keep exact server text
      break;
  }

  return { title: n.title, body: n.body };
}
