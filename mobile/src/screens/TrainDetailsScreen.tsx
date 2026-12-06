import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StatusBadge } from '../components/StatusBadge';
import {
  formatCurrencyInr,
  formatDurationMinutes,
  getStationLocalizedName,
} from '../constants/stations';
import { RootStackParamList } from '../navigation/types';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { CoachClass } from '../types/models';

type DetailsRoute = RouteProp<RootStackParamList, 'TrainDetails'>;
type DetailsNav = NativeStackNavigationProp<RootStackParamList, 'TrainDetails'>;

const CLASS_KEYS: CoachClass[] = ['STANDARD', 'EXECUTIVE', 'BUSINESS'];

export const TrainDetailsScreen: React.FC = () => {
  const { t } = useTranslation();
  const route = useRoute<DetailsRoute>();
  const navigation = useNavigation<DetailsNav>();
  const { train, passengers } = route.params;

  const [selectedClass, setSelectedClass] = useState<CoachClass>('STANDARD');
  const originDisplay = getStationLocalizedName(t, train.origin.code, train.origin.name);
  const destDisplay = getStationLocalizedName(t, train.destination.code, train.destination.name);
  const serviceBadgeLabel = t(`serviceTypes.${train.serviceType}`, {
    defaultValue: train.serviceType.replace('_', ' '),
  });

  return (
    <ScreenContainer
      title={`${t('home.trainPrefix', { number: train.trainNumber })}`}
      subtitle={train.trainName}
      onBack={() => navigation.goBack()}
    >
      {/* Cabin Visual Header */}
      <View style={styles.heroBanner}>
        <Image
          source={require('../../assets/images/coach-interior.jpg')}
          style={styles.heroImg}
          contentFit="cover"
        />
        <LinearGradient
          colors={['rgba(16,16,53,0.18)', 'rgba(16,16,53,0.92)']}
          style={styles.heroGrad}
        />
        <View style={styles.heroBody}>
          <StatusBadge
            label={`${train.maxSpeedKmh} ${t('common.kmh')} • ${serviceBadgeLabel}`}
            color={COLORS.primary}
            backgroundColor={COLORS.bg}
          />
          <Text style={styles.heroRoute}>
            {originDisplay} → {destDisplay}
          </Text>
          <Text style={styles.heroMeta}>
            {train.origin.departureTime} – {train.destination.arrivalTime} •{' '}
            {formatDurationMinutes(train.durationMinutes, t)} • {train.distanceKm} {t('common.km')}
          </Text>
        </View>
      </View>

      {/* Class Selection */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('trainDetails.selectClass')}</Text>
        {CLASS_KEYS.map((clsKey) => {
          const info = train.classes[clsKey];
          const active = selectedClass === clsKey;
          return (
            <Pressable
              key={clsKey}
              onPress={() => setSelectedClass(clsKey)}
              style={[styles.classCard, active && styles.classCardActive]}
            >
              <View style={styles.classTop}>
                <View style={{ flex: 1, paddingRight: SPACING.sm }}>
                  <Text style={styles.classTitle}>
                    {t(`trainDetails.classes.${clsKey}.title`)}
                  </Text>
                  <Text style={styles.classLayout}>
                    {t(`trainDetails.classes.${clsKey}.layout`)}
                  </Text>
                </View>
                <View style={styles.rightAlign}>
                  <Text style={styles.classPrice}>{formatCurrencyInr(info.fareInr)}</Text>
                  <Text style={styles.classSeats}>
                    {t('trainDetails.seatsLeft', { count: info.availableSeats })}
                  </Text>
                </View>
              </View>
              <Text style={styles.classPerks}>
                {t(`trainDetails.classes.${clsKey}.perks`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Stop-by-stop Timetable */}
      <AppCard>
        <Text style={styles.sectionTitle}>{t('trainDetails.timetableTitle')}</Text>
        <View style={styles.timeline}>
          {train.stops.map((stop, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === train.stops.length - 1;
            const stopDisplay = getStationLocalizedName(t, stop.code, stop.name);
            return (
              <View key={stop.code} style={styles.stopRow}>
                <View style={styles.railCol}>
                  <View
                    style={[
                      styles.stopDot,
                      (isFirst || isLast) && styles.stopDotTerminal,
                    ]}
                  />
                  {!isLast ? <View style={styles.railLine} /> : null}
                </View>
                <View style={styles.stopInfo}>
                  <View style={styles.stopHeader}>
                    <Text style={styles.stopName}>
                      {stopDisplay} ({stop.code})
                    </Text>
                    <Text style={styles.stopTime}>
                      {isFirst
                        ? `${t('common.dep')} ${stop.departureTime}`
                        : isLast
                        ? `${t('common.arr')} ${stop.arrivalTime}`
                        : `${stop.arrivalTime} – ${stop.departureTime}`}
                    </Text>
                  </View>
                  <Text style={styles.stopSub}>
                    {t('common.platform')} {stop.platform}
                    {stop.haltMinutes > 0
                      ? ` • ${t('trainDetails.haltMin', { count: stop.haltMinutes })}`
                      : ` • ${t('trainDetails.terminus')}`}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </AppCard>

      <Text style={styles.disclaimer}>{t('searchResults.disclaimer')}</Text>

      <AppButton
        title={t('trainDetails.selectSeatsBtn', {
          class: t(`trainDetails.classes.${selectedClass}.title`),
        })}
        onPress={() =>
          navigation.navigate('CoachSeatSelection', {
            train,
            passengers,
            initialClass: selectedClass,
          })
        }
        icon={<Ionicons name="grid-outline" size={18} color={COLORS.onPrimary} />}
      />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  heroBanner: {
    height: 185,
    borderRadius: RADII.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'flex-end',
  },
  heroImg: {
    ...StyleSheet.absoluteFill,
  },
  heroGrad: {
    ...StyleSheet.absoluteFill,
  },
  heroBody: {
    padding: SPACING.lg,
    gap: 6,
  },
  heroRoute: {
    ...TYPOGRAPHY.h2,
    color: COLORS.white,
  },
  heroMeta: {
    ...TYPOGRAPHY.caption,
    color: 'rgba(255,255,255,0.88)',
  },
  section: {
    gap: SPACING.sm,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  classCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  classCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surfaceTint,
  },
  classTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  classTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  classLayout: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
  },
  rightAlign: {
    alignItems: 'flex-end',
  },
  classPrice: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  classSeats: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  classPerks: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  timeline: {
    marginTop: SPACING.md,
  },
  stopRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    minHeight: 54,
  },
  railCol: {
    alignItems: 'center',
    width: 16,
  },
  stopDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.textSecondary,
    marginTop: 4,
  },
  stopDotTerminal: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.accent,
  },
  railLine: {
    flex: 1,
    width: 2,
    backgroundColor: COLORS.border,
    marginVertical: 2,
  },
  stopInfo: {
    flex: 1,
    paddingBottom: SPACING.md,
  },
  stopHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  stopName: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
    flex: 1,
  },
  stopTime: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
    fontWeight: '700',
  },
  stopSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  disclaimer: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
});
