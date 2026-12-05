import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { useApp } from '../context/AppContext';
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
  const navigation = useNavigation<NotifNav>();
  const { notifications, unreadCount, markNotificationRead, markAllNotificationsRead } = useApp();

  return (
    <ScreenContainer
      title="Notification Centre"
      subtitle={`${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}`}
      onBack={() => navigation.goBack()}
      rightAction={
        unreadCount > 0 ? (
          <Pressable onPress={() => void markAllNotificationsRead()}>
            <Text style={styles.markAll}>Mark All Read</Text>
          </Pressable>
        ) : null
      }
    >
      {notifications.length === 0 ? (
        <AppCard style={styles.emptyCard}>
          <Ionicons name="notifications-off-outline" size={38} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>All Caught Up</Text>
          <Text style={styles.emptyBody}>
            Departure reminders, boarding alerts, platform changes, delays, and arrival notices appear here automatically.
          </Text>
        </AppCard>
      ) : (
        <View style={styles.list}>
          {notifications.map((n) => {
            const icon = iconForEvent(n.eventType);
            return (
              <AppCard
                key={n.id}
                highlighted={!n.isRead}
                onPress={() => {
                  void markNotificationRead(n.id);
                  if (n.bookingId) {
                    if (
                      n.eventType === 'PASSENGER_BOARDED' ||
                      n.eventType === 'DESTINATION_APPROACHING' ||
                      n.eventType === 'JOURNEY_COMPLETED'
                    ) {
                      navigation.navigate('MainTabs', { screen: 'JourneyTab' });
                    } else if (
                      n.eventType === 'BOARDING_STARTED' ||
                      n.eventType === 'PLATFORM_CHANGED'
                    ) {
                      navigation.navigate('PlatformBoarding', { bookingId: n.bookingId });
                    } else {
                      navigation.navigate('QrTicket', { bookingId: n.bookingId });
                    }
                  }
                }}
              >
                <View style={styles.row}>
                  <View style={[styles.iconCircle, { backgroundColor: `${icon.color}22` }]}>
                    <Ionicons name={icon.name} size={20} color={icon.color} />
                  </View>
                  <View style={styles.body}>
                    <View style={styles.titleRow}>
                      <Text style={styles.title} numberOfLines={1}>
                        {n.title}
                      </Text>
                      {!n.isRead ? <View style={styles.unreadDot} /> : null}
                    </View>
                    <Text style={styles.message}>{n.body}</Text>
                    <Text style={styles.timestamp}>
                      {new Date(n.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      • {n.eventType.replace(/_/g, ' ')}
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
