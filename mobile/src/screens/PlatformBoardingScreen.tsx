import { Ionicons } from '@expo/vector-icons';
import { COACH_ORDER } from '@pravaha/contracts';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StatusBadge } from '../components/StatusBadge';
import { getLocalizedJourneyStateMeta } from '../constants/journeyStates';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import { apiClient } from '../services/apiClient';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { BookingDetail } from '../types/models';

type BoardingRoute = RouteProp<RootStackParamList, 'PlatformBoarding'>;
type BoardingNav = NativeStackNavigationProp<RootStackParamList, 'PlatformBoarding'>;

export const PlatformBoardingScreen: React.FC = () => {
  const { t } = useTranslation();
  const route = useRoute<BoardingRoute>();
  const navigation = useNavigation<BoardingNav>();
  const { bookingId } = route.params;
  const { bookings, simulationBySchedule, simulationByRun, refreshBookings, setSelectedBookingId } =
    useApp();

  const [booking, setBooking] = useState<BookingDetail | null>(
    () => bookings.find((b) => b.id === bookingId) ?? null
  );
  const [loading, setLoading] = useState(!booking);
  const [busy, setBusy] = useState(false);

  const loadBooking = useCallback(async () => {
    try {
      const res = await apiClient.getBooking(bookingId);
      setBooking(res.booking);
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    const updated = bookings.find((b) => b.id === bookingId);
    if (updated) setBooking(updated);
  }, [bookingId, bookings]);

  useEffect(() => {
    setSelectedBookingId(bookingId);
    void loadBooking();
  }, [bookingId, loadBooking, setSelectedBookingId]);

  if (loading || !booking) {
    return (
      <ScreenContainer title={t('platformBoarding.title')} onBack={() => navigation.goBack()}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.accent} />
        </View>
      </ScreenContainer>
    );
  }

  const runIdNum = booking.trainRunId != null ? Number(booking.trainRunId) : undefined;
  const sim =
    (runIdNum ? simulationByRun[runIdNum] : undefined) ??
    simulationBySchedule[booking.scheduleId] ??
    booking.simulation;
  const boardingStatus = sim?.boardingStatus ?? booking.boardingStatus;
  const stateMeta = getLocalizedJourneyStateMeta(booking.journeyState, t);
  const passengerCoach = booking.passengers[0]?.coachCode;

  const boardingColor =
    boardingStatus === 'OPEN'
      ? COLORS.accent
      : boardingStatus === 'COMPLETED'
      ? COLORS.info
      : COLORS.warning;

  const handleArriveStation = async () => {
    setBusy(true);
    try {
      await apiClient.arriveAtStation(booking.id);
      await refreshBookings();
      await loadBooking();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      Alert.alert(t('platformBoarding.statusUpdateTitle'), (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const localizedBoardingStatus = t(`platformBoarding.boardingStatus.${boardingStatus}`, {
    defaultValue: boardingStatus.replace('_', ' '),
  });

  return (
    <ScreenContainer
      title={t('platformBoarding.title')}
      subtitle={`${t('home.trainPrefix', { number: booking.trainNumber })} • ${booking.origin.code} → ${booking.destination.code}`}
      onBack={() => navigation.goBack()}
    >
      {/* Concourse Header */}
      <View style={styles.heroWrap}>
        <Image
          source={require('../../assets/images/station-concourse.jpg')}
          style={styles.heroImg}
          contentFit="cover"
        />
        <LinearGradient
          colors={['rgba(255,255,255,0.15)', 'rgba(255,255,255,0.92)']}
          style={styles.heroGrad}
        />
        <View style={styles.heroContent}>
          <StatusBadge
            label={t('platformBoarding.boardingLabel', { status: localizedBoardingStatus })}
            color={boardingColor}
            backgroundColor={COLORS.bgSecondary}
            pulse={boardingStatus === 'OPEN'}
          />
          <Text style={styles.heroPlat}>
            {t('platformBoarding.platformTitle', { platform: booking.assignedPlatform })}
          </Text>
          <Text style={styles.heroGate}>
            {t('platformBoarding.gateSubtitle', {
              gate: booking.boardingGate,
              time: booking.origin.departureTime,
            })}
          </Text>
        </View>
      </View>

      {/* Journey State Card */}
      <AppCard highlighted>
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <Text style={styles.label}>{t('platformBoarding.lifecycleLabel')}</Text>
            <Text style={styles.stateTitle}>{stateMeta.label}</Text>
          </View>
          <StatusBadge
            label={booking.bookingRef}
            color={COLORS.textPrimary}
            backgroundColor={COLORS.bgSecondary}
          />
        </View>
        <Text style={styles.stateDesc}>{stateMeta.description}</Text>

        {/* Coach Position Along Platform */}
        <Text style={[styles.label, { marginTop: SPACING.md }]}>
          {t('platformBoarding.coachPositionLabel', { platform: booking.assignedPlatform })}
        </Text>
        <View style={styles.coachStrip}>
          {COACH_ORDER.map((code) => {
            const isMine = code === passengerCoach;
            return (
              <View
                key={code}
                style={[styles.coachCell, isMine && styles.coachCellActive]}
              >
                <Text style={[styles.coachCellText, isMine && styles.coachCellTextActive]}>
                  {code}
                </Text>
                {isMine ? <Text style={styles.youTag}>{t('common.you')}</Text> : null}
              </View>
            );
          })}
        </View>
      </AppCard>

      {/* Primary Passenger Boarding Actions */}
      <View style={styles.actionsWrap}>
        {booking.journeyState === 'BOOKED' ? (
          <AppButton
            title={t('platformBoarding.checkInBtn')}
            variant="secondary"
            onPress={() => void handleArriveStation()}
            loading={busy}
            icon={<Ionicons name="location-outline" size={18} color={COLORS.accent} />}
          />
        ) : null}

        {booking.journeyState === 'ONBOARD' ||
        booking.journeyState === 'ARRIVING' ||
        booking.journeyState === 'COMPLETED' ? (
          <AppButton
            title={t('platformBoarding.openLiveBtn')}
            onPress={() => navigation.navigate('MainTabs', { screen: 'JourneyTab' })}
            icon={<Ionicons name="navigate-outline" size={18} color={COLORS.bg} />}
          />
        ) : (
          <>
            <AppCard style={styles.gateInfoCard}>
              <View style={styles.gateInfoRow}>
                <Ionicons
                  name={boardingStatus === 'OPEN' ? 'qr-code' : 'time-outline'}
                  size={20}
                  color={boardingColor}
                />
                <Text style={styles.gateInfoTitle}>
                  {boardingStatus === 'OPEN'
                    ? t('platformBoarding.gateOpenTitle', { gate: booking.boardingGate })
                    : boardingStatus === 'COMPLETED'
                    ? t('platformBoarding.gateClosedTitle')
                    : t('platformBoarding.gateWaitTitle', { gate: booking.boardingGate })}
                </Text>
              </View>
              <Text style={styles.gateInfoBody}>
                {boardingStatus === 'OPEN'
                  ? t('platformBoarding.gateOpenBody')
                  : boardingStatus === 'COMPLETED'
                  ? t('platformBoarding.gateClosedBody')
                  : t('platformBoarding.gateWaitBody')}
              </Text>
            </AppCard>
            <AppButton
              title={
                boardingStatus === 'OPEN'
                  ? t('platformBoarding.showQrGateBtn')
                  : t('platformBoarding.viewQrBtn')
              }
              onPress={() => navigation.navigate('QrTicket', { bookingId: booking.id })}
              icon={<Ionicons name="qr-code-outline" size={18} color={COLORS.bg} />}
            />
          </>
        )}

        <AppButton
          title={t('platformBoarding.stationNavBtn')}
          variant="ghost"
          compact
          onPress={() =>
            navigation.navigate('MainTabs', {
              screen: 'StationTab',
            })
          }
        />
      </View>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { paddingVertical: SPACING.xxxl, alignItems: 'center' },
  heroWrap: {
    height: 190,
    borderRadius: RADII.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'flex-end',
  },
  heroImg: { ...StyleSheet.absoluteFill },
  heroGrad: { ...StyleSheet.absoluteFill },
  heroContent: { padding: SPACING.lg, gap: 4 },
  heroPlat: { fontSize: 28, fontWeight: '800', color: COLORS.textPrimary, marginTop: 4 },
  heroGate: { ...TYPOGRAPHY.bodyMedium, color: COLORS.accent },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  label: { ...TYPOGRAPHY.micro, color: COLORS.textMuted },
  stateTitle: { ...TYPOGRAPHY.h2, color: COLORS.textPrimary, marginTop: 2 },
  stateDesc: { ...TYPOGRAPHY.body, color: COLORS.textSecondary, marginTop: SPACING.sm },
  coachStrip: {
    flexDirection: 'row',
    gap: 6,
    marginTop: SPACING.sm,
  },
  coachCell: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  coachCellActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  coachCellText: { ...TYPOGRAPHY.caption, color: COLORS.textSecondary, fontWeight: '700' },
  coachCellTextActive: { color: COLORS.bg },
  youTag: { fontSize: 8, fontWeight: '800', color: COLORS.bg, marginTop: 1 },
  actionsWrap: { gap: SPACING.sm },
  gateInfoCard: { gap: SPACING.xs, borderColor: COLORS.borderSubtle },
  gateInfoRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  gateInfoTitle: { ...TYPOGRAPHY.bodyMedium, color: COLORS.textPrimary, fontWeight: '700', flex: 1 },
  gateInfoBody: { ...TYPOGRAPHY.caption, color: COLORS.textSecondary },
});
