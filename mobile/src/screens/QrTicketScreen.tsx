import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { QrCodeMatrix } from '../components/QrCodeMatrix';
import { ScreenContainer } from '../components/ScreenContainer';
import { StatusBadge } from '../components/StatusBadge';
import { getLocalizedJourneyStateMeta } from '../constants/journeyStates';
import { getStationLocalizedName } from '../constants/stations';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import { apiClient } from '../services/apiClient';
import { COLORS, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { BookingDetail } from '../types/models';

type QrRoute = RouteProp<RootStackParamList, 'QrTicket'>;
type QrNav = NativeStackNavigationProp<RootStackParamList, 'QrTicket'>;

export const QrTicketScreen: React.FC = () => {
  const { t } = useTranslation();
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
      const localState = getLocalizedJourneyStateMeta(booking.journeyState, t).label;
      setValidationResult({
        valid: res.valid,
        message: res.valid
          ? t('qrTicket.verifiedMsg', {
              code: booking.ticket.ticketCode,
              state: localState,
            })
          : res.reason || t('qrTicket.validationFailed'),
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
      <ScreenContainer title={t('qrTicket.title')} onBack={() => navigation.goBack()}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.accent} />
        </View>
      </ScreenContainer>
    );
  }

  const stateMeta = getLocalizedJourneyStateMeta(booking.journeyState, t);
  const ticketStatusKey = booking.ticket?.status ?? 'VALID';
  const originDisplay = getStationLocalizedName(t, booking.origin.code, booking.origin.name);
  const destDisplay = getStationLocalizedName(
    t,
    booking.destination.code,
    booking.destination.name
  );

  return (
    <ScreenContainer
      title={t('qrTicket.title')}
      subtitle={t('bookingConfirm.refLabel', { ref: booking.bookingRef })}
      onBack={() => navigation.goBack()}
    >
      <AppCard elevated highlighted style={styles.ticketCard}>
        <View style={styles.topRow}>
          <View style={{ flex: 1, paddingRight: SPACING.sm }}>
            <Text style={styles.brandTag}>{t('qrTicket.brandTag')}</Text>
            <Text style={styles.trainHeader}>
              #{booking.trainNumber} • {booking.trainName}
            </Text>
          </View>
          <StatusBadge
            label={t(`qrTicket.ticketStatus.${ticketStatusKey}`, {
              defaultValue: ticketStatusKey,
            })}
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
            {t('qrTicket.signedHint', { ref: booking.bookingRef })}
          </Text>
        </View>

        <View style={styles.dashedDivider} />

        <View style={styles.routeBlock}>
          <View>
            <Text style={styles.stationCode}>{booking.origin.code}</Text>
            <Text style={styles.stationName}>{originDisplay}</Text>
            <Text style={styles.timeText}>
              {t('common.dep')} {booking.origin.departureTime}
            </Text>
          </View>
          <Ionicons name="flash" size={20} color={COLORS.accent} />
          <View style={styles.right}>
            <Text style={styles.stationCode}>{booking.destination.code}</Text>
            <Text style={styles.stationName}>{destDisplay}</Text>
            <Text style={styles.timeText}>
              {t('common.arr')} {booking.destination.arrivalTime}
            </Text>
          </View>
        </View>

        <View style={styles.metaGrid}>
          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>{t('qrTicket.dateLabel')}</Text>
            <Text style={styles.metaVal}>{booking.travelDate}</Text>
          </View>
          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>{t('qrTicket.platformLabel')}</Text>
            <Text style={styles.metaValAccent}>
              {t('common.platformShort')} {booking.assignedPlatform}
            </Text>
          </View>
          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>{t('qrTicket.gateLabel')}</Text>
            <Text style={styles.metaVal}>{booking.boardingGate}</Text>
          </View>
          <View style={styles.metaCell}>
            <Text style={styles.metaLabel}>{t('qrTicket.statusLabel')}</Text>
            <Text style={[styles.metaVal, { color: stateMeta.color }]}>{stateMeta.label}</Text>
          </View>
        </View>

        <View style={styles.paxList}>
          {booking.passengers.map((p) => (
            <View key={p.id} style={styles.paxRow}>
              <Text style={styles.paxName}>{p.fullName}</Text>
              <Text style={styles.paxSeat}>
                {t('qrTicket.coachSeat', { coach: p.coachCode, seat: p.seatNumber })}
              </Text>
            </View>
          ))}
        </View>
      </AppCard>

      {validationResult ? (
        <AppCard
          style={{
            borderColor: validationResult.valid ? COLORS.success : COLORS.error,
            backgroundColor: validationResult.valid ? COLORS.successMuted : COLORS.errorMuted,
          }}
        >
          <View style={styles.valRow}>
            <Ionicons
              name={validationResult.valid ? 'shield-checkmark' : 'alert-circle'}
              size={22}
              color={validationResult.valid ? COLORS.success : COLORS.error}
            />
            <Text
              style={[
                styles.valText,
                { color: validationResult.valid ? COLORS.success : COLORS.error },
              ]}
            >
              {validationResult.message}
            </Text>
          </View>
        </AppCard>
      ) : null}

      <AppButton
        title={t('qrTicket.verifyBtn')}
        variant="secondary"
        onPress={() => void handleVerifyQr()}
        loading={validating}
        icon={<Ionicons name="shield-checkmark-outline" size={18} color={COLORS.accent} />}
      />

      {booking.journeyState === 'ONBOARD' ||
      booking.journeyState === 'ARRIVING' ||
      booking.journeyState === 'COMPLETED' ? (
        <AppButton
          title={t('qrTicket.openLiveBtn')}
          onPress={() => navigation.navigate('MainTabs', { screen: 'JourneyTab' })}
          icon={<Ionicons name="navigate-outline" size={18} color={COLORS.onPrimary} />}
        />
      ) : (
        <AppButton
          title={t('qrTicket.goBoardingBtn')}
          onPress={() => navigation.navigate('PlatformBoarding', { bookingId: booking.id })}
          icon={<Ionicons name="enter-outline" size={18} color={COLORS.onPrimary} />}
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
