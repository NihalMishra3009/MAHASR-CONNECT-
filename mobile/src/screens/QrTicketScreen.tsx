import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { QrCodeMatrix } from '../components/QrCodeMatrix';
import { ScreenContainer } from '../components/ScreenContainer';
import { StatusBadge } from '../components/StatusBadge';
import { JOURNEY_STATE_META } from '../constants/journeyStates';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import { apiClient } from '../services/apiClient';
import { COLORS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { BookingDetail } from '../types/models';

type QrRoute = RouteProp<RootStackParamList, 'QrTicket'>;
type QrNav = NativeStackNavigationProp<RootStackParamList, 'QrTicket'>;

export const QrTicketScreen: React.FC = () => {
  const route = useRoute<QrRoute>();
  const navigation = useNavigation<QrNav>();
  const { bookingId } = route.params;
  const { bookings } = useApp();

  const [booking, setBooking] = useState<BookingDetail | null>(
    () => bookings.find((b) => b.id === bookingId) ?? null
  );
  const [loading, setLoading] = useState(!booking);
  const [validating, setValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    const fromContext = bookings.find((b) => b.id === bookingId);
    if (fromContext) {
      setBooking(fromContext);
    }
    apiClient
      .getBooking(bookingId)
      .then((res) => setBooking(res.booking))
      .finally(() => setLoading(false));
  }, [bookingId, bookings]);

  const handleVerifyQr = async () => {
    if (!booking?.ticket?.qrPayload) return;
    setValidating(true);
    try {
      const res = await apiClient.validateQrTicket(booking.ticket.qrPayload);
      setValidationResult({
        valid: res.valid,
        message: res.valid
          ? `Cryptographically Verified • Ticket ${booking.ticket.ticketCode} (${booking.journeyState})`
          : res.reason || 'Validation failed',
      });
    } catch (e) {
      setValidationResult({
        valid: false,
        message: (e as Error).message,
      });
    } finally {
      setValidating(false);
    }
  };

  if (loading || !booking) {
    return (
      <ScreenContainer title="Digital QR Ticket" onBack={() => navigation.goBack()}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.accent} />
        </View>
      </ScreenContainer>
    );
  }

  const stateMeta = JOURNEY_STATE_META[booking.journeyState];

  return (
    <ScreenContainer
      title="Digital QR Ticket"
      subtitle={`Ref ${booking.bookingRef}`}
      onBack={() => navigation.goBack()}
    >
      <AppCard elevated highlighted style={styles.ticketCard}>
        <View style={styles.topRow}>
          <View>
            <Text style={styles.brandTag}>MAHSR CONNECT PASS</Text>
            <Text style={styles.trainHeader}>
              #{booking.trainNumber} • {booking.trainName}
            </Text>
          </View>
          <StatusBadge
            label={booking.ticket?.status ?? 'VALID'}
            color={booking.ticket?.status === 'CANCELLED' ? COLORS.error : COLORS.accent}
            backgroundColor={
              booking.ticket?.status === 'CANCELLED' ? COLORS.errorMuted : COLORS.accentMuted
            }
          />
        </View>

        <View style={styles.qrSection}>
          <QrCodeMatrix value={booking.ticket?.qrPayload || booking.bookingRef} size={208} />
          <Text style={styles.ticketCode}>{booking.ticket?.ticketCode}</Text>
          <Text style={styles.payloadHint} numberOfLines={1}>
            HMAC-SHA256 Signed Payload • {booking.bookingRef}
          </Text>
        </View>

        <View style={styles.dashedDivider} />

        <View style={styles.routeBlock}>
          <View>
            <Text style={styles.stationCode}>{booking.origin.code}</Text>
            <Text style={styles.stationName}>{booking.origin.name}</Text>
            <Text style={styles.timeText}>Dep {booking.origin.departureTime}</Text>
          </View>
          <Ionicons name="flash" size={20} color={COLORS.accent} />
          <View style={styles.right}>
            <Text style={styles.stationCode}>{booking.destination.code}</Text>
            <Text style={styles.stationName}>{booking.destination.name}</Text>
            <Text style={styles.timeText}>Arr {booking.destination.arrivalTime}</Text>
          </View>
        </View>

        <View style={styles.metaGrid}>
          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>DATE</Text>
            <Text style={styles.metaVal}>{booking.travelDate}</Text>
          </View>
          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>PLATFORM</Text>
            <Text style={styles.metaValAccent}>PF {booking.assignedPlatform}</Text>
          </View>
          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>GATE</Text>
            <Text style={styles.metaVal}>{booking.boardingGate}</Text>
          </View>
          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>STATUS</Text>
            <Text style={[styles.metaVal, { color: stateMeta.color }]}>{stateMeta.label}</Text>
          </View>
        </View>

        <View style={styles.paxList}>
          {booking.passengers.map((p) => (
            <View key={p.id} style={styles.paxRow}>
              <Text style={styles.paxName}>{p.fullName}</Text>
              <Text style={styles.paxSeat}>
                Coach {p.coachCode} • Seat {p.seatNumber}
              </Text>
            </View>
          ))}
        </View>
      </AppCard>

      {validationResult ? (
        <AppCard
          style={{
            borderColor: validationResult.valid ? COLORS.accent : COLORS.error,
          }}
        >
          <View style={styles.valRow}>
            <Ionicons
              name={validationResult.valid ? 'shield-checkmark' : 'alert-circle'}
              size={22}
              color={validationResult.valid ? COLORS.accent : COLORS.error}
            />
            <Text
              style={[
                styles.valText,
                { color: validationResult.valid ? COLORS.accent : COLORS.error },
              ]}
            >
              {validationResult.message}
            </Text>
          </View>
        </AppCard>
      ) : null}

      <AppButton
        title="Verify Ticket Signature with Backend"
        variant="secondary"
        onPress={() => void handleVerifyQr()}
        loading={validating}
        icon={<Ionicons name="shield-checkmark-outline" size={18} color={COLORS.accent} />}
      />

      {booking.journeyState === 'ONBOARD' ||
      booking.journeyState === 'ARRIVING' ||
      booking.journeyState === 'COMPLETED' ? (
        <AppButton
          title="Open Live Journey Mode"
          onPress={() => navigation.navigate('MainTabs', { screen: 'JourneyTab' })}
          icon={<Ionicons name="navigate-outline" size={18} color={COLORS.bg} />}
        />
      ) : (
        <AppButton
          title="Go to Platform & Boarding"
          onPress={() => navigation.navigate('PlatformBoarding', { bookingId: booking.id })}
          icon={<Ionicons name="enter-outline" size={18} color={COLORS.bg} />}
        />
      )}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  center: {
    paddingVertical: SPACING.xxxl,
    alignItems: 'center',
  },
  ticketCard: {
    gap: SPACING.lg,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  brandTag: {
    ...TYPOGRAPHY.micro,
    color: COLORS.accent,
  },
  trainHeader: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  qrSection: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  ticketCode: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    letterSpacing: 1,
  },
  payloadHint: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
  },
  dashedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.border,
  },
  routeBlock: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  right: {
    alignItems: 'flex-end',
  },
  stationCode: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  stationName: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  timeText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
    fontWeight: '600',
    marginTop: 2,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    backgroundColor: COLORS.bgSecondary,
    borderRadius: 12,
    padding: SPACING.md,
  },
  metaCell: {
    width: '47%',
    gap: 2,
  },
  metaLabel: {
    ...TYPOGRAPHY.micro,
    color: COLORS.textMuted,
  },
  metaVal: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  metaValAccent: {
    ...TYPOGRAPHY.h3,
    color: COLORS.accent,
  },
  paxList: {
    gap: SPACING.xs,
  },
  paxRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  paxName: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
  },
  paxSeat: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.accent,
  },
  valRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  valText: {
    flex: 1,
    ...TYPOGRAPHY.bodyMedium,
  },
});
