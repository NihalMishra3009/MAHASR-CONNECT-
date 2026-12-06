import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StatusBadge } from '../components/StatusBadge';
import { formatCurrencyInr, formatDurationMinutes } from '../constants/stations';
import { RootStackParamList } from '../navigation/types';
import { apiClient } from '../services/apiClient';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { TrainSearchResult } from '../types/models';

type ResultsRoute = RouteProp<RootStackParamList, 'TrainSearchResults'>;
type ResultsNav = NativeStackNavigationProp<RootStackParamList, 'TrainSearchResults'>;

type SortMode = 'EARLIEST' | 'FASTEST' | 'CHEAPEST';
type FilterMode = 'ALL' | 'LIMITED_STOP' | 'ALL_STOP' | 'EXPRESS_SHUTTLE';

export const TrainSearchResultsScreen: React.FC = () => {
  const { t } = useTranslation();
  const route = useRoute<ResultsRoute>();
  const navigation = useNavigation<ResultsNav>();
  const { fromCode, toCode, date, passengers } = route.params;

  const [trains, setTrains] = useState<TrainSearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('EARLIEST');
  const [filterMode, setFilterMode] = useState<FilterMode>('ALL');

  const fetchResults = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.searchTrains({
        from: fromCode,
        to: toCode,
        date,
        passengers,
      });
      setTrains(res.trains);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [fromCode, toCode, date, passengers]);

  useEffect(() => {
    void fetchResults();
  }, [fetchResults]);

  const displayedTrains = useMemo(() => {
    const filtered =
      filterMode === 'ALL'
        ? trains
        : trains.filter((t) => t.serviceType === filterMode);

    return [...filtered].sort((a, b) => {
      if (sortMode === 'FASTEST') return a.durationMinutes - b.durationMinutes;
      if (sortMode === 'CHEAPEST') {
        return a.classes.STANDARD.fareInr - b.classes.STANDARD.fareInr;
      }
      return a.origin.departureTime.localeCompare(b.origin.departureTime);
    });
  }, [trains, sortMode, filterMode]);

  const paxLabel = passengers === 1 ? t('common.passenger') : t('common.passengers');

  return (
    <ScreenContainer
      title={`${fromCode} → ${toCode}`}
      subtitle={t('searchResults.subtitle', { date, count: passengers, label: paxLabel })}
      onBack={() => navigation.goBack()}
    >
      {/* Sort & Service Filters */}
      <View style={styles.controlsWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(['EARLIEST', 'FASTEST', 'CHEAPEST'] as SortMode[]).map((s) => (
            <Pressable
              key={s}
              onPress={() => setSortMode(s)}
              style={[styles.chip, sortMode === s && styles.chipActive]}
            >
              <Text style={[styles.chipText, sortMode === s && styles.chipTextActive]}>
                {s === 'EARLIEST'
                  ? t('searchResults.sortDeparture')
                  : s === 'FASTEST'
                  ? t('searchResults.sortDuration')
                  : t('searchResults.sortFare')}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(
            [
              { key: 'ALL', label: t('searchResults.filterAll') },
              { key: 'LIMITED_STOP', label: t('searchResults.filterLimited') },
              { key: 'EXPRESS_SHUTTLE', label: t('searchResults.filterExpress') },
              { key: 'ALL_STOP', label: t('searchResults.filterAllStops') },
            ] as Array<{ key: FilterMode; label: string }>
          ).map((f) => (
            <Pressable
              key={f.key}
              onPress={() => setFilterMode(f.key)}
              style={[styles.chip, filterMode === f.key && styles.chipActive]}
            >
              <Text style={[styles.chipText, filterMode === f.key && styles.chipTextActive]}>
                {f.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.accent} />
          <Text style={styles.stateText}>{t('searchResults.searching')}</Text>
        </View>
      ) : error ? (
        <AppCard style={styles.centerBox}>
          <Ionicons name="alert-circle-outline" size={32} color={COLORS.error} />
          <Text style={styles.errorText}>{error}</Text>
          <AppButton
            title={t('searchResults.retrySearch')}
            compact
            onPress={() => void fetchResults()}
          />
        </AppCard>
      ) : displayedTrains.length === 0 ? (
        <AppCard style={styles.centerBox}>
          <Ionicons name="train-outline" size={32} color={COLORS.textMuted} />
          <Text style={styles.stateText}>
            {t('searchResults.emptyFilter', { from: fromCode, to: toCode })}
          </Text>
          <AppButton
            title={t('searchResults.showAllServices')}
            variant="secondary"
            compact
            onPress={() => setFilterMode('ALL')}
          />
        </AppCard>
      ) : (
        <View style={styles.list}>
          {displayedTrains.map((train) => (
            <AppCard
              key={train.scheduleId}
              highlighted={train.serviceType !== 'ALL_STOP'}
              onPress={() =>
                navigation.navigate('TrainDetails', { train, passengers })
              }
            >
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.trainNumber}>
                    #{train.trainNumber} • {train.trainName}
                  </Text>
                  <Text style={styles.directionText}>
                    {t(`directions.${train.direction}`, { defaultValue: train.direction })} •{' '}
                    {train.distanceKm} {t('common.km')}
                  </Text>
                </View>
                <StatusBadge
                  label={t(`serviceTypes.${train.serviceType}`, {
                    defaultValue: train.serviceType.replace('_', ' '),
                  })}
                  color={train.serviceType === 'ALL_STOP' ? COLORS.info : COLORS.accent}
                  backgroundColor={
                    train.serviceType === 'ALL_STOP' ? COLORS.infoMuted : COLORS.accentMuted
                  }
                />
              </View>

              <View style={styles.timingRow}>
                <View>
                  <Text style={styles.timeText}>{train.origin.departureTime}</Text>
                  <Text style={styles.stationCode}>{train.origin.code}</Text>
                </View>

                <View style={styles.durationWrap}>
                  <Text style={styles.durationText}>
                    {formatDurationMinutes(train.durationMinutes, t)}
                  </Text>
                  <View style={styles.lineBar}>
                    <View style={styles.dot} />
                    <View style={styles.line} />
                    <Ionicons name="flash" size={12} color={COLORS.accent} />
                    <View style={styles.line} />
                    <View style={styles.dot} />
                  </View>
                  <Text style={styles.stopsCount}>
                    {train.intermediateStopsCount === 0
                      ? t('searchResults.nonStop')
                      : train.intermediateStopsCount === 1
                      ? t('searchResults.intermediateOne')
                      : t('searchResults.intermediateMany', {
                          count: train.intermediateStopsCount,
                        })}
                  </Text>
                </View>

                <View style={styles.rightAlign}>
                  <Text style={styles.timeText}>{train.destination.arrivalTime}</Text>
                  <Text style={styles.stationCode}>{train.destination.code}</Text>
                </View>
              </View>

              <View style={styles.classStrip}>
                {(['STANDARD', 'EXECUTIVE', 'BUSINESS'] as const).map((cls) => {
                  const info = train.classes[cls];
                  return (
                    <View key={cls} style={styles.classPill}>
                      <Text style={styles.classLabel}>
                        {t(`trainDetails.classes.${cls}.short`)}
                      </Text>
                      <Text style={styles.classFare}>{formatCurrencyInr(info.fareInr)}</Text>
                      <Text
                        style={[
                          styles.classAvail,
                          info.availableSeats < passengers && styles.classSoldOut,
                        ]}
                      >
                        {t('searchResults.seatsCount', { count: info.availableSeats })}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </AppCard>
          ))}
          <Text style={styles.disclaimer}>{t('searchResults.disclaimer')}</Text>
        </View>
      )}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  controlsWrap: {
    gap: SPACING.sm,
  },
  chipRow: {
    gap: SPACING.sm,
  },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: COLORS.accentMuted,
    borderColor: COLORS.accent,
  },
  chipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  chipTextActive: {
    color: COLORS.accent,
    fontWeight: '700',
  },
  centerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xxxl,
    gap: SPACING.md,
  },
  stateText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  errorText: {
    ...TYPOGRAPHY.body,
    color: COLORS.error,
    textAlign: 'center',
  },
  list: {
    gap: SPACING.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  trainNumber: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  directionText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  timingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.lg,
  },
  timeText: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  stationCode: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
    marginTop: 2,
  },
  rightAlign: {
    alignItems: 'flex-end',
  },
  durationWrap: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    gap: 4,
  },
  durationText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  lineBar: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    gap: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.accent,
  },
  line: {
    flex: 1,
    height: 1.5,
    backgroundColor: COLORS.border,
  },
  stopsCount: {
    ...TYPOGRAPHY.micro,
    color: COLORS.textMuted,
  },
  classStrip: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
  },
  classPill: {
    flex: 1,
    backgroundColor: COLORS.bgSecondary,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: SPACING.sm,
    alignItems: 'center',
    gap: 2,
  },
  classLabel: {
    ...TYPOGRAPHY.micro,
    color: COLORS.textSecondary,
  },
  classFare: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  classAvail: {
    fontSize: 11,
    color: COLORS.accent,
  },
  classSoldOut: {
    color: COLORS.error,
  },
  disclaimer: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: SPACING.sm,
  },
});
