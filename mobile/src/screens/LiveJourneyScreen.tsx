import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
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
import { BRAND_GRADIENT, COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

type JourneyNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'JourneyTab'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export const LiveJourneyScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<JourneyNav>();
  const { activeBooking, simulationBySchedule, refreshSimulation } = useApp();

  const sim = activeBooking
    ? simulationBySchedule[activeBooking.scheduleId] ?? activeBooking.simulation
    : null;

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
    void refreshSimulation(activeBooking.scheduleId);
  }, [activeBooking?.scheduleId, refreshSimulation]);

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
            icon={<Ionicons name="qr-code-outline" size={18} color={COLORS.onPrimary} />}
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
              <LinearGradient
                colors={[...BRAND_GRADIENT.colors]}
                locations={[...BRAND_GRADIENT.locations]}
                start={BRAND_GRADIENT.start}
                end={BRAND_GRADIENT.end}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.trainBeacon}>
                <Ionicons name="flash" size={11} color={COLORS.primary} />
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
              {t('liveJourney.accelerated', { mult: sim?.speedMultiplier ?? 120 })}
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
