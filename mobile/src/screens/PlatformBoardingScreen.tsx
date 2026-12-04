import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StatusBadge } from '../components/StatusBadge';
import { JOURNEY_STATE_META } from '../constants/journeyStates';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import { apiClient } from '../services/apiClient';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { BookingDetail } from '../types/models';

type BoardingRoute = RouteProp<RootStackParamList, 'PlatformBoarding'>;
type BoardingNav = NativeStackNavigationProp<RootStackParamList, 'PlatformBoarding'>;

const COACH_ORDER = ['B1', 'E1', 'E2', 'C1', 'C2', 'C3'];

export const PlatformBoardingScreen: React.FC = () => {
  const route = useRoute<BoardingRoute>();
  const navigation = useNavigation<BoardingNav>();
  const { bookingId } = route.params;
  const { bookings, simulationBySchedule, refreshBookings, refreshNotifications, setSelectedBookingId } =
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
    setSelectedBookingId(bookingId);
    void loadBooking();
  }, [bookingId, loadBooking, setSelectedBookingId, bookings]);

  if (loading || !booking) {
    return (
      <ScreenContainer title="Platform & Boarding" onBack={() => navigation.goBack()}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.accent} />
        </View>
      </ScreenContainer>
    );
  }

  const sim = simulationBySchedule[booking.scheduleId] ?? booking.simulation;
  const boardingStatus = sim?.boardingStatus ?? booking.boardingStatus;
  const stateMeta = JOURNEY_STATE_META[booking.journeyState];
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
      Alert.alert('Status Update', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleBoardTrain = async () => {
    setBusy(true);
    try {
      await apiClient.boardTrain(booking.id);
      await Promise.all([refreshBookings(), refreshNotifications(), loadBooking()]);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      navigation.navigate('MainTabs', { screen: 'JourneyTab' });
    } catch (e) {
      Alert.alert('Boarding Gate Check', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDemoOpenBoarding = async () => {
    setBusy(true);
    try {
      await apiClient.openBoarding(booking.scheduleId);
      await Promise.all([refreshBookings(), refreshNotifications(), loadBooking()]);
    } catch (e) {
      Alert.alert('Error', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDemoPlatformChange = async () => {
    setBusy(true);
    try {
      const nextPlat = booking.assignedPlatform === 1 ? 3 : 1;
      await apiClient.triggerPlatformChange(booking.scheduleId, nextPlat);
      await Promise.all([refreshBookings(), refreshNotifications(), loadBooking()]);
    } catch (e) {
      Alert.alert('Error', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer
      title="Platform & Boarding"
      subtitle={`Train ${booking.trainNumber} • ${booking.origin.code} → ${booking.destination.code}`}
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
          colors={['rgba(9,14,22,0.15)', 'rgba(9,14,22,0.92)']}
          style={styles.heroGrad}
        />
        <View style={styles.heroContent}>
          <StatusBadge
            label={`BOARDING: ${boardingStatus.replace('_', ' ')}`}
            color={boardingColor}
            backgroundColor={COLORS.bgSecondary}
            pulse={boardingStatus === 'OPEN'}
          />
          <Text style={styles.heroPlat}>Platform {booking.assignedPlatform}</Text>
          <Text style={styles.heroGate}>
            Boarding Gate {booking.boardingGate} • Departs {booking.origin.departureTime}
          </Text>
        </View>
      </View>

      {/* Journey State Card */}
      <AppCard highlighted>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.label}>JOURNEY LIFECYCLE</Text>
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
          COACH POSITION ALONG PLATFORM {booking.assignedPlatform}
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
                {isMine ? <Text style={styles.youTag}>YOU</Text> : null}
              </View>
            );
          })}
        </View>
      </AppCard>

      {/* Primary Passenger Boarding Actions */}
      <View style={styles.actionsWrap}>
        {booking.journeyState === 'BOOKED' ? (
          <AppButton
            title="I've Arrived at Station (Check-In)"
            variant="secondary"
            onPress={() => void handleArriveStation()}
            loading={busy}
            icon={<Ionicons name="location-outline" size={18} color={COLORS.accent} />}
          />
        ) : null}

        {booking.journeyState === 'ONBOARD' || booking.journeyState === 'ARRIVING' ? (
          <AppButton
            title="Open Live Journey Mode"
            onPress={() => navigation.navigate('MainTabs', { screen: 'JourneyTab' })}
            icon={<Ionicons name="navigate-outline" size={18} color={COLORS.bg} />}
          />
        ) : (
          <AppButton
            title={
              boardingStatus === 'OPEN'
                ? 'Scan QR & Board Train →'
                : 'Board Train (Waiting for Gate Open)'
            }
            onPress={() => void handleBoardTrain()}
            loading={busy}
            icon={<Ionicons name="qr-code-outline" size={18} color={COLORS.bg} />}
          />
        )}

        <View style={styles.btnSplit}>
          <AppButton
            title="Station Map"
            variant="ghost"
            compact
            style={styles.flex}
            onPress={() =>
              navigation.navigate('MainTabs', {
                screen: 'StationTab',
              })
            }
          />
          <AppButton
            title="QR Ticket"
            variant="ghost"
            compact
            style={styles.flex}
            onPress={() => navigation.navigate('QrTicket', { bookingId: booking.id })}
          />
        </View>
      </View>

      {/* Operations / Simulator Event Trigger Panel for Live Demo */}
      <AppCard style={styles.opsCard}>
        <Text style={styles.opsTag}>SIMULATOR & OPERATIONS EVENTS</Text>
        <Text style={styles.opsSub}>
          Test real-time platform updates and boarding gate opening synchronized with the backend.
        </Text>
        <View style={styles.btnSplit}>
          <AppButton
            title="Open Boarding"
            variant="secondary"
            compact
            style={styles.flex}
            loading={busy}
            onPress={() => void handleDemoOpenBoarding()}
          />
          <AppButton
            title="Change Platform"
            variant="secondary"
            compact
            style={styles.flex}
            loading={busy}
            onPress={() => void handleDemoPlatformChange()}
          />
        </View>
      </AppCard>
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
  btnSplit: { flexDirection: 'row', gap: SPACING.sm },
  opsCard: { gap: SPACING.sm, borderColor: COLORS.borderSubtle },
  opsTag: { ...TYPOGRAPHY.micro, color: COLORS.warning },
  opsSub: { ...TYPOGRAPHY.caption, color: COLORS.textSecondary },
});
