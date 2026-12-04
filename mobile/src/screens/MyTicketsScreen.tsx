import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StatusBadge } from '../components/StatusBadge';
import { JOURNEY_STATE_META } from '../constants/journeyStates';
import { formatCurrencyInr } from '../constants/stations';
import { useApp } from '../context/AppContext';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { apiClient } from '../services/apiClient';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

type TicketsNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'TicketsTab'>,
  NativeStackNavigationProp<RootStackParamList>
>;

type TicketTab = 'UPCOMING' | 'COMPLETED' | 'CANCELLED';

export const MyTicketsScreen: React.FC = () => {
  const navigation = useNavigation<TicketsNav>();
  const { bookings, refreshBookings, setSelectedBookingId } = useApp();
  const [tab, setTab] = useState<TicketTab>('UPCOMING');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      if (tab === 'CANCELLED') return b.journeyState === 'CANCELLED';
      if (tab === 'COMPLETED') return b.journeyState === 'COMPLETED';
      return b.journeyState !== 'CANCELLED' && b.journeyState !== 'COMPLETED';
    });
  }, [bookings, tab]);

  const handleCancel = (bookingId: string, refCode: string) => {
    Alert.alert(
      'Cancel Ticket',
      `Are you sure you want to cancel booking ${refCode}?`,
      [
        { text: 'Keep Ticket', style: 'cancel' },
        {
          text: 'Cancel Booking',
          style: 'destructive',
          onPress: async () => {
            setBusyId(bookingId);
            try {
              await apiClient.cancelBooking(bookingId);
              await refreshBookings();
            } catch (e) {
              Alert.alert('Unable to cancel', (e as Error).message);
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  return (
    <ScreenContainer
      title="My Tickets"
      subtitle="MAHSR Digital Passes & History"
      rightAction={
        <Pressable onPress={() => void refreshBookings()} hitSlop={8}>
          <Ionicons name="refresh" size={20} color={COLORS.accent} />
        </Pressable>
      }
    >
      <View style={styles.tabRow}>
        {(['UPCOMING', 'COMPLETED', 'CANCELLED'] as TicketTab[]).map((t) => {
          const active = tab === t;
          return (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              style={[styles.tabPill, active && styles.tabPillActive]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {t.charAt(0) + t.slice(1).toLowerCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {filtered.length === 0 ? (
        <AppCard style={styles.emptyCard}>
          <Ionicons name="ticket-outline" size={36} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>No {tab.toLowerCase()} tickets</Text>
          <Text style={styles.emptySub}>
            Book a bullet train along the Mumbai–Ahmedabad corridor to access your QR pass here.
          </Text>
          {tab === 'UPCOMING' ? (
            <AppButton
              title="Plan a Journey"
              compact
              onPress={() => navigation.navigate('HomeTab')}
            />
          ) : null}
        </AppCard>
      ) : (
        <View style={styles.list}>
          {filtered.map((b) => {
            const meta = JOURNEY_STATE_META[b.journeyState];
            const canCancel =
              b.journeyState === 'BOOKED' ||
              b.journeyState === 'AT_STATION' ||
              b.journeyState === 'BOARDING';

            return (
              <AppCard
                key={b.id}
                highlighted={b.journeyState !== 'CANCELLED'}
                onPress={() => {
                  setSelectedBookingId(b.id);
                  navigation.navigate('QrTicket', { bookingId: b.id });
                }}
              >
                <View style={styles.cardTop}>
                  <View>
                    <Text style={styles.refText}>REF {b.bookingRef}</Text>
                    <Text style={styles.routeText}>
                      {b.origin.code} → {b.destination.code}
                    </Text>
                  </View>
                  <StatusBadge
                    label={meta.label}
                    color={meta.color}
                    backgroundColor={meta.bg}
                  />
                </View>

                <Text style={styles.trainLine}>
                  Train {b.trainNumber} • {b.trainName} • {b.travelDate}
                </Text>
                <Text style={styles.detailLine}>
                  Dep {b.origin.departureTime} • PF {b.assignedPlatform} •{' '}
                  {b.passengers.map((p) => `${p.coachCode}-${p.seatNumber}`).join(', ')} •{' '}
                  {formatCurrencyInr(b.totalFareInr)}
                </Text>

                <View style={styles.actionsRow}>
                  <AppButton
                    title="QR Pass"
                    compact
                    style={styles.flex}
                    onPress={() => {
                      setSelectedBookingId(b.id);
                      navigation.navigate('QrTicket', { bookingId: b.id });
                    }}
                  />
                  {b.journeyState !== 'CANCELLED' ? (
                    <AppButton
                      title={
                        b.journeyState === 'ONBOARD' || b.journeyState === 'ARRIVING'
                          ? 'Live Mode'
                          : 'Boarding'
                      }
                      variant="secondary"
                      compact
                      style={styles.flex}
                      onPress={() => {
                        setSelectedBookingId(b.id);
                        if (b.journeyState === 'ONBOARD' || b.journeyState === 'ARRIVING') {
                          navigation.navigate('JourneyTab', { bookingId: b.id });
                        } else {
                          navigation.navigate('PlatformBoarding', { bookingId: b.id });
                        }
                      }}
                    />
                  ) : null}
                  {canCancel ? (
                    <AppButton
                      title="Cancel"
                      variant="danger"
                      compact
                      loading={busyId === b.id}
                      onPress={() => handleCancel(b.id, b.bookingRef)}
                    />
                  ) : null}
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
  flex: { flex: 1 },
  tabRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  tabPill: {
    flex: 1,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.md,
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  tabPillActive: {
    backgroundColor: COLORS.accentMuted,
    borderColor: COLORS.accent,
  },
  tabText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  tabTextActive: {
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
  emptySub: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  list: {
    gap: SPACING.md,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  refText: {
    ...TYPOGRAPHY.micro,
    color: COLORS.accent,
  },
  routeText: {
    ...TYPOGRAPHY.h1,
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  trainLine: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
    marginTop: SPACING.sm,
  },
  detailLine: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
});
