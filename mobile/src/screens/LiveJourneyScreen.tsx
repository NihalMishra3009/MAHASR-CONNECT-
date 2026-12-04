import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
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
  isLiveJourneyAllowed,
  JOURNEY_STAGES,
  JOURNEY_STATE_META,
} from '../constants/journeyStates';
import { useApp } from '../context/AppContext';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { apiClient } from '../services/apiClient';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

type JourneyNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'JourneyTab'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export const LiveJourneyScreen: React.FC = () => {
  const navigation = useNavigation<JourneyNav>();
  const { activeBooking, simulationBySchedule, refreshBookings, refreshSimulation } = useApp();
  const [busy, setBusy] = useState(false);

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
      <ScreenContainer title="Live Journey Mode" subtitle="Real-Time Telemetry">
        <AppCard style={styles.lockCard}>
          <Ionicons name="train-outline" size={44} color={COLORS.textMuted} />
          <Text style={styles.lockTitle}>No Active Booking</Text>
          <Text style={styles.lockBody}>
            Book a bullet train on the Mumbai–Ahmedabad corridor and board your train to activate Live Journey Mode.
          </Text>
          <AppButton title="Plan a Journey" onPress={() => navigation.navigate('HomeTab')} />
        </AppCard>
      </ScreenContainer>
    );
  }

  const allowed = isLiveJourneyAllowed(activeBooking.journeyState);

  if (!allowed) {
    const meta = JOURNEY_STATE_META[activeBooking.journeyState];
    return (
      <ScreenContainer
        title="Live Journey Mode"
        subtitle={`Train ${activeBooking.trainNumber} • ${activeBooking.origin.code} → ${activeBooking.destination.code}`}
      >
        <AppCard highlighted style={styles.lockCard}>
          <View style={styles.lockIconCircle}>
            <Ionicons name="lock-closed" size={28} color={COLORS.warning} />
          </View>
          <StatusBadge label={`STATUS: ${meta.label}`} color={meta.color} backgroundColor={meta.bg} />
          <Text style={styles.lockTitle}>Board Train to Activate Journey Mode</Text>
          <Text style={styles.lockBody}>
            For passenger safety and journey state integrity, live onboard telemetry only activates after you scan your QR pass and board at Platform {activeBooking.assignedPlatform}.
          </Text>
          <AppButton
            title="Go to Platform & Boarding"
            onPress={() =>
              navigation.navigate('PlatformBoarding', { bookingId: activeBooking.id })
            }
            icon={<Ionicons name="enter-outline" size={18} color={COLORS.bg} />}
          />
        </AppCard>
      </ScreenContainer>
    );
  }

  const runSimAction = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await Promise.all([refreshSimulation(activeBooking.scheduleId), refreshBookings()]);
    } catch (e) {
      Alert.alert('Simulator Error', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const progressPct = Math.round((sim?.progressRatio ?? 0) * 100);
  const firstPax = activeBooking.passengers[0];
  const isDelayed = (sim?.delayMinutes ?? 0) > 0;

  return (
    <ScreenContainer
      title="Live Journey Mode"
      subtitle={`Train ${activeBooking.trainNumber} • ${activeBooking.trainName}`}
    >
      {/* Primary Live Telemetry Card */}
      <AppCard elevated highlighted style={styles.telemetryCard}>
        <View style={styles.telemetryTop}>
          <StatusBadge
            label={
              activeBooking.journeyState === 'COMPLETED'
                ? 'ARRIVED AT DESTINATION'
                : sim?.phase === 'APPROACHING'
                ? 'APPROACHING DESTINATION'
                : 'ONBOARD • LIVE'
            }
            pulse={activeBooking.journeyState !== 'COMPLETED'}
          />
          <StatusBadge
            label={isDelayed ? `+${sim?.delayMinutes}m DELAY` : 'ON TIME'}
            color={isDelayed ? COLORS.warning : COLORS.accent}
            backgroundColor={isDelayed ? COLORS.warningMuted : COLORS.accentMuted}
          />
        </View>

        <View style={styles.speedRow}>
          <View>
            <Text style={styles.speedValue}>{sim?.currentSpeedKmh ?? 0}</Text>
            <Text style={styles.speedUnit}>km/h LIVE SPEED</Text>
          </View>
          <View style={styles.rightAlign}>
            <Text style={styles.etaValue}>
              {activeBooking.journeyState === 'COMPLETED'
                ? 'Arrived'
                : `${Math.max(1, Math.round(sim?.etaDestinationMin ?? 0))} min`}
            </Text>
            <Text style={styles.speedUnit}>EST. ARRIVAL ({activeBooking.destination.code})</Text>
          </View>
        </View>

        {/* Animated Corridor Progress Track */}
        <View style={styles.trackSection}>
          <View style={styles.trackLabels}>
            <Text style={styles.trackEndpoint}>{activeBooking.origin.code}</Text>
            <Text style={styles.trackMid}>
              {sim?.currentKm.toFixed(1) ?? '0.0'} km • {progressPct}%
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
            <Text style={styles.metricLabel}>CURRENT POSITION</Text>
            <Text style={styles.metricVal}>{sim?.currentStationCode ?? activeBooking.origin.code}</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>NEXT STATION</Text>
            <Text style={styles.metricValAccent}>
              {sim?.nextStationCode ?? activeBooking.destination.code} ({Math.round(sim?.etaNextStationMin ?? 0)}m)
            </Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>COACH & SEAT</Text>
            <Text style={styles.metricVal}>
              {firstPax ? `${firstPax.coachCode} • ${firstPax.seatNumber}` : 'Assigned'}
            </Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>SIM CLOCK</Text>
            <Text style={styles.metricVal}>{sim?.speedMultiplier ?? 120}× Accelerated</Text>
          </View>
        </View>
      </AppCard>

      {/* Journey Lifecycle Stepper */}
      <AppCard>
        <Text style={styles.cardHeading}>Journey Lifecycle</Text>
        <View style={styles.stageRow}>
          {JOURNEY_STAGES.map((st, idx) => {
            const curIdx = JOURNEY_STAGES.findIndex((s) => s.key === activeBooking.journeyState);
            const active = idx <= curIdx;
            return (
              <View key={st.key} style={styles.stageItem}>
                <View style={[styles.stageDot, active && styles.stageDotActive]} />
                <Text style={[styles.stageLabel, active && styles.stageLabelActive]}>
                  {st.shortLabel}
                </Text>
              </View>
            );
          })}
        </View>
      </AppCard>

      {/* Backend Train Simulator Controls */}
      <AppCard style={styles.simCard}>
        <View style={styles.simHeader}>
          <View>
            <Text style={styles.simTitle}>Backend Train Simulator</Text>
            <Text style={styles.simSub}>
              Single-source-of-truth engine ({sim?.isRunning ? 'RUNNING' : 'PAUSED'})
            </Text>
          </View>
          <StatusBadge
            label={sim?.isRunning ? 'ACTIVE' : 'PAUSED'}
            color={sim?.isRunning ? COLORS.accent : COLORS.textSecondary}
            backgroundColor={COLORS.bgSecondary}
          />
        </View>

        <View style={styles.btnRow}>
          <AppButton
            title={sim?.isRunning ? 'Pause' : 'Start Run'}
            compact
            style={styles.flex}
            loading={busy}
            onPress={() =>
              void runSimAction(() =>
                sim?.isRunning
                  ? apiClient.pauseSimulator(activeBooking.scheduleId)
                  : apiClient.startSimulator(activeBooking.scheduleId, 120)
              )
            }
          />
          <AppButton
            title="Advance +20m"
            variant="secondary"
            compact
            style={styles.flex}
            loading={busy}
            onPress={() =>
              void runSimAction(() => apiClient.advanceSimulator(activeBooking.scheduleId, 20))
            }
          />
          <AppButton
            title="+10m Delay"
            variant="ghost"
            compact
            style={styles.flex}
            loading={busy}
            onPress={() =>
              void runSimAction(() =>
                apiClient.triggerDelay(activeBooking.scheduleId, 10, 'Corridor speed check')
              )
            }
          />
        </View>

        <View style={styles.speedChips}>
          {[60, 120, 240].map((sp) => (
            <Pressable
              key={sp}
              onPress={() =>
                void runSimAction(() => apiClient.setSimulatorSpeed(activeBooking.scheduleId, sp))
              }
              style={[
                styles.speedChip,
                sim?.speedMultiplier === sp && styles.speedChipActive,
              ]}
            >
              <Text
                style={[
                  styles.speedChipText,
                  sim?.speedMultiplier === sp && styles.speedChipTextActive,
                ]}
              >
                {sp}× Clock
              </Text>
            </Pressable>
          ))}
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
