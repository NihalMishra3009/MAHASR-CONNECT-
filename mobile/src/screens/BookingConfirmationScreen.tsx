import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, BackHandler, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StatusBadge } from '../components/StatusBadge';
import {
  formatCurrencyInr,
  formatDurationMinutes,
  getStationLocalizedName,
} from '../constants/stations';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import { apiClient } from '../services/apiClient';
import { COLORS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { BookingDetail } from '../types/models';

type ConfirmRoute = RouteProp<RootStackParamList, 'BookingConfirmation'>;
type ConfirmNav = NativeStackNavigationProp<RootStackParamList, 'BookingConfirmation'>;

export const BookingConfirmationScreen: React.FC = () => {
  const { t } = useTranslation();
  const route = useRoute<ConfirmRoute>();
  const navigation = useNavigation<ConfirmNav>();
  const { bookingId } = route.params;
  const { bookings, setSelectedBookingId } = useApp();

  const [booking, setBooking] = useState<BookingDetail | null>(
    () => bookings.find((b) => b.id === bookingId) ?? null
  );
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const loadBooking = useCallback(() => {
    setLoading(true);
    setLoadFailed(false);
    setSelectedBookingId(bookingId);
    apiClient
      .getBooking(bookingId)
      .then((res) => setBooking(res.booking))
      .catch(() => {
        const cached = bookings.find((b) => b.id === bookingId) ?? null;
        if (cached) {
          setBooking(cached);
        } else {
          setLoadFailed(true);
        }
      })
      .finally(() => setLoading(false));
  }, [bookingId, bookings, setSelectedBookingId]);

  useEffect(() => {
    loadBooking();
  }, [loadBooking]);

  const exitToHomeOrTickets = useCallback(
    (tab: 'HomeTab' | 'TicketsTab' = 'HomeTab') => {
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs', params: { screen: tab } }],
      });
    },
    [navigation]
  );

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        const targetTab =
          booking && booking.paymentStatus !== 'CONFIRMED' ? 'TicketsTab' : 'HomeTab';
        exitToHomeOrTickets(targetTab);
        return true;
      });
      return () => sub.remove();
    }, [booking, exitToHomeOrTickets])
  );

  if (loading && !booking) {
    return (
      <ScreenContainer title={t('bookingConfirm.loadingTitle')}>
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.accent} />
        </View>
      </ScreenContainer>
    );
  }

  if (!booking) {
    return (
      <ScreenContainer
        title={t('bookingConfirm.loadingTitle')}
        onBack={() => exitToHomeOrTickets('TicketsTab')}
      >
        <View style={styles.centerBox}>
          <Text style={styles.heroTitle}>{t('common.retry')}</Text>
          <Text style={styles.heroSub}>
            {loadFailed
              ? t('bookingConfirm.loadErrorBody')
              : t('bookingConfirm.unpaidBody')}
          </Text>
          <AppButton title={t('common.retry')} onPress={loadBooking} compact />
          <AppButton
            title={t('bookingConfirm.myTicketsBtn')}
            variant="secondary"
            compact
            onPress={() => exitToHomeOrTickets('TicketsTab')}
          />
        </View>
      </ScreenContainer>
    );
  }

  if (booking.paymentStatus !== 'CONFIRMED') {
    return (
      <ScreenContainer
        title={t('bookingConfirm.unpaidTitle')}
        subtitle={t('bookingConfirm.refLabel', { ref: booking.bookingRef })}
        onBack={() => exitToHomeOrTickets('TicketsTab')}
      >
        <View style={styles.centerBox}>
          <StatusBadge
            label={booking.paymentStatus}
            color={COLORS.warning}
            backgroundColor={COLORS.warningMuted}
          />
          <Text style={styles.heroTitle}>{booking.paymentStatus}</Text>
          <Text style={styles.heroSub}>{t('bookingConfirm.unpaidBody')}</Text>
          <AppButton
            title={t('bookingConfirm.myTicketsBtn')}
            variant="secondary"
            compact
            onPress={() => exitToHomeOrTickets('TicketsTab')}
          />
        </View>
      </ScreenContainer>
    );
  }

  const originDisplay = getStationLocalizedName(t, booking.origin.code, booking.origin.name);
  const destDisplay = getStationLocalizedName(
    t,
    booking.destination.code,
    booking.destination.name
  );

  return (
    <ScreenContainer
      title={t('bookingConfirm.title')}
      subtitle={t('bookingConfirm.refLabel', { ref: booking.bookingRef })}
      onBack={() =>
        navigation.reset({
          index: 0,
          routes: [{ name: 'MainTabs', params: { screen: 'HomeTab' } }],
        })
      }
    >
      <Animated.View entering={ZoomIn.duration(360)} style={styles.heroCenter}>
        <View style={styles.checkRing}>
          <Ionicons name="checkmark" size={34} color={COLORS.bg} />
        </View>
        <Text style={styles.heroTitle}>{t('bookingConfirm.heroTitle')}</Text>
        <Text style={styles.heroSub}>
          {t('bookingConfirm.heroSub')} <Text style={styles.refCode}>{booking.bookingRef}</Text>
        </Text>
        <StatusBadge label={t('bookingConfirm.badge')} />
        <Text style={styles.simulatedHint}>{t('bookingConfirm.simulatedNote')}</Text>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(100).duration(320)} style={styles.gap}>
        <AppCard elevated highlighted>
          <Text style={styles.trainTitle}>
            {t('home.trainPrefix', { number: booking.trainNumber })} • {booking.trainName}
          </Text>
          <Text style={styles.dateText}>
            {booking.travelDate} • {t(`trainDetails.classes.${booking.coachClass}.title`)}
          </Text>

          <View style={styles.routeRow}>
            <View>
              <Text style={styles.time}>{booking.origin.departureTime}</Text>
              <Text style={styles.code}>{originDisplay}</Text>
            </View>
            <View style={styles.midCol}>
              <Text style={styles.dur}>{formatDurationMinutes(booking.durationMinutes, t)}</Text>
              <Ionicons name="arrow-forward" size={18} color={COLORS.accent} />
            </View>
            <View style={styles.right}>
              <Text style={styles.time}>{booking.destination.arrivalTime}</Text>
              <Text style={styles.code}>{destDisplay}</Text>
            </View>
          </View>

          <View style={styles.platRow}>
            <Text style={styles.platInfo}>
              {t('common.platform')} {booking.assignedPlatform}
            </Text>
            <Text style={styles.platInfo}>
              {t('common.gate')} {booking.boardingGate}
            </Text>
          </View>
        </AppCard>

        <AppCard>
          <Text style={styles.cardHeading}>{t('bookingConfirm.passengersSeats')}</Text>
          {booking.passengers.map((p) => (
            <View key={p.id} style={styles.paxRow}>
              <View>
                <Text style={styles.paxName}>{p.fullName}</Text>
                <Text style={styles.paxSub}>
                  {t('bookingConfirm.paxMeta', {
                    age: p.age,
                    gender: t(`seatSelection.gender.${p.gender}`),
                    idLast4: p.idLast4,
                  })}
                </Text>
              </View>
              <View style={styles.seatBadge}>
                <Text style={styles.seatBadgeText}>
                  {p.coachCode} / {p.seatNumber}
                </Text>
              </View>
            </View>
          ))}
        </AppCard>

        <AppCard>
          <Text style={styles.cardHeading}>{t('bookingConfirm.fareBreakdown')}</Text>
          <View style={styles.fareRow}>
            <Text style={styles.fareLabel}>{t('bookingConfirm.baseFare')}</Text>
            <Text style={styles.fareValue}>
              {formatCurrencyInr(booking.fareBreakdown.baseFareTotal)}
            </Text>
          </View>
          <View style={styles.fareRow}>
            <Text style={styles.fareLabel}>{t('bookingConfirm.platformFee')}</Text>
            <Text style={styles.fareValue}>
              {formatCurrencyInr(booking.fareBreakdown.convenienceFee)}
            </Text>
          </View>
          <View style={styles.fareRow}>
            <Text style={styles.fareLabel}>{t('bookingConfirm.gst')}</Text>
            <Text style={styles.fareValue}>
              {formatCurrencyInr(booking.fareBreakdown.gstInr)}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.fareRow}>
            <Text style={styles.totalLabel}>{t('bookingConfirm.totalPaid')}</Text>
            <Text style={styles.totalVal}>{formatCurrencyInr(booking.totalFareInr)}</Text>
          </View>
        </AppCard>

        <AppButton
          title={t('bookingConfirm.viewQrBtn')}
          onPress={() => navigation.navigate('QrTicket', { bookingId: booking.id })}
          icon={<Ionicons name="qr-code-outline" size={18} color={COLORS.bg} />}
        />

        <View style={styles.btnSplit}>
          <AppButton
            title={t('bookingConfirm.stationNavBtn')}
            variant="secondary"
            style={styles.flex}
            onPress={() =>
              navigation.navigate('MainTabs', {
                screen: 'StationTab',
                params: { stationCode: booking.origin.code, bookingId: booking.id },
              })
            }
          />
          <AppButton
            title={t('bookingConfirm.myTicketsBtn')}
            variant="ghost"
            style={styles.flex}
            onPress={() =>
              navigation.navigate('MainTabs', {
                screen: 'TicketsTab',
              })
            }
          />
        </View>
      </Animated.View>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: SPACING.md },
  centerBox: {
    paddingVertical: SPACING.xxxl,
    alignItems: 'center',
  },
  heroCenter: {
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.md,
  },
  checkRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    ...TYPOGRAPHY.h1,
    color: COLORS.textPrimary,
  },
  heroSub: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  simulatedHint: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  refCode: {
    color: COLORS.accent,
    fontWeight: '700',
  },
  trainTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  dateText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  routeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.lg,
  },
  time: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  code: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  midCol: {
    alignItems: 'center',
    gap: 2,
  },
  dur: {
    ...TYPOGRAPHY.micro,
    color: COLORS.accent,
  },
  right: {
    alignItems: 'flex-end',
  },
  platRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  platInfo: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
    fontWeight: '600',
  },
  cardHeading: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  paxRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  paxName: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
  },
  paxSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  seatBadge: {
    backgroundColor: COLORS.accentMuted,
    paddingHorizontal: SPACING.md,
    paddingVertical: 4,
    borderRadius: 6,
  },
  seatBadgeText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
    fontWeight: '700',
  },
  fareRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  fareLabel: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
  },
  fareValue: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.sm,
  },
  totalLabel: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  totalVal: {
    ...TYPOGRAPHY.h2,
    color: COLORS.accent,
  },
  btnSplit: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
});
