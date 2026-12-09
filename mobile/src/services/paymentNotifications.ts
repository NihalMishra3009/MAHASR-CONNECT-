import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { AppNotification } from '../types/models';

const SEEN_NOTIFICATION_IDS_KEY = 'pravaha_seen_payment_notification_ids';
export const PAYMENT_CHANNEL_ID = 'pravaha-payment-confirmations';
const seenNotificationIds = new Set<string>();
let seenIdsLoaded = false;
let seenIdsLoadPromise: Promise<void> | null = null;
const inFlightNotificationIds = new Set<string>();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function readSeenIds(): Promise<Set<string>> {
  if (!seenIdsLoaded) {
    if (!seenIdsLoadPromise) {
      seenIdsLoadPromise = (async () => {
        const raw = await AsyncStorage.getItem(SEEN_NOTIFICATION_IDS_KEY);
        if (raw) {
          try {
            const ids = JSON.parse(raw);
            if (Array.isArray(ids)) {
              ids.forEach((id) => seenNotificationIds.add(String(id)));
            }
          } catch {
            seenNotificationIds.clear();
          }
        }
        seenIdsLoaded = true;
      })();
    }
    await seenIdsLoadPromise;
  }
  return seenNotificationIds;
}

async function rememberSeenId(id: string): Promise<void> {
  const seen = await readSeenIds();
  if (seen.has(id)) return;
  seen.add(id);
  const retained = Array.from(seen).slice(-500);
  await AsyncStorage.setItem(SEEN_NOTIFICATION_IDS_KEY, JSON.stringify(retained));
}

export async function seedSeenPaymentNotifications(notifications: AppNotification[]): Promise<void> {
  const seen = await readSeenIds();
  let changed = false;
  for (const n of notifications) {
    if (n.eventType === 'BOOKING_CONFIRMED' && !seen.has(n.id)) {
      seen.add(n.id);
      changed = true;
    }
  }
  if (changed) {
    const retained = Array.from(seen).slice(-500);
    await AsyncStorage.setItem(SEEN_NOTIFICATION_IDS_KEY, JSON.stringify(retained));
  }
}

export async function configurePaymentNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(PAYMENT_CHANNEL_ID, {
    name: 'Payment & Booking Confirmations',
    description: 'High-priority alerts when a booking confirmation settles',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
    enableVibrate: true,
    enableLights: true,
    lightColor: '#30229E',
  });
}

export async function presentPaymentConfirmation(notification: AppNotification): Promise<boolean> {
  if (notification.eventType !== 'BOOKING_CONFIRMED') return false;

  const metadata = notification.metadata ?? {};
  const paymentStatus =
    typeof metadata.paymentStatus === 'string' ? metadata.paymentStatus.toUpperCase() : 'CONFIRMED';
  if (paymentStatus !== 'CONFIRMED') {
    return false;
  }

  const seen = await readSeenIds();
  if (seen.has(notification.id) || inFlightNotificationIds.has(notification.id)) {
    return false;
  }
  inFlightNotificationIds.add(notification.id);

  try {
    await configurePaymentNotificationChannel();
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return false;

    const bookingRef =
      typeof metadata.bookingRef === 'string'
        ? metadata.bookingRef
        : typeof notification.bookingId === 'string'
          ? notification.bookingId
          : 'PRAVAHA';
    const originCode = typeof metadata.originCode === 'string' ? metadata.originCode : '';
    const destCode = typeof metadata.destCode === 'string' ? metadata.destCode : '';
    const route = originCode && destCode ? `${originCode} → ${destCode}` : '';
    const totalFare =
      typeof metadata.totalFareInr === 'number'
        ? ` • ₹${metadata.totalFareInr.toLocaleString('en-IN')}`
        : '';
    const paymentMode =
      metadata.paymentMode === 'LIVE' ? 'Payment settled' : 'Simulated checkout confirmed';

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Booking confirmed • ${bookingRef}`,
        body: route
          ? `${route}${totalFare} (${paymentMode}). ${notification.body}`
          : `${paymentMode}${totalFare}. ${notification.body}`,
        data: {
          kind: 'BOOKING_CONFIRMED',
          bookingId: notification.bookingId,
          bookingRef,
          paymentStatus: 'CONFIRMED',
          paymentMode: typeof metadata.paymentMode === 'string' ? metadata.paymentMode : 'SIMULATED',
        },
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.HIGH,
        vibrate: [0, 250, 150, 250],
      },
      trigger: Platform.OS === 'android' ? { channelId: PAYMENT_CHANNEL_ID } : null,
    });
    await rememberSeenId(notification.id);
    return true;
  } finally {
    inFlightNotificationIds.delete(notification.id);
  }
}
