import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useRoute } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StationPickerModal } from '../components/StationPickerModal';
import { StatusBadge } from '../components/StatusBadge';
import { getStationLocalizedName } from '../constants/stations';
import { useApp } from '../context/AppContext';
import {
  getLocalizedFacilityZone,
  getLocalizedStationContent,
} from '../i18n/stationContent';
import { MainTabParamList } from '../navigation/types';
import { apiClient } from '../services/apiClient';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { Station } from '../types/models';

type NavStepKey = 'ENTRY' | 'SECURITY' | 'CONCOURSE' | 'PLATFORM' | 'COACH' | 'SEAT';

const NAV_STEP_COORDS: Array<{
  key: NavStepKey;
  coord: { x: number; y: number };
}> = [
  { key: 'ENTRY', coord: { x: 40, y: 150 } },
  { key: 'SECURITY', coord: { x: 105, y: 150 } },
  { key: 'CONCOURSE', coord: { x: 175, y: 110 } },
  { key: 'PLATFORM', coord: { x: 245, y: 65 } },
  { key: 'COACH', coord: { x: 290, y: 65 } },
  { key: 'SEAT', coord: { x: 325, y: 65 } },
];

export const StationNavigationScreen: React.FC = () => {
  const { t } = useTranslation();
  const route = useRoute<RouteProp<MainTabParamList, 'StationTab'>>();
  const { stations, activeBooking, user, language, updatePreferences, refreshBookings } = useApp();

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
  const stationDisplayName = getStationLocalizedName(t, station.code, station.name);
  const localizedStation = useMemo(
    () => getLocalizedStationContent(station, language),
    [station, language]
  );
  const currentStep = NAV_STEP_COORDS[stepIdx];
  const targetPlatform = activeBooking?.assignedPlatform ?? 1;
  const targetGate = activeBooking?.boardingGate ?? `${station.defaultBoardingGatePrefix}-1`;
  const firstPax = activeBooking?.passengers[0];

  const dynamicInstruction = useMemo(() => {
    if (currentStep.key === 'PLATFORM') {
      return t('stationNav.dynamicPlatform', {
        platform: targetPlatform,
        gate: targetGate,
      });
    }
    if (currentStep.key === 'COACH') {
      return firstPax
        ? t('stationNav.dynamicCoachWithPax', {
            coach: firstPax.coachCode,
            platform: targetPlatform,
          })
        : t('stationNav.dynamicCoachNoPax', { platform: targetPlatform });
    }
    if (currentStep.key === 'SEAT') {
      return firstPax
        ? t('stationNav.dynamicSeatWithPax', {
            seat: firstPax.seatNumber,
            coach: firstPax.coachCode,
          })
        : t('stationNav.dynamicSeatNoPax');
    }
    return stepFreeOnly
      ? t(`stationNav.steps.${currentStep.key}.accessibleTip`)
      : t(`stationNav.steps.${currentStep.key}.instruction`);
  }, [currentStep.key, targetPlatform, targetGate, firstPax, stepFreeOnly, t]);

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
      {/* Prototype Notice */}
      <View style={styles.protoBanner}>
        <Ionicons name="information-circle-outline" size={16} color={COLORS.warning} />
        <Text style={styles.protoText}>{t('stationNav.protoNotice')}</Text>
      </View>

      {/* Route Sequence Pill Strip */}
      <AppCard highlighted>
        <View style={styles.seqHeader}>
          <Text style={styles.seqTitle}>{t('stationNav.wayfindingTitle')}</Text>
          <StatusBadge
            label={t('stationNav.stepCounter', {
              current: stepIdx + 1,
              total: NAV_STEP_COORDS.length,
            })}
          />
        </View>

        <View style={styles.stepperRow}>
          {NAV_STEP_COORDS.map((st, idx) => {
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
                    isCurrent && styles.stepPillTextActive,
                    isDone && styles.stepPillTextDone,
                  ]}
                >
                  {t(`stationNav.steps.${st.key}.short`)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.instructionBox}>
          <Text style={styles.instructionTitle}>
            {t(`stationNav.steps.${currentStep.key}.title`)}
          </Text>
          <Text style={styles.instructionBody}>{dynamicInstruction}</Text>
        </View>

        <View style={styles.navBtnRow}>
          <AppButton
            title={t('stationNav.prevStep')}
            variant="secondary"
            compact
            disabled={stepIdx === 0}
            style={styles.flex}
            onPress={() => setStepIdx((i) => Math.max(0, i - 1))}
          />
          <AppButton
            title={
              stepIdx === NAV_STEP_COORDS.length - 1
                ? t('stationNav.atSeat')
                : t('stationNav.nextStep')
            }
            compact
            style={styles.flex}
            onPress={() => setStepIdx((i) => Math.min(NAV_STEP_COORDS.length - 1, i + 1))}
          />
        </View>
      </AppCard>

      {/* Interactive Prototype Floor Plan Map */}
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
          <Svg width="100%" height={190} viewBox="0 0 360 190">
            {/* Concourse & Platform Zones */}
            <Rect x={12} y={18} width={336} height={68} rx={10} fill={COLORS.bgSecondary} stroke={COLORS.border} strokeWidth={1.5} />
            <SvgText x={22} y={36} fill={COLORS.textSecondary} fontSize={10} fontWeight="bold">
              {t('stationNav.mapPlatformLabel', {
                platform: targetPlatform,
                gate: targetGate,
              })}
            </SvgText>

            <Rect x={12} y={96} width={336} height={78} rx={10} fill={COLORS.bg} stroke={COLORS.border} strokeWidth={1.5} />
            <SvgText x={22} y={114} fill={COLORS.textSecondary} fontSize={10} fontWeight="bold">
              {t('stationNav.mapConcourseLabel')}
            </SvgText>

            {/* Route Path */}
            {NAV_STEP_COORDS.map((st, idx) => {
              if (idx === NAV_STEP_COORDS.length - 1) return null;
              const next = NAV_STEP_COORDS[idx + 1];
              const activeSeg = idx < stepIdx;
              return (
                <Line
                  key={st.key}
                  x1={st.coord.x}
                  y1={st.coord.y}
                  x2={next.coord.x}
                  y2={next.coord.y}
                  stroke={activeSeg ? COLORS.primary : COLORS.controlBorder}
                  strokeWidth={activeSeg ? 3 : 2}
                  strokeDasharray={stepFreeOnly ? '4,3' : undefined}
                />
              );
            })}

            {/* Lift Marker */}
            <Rect x={156} y={92} width={44} height={18} rx={4} fill={COLORS.surfaceTint} stroke={COLORS.brandBlue} strokeWidth={1} />
            <SvgText x={178} y={104} fill={COLORS.primary} fontSize={9} fontWeight="bold" textAnchor="middle">
              {t('stationNav.mapLifts')}
            </SvgText>

            {/* Step Nodes */}
            {NAV_STEP_COORDS.map((st, idx) => {
              const isCurrent = idx === stepIdx;
              const isDest = idx === NAV_STEP_COORDS.length - 1;
              return (
                <React.Fragment key={st.key}>
                  <Circle
                    cx={st.coord.x}
                    cy={st.coord.y}
                    r={isCurrent ? 9 : 6}
                    fill={isCurrent ? COLORS.primary : isDest ? COLORS.brandCyan : COLORS.surfaceTint}
                    stroke={isCurrent ? COLORS.textPrimary : COLORS.primary}
                    strokeWidth={isCurrent ? 2 : 1}
                  />
                  <SvgText
                    x={st.coord.x}
                    y={st.coord.y + 18}
                    fill={isCurrent ? COLORS.primary : COLORS.textSecondary}
                    fontSize={8}
                    fontWeight="bold"
                    textAnchor="middle"
                  >
                    {t(`stationNav.steps.${st.key}.short`)}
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
    borderColor: COLORS.warning,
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
    color: COLORS.onPrimary,
  },
  stepPillTextDone: {
    color: COLORS.primary,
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
