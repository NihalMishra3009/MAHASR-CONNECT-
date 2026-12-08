import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { useApp } from '../context/AppContext';
import { LOCALE_BY_LANGUAGE } from '../i18n';
import { formatLocalizedNotification } from '../i18n/notificationFormatter';
import { RootStackParamList } from '../navigation/types';
import { COLORS, SPACING, TYPOGRAPHY } from '../theme/tokens';

type NotifNav = NativeStackNavigationProp<RootStackParamList, 'NotificationCentre'>;

function iconForEvent(eventType: string): {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
} {
  switch (eventType) {
    case 'BOARDING_STARTED':
      return { name: 'enter-outline', color: COLORS.accent };
    case 'PASSENGER_BOARDED':
      return { name: 'checkmark-circle-outline', color: COLORS.accent };
    case 'PLATFORM_CHANGED':
      return { name: 'swap-horizontal-outline', color: COLORS.warning };
    case 'TRAIN_DELAYED':
      return { name: 'time-outline', color: COLORS.error };
    case 'DESTINATION_APPROACHING':
      return { name: 'navigate-outline', color: COLORS.info };
    case 'JOURNEY_COMPLETED':
      return { name: 'checkmark-done-circle-outline', color: COLORS.success };
    default:
      return { name: 'ticket-outline', color: COLORS.accent };
  }
}

export const NotificationCentreScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<NotifNav>();
  const {
    language,
    notifications,
    unreadCount,
    isOnline,
    dataFreshnessLabel,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();

  const subtitle =
    unreadCount === 0
      ? t('notifications.unreadZero')
      : unreadCount === 1
      ? t('notifications.unreadOne')
      : t('notifications.unreadMany', { count: unreadCount });

  return (
    <ScreenContainer
      title={t('notifications.title')}
      subtitle={subtitle}
      onBack={() => navigation.goBack()}
      rightAction={
        unreadCount > 0 ? (
          <Pressable onPress={() => void markAllNotificationsRead()}>
            <Text style={styles.markAll}>{t('notifications.markAllRead')}</Text>
          </Pressable>
        ) : null
      }
    >
      {!isOnline ? (
        <AppCard>
          <Text style={styles.timestamp}>
            {dataFreshnessLabel} • Read status changes queue offline safely
          </Text>
        </AppCard>
      ) : null}

      {notifications.length === 0 ? (
        <AppCard style={styles.emptyCard}>
          <Ionicons name="notifications-off-outline" size={38} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>{t('notifications.emptyTitle')}</Text>
          <Text style={styles.emptyBody}>{t('notifications.emptyBody')}</Text>
        </AppCard>
      ) : (
        <View style={styles.list}>
          {notifications.map((n) => {
            const icon = iconForEvent(n.eventType);
            const localizedEvent = t(`notifications.eventTypes.${n.eventType}`, {
              defaultValue: n.eventType.replace(/_/g, ' '),
            });
            const formatted = formatLocalizedNotification(n, t);
            return (
              <AppCard
                key={n.id}
                highlighted={!n.isRead && !n.isStale}
                onPress={() => {
                  void markNotificationRead(n.id);
                  const actionType = n.action?.type;
                  const stationParam =
                    typeof n.action?.params?.stationCode === 'string'
                      ? n.action.params.stationCode
                      : undefined;
                  const targetBookingId =
                    (typeof n.action?.params?.bookingId === 'string'
                      ? n.action.params.bookingId
                      : n.bookingId) ?? undefined;

                  if (actionType === 'OPEN_STATION_NAV') {
                    navigation.navigate('MainTabs', {
                      screen: 'StationTab',
                      params: stationParam ? { stationCode: stationParam } : undefined,
                    });
                    return;
                  }
                  if (actionType === 'OPEN_RECOVERY_OFFER' || actionType === 'OPEN_LIVE_JOURNEY') {
                    navigation.navigate('MainTabs', { screen: 'JourneyTab' });
                    return;
                  }
                  if (actionType === 'OPEN_PLATFORM_BOARDING' && targetBookingId) {
                    navigation.navigate('PlatformBoarding', { bookingId: targetBookingId });
                    return;
                  }
                  if (actionType === 'OPEN_TICKET_QR' && targetBookingId) {
                    navigation.navigate('QrTicket', { bookingId: targetBookingId });
                    return;
                  }

                  if (n.bookingId) {
                    if (
                      n.eventType === 'PASSENGER_BOARDED' ||
                      n.eventType === 'DESTINATION_APPROACHING' ||
                      n.eventType === 'JOURNEY_COMPLETED' ||
                      n.eventType === 'TRAIN_CANCELLED' ||
                      n.eventType === 'RECOVERY_OFFERED'
                    ) {
                      navigation.navigate('MainTabs', { screen: 'JourneyTab' });
                    } else if (
                      n.eventType === 'BOARDING_STARTED' ||
                      n.eventType === 'PLATFORM_CHANGED' ||
                      n.eventType === 'BOARDING_CLOSING_SOON'
                    ) {
                      navigation.navigate('PlatformBoarding', { bookingId: n.bookingId });
                    } else {
                      navigation.navigate('QrTicket', { bookingId: n.bookingId });
                    }
                  }
                }}
              >
                <View style={[styles.row, n.isStale && { opacity: 0.55 }]}>
                  <View style={[styles.iconCircle, { backgroundColor: `${icon.color}22` }]}>
                    <Ionicons name={icon.name} size={20} color={icon.color} />
                  </View>
                  <View style={styles.body}>
                    <View style={styles.titleRow}>
                      <Text style={styles.title} numberOfLines={1}>
                        {formatted.title}
                      </Text>
                      {n.priority === 'CRITICAL' || n.priority === 'HIGH' ? (
                        <Text
                          style={[
                            styles.timestamp,
                            {
                              color:
                                n.priority === 'CRITICAL' ? COLORS.error : COLORS.warning,
                              fontWeight: '700',
                            },
                          ]}
                        >
                          {n.priority}
                        </Text>
                      ) : null}
                      {n.isStale ? (
                        <Text style={styles.timestamp}>STALE</Text>
                      ) : null}
                      {!n.isRead && !n.isStale ? <View style={styles.unreadDot} /> : null}
                    </View>
                    <Text style={styles.message}>{formatted.body}</Text>
                    <Text style={styles.timestamp}>
                      {new Date(n.createdAt).toLocaleTimeString(LOCALE_BY_LANGUAGE[language], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      • {localizedEvent}
                      {n.action && n.action.type !== 'NONE' ? ' • Tap to open' : ''}
                    </Text>
                  </View>
                </View>
              </AppCard>
            );
          })}
        </View>
      )}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  markAll: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: SPACING.xxxl,
    gap: SPACING.md,
  },
  emptyTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  emptyBody: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  list: {
    gap: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  title: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    flex: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.accent,
  },
  message: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
  },
  timestamp: {
    ...TYPOGRAPHY.micro,
    color: COLORS.textMuted,
    marginTop: 2,
  },
});
