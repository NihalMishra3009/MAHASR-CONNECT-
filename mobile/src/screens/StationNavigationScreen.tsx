import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useRoute } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StationPickerModal } from '../components/StationPickerModal';
import { StatusBadge } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { MainTabParamList } from '../navigation/types';
import { apiClient } from '../services/apiClient';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { Station } from '../types/models';

type NavStepKey = 'ENTRY' | 'SECURITY' | 'CONCOURSE' | 'PLATFORM' | 'COACH' | 'SEAT';

const NAV_STEPS: Array<{
  key: NavStepKey;
  title: string;
  instruction: string;
  accessibleTip: string;
  coord: { x: number; y: number };
}> = [
  {
    key: 'ENTRY',
    title: 'Station Entry',
    instruction: 'Enter via Main Plaza Gate 1. Follow mint LED floor strips.',
    accessibleTip: 'Step-free ramp and tactile strip directly to Lift Lobby A.',
    coord: { x: 40, y: 150 },
  },
  {
    key: 'SECURITY',
    title: 'Security Check',
    instruction: 'Complete luggage X-ray and smart ticket gate scan.',
    accessibleTip: 'Priority wide-aisle accessible gate on far left lane.',
    coord: { x: 105, y: 150 },
  },
  {
    key: 'CONCOURSE',
    title: 'Main Concourse',
    instruction: 'Proceed across central atrium toward Platform Escalators / Lifts.',
    accessibleTip: 'Take High-Speed Lift E1/E2 directly to Platform Deck.',
    coord: { x: 175, y: 110 },
  },
  {
    key: 'PLATFORM',
    title: 'Assigned Platform',
    instruction: 'Check overhead display for your assigned platform & gate.',
    accessibleTip: 'Platform level tactile tiles align with Platform Screen Doors.',
    coord: { x: 245, y: 65 },
  },
  {
    key: 'COACH',
    title: 'Coach Zone',
    instruction: 'Align with digital coach marker on Platform Screen Door.',
    accessibleTip: 'Level boarding bridge available at Coach Zone doors.',
    coord: { x: 290, y: 65 },
  },
  {
    key: 'SEAT',
    title: 'Your Seat',
    instruction: 'Board coach and locate your reserved row and seat number.',
    accessibleTip: 'Dedicated wheelchair stowage & aisle transfer space near Row 1.',
    coord: { x: 325, y: 65 },
  },
];

export const StationNavigationScreen: React.FC = () => {
  const route = useRoute<RouteProp<MainTabParamList, 'StationTab'>>();
  const { stations, activeBooking, user, updatePreferences, refreshBookings } = useApp();

  const initialCode = route.params?.stationCode || activeBooking?.origin.code || 'MUM';
  const [stationCode, setStationCode] = useState(initialCode);
  const [stationDetail, setStationDetail] = useState<Station | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [stepFreeOnly, setStepFreeOnly] = useState(
    user?.accessibilityPrefs.stepFreeRouteOnly ?? false
  );
  const [assisting, setAssisting] = useState(false);

  useEffect(() => {
    if (route.params?.stationCode) {
      setStationCode(route.params.stationCode);
    }
  }, [route.params?.stationCode]);

  useEffect(() => {
    apiClient
      .getStation(stationCode)
      .then((res) => setStationDetail(res.station))
      .catch(() => {
        setStationDetail(stations.find((s) => s.code === stationCode) ?? stations[0]);
      });
  }, [stationCode, stations]);

  const station = stationDetail ?? stations.find((s) => s.code === stationCode) ?? stations[0];
  const currentStep = NAV_STEPS[stepIdx];
  const targetPlatform = activeBooking?.assignedPlatform ?? 1;
  const targetGate = activeBooking?.boardingGate ?? `${station.defaultBoardingGatePrefix}-1`;
  const firstPax = activeBooking?.passengers[0];

  const dynamicInstruction = useMemo(() => {
    if (currentStep.key === 'PLATFORM') {
      return `Proceed to Platform ${targetPlatform} via Gate ${targetGate}.`;
    }
    if (currentStep.key === 'COACH') {
      return firstPax
        ? `Walk to Boarding Zone for Coach ${firstPax.coachCode} on Platform ${targetPlatform}.`
        : `Stand at your Coach Zone indicator on Platform ${targetPlatform}.`;
    }
    if (currentStep.key === 'SEAT') {
      return firstPax
        ? `Take Seat ${firstPax.seatNumber} in Coach ${firstPax.coachCode}.`
        : 'Locate your reserved row & seat inside the coach.';
    }
    return stepFreeOnly ? currentStep.accessibleTip : currentStep.instruction;
  }, [currentStep, targetPlatform, targetGate, firstPax, stepFreeOnly]);

  const handleToggleAccessible = async (val: boolean) => {
    setStepFreeOnly(val);
    void Haptics.selectionAsync();
    try {
      await updatePreferences({
        accessibilityPrefs: { stepFreeRouteOnly: val },
      });
    } catch {
      // keep local
    }
  };

  const handleRequestAssistance = async () => {
    if (!activeBooking) {
      Alert.alert(
        'Assistance Desk Info',
        `At ${station.name}, wheelchair & buggy assistance is available at the Entry Gate 1 Concierge Desk.`
      );
      return;
    }
    setAssisting(true);
    try {
      await apiClient.requestAssistance(
        activeBooking.id,
        `Step-free & wheelchair escort requested at ${station.name} for Platform ${targetPlatform}`
      );
      await refreshBookings();
      Alert.alert(
        'Assistance Confirmed',
        `Station staff at ${station.name} have been notified for Platform ${targetPlatform} (${targetGate}).`
      );
    } catch (e) {
      Alert.alert('Request Failed', (e as Error).message);
    } finally {
      setAssisting(false);
    }
  };

  return (
    <ScreenContainer
      title="Station Navigation"
      subtitle={`${station.name} (${station.code}) • Platform ${targetPlatform}`}
      rightAction={
        <Pressable onPress={() => setPickerVisible(true)} style={styles.switchBtn}>
          <Ionicons name="swap-horizontal" size={16} color={COLORS.accent} />
          <Text style={styles.switchBtnText}>{station.code}</Text>
        </Pressable>
      }
    >
      {/* Prototype Notice */}
      <View style={styles.protoBanner}>
        <Ionicons name="information-circle-outline" size={16} color={COLORS.warning} />
        <Text style={styles.protoText}>
          Illustrative prototype station layout — not an official as-built NHSRCL floor plan.
        </Text>
      </View>

      {/* Route Sequence Pill Strip */}
      <AppCard highlighted>
        <View style={styles.seqHeader}>
          <Text style={styles.seqTitle}>Wayfinding Sequence</Text>
          <StatusBadge label={`Step ${stepIdx + 1} / ${NAV_STEPS.length}`} />
        </View>

        <View style={styles.stepperRow}>
          {NAV_STEPS.map((st, idx) => {
            const isCurrent = idx === stepIdx;
            const isDone = idx < stepIdx;
            return (
              <Pressable
                key={st.key}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setStepIdx(idx);
                }}
                style={[
                  styles.stepPill,
                  isCurrent && styles.stepPillCurrent,
                  isDone && styles.stepPillDone,
                ]}
              >
                <Text
                  style={[
                    styles.stepPillText,
                    (isCurrent || isDone) && styles.stepPillTextActive,
                  ]}
                >
                  {st.key}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.instructionBox}>
          <Text style={styles.instructionTitle}>{currentStep.title}</Text>
          <Text style={styles.instructionBody}>{dynamicInstruction}</Text>
        </View>

        <View style={styles.navBtnRow}>
          <AppButton
            title="Prev Step"
            variant="secondary"
            compact
            disabled={stepIdx === 0}
            style={styles.flex}
            onPress={() => setStepIdx((i) => Math.max(0, i - 1))}
          />
          <AppButton
            title={stepIdx === NAV_STEPS.length - 1 ? 'At Seat ✓' : 'Next Step →'}
            compact
            style={styles.flex}
            onPress={() => setStepIdx((i) => Math.min(NAV_STEPS.length - 1, i + 1))}
          />
        </View>
      </AppCard>

      {/* Interactive Prototype Floor Plan Map */}
      <AppCard>
        <View style={styles.mapHeader}>
          <Text style={styles.cardHeading}>Prototype Terminal Map</Text>
          <Text style={styles.mapMeta}>
            {station.isUnderground ? 'Underground B1–B3' : 'Concourse L1 → Platform L2'}
          </Text>
        </View>

        <View style={styles.svgBox}>
          <Svg width="100%" height={190} viewBox="0 0 360 190">
            {/* Concourse & Platform Zones */}
            <Rect x={12} y={18} width={336} height={68} rx={10} fill="#142333" stroke="#253D52" strokeWidth={1.5} />
            <SvgText x={22} y={36} fill="#9AAAB8" fontSize={10} fontWeight="bold">
              PLATFORM {targetPlatform} • GATE {targetGate}
            </SvgText>

            <Rect x={12} y={96} width={336} height={78} rx={10} fill="#101C2A" stroke="#253D52" strokeWidth={1.5} />
            <SvgText x={22} y={114} fill="#9AAAB8" fontSize={10} fontWeight="bold">
              CONCOURSE & SECURITY HALL
            </SvgText>

            {/* Route Path */}
            {NAV_STEPS.map((st, idx) => {
              if (idx === NAV_STEPS.length - 1) return null;
              const next = NAV_STEPS[idx + 1];
              const activeSeg = idx < stepIdx;
              return (
                <Line
                  key={st.key}
                  x1={st.coord.x}
                  y1={st.coord.y}
                  x2={next.coord.x}
                  y2={next.coord.y}
                  stroke={activeSeg ? '#69D6B0' : '#35516B'}
                  strokeWidth={activeSeg ? 3 : 2}
                  strokeDasharray={stepFreeOnly ? '4,3' : undefined}
                />
              );
            })}

            {/* Lift Marker */}
            <Rect x={156} y={92} width={38} height={18} rx={4} fill="#203448" stroke="#5AB2F7" strokeWidth={1} />
            <SvgText x={175} y={104} fill="#5AB2F7" fontSize={9} fontWeight="bold" textAnchor="middle">
              LIFTS
            </SvgText>

            {/* Step Nodes */}
            {NAV_STEPS.map((st, idx) => {
              const isCurrent = idx === stepIdx;
              const isDest = idx === NAV_STEPS.length - 1;
              return (
                <React.Fragment key={st.key}>
                  <Circle
                    cx={st.coord.x}
                    cy={st.coord.y}
                    r={isCurrent ? 9 : 6}
                    fill={isCurrent ? '#69D6B0' : isDest ? '#F5B041' : '#203448'}
                    stroke={isCurrent ? '#FFFFFF' : '#69D6B0'}
                    strokeWidth={isCurrent ? 2 : 1}
                  />
                  <SvgText
                    x={st.coord.x}
                    y={st.coord.y + 18}
                    fill={isCurrent ? '#69D6B0' : '#9AAAB8'}
                    fontSize={8}
                    fontWeight="bold"
                    textAnchor="middle"
                  >
                    {st.key}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
        </View>

        <View style={styles.accessToggleRow}>
          <View style={styles.flex}>
            <Text style={styles.accessTitle}>Accessible Step-Free Route (Lifts Only)</Text>
            <Text style={styles.accessSub}>{station.accessibilityNotes}</Text>
          </View>
          <Switch
            value={stepFreeOnly}
            onValueChange={(v) => void handleToggleAccessible(v)}
            trackColor={{ false: COLORS.border, true: COLORS.accentMuted }}
            thumbColor={stepFreeOnly ? COLORS.accent : COLORS.textSecondary}
          />
        </View>
      </AppCard>

      {/* Station Parking, Taxi, and Facilities */}
      <AppCard>
        <Text style={styles.cardHeading}>Parking & Ground Mobility</Text>
        <View style={styles.detailBlock}>
          <Ionicons name="car-outline" size={18} color={COLORS.accent} />
          <View style={styles.flex}>
            <Text style={styles.detailTitle}>{station.parkingInfo.levels}</Text>
            <Text style={styles.detailSub}>
              {station.parkingInfo.evChargingBays} EV bays • {station.parkingInfo.accessibleSpaces} accessible spaces • {station.parkingInfo.pickupZone}
            </Text>
          </View>
        </View>
        <View style={styles.detailBlock}>
          <Ionicons name="subway-outline" size={18} color={COLORS.info} />
          <View style={styles.flex}>
            <Text style={styles.detailTitle}>{station.taxiInfo.bayLocation}</Text>
            <Text style={styles.detailSub}>
              {station.taxiInfo.appCabPickup} • {station.taxiInfo.metroLink}
            </Text>
          </View>
        </View>
      </AppCard>

      {station.facilities?.length > 0 ? (
        <AppCard>
          <Text style={styles.cardHeading}>Station Facilities & Lifts</Text>
          {station.facilities.map((f) => (
            <View key={f.id} style={styles.facRow}>
              <View style={styles.flex}>
                <Text style={styles.facName}>{f.name}</Text>
                <Text style={styles.facMeta}>
                  {f.zone} • {f.level}
                </Text>
              </View>
              {f.accessible ? (
                <Ionicons name="accessibility" size={16} color={COLORS.info} />
              ) : null}
            </View>
          ))}
        </AppCard>
      ) : null}

      <AppButton
        title={
          activeBooking?.assistanceRequested
            ? 'Assistance Requested ✓'
            : 'Request Wheelchair / Escort Assistance'
        }
        variant={activeBooking?.assistanceRequested ? 'secondary' : 'ghost'}
        onPress={() => void handleRequestAssistance()}
        loading={assisting}
        icon={<Ionicons name="accessibility-outline" size={18} color={COLORS.accent} />}
      />

      <StationPickerModal
        visible={pickerVisible}
        title="Inspect Station Floor Plan"
        stations={stations}
        selectedCode={station.code}
        onSelect={(st) => setStationCode(st.code)}
        onClose={() => setPickerVisible(false)}
      />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  switchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  switchBtnText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
    fontWeight: '700',
  },
  protoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.warningMuted,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: 'rgba(245,176,65,0.4)',
    padding: SPACING.md,
  },
  protoText: {
    flex: 1,
    ...TYPOGRAPHY.caption,
    color: COLORS.warning,
  },
  seqHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  seqTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  stepperRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: SPACING.md,
  },
  stepPill: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  stepPillCurrent: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  stepPillDone: {
    backgroundColor: COLORS.accentMuted,
    borderColor: COLORS.accentBorder,
  },
  stepPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  stepPillTextActive: {
    color: COLORS.bg,
  },
  instructionBox: {
    backgroundColor: COLORS.bgSecondary,
    borderRadius: RADII.md,
    padding: SPACING.md,
    marginTop: SPACING.md,
    gap: 4,
  },
  instructionTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.accent,
  },
  instructionBody: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
  },
  navBtnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  mapHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  cardHeading: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  mapMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
  },
  svgBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADII.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  accessToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  accessTitle: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
  },
  accessSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  detailBlock: {
    flexDirection: 'row',
    gap: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  detailTitle: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
  },
  detailSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  facRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  facName: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
  },
  facMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
  },
});
