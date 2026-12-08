import { Ionicons } from '@expo/vector-icons';
import type { JourneyRecoveryOfferDto } from '@pravaha/contracts';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StatusBadge } from '../components/StatusBadge';
import {
  getLocalizedJourneyStateMeta,
  isLiveJourneyAllowed,
  JOURNEY_STAGES,
} from '../constants/journeyStates';
import { useApp } from '../context/AppContext';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { formatClockIst } from '../services/clockSync';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

type JourneyNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'JourneyTab'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export const LiveJourneyScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<JourneyNav>();
  const {
    activeBooking,
    simulationBySchedule,
    simulationByRun,
    simulationClock,
    isOnline,
    dataFreshnessLabel,
    pendingOfflineActionsCount,
    orchestrationByBooking,
    recoveryByBooking,
    refreshSimulation,
    refreshClock,
    refreshOrchestration,
    refreshRecovery,
    acknowledgeRecommendation,
    acceptRecoveryOffer,
    requestRecoveryAssistance,
  } = useApp();

  const [recoveryBusyId, setRecoveryBusyId] = useState<string | null>(null);

  const bookedRunId =
    activeBooking?.trainRunId != null ? Number(activeBooking.trainRunId) : undefined;
  const sim = activeBooking
    ? (bookedRunId ? simulationByRun[bookedRunId] : undefined) ??
      simulationBySchedule[activeBooking.scheduleId] ??
      activeBooking.simulation
    : null;
  const orch = activeBooking ? orchestrationByBooking[activeBooking.id] : undefined;
  const offers = activeBooking ? recoveryByBooking[activeBooking.id] ?? [] : [];

  const progressAnim = useSharedValue(sim?.progressRatio ?? 0);

  useEffect(() => {
    progressAnim.value = withTiming(sim?.progressRatio ?? 0, {
      duration: 600,
      easing: Easing.out(Easing.cubic),
    });
  }, [sim?.progressRatio, progressAnim]);

  const progressFillStyle = useAnimatedStyle(() => ({
    width: `${Math.max(4, Math.min(100, progressAnim.value * 100))}%`,
  }));

  useEffect(() => {
    if (!activeBooking) return;
    void refreshSimulation(activeBooking.scheduleId, {
      ...(activeBooking.trainRunId ? { trainRunId: activeBooking.trainRunId } : {}),
      runDate: activeBooking.travelDate,
    });
    void refreshClock();
    void refreshOrchestration(activeBooking.id);
    void refreshRecovery(activeBooking.id);
  }, [
    activeBooking?.id,
    activeBooking?.scheduleId,
    activeBooking?.trainRunId,
    activeBooking?.travelDate,
    refreshClock,
    refreshOrchestration,
    refreshRecovery,
    refreshSimulation,
  ]);

  const handleAcceptRecovery = (offer: JourneyRecoveryOfferDto) => {
    Alert.alert(
      'Confirm Alternate Train Switch',
      `Switch booking to Train #${offer.candidateTrainNumber} (${offer.candidateDepartureIst} IST)? Your current booking will only change after you confirm.`,
      [
        { text: 'Keep Current Booking', style: 'cancel' },
        {
          text: 'Confirm Switch',
          onPress: () => {
            setRecoveryBusyId(offer.id);
            void acceptRecoveryOffer(offer.id)
              .then((nextB) => {
                if (nextB) {
                  Alert.alert('Rebooked Successfully', `New Ref: ${nextB.bookingRef} • Platform ${nextB.assignedPlatform}`);
                }
              })
              .catch((e) => Alert.alert('Recovery Failed', (e as Error).message))
              .finally(() => setRecoveryBusyId(null));
          },
        },
      ]
    );
  };

  const handleRequestAssist = async (offer: JourneyRecoveryOfferDto) => {
    if (!activeBooking) return;
    setRecoveryBusyId(offer.id);
    try {
      await requestRecoveryAssistance(offer.id, activeBooking.id);
      Alert.alert('Assistance Requested', 'Station staff and operations control have been notified.');
    } catch (e) {
      Alert.alert('Request Failed', (e as Error).message);
    } finally {
      setRecoveryBusyId(null);
    }
  };

  const readinessColors = (cat?: string) => {
    if (cat === 'CRITICAL') return { c: COLORS.error, bg: COLORS.errorMuted };
    if (cat === 'AT_RISK' || cat === 'ATTENTION_REQUIRED') {
      return { c: COLORS.warning, bg: COLORS.warningMuted };
    }
    return { c: COLORS.accent, bg: COLORS.accentMuted };
  };

  const renderIntelligenceCards = () => {
    if (!activeBooking) return null;
    const activeOffers = offers.filter((o) => o.status === 'OFFERED' || o.status === 'ASSISTANCE_REQUESTED');
    const rc = readinessColors(orch?.readiness.category);

    return (
      <>
        {!isOnline || pendingOfflineActionsCount > 0 ? (
          <AppCard>
            <Text style={styles.simSub}>
              {dataFreshnessLabel}
              {pendingOfflineActionsCount > 0
                ? ` • ${pendingOfflineActionsCount} offline action(s) queued`
                : ''}
            </Text>
          </AppCard>
        ) : null}

        {orch ? (
          <AppCard highlighted>
            <View style={styles.telemetryTop}>
              <Text style={styles.simTitle}>Journey Intelligence</Text>
              <StatusBadge
                label={orch.readiness.category.replace(/_/g, ' ')}
                color={rc.c}
                backgroundColor={rc.bg}
              />
            </View>
            <Text style={[styles.simSub, { marginTop: 4 }]}>{orch.readiness.summary}</Text>

            {orch.primaryRecommendation ? (
              <View style={[styles.metricBox, { width: '100%', marginTop: SPACING.md }]}>
                <Text style={styles.metricLabel}>
                  NEXT BEST ACTION • {orch.primaryRecommendation.priority}
                </Text>
                <Text style={styles.metricVal}>{orch.primaryRecommendation.title}</Text>
                <Text style={styles.simSub}>{orch.primaryRecommendation.description}</Text>
                <Text style={[styles.metricLabel, { marginTop: 4 }]}>
                  Why: {orch.primaryRecommendation.reason}
                </Text>
                <View style={[styles.btnRow, { marginTop: SPACING.sm }]}>
                  <AppButton
                    title="Open Route"
                    compact
                    style={styles.flex}
                    onPress={() =>
                      navigation.navigate('MainTabs', {
                        screen: 'StationTab',
                        params: {
                          stationCode:
                            orch.primaryRecommendation?.recommendedDestination.stationCode ||
                            activeBooking.origin.code,
                        },
                      })
                    }
                  />
                  <AppButton
                    title="Acknowledge"
                    variant="secondary"
                    compact
                    style={styles.flex}
                    onPress={() =>
                      void acknowledgeRecommendation(
                        orch.primaryRecommendation!.id,
                        activeBooking.id
                      )
                    }
                  />
                </View>
              </View>
            ) : null}
          </AppCard>
        ) : null}

        {activeOffers.length > 0 ? (
          <AppCard style={{ borderColor: COLORS.warning }}>
            <Text style={[styles.simTitle, { color: COLORS.warning }]}>
              Journey Recovery Options ({activeOffers.length})
            </Text>
            <Text style={[styles.simSub, { marginBottom: SPACING.sm }]}>
              Your reservation never changes without your explicit confirmation.
            </Text>
            {activeOffers.slice(0, 3).map((offer) => (
              <View
                key={offer.id}
                style={[styles.metricBox, { width: '100%', marginBottom: SPACING.sm }]}
              >
                <View style={styles.telemetryTop}>
                  <Text style={styles.metricLabel}>
                    {offer.disruptionType.replace(/_/g, ' ')} • SCORE {Math.round(offer.rankScore)}
                  </Text>
                  <StatusBadge
                    label={
                      offer.status === 'ASSISTANCE_REQUESTED'
                        ? 'ASSISTANCE SENT'
                        : offer.isSelfServiceConfirmable
                          ? 'SELF-SERVICE'
                          : 'OPERATOR ASSIST'
                    }
                    color={offer.isSelfServiceConfirmable ? COLORS.accent : COLORS.warning}
                    backgroundColor={
                      offer.isSelfServiceConfirmable ? COLORS.accentMuted : COLORS.warningMuted
                    }
                  />
                </View>
                <Text style={styles.metricVal}>{offer.title}</Text>
                <Text style={styles.simSub}>{offer.description}</Text>

                {offer.isSelfServiceConfirmable && offer.status === 'OFFERED' ? (
                  <AppButton
                    title={`Confirm Switch to #${offer.candidateTrainNumber} (${offer.fareDeltaInr >= 0 ? `+₹${offer.fareDeltaInr}` : `-₹${Math.abs(offer.fareDeltaInr)}`})`}
                    compact
                    loading={recoveryBusyId === offer.id}
                    onPress={() => handleAcceptRecovery(offer)}
                  />
                ) : offer.requiresOperatorAssistance && offer.status === 'OFFERED' ? (
                  <AppButton
                    title="Request Station Assistance"
                    variant="secondary"
                    compact
                    loading={recoveryBusyId === offer.id}
                    onPress={() => void handleRequestAssist(offer)}
                  />
                ) : null}
              </View>
            ))}
          </AppCard>
        ) : null}
      </>
    );
  };

  useEffect(() => {
    if (__DEV__ && activeBooking) {
      console.log(
        `[MobileDiag:LiveScreen] bookingRef=${activeBooking.bookingRef} state=${activeBooking.journeyState} bookedRun=${JSON.stringify(activeBooking.trainRunId)} date=${activeBooking.travelDate} simRun=${sim?.trainRunId ?? 'none'} simPhase=${sim?.phase ?? 'none'} simElapsed=${sim?.elapsedSimMinutes ?? 'none'} km=${sim?.currentKm ?? 'none'} simSpeed=${sim?.speedMultiplier ?? 'none'} clkMin=${simulationClock?.simMinutesSinceMidnight ?? 'none'} clkSpeed=${simulationClock?.speedMultiplier ?? 'none'} clkRun=${simulationClock?.isRunning ?? 'none'}`
      );
    }
  }, [
    activeBooking,
    sim?.trainRunId,
    sim?.phase,
    sim?.elapsedSimMinutes,
    sim?.currentKm,
    sim?.speedMultiplier,
    simulationClock?.simMinutesSinceMidnight,
    simulationClock?.speedMultiplier,
    simulationClock?.isRunning,
  ]);

  if (!activeBooking) {
    return (
      <ScreenContainer
        title={t('liveJourney.title')}
        subtitle={t('liveJourney.telemetrySub')}
      >
        <AppCard style={styles.lockCard}>
          <Ionicons name="train-outline" size={44} color={COLORS.textMuted} />
          <Text style={styles.lockTitle}>{t('liveJourney.noBookingTitle')}</Text>
          <Text style={styles.lockBody}>{t('liveJourney.noBookingBody')}</Text>
          <AppButton
            title={t('liveJourney.planJourneyBtn')}
            onPress={() => navigation.navigate('HomeTab')}
          />
        </AppCard>
      </ScreenContainer>
    );
  }

  const allowed = isLiveJourneyAllowed(activeBooking.journeyState);

  if (!allowed) {
    const meta = getLocalizedJourneyStateMeta(activeBooking.journeyState, t);
    return (
      <ScreenContainer
        title={t('liveJourney.title')}
        subtitle={`${t('home.trainPrefix', { number: activeBooking.trainNumber })} • ${activeBooking.origin.code} → ${activeBooking.destination.code}`}
      >
        <AppCard highlighted style={styles.lockCard}>
          <View style={styles.lockIconCircle}>
            <Ionicons name="lock-closed" size={28} color={COLORS.warning} />
          </View>
          <StatusBadge
            label={t('liveJourney.statusBadge', { label: meta.label })}
            color={meta.color}
            backgroundColor={meta.bg}
          />
          <Text style={styles.lockTitle}>{t('liveJourney.lockedTitle')}</Text>
          <Text style={styles.lockBody}>
            {t('liveJourney.lockedBody', {
              platform: activeBooking.assignedPlatform,
              gate: activeBooking.boardingGate,
            })}
          </Text>
          <AppButton
            title={t('liveJourney.showQrBtn')}
            onPress={() =>
              navigation.navigate('QrTicket', { bookingId: activeBooking.id })
            }
            icon={<Ionicons name="qr-code-outline" size={18} color={COLORS.bg} />}
          />
          <AppButton
            title={t('liveJourney.platformStatusBtn')}
            variant="secondary"
            onPress={() =>
              navigation.navigate('PlatformBoarding', { bookingId: activeBooking.id })
            }
            icon={<Ionicons name="enter-outline" size={18} color={COLORS.accent} />}
          />
        </AppCard>
        {renderIntelligenceCards()}
      </ScreenContainer>
    );
  }

  const progressPct = Math.round((sim?.progressRatio ?? 0) * 100);
  const firstPax = activeBooking.passengers[0];
  const isDelayed = (sim?.delayMinutes ?? 0) > 0;

  return (
    <ScreenContainer
      title={t('liveJourney.title')}
      subtitle={`${t('home.trainPrefix', { number: activeBooking.trainNumber })} • ${activeBooking.trainName}`}
    >
      {/* Primary Live Telemetry Card */}
      <AppCard elevated highlighted style={styles.telemetryCard}>
        <View style={styles.telemetryTop}>
          <StatusBadge
            label={
              activeBooking.journeyState === 'COMPLETED'
                ? t('liveJourney.arrivedBadge')
                : sim?.phase === 'APPROACHING'
                ? t('liveJourney.approachingBadge')
                : t('liveJourney.onboardBadge')
            }
            pulse={activeBooking.journeyState !== 'COMPLETED'}
          />
          <StatusBadge
            label={
              isDelayed
                ? t('liveJourney.delayBadge', { mins: sim?.delayMinutes })
                : t('liveJourney.onTimeBadge')
            }
            color={isDelayed ? COLORS.warning : COLORS.accent}
            backgroundColor={isDelayed ? COLORS.warningMuted : COLORS.accentMuted}
          />
        </View>

        <View style={styles.speedRow}>
          <View>
            <Text style={styles.speedValue}>{sim?.currentSpeedKmh ?? 0}</Text>
            <Text style={styles.speedUnit}>{t('liveJourney.speedUnit')}</Text>
          </View>
          <View style={styles.rightAlign}>
            <Text style={styles.etaValue}>
              {activeBooking.journeyState === 'COMPLETED'
                ? t('liveJourney.arrivedText')
                : `${Math.max(1, Math.round(sim?.etaDestinationMin ?? 0))} ${t('common.min')}`}
            </Text>
            <Text style={styles.speedUnit}>
              {t('liveJourney.etaUnit', { code: activeBooking.destination.code })}
            </Text>
          </View>
        </View>

        {/* Animated Corridor Progress Track */}
        <View style={styles.trackSection}>
          <View style={styles.trackLabels}>
            <Text style={styles.trackEndpoint}>{activeBooking.origin.code}</Text>
            <Text style={styles.trackMid}>
              {sim?.currentKm.toFixed(1) ?? '0.0'} {t('common.km')} • {progressPct}%
            </Text>
            <Text style={styles.trackEndpoint}>{activeBooking.destination.code}</Text>
          </View>
          <View style={styles.trackRail}>
            <Animated.View style={[styles.trackFill, progressFillStyle]}>
              <View style={styles.trainBeacon}>
                <Ionicons name="flash" size={11} color={COLORS.bg} />
              </View>
            </Animated.View>
          </View>
        </View>

        {/* Next Station & Seat Info */}
        <View style={styles.metricsGrid}>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>{t('liveJourney.currentPosition')}</Text>
            <Text style={styles.metricVal}>{sim?.currentStationCode ?? activeBooking.origin.code}</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>{t('liveJourney.nextStation')}</Text>
            <Text style={styles.metricValAccent}>
              {sim?.nextStationCode ?? activeBooking.destination.code} (
              {Math.round(sim?.etaNextStationMin ?? 0)}
              {t('common.minShort')})
            </Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>{t('liveJourney.coachSeat')}</Text>
            <Text style={styles.metricVal}>
              {firstPax ? `${firstPax.coachCode} • ${firstPax.seatNumber}` : t('liveJourney.assigned')}
            </Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>{t('liveJourney.simClock')}</Text>
            <Text style={styles.metricVal}>
              {simulationClock
                ? `${formatClockIst(simulationClock.simMinutesSinceMidnight)} • ${
                    simulationClock.speedMultiplier
                  }×${simulationClock.isRunning || sim?.isRunning ? '' : ' (Paused)'}`
                : t('liveJourney.accelerated', { mult: sim?.speedMultiplier ?? 120 })}
            </Text>
          </View>
        </View>
      </AppCard>

      {/* Journey Lifecycle Stepper */}
      <AppCard>
        <Text style={styles.cardHeading}>{t('liveJourney.lifecycleTitle')}</Text>
        <View style={styles.stageRow}>
          {JOURNEY_STAGES.map((st, idx) => {
            const curIdx = JOURNEY_STAGES.findIndex((s) => s.key === activeBooking.journeyState);
            const active = idx <= curIdx;
            const localStage = getLocalizedJourneyStateMeta(st.key, t);
            return (
              <View key={st.key} style={styles.stageItem}>
                <View style={[styles.stageDot, active && styles.stageDotActive]} />
                <Text style={[styles.stageLabel, active && styles.stageLabelActive]}>
                  {localStage.shortLabel}
                </Text>
              </View>
            );
          })}
        </View>
      </AppCard>
      {renderIntelligenceCards()}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lockCard: {
    alignItems: 'center',
    paddingVertical: SPACING.xxxl,
    gap: SPACING.md,
  },
  lockIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.warningMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  lockBody: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  telemetryCard: {
    gap: SPACING.lg,
  },
  telemetryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  speedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  speedValue: {
    fontSize: 42,
    fontWeight: '800',
    color: COLORS.accent,
    lineHeight: 46,
  },
  etaValue: {
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.textPrimary,
    lineHeight: 34,
  },
  speedUnit: {
    ...TYPOGRAPHY.micro,
    color: COLORS.textSecondary,
  },
  rightAlign: {
    alignItems: 'flex-end',
  },
  trackSection: {
    gap: SPACING.sm,
  },
  trackLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  trackEndpoint: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  trackMid: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
  },
  trackRail: {
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'visible',
    justifyContent: 'center',
  },
  trackFill: {
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  trainBeacon: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    borderWidth: 2,
    borderColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -6,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  metricBox: {
    width: '48%',
    backgroundColor: COLORS.bgSecondary,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 3,
  },
  metricLabel: {
    ...TYPOGRAPHY.micro,
    color: COLORS.textMuted,
  },
  metricVal: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  metricValAccent: {
    ...TYPOGRAPHY.h3,
    color: COLORS.accent,
  },
  cardHeading: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  stageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  stageItem: {
    alignItems: 'center',
    gap: 6,
  },
  stageDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 2,
    borderColor: COLORS.border,
  },
  stageDotActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  stageLabel: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  stageLabelActive: {
    color: COLORS.accent,
    fontWeight: '700',
  },
  simCard: {
    gap: SPACING.md,
  },
  simHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  simTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  simSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  btnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  speedChips: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  speedChip: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  speedChipActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentMuted,
  },
  speedChipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  speedChipTextActive: {
    color: COLORS.accent,
    fontWeight: '700',
  },
});
