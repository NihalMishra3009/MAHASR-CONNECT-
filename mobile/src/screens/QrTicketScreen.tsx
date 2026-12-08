import { Ionicons } from '@expo/vector-icons';
import type { JourneyShareLinkDto } from '@pravaha/contracts';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Share, StyleSheet, Text, View } from 'react-native';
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
  const {
    bookings,
    isOnline,
    dataFreshnessLabel,
    createShareLink,
    listShareLinks,
    revokeShareLink,
  } = useApp();

  const [booking, setBooking] = useState<BookingDetail | null>(
    () => bookings.find((b) => b.id === bookingId) ?? null
  );
  const [loading, setLoading] = useState(!booking);
  const [validating, setValidating] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareLinks, setShareLinks] = useState<JourneyShareLinkDto[]>([]);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    const fromContext = bookings.find((b) => b.id === bookingId);
    if (fromContext) {
      setBooking(fromContext);
    }
  }, [bookingId, bookings]);

  useEffect(() => {
    apiClient
      .getBooking(bookingId)
      .then((res) => setBooking(res.booking))
      .catch(() => {
        // Keep context cached booking if network request fails
      })
      .finally(() => setLoading(false));

    listShareLinks(bookingId)
      .then(setShareLinks)
      .catch(() => {
        // Offline or cancelled
      });
  }, [bookingId, listShareLinks]);

  const handleVerifyQr = async () => {
    if (!booking?.ticket?.qrPayload) return;
    if (!isOnline) {
      setValidationResult({
        valid: false,
        message: 'Authoritative gate verification requires live connectivity. Cached QR remains valid for visual station display.',
      });
      return;
    }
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

  const handleCreateShareLink = async () => {
    if (!booking) return;
    setSharing(true);
    try {
      const created = await createShareLink(booking.id, 6, 'Family Live Track');
      setShareLinks((prev) => [created.shareLink, ...prev]);
      setShareNote(
        created.urlGuidance ||
          (created.isLocalDevUrl
            ? 'Local dev URL generated. Forward port 5173 over USB (`adb reverse tcp:5173 tcp:5173`) or set PUBLIC_WEB_URL.'
            : null)
      );
      await Share.share({
        message: `Track my PRAVAHA Bullet Train #${booking.trainNumber} (${booking.origin.code} -> ${booking.destination.code}): ${created.shareUrl}`,
      });
    } catch (e) {
      Alert.alert('Share Link Error', (e as Error).message);
    } finally {
      setSharing(false);
    }
  };

  const handleRevokeShare = async (shareId: string) => {
    try {
      await revokeShareLink(shareId);
      setShareLinks((prev) => prev.map((s) => (s.id === shareId ? { ...s, isActive: false } : s)));
    } catch (e) {
      Alert.alert('Revoke Failed', (e as Error).message);
    }
  };

  return (
    <ScreenContainer
      title={t('qrTicket.title')}
      subtitle={t('bookingConfirm.refLabel', { ref: booking.bookingRef })}
      onBack={() => navigation.goBack()}
    >
      {!isOnline ? (
        <AppCard>
          <Text style={styles.payloadHint}>
            {dataFreshnessLabel} • Offline signed QR available for display; station gate scan verifies online.
          </Text>
        </AppCard>
      ) : null}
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
          icon={<Ionicons name="navigate-outline" size={18} color={COLORS.bg} />}
        />
      ) : (
        <AppButton
          title={t('qrTicket.goBoardingBtn')}
          onPress={() => navigation.navigate('PlatformBoarding', { bookingId: booking.id })}
          icon={<Ionicons name="enter-outline" size={18} color={COLORS.bg} />}
        />
      )}

      {booking.journeyState !== 'CANCELLED' && booking.journeyState !== 'COMPLETED' ? (
        <AppCard>
          <Text style={styles.trainHeader}>Share Live Journey Status</Text>
          <Text style={styles.payloadHint}>
            Expiring read-only link for family (train & ETA only; excludes ticket QR, ref & contact info).
          </Text>
          <AppButton
            title="Create & Share Live Link (6h)"
            variant="secondary"
            loading={sharing}
            onPress={() => void handleCreateShareLink()}
            icon={<Ionicons name="share-social-outline" size={18} color={COLORS.accent} />}
          />
          {shareNote ? <Text style={styles.payloadHint}>{shareNote}</Text> : null}
          {shareLinks.filter((l) => l.isActive).map((l) => (
            <View key={l.id} style={styles.paxRow}>
              <Text style={styles.paxName}>
                Active until {new Date(l.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </Text>
              <Text
                onPress={() => void handleRevokeShare(l.id)}
                style={[styles.paxSeat, { color: COLORS.error }]}
              >
                Revoke
              </Text>
            </View>
          ))}
        </AppCard>
      ) : null}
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
