import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StatusBadge } from '../components/StatusBadge';
import { formatCurrencyInr, formatDurationMinutes } from '../constants/stations';
import { RootStackParamList } from '../navigation/types';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { CoachClass } from '../types/models';

type DetailsRoute = RouteProp<RootStackParamList, 'TrainDetails'>;
type DetailsNav = NativeStackNavigationProp<RootStackParamList, 'TrainDetails'>;

const CLASS_DETAILS: Array<{
  key: CoachClass;
  title: string;
  layout: string;
  perks: string;
}> = [
  {
    key: 'STANDARD',
    title: 'Standard Class',
    layout: '3+2 Ergonomic Seating',
    perks: 'Power outlets, overhead luggage rack, high-speed Wi-Fi',
  },
  {
    key: 'EXECUTIVE',
    title: 'Executive Class',
    layout: '2+2 Wide Recline',
    perks: 'Extra legroom, priority boarding, rotating seats & meal service',
  },
  {
    key: 'BUSINESS',
    title: 'Gran / Business Class',
    layout: '2+1 Private Suite',
    perks: '180° shell recline, lounge access at BKC/Sabarmati, curated dining',
  },
];

export const TrainDetailsScreen: React.FC = () => {
  const route = useRoute<DetailsRoute>();
  const navigation = useNavigation<DetailsNav>();
  const { train, passengers } = route.params;

  const [selectedClass, setSelectedClass] = useState<CoachClass>('STANDARD');

  return (
    <ScreenContainer
      title={`Train ${train.trainNumber}`}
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
          colors={['rgba(9,14,22,0.2)', 'rgba(9,14,22,0.92)']}
          style={styles.heroGrad}
        />
        <View style={styles.heroBody}>
          <StatusBadge label={`${train.maxSpeedKmh} KM/H • ${train.serviceType.replace('_', ' ')}`} />
          <Text style={styles.heroRoute}>
            {train.origin.name} → {train.destination.name}
          </Text>
          <Text style={styles.heroMeta}>
            {train.origin.departureTime} – {train.destination.arrivalTime} •{' '}
            {formatDurationMinutes(train.durationMinutes)} • {train.distanceKm} km
          </Text>
        </View>
      </View>

      {/* Class Selection */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Select Coach Class</Text>
        {CLASS_DETAILS.map((cls) => {
          const info = train.classes[cls.key];
          const active = selectedClass === cls.key;
          return (
            <Pressable
              key={cls.key}
              onPress={() => setSelectedClass(cls.key)}
              style={[styles.classCard, active && styles.classCardActive]}
            >
              <View style={styles.classTop}>
                <View>
                  <Text style={styles.classTitle}>{cls.title}</Text>
                  <Text style={styles.classLayout}>{cls.layout}</Text>
                </View>
                <View style={styles.rightAlign}>
                  <Text style={styles.classPrice}>{formatCurrencyInr(info.fareInr)}</Text>
                  <Text style={styles.classSeats}>{info.availableSeats} seats left</Text>
                </View>
              </View>
              <Text style={styles.classPerks}>{cls.perks}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Stop-by-stop Timetable */}
      <AppCard>
        <Text style={styles.sectionTitle}>Stop-by-Stop Corridor Timetable</Text>
        <View style={styles.timeline}>
          {train.stops.map((stop, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === train.stops.length - 1;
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
                      {stop.name} ({stop.code})
                    </Text>
                    <Text style={styles.stopTime}>
                      {isFirst
                        ? `Dep ${stop.departureTime}`
                        : isLast
                        ? `Arr ${stop.arrivalTime}`
                        : `${stop.arrivalTime} – ${stop.departureTime}`}
                    </Text>
                  </View>
                  <Text style={styles.stopSub}>
                    Platform {stop.platform}
                    {stop.haltMinutes > 0 ? ` • ${stop.haltMinutes} min halt` : ' • Terminus'}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </AppCard>

      <Text style={styles.disclaimer}>{train.disclaimer}</Text>

      <AppButton
        title={`Select Seats (${selectedClass})`}
        onPress={() =>
          navigation.navigate('CoachSeatSelection', {
            train,
            passengers,
            initialClass: selectedClass,
          })
        }
        icon={<Ionicons name="grid-outline" size={18} color={COLORS.bg} />}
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
    color: COLORS.textPrimary,
  },
  heroMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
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
    borderColor: COLORS.accent,
    backgroundColor: COLORS.elevated,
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
