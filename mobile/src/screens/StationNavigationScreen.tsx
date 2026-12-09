import { Ionicons } from '@expo/vector-icons';
import type {
  PassengerCheckpoint,
  StationNavigationRouteResponse,
} from '@pravaha/contracts';
import { RouteProp, useRoute } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StationPickerModal } from '../components/StationPickerModal';
import { StatusBadge } from '../components/StatusBadge';
import { getStationLocalizedName } from '../constants/stations';
import { offlineStore, useApp } from '../context/AppContext';
import {
  getLocalizedFacilityZone,
  getLocalizedStationContent,
} from '../i18n/stationContent';
import { MainTabParamList } from '../navigation/types';
import { apiClient } from '../services/apiClient';
import { computeOfflineStationRoute } from '../services/offlineStationRouter';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { Station } from '../types/models';

const CHECKPOINT_CHOICES: Array<{ key: Exclude<PassengerCheckpoint, 'NONE'>; label: string }> = [
  { key: 'AT_ENTRANCE', label: 'Entrance' },
  { key: 'PASSED_SECURITY', label: 'Security' },
  { key: 'TICKET_VERIFIED', label: 'QR Check' },
  { key: 'AT_WAITING_AREA', label: 'Lounge' },
  { key: 'AT_BOARDING_GATE', label: 'Gate' },
  { key: 'ON_PLATFORM', label: 'Platform' },
  { key: 'AT_COACH', label: 'Coach' },
];

export const StationNavigationScreen: React.FC = () => {
  const { t } = useTranslation();
  const route = useRoute<RouteProp<MainTabParamList, 'StationTab'>>();
  const {
    stations,
    activeBooking,
    user,
    language,
    isOnline,
    dataFreshnessLabel,
    orchestrationByBooking,
    updatePreferences,
    updateCheckpoint,
    refreshBookings,
  } = useApp();

  const initialCode = route.params?.stationCode || activeBooking?.origin.code || 'MUM';
  const [stationCode, setStationCode] = useState(initialCode);
  const [stationDetail, setStationDetail] = useState<Station | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [navRoute, setNavRoute] = useState<StationNavigationRouteResponse | null>(null);
  const [usingCachedNav, setUsingCachedNav] = useState(false);
  const [selectedCheckpoint, setSelectedCheckpoint] =
    useState<Exclude<PassengerCheckpoint, 'NONE'>>('AT_ENTRANCE');
  const [stepIdx, setStepIdx] = useState(0);
  const [stepFreeOnly, setStepFreeOnly] = useState(
    Boolean(user?.accessibilityPrefs.stepFreeRouteOnly || user?.accessibilityPrefs.wheelchairAssistance)
  );
  const [assisting, setAssisting] = useState(false);

  const isBookingOrigin = Boolean(activeBooking && activeBooking.origin.code === stationCode);
  const activeOrch = activeBooking ? orchestrationByBooking[activeBooking.id] : undefined;

  useEffect(() => {
    if (route.params?.stationCode) {
      setStationCode(route.params.stationCode);
    }
  }, [route.params?.stationCode]);

  useEffect(() => {
    if (
      isBookingOrigin &&
      activeOrch?.currentCheckpoint &&
      activeOrch.currentCheckpoint !== 'NONE' &&
      activeOrch.currentCheckpoint !== 'BOARDED'
    ) {
      setSelectedCheckpoint(activeOrch.currentCheckpoint);
    }
  }, [isBookingOrigin, activeOrch?.currentCheckpoint]);

  useEffect(() => {
    apiClient
      .getStation(stationCode)
      .then((res) => setStationDetail(res.station))
      .catch(() => {
        setStationDetail(stations.find((s) => s.code === stationCode) ?? stations[0]);
      });
  }, [stationCode, stations]);

  const station = stationDetail ?? stations.find((s) => s.code === stationCode) ?? stations[0];
  const stationDisplayName = getStationLocalizedName(t, station.code, station.name);
  const localizedStation = useMemo(
    () => getLocalizedStationContent(station, language),
    [station, language]
  );

  const firstPax = isBookingOrigin ? activeBooking?.passengers[0] : undefined;
  const fallbackPlatform = isBookingOrigin ? activeBooking?.assignedPlatform ?? 1 : 1;

  const loadRoute = useCallback(async () => {
    const wheelchair = Boolean(user?.accessibilityPrefs.wheelchairAssistance);
    try {
      const res = await apiClient.getStationNavigationRoute(stationCode, {
        checkpoint: selectedCheckpoint,
        toPlatform: fallbackPlatform,
        coachCode: firstPax?.coachCode,
        stepFree: stepFreeOnly,
        wheelchair,
        bookingId: isBookingOrigin ? activeBooking?.id : undefined,
      });
      setNavRoute(res);
      setUsingCachedNav(false);
      setStepIdx(0);
      await offlineStore.saveStationGraph({
        stationCode: res.stationCode,
        stationName: res.stationName,
        isUnderground: res.isUnderground,
        isIllustrativeLayout: res.isIllustrativeLayout,
        nodes: res.nodes,
        edges: res.edges,
        cachedAt: res.calculatedAt,
      });
      if (user?.id) {
        await offlineStore.saveLastNavigationRoute(user.id, stationCode, res);
      }
    } catch {
      const cachedGraph = await offlineStore.loadStationGraph(stationCode);
      if (cachedGraph) {
        const offlineRoute = computeOfflineStationRoute(cachedGraph, {
          checkpoint: selectedCheckpoint,
          toPlatform: fallbackPlatform,
          coachCode: firstPax?.coachCode,
          stepFree: stepFreeOnly,
          wheelchair,
        });
        setNavRoute(offlineRoute);
        setUsingCachedNav(true);
        setStepIdx(0);
      } else if (user?.id) {
        const prevRoute = await offlineStore.loadLastNavigationRoute(user.id, stationCode);
        if (prevRoute) {
          setNavRoute(prevRoute);
          setUsingCachedNav(true);
          setStepIdx(0);
        }
      }
    }
  }, [
    stationCode,
    selectedCheckpoint,
    fallbackPlatform,
    firstPax?.coachCode,
    stepFreeOnly,
    user?.accessibilityPrefs.wheelchairAssistance,
    user?.id,
    isBookingOrigin,
    activeBooking?.id,
  ]);

  useEffect(() => {
    void loadRoute();
  }, [loadRoute]);

  const targetPlatform = navRoute?.resolvedPlatform ?? fallbackPlatform;
  const targetGate =
    navRoute?.resolvedGate ??
    (isBookingOrigin ? activeBooking?.boardingGate : null) ??
    `${station.defaultBoardingGatePrefix}-${targetPlatform}`;

  const instructions = navRoute?.instructions ?? [];
  const activeStep = instructions[Math.min(stepIdx, Math.max(0, instructions.length - 1))];

  const handleSelectCheckpoint = async (ckpt: Exclude<PassengerCheckpoint, 'NONE'>) => {
    void Haptics.selectionAsync();
    setSelectedCheckpoint(ckpt);
    if (isBookingOrigin && activeBooking) {
      await updateCheckpoint(activeBooking.id, ckpt);
    }
  };

  const handleToggleAccessible = async (val: boolean) => {
    setStepFreeOnly(val);
    void Haptics.selectionAsync();
    try {
      await updatePreferences({
        accessibilityPrefs: { stepFreeRouteOnly: val },
      });
    } catch {
      // Offline queue or local preference
    }
  };

  const handleRequestAssistance = async () => {
    if (!activeBooking) {
      Alert.alert(
        t('stationNav.assistDeskTitle'),
        t('stationNav.assistDeskBody', { name: stationDisplayName })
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
        t('stationNav.assistConfirmTitle'),
        t('stationNav.assistConfirmBody', {
          name: stationDisplayName,
          platform: targetPlatform,
          gate: targetGate,
        })
      );
    } catch (e) {
      Alert.alert(t('stationNav.assistFailTitle'), (e as Error).message);
    } finally {
      setAssisting(false);
    }
  };

  return (
    <ScreenContainer
      title={t('stationNav.title')}
      subtitle={t('stationNav.subtitle', {
        name: stationDisplayName,
        code: station.code,
        platform: targetPlatform,
      })}
      rightAction={
        <Pressable onPress={() => setPickerVisible(true)} style={styles.switchBtn}>
          <Ionicons name="swap-horizontal" size={16} color={COLORS.accent} />
          <Text style={styles.switchBtnText}>{station.code}</Text>
        </Pressable>
      }
    >
      {/* Explicit Illustrative Layout & Offline Provenance Notice */}
      <View style={styles.protoBanner}>
        <Ionicons name="information-circle-outline" size={16} color={COLORS.warning} />
        <Text style={styles.protoText}>
          {usingCachedNav || !isOnline
            ? `Illustrative Station Map (Offline Cached · ${dataFreshnessLabel}) • Manual checkpoint progression`
            : `${t('stationNav.protoNotice')} · Manual checkpoint progression (no fake GPS)`}
        </Text>
      </View>

      {navRoute?.reroutedDueToClosure ? (
        <View style={styles.protoBanner}>
          <Ionicons name="git-branch-outline" size={16} color={COLORS.info} />
          <Text style={styles.protoText}>
            Rerouted around temporarily closed corridor segment(s):{' '}
            {navRoute.closedEdgesEncountered.join(', ')}
          </Text>
        </View>
      ) : null}

      {/* Manual Checkpoint & Dynamic Dijkstra Route Card */}
      <AppCard highlighted>
        <View style={styles.seqHeader}>
          <Text style={styles.seqTitle}>{t('stationNav.wayfindingTitle')}</Text>
          <StatusBadge
            label={
              navRoute?.reachable === false
                ? 'Route Blocked'
                : navRoute
                  ? `${navRoute.totalWalkMinutes} min • ${Math.round(navRoute.totalDistanceMeters)} m`
                  : t('stationNav.stepCounter', {
                      current: instructions.length > 0 ? stepIdx + 1 : 0,
                      total: instructions.length,
                    })
            }
          />
        </View>

        <Text style={[styles.detailSub, { marginTop: 6 }]}>
          Select your current station checkpoint to calculate shortest {stepFreeOnly ? 'step-free ' : ''}route to{' '}
          {firstPax ? `Coach ${firstPax.coachCode} (PF ${targetPlatform})` : `Platform ${targetPlatform}`}:
        </Text>

        <View style={styles.stepperRow}>
          {CHECKPOINT_CHOICES.map((cp) => {
            const isCurrent = cp.key === selectedCheckpoint;
            return (
              <Pressable
                key={cp.key}
                onPress={() => void handleSelectCheckpoint(cp.key)}
                style={[styles.stepPill, isCurrent && styles.stepPillCurrent]}
              >
                <Text style={[styles.stepPillText, isCurrent && styles.stepPillTextActive]}>
                  {cp.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {navRoute && !navRoute.reachable ? (
          <View style={styles.instructionBox}>
            <Text style={[styles.instructionTitle, { color: COLORS.error }]}>
              Destination Currently Unreachable
            </Text>
            <Text style={styles.instructionBody}>
              {navRoute.unreachableReason ||
                'No accessible corridor currently connects this checkpoint to your platform.'}
            </Text>
          </View>
        ) : activeStep ? (
          <View style={styles.instructionBox}>
            <Text style={styles.instructionTitle}>
              Step {activeStep.stepIndex}/{instructions.length} • {activeStep.toLabel} ({activeStep.levelLabel})
            </Text>
            <Text style={styles.instructionBody}>{activeStep.instructionText}</Text>
          </View>
        ) : (
          <View style={styles.instructionBox}>
            <Text style={styles.instructionTitle}>Already at Target Position</Text>
            <Text style={styles.instructionBody}>
              You are at {navRoute?.toNodeCode || `Platform ${targetPlatform}`} (Gate {targetGate}).
            </Text>
          </View>
        )}

        <View style={styles.navBtnRow}>
          <AppButton
            title={t('stationNav.prevStep')}
            variant="secondary"
            compact
            disabled={stepIdx === 0 || instructions.length === 0}
            style={styles.flex}
            onPress={() => setStepIdx((i) => Math.max(0, i - 1))}
          />
          <AppButton
            title={
              instructions.length > 0 && stepIdx >= instructions.length - 1
                ? t('stationNav.atSeat')
                : t('stationNav.nextStep')
            }
            compact
            disabled={instructions.length === 0}
            style={styles.flex}
            onPress={() =>
              setStepIdx((i) => Math.min(Math.max(0, instructions.length - 1), i + 1))
            }
          />
        </View>
      </AppCard>

      {/* Structured 2D Projection from Backend Station Graph */}
      <AppCard>
        <View style={styles.mapHeader}>
          <Text style={styles.cardHeading}>{t('stationNav.mapTitle')}</Text>
          <Text style={styles.mapMeta}>
            {station.isUnderground
              ? t('stationNav.undergroundMeta')
              : t('stationNav.elevatedMeta')}
          </Text>
        </View>

        <View style={styles.svgBox}>
          <Svg width="100%" height={205} viewBox="0 0 740 340">
            <Rect x={14} y={14} width={712} height={312} rx={12} fill={COLORS.bgSecondary} stroke={COLORS.border} strokeWidth={2} />
            <SvgText x={28} y={38} fill={COLORS.textSecondary} fontSize={14} fontWeight="bold">
              {`${station.code} ILLUSTRATIVE GRAPH • PF ${targetPlatform} (${targetGate})${firstPax ? ` • COACH ${firstPax.coachCode}` : ''}`}
            </SvgText>

            {(navRoute?.edges ?? [])
              .filter((e) => !stepFreeOnly || e.isStepFree)
              .slice(0, 60)
              .map((edge) => {
                const fn = navRoute?.nodes.find((n) => n.id === edge.fromNodeId);
                const tn = navRoute?.nodes.find((n) => n.id === edge.toNodeId);
                if (!fn || !tn) return null;
                return (
                  <Line
                    key={edge.edgeCode}
                    x1={fn.x}
                    y1={fn.y}
                    x2={tn.x}
                    y2={tn.y}
                    stroke={edge.isTemporarilyClosed || !edge.isOperational ? COLORS.error : COLORS.border}
                    strokeWidth={edge.isTemporarilyClosed ? 3 : 1.5}
                    strokeDasharray={edge.isTemporarilyClosed ? '5,4' : undefined}
                  />
                );
              })}

            {(navRoute?.geometry ?? []).map((pt, idx, arr) => {
              if (idx >= arr.length - 1) return null;
              const nxt = arr[idx + 1];
              const isDone = idx < stepIdx;
              return (
                <Line
                  key={`${pt.nodeCode}-${nxt.nodeCode}`}
                  x1={pt.x}
                  y1={pt.y}
                  x2={nxt.x}
                  y2={nxt.y}
                  stroke={isDone ? COLORS.success : COLORS.brandBlue}
                  strokeWidth={4}
                  strokeDasharray={stepFreeOnly ? '6,4' : undefined}
                />
              );
            })}

            {(navRoute?.geometry ?? []).map((pt, idx, arr) => {
              const isCurrent = idx === Math.min(stepIdx, arr.length - 1);
              const isDest = idx === arr.length - 1;
              return (
                <React.Fragment key={pt.nodeCode}>
                  <Circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isCurrent ? 11 : 7}
                    fill={isCurrent ? COLORS.success : isDest ? COLORS.warning : COLORS.controlBorder}
                    stroke={COLORS.controlBorder}
                    strokeWidth={isCurrent ? 2.5 : 1}
                  />
                  <SvgText
                    x={pt.x}
                    y={pt.y + 22}
                    fill={isCurrent ? COLORS.success : COLORS.textSecondary}
                    fontSize={10}
                    fontWeight="bold"
                    textAnchor="middle"
                  >
                    {pt.nodeCode.replace('COACH_', 'C').replace('MAIN_ENTRANCE', 'ENTRY')}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
        </View>

        <View style={styles.accessToggleRow}>
          <View style={styles.flex}>
            <Text style={styles.accessTitle}>{t('stationNav.stepFreeTitle')}</Text>
            <Text style={styles.accessSub}>{localizedStation.accessibilityNotes}</Text>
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
        <Text style={styles.cardHeading}>{t('stationNav.parkingTitle')}</Text>
        <View style={styles.detailBlock}>
          <Ionicons name="car-outline" size={18} color={COLORS.accent} />
          <View style={styles.flex}>
            <Text style={styles.detailTitle}>{localizedStation.parkingLevels}</Text>
            <Text style={styles.detailSub}>
              {t('stationNav.parkingSub', {
                ev: station.parkingInfo.evChargingBays,
                acc: station.parkingInfo.accessibleSpaces,
                zone: localizedStation.pickupZone,
              })}
            </Text>
          </View>
        </View>
        <View style={styles.detailBlock}>
          <Ionicons name="subway-outline" size={18} color={COLORS.info} />
          <View style={styles.flex}>
            <Text style={styles.detailTitle}>{localizedStation.taxiBay}</Text>
            <Text style={styles.detailSub}>
              {localizedStation.appCabPickup} • {localizedStation.metroLink}
            </Text>
          </View>
        </View>
      </AppCard>

      {station.facilities?.length > 0 ? (
        <AppCard>
          <Text style={styles.cardHeading}>{t('stationNav.facilitiesTitle')}</Text>
          {station.facilities.map((f) => {
            const locFac = localizedStation.facilities[f.id];
            return (
              <View key={f.id} style={styles.facRow}>
                <View style={styles.flex}>
                  <Text style={styles.facName}>{locFac?.name ?? f.name}</Text>
                  <Text style={styles.facMeta}>
                    {getLocalizedFacilityZone(f.zone, language)} • {locFac?.level ?? f.level}
                  </Text>
                </View>
                {f.accessible ? (
                  <Ionicons name="accessibility" size={16} color={COLORS.info} />
                ) : null}
              </View>
            );
          })}
        </AppCard>
      ) : null}

      <AppButton
        title={
          activeBooking?.assistanceRequested
            ? t('stationNav.assistRequestedBtn')
            : t('stationNav.requestAssistBtn')
        }
        variant={activeBooking?.assistanceRequested ? 'secondary' : 'ghost'}
        onPress={() => void handleRequestAssistance()}
        loading={assisting}
        icon={<Ionicons name="accessibility-outline" size={18} color={COLORS.accent} />}
      />

      <StationPickerModal
        visible={pickerVisible}
        title={t('stationNav.pickerTitle')}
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
    borderColor: 'rgba(146,64,14,0.4)',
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
