import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StatusBadge } from '../components/StatusBadge';
import { getLocalizedJourneyStateMeta } from '../constants/journeyStates';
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
  const { t } = useTranslation();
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
      t('myTickets.cancelDialogTitle'),
      t('myTickets.cancelDialogBody', { ref: refCode }),
      [
        { text: t('myTickets.keepTicket'), style: 'cancel' },
        {
          text: t('myTickets.confirmCancel'),
          style: 'destructive',
          onPress: async () => {
            setBusyId(bookingId);
            try {
              await apiClient.cancelBooking(bookingId);
              await refreshBookings();
            } catch (e) {
              Alert.alert(t('myTickets.cancelFailed'), (e as Error).message);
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
      title={t('myTickets.title')}
      subtitle={t('myTickets.subtitle')}
      rightAction={
        <Pressable onPress={() => void refreshBookings()} hitSlop={8}>
          <Ionicons name="refresh" size={20} color={COLORS.accent} />
        </Pressable>
      }
    >
      <View style={styles.tabRow}>
        {(['UPCOMING', 'COMPLETED', 'CANCELLED'] as TicketTab[]).map((tKey) => {
          const active = tab === tKey;
          return (
            <Pressable
              key={tKey}
              onPress={() => setTab(tKey)}
              style={[styles.tabPill, active && styles.tabPillActive]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {t(`myTickets.tabs.${tKey}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {filtered.length === 0 ? (
        <AppCard style={styles.emptyCard}>
          <Ionicons name="ticket-outline" size={36} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>
            {t('myTickets.emptyTitle', { tab: t(`myTickets.tabs.${tab}`) })}
          </Text>
          <Text style={styles.emptySub}>{t('myTickets.emptySub')}</Text>
          {tab === 'UPCOMING' ? (
            <AppButton
              title={t('myTickets.planJourneyBtn')}
              compact
              onPress={() => navigation.navigate('HomeTab')}
            />
          ) : null}
        </AppCard>
      ) : (
        <View style={styles.list}>
          {filtered.map((b) => {
            const meta = getLocalizedJourneyStateMeta(b.journeyState, t);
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
                    <Text style={styles.refText}>
                      {t('common.refShort')} {b.bookingRef}
                    </Text>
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
                  {t('home.trainPrefix', { number: b.trainNumber })} • {b.trainName} • {b.travelDate}
                </Text>
                <Text style={styles.detailLine}>
                  {t('common.dep')} {b.origin.departureTime} • {t('common.platformShort')}{' '}
                  {b.assignedPlatform} •{' '}
                  {b.passengers.map((p) => `${p.coachCode}-${p.seatNumber}`).join(', ')} •{' '}
                  {formatCurrencyInr(b.totalFareInr)}
                </Text>

                <View style={styles.actionsRow}>
                  <AppButton
                    title={t('myTickets.qrPassBtn')}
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
                          ? t('myTickets.liveModeBtn')
                          : t('myTickets.boardingBtn')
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
                      title={t('myTickets.cancelBtn')}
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
