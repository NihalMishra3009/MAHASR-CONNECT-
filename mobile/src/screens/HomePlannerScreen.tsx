import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StationPickerModal } from '../components/StationPickerModal';
import { StatusBadge } from '../components/StatusBadge';
import { JOURNEY_STATE_META } from '../constants/journeyStates';
import { useApp } from '../context/AppContext';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

type HomeNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'HomeTab'>,
  NativeStackNavigationProp<RootStackParamList>
>;

function getNextDays(count = 7) {
  const list: Array<{ iso: string; dayLabel: string; dateNum: string; month: string }> = [];
  const base = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(base.getTime() + i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const dayLabel =
      i === 0 ? 'Today' : i === 1 ? 'Tmrw' : d.toLocaleDateString('en-US', { weekday: 'short' });
    const dateNum = d.getDate().toString();
    const month = d.toLocaleDateString('en-US', { month: 'short' });
    list.push({ iso, dayLabel, dateNum, month });
  }
  return list;
}

export const HomePlannerScreen: React.FC = () => {
  const navigation = useNavigation<HomeNavProp>();
  const {
    user,
    stations,
    activeBooking,
    unreadCount,
    recentSearches,
    addRecentSearch,
    isRealtimeConnected,
  } = useApp();

  const [fromCode, setFromCode] = useState('MUM');
  const [toCode, setToCode] = useState('SBR');
  const days = useMemo(() => getNextDays(7), []);
  const [selectedDate, setSelectedDate] = useState(days[0].iso);
  const [passengers, setPassengers] = useState(1);
  const [pickerTarget, setPickerTarget] = useState<'from' | 'to' | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const fromStation = stations.find((s) => s.code === fromCode) ?? stations[0];
  const toStation = stations.find((s) => s.code === toCode) ?? stations[stations.length - 1];

  const handleSwap = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFromCode(toCode);
    setToCode(fromCode);
    setValidationError(null);
  };

  const handleSearch = async () => {
    if (fromCode === toCode) {
      setValidationError('Origin and destination stations cannot be the same.');
      return;
    }
    setValidationError(null);
    await addRecentSearch({
      fromCode,
      toCode,
      date: selectedDate,
      passengers,
    });
    navigation.navigate('TrainSearchResults', {
      fromCode,
      toCode,
      date: selectedDate,
      passengers,
    });
  };

  return (
    <ScreenContainer>
      {/* Top Greeting & Notification Trigger */}
      <View style={styles.topRow}>
        <View>
          <Text style={styles.greetingLabel}>MAHSR CORRIDOR • 508 KM</Text>
          <Text style={styles.greetingTitle}>
            Hello, {user?.fullName?.split(' ')[0] || 'Passenger'}
          </Text>
        </View>
        <View style={styles.topActions}>
          <View style={styles.syncPill}>
            <View
              style={[
                styles.syncDot,
                { backgroundColor: isRealtimeConnected ? COLORS.accent : COLORS.warning },
              ]}
            />
            <Text style={styles.syncText}>
              {isRealtimeConnected ? 'LIVE' : 'SYNC'}
            </Text>
          </View>
          <Pressable
            onPress={() => navigation.navigate('NotificationCentre')}
            style={styles.bellBtn}
          >
            <Ionicons name="notifications-outline" size={20} color={COLORS.textPrimary} />
            {unreadCount > 0 ? (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>

      {/* Journey Planner Card */}
      <AppCard elevated highlighted style={styles.plannerCard}>
        <View style={styles.plannerHeader}>
          <Text style={styles.plannerTitle}>Plan Bullet Train Journey</Text>
          <Text style={styles.corridorDirection}>
            {toStation.sequenceOrder > fromStation.sequenceOrder ? 'Northbound ↑' : 'Southbound ↓'}
          </Text>
        </View>

        <View style={styles.stationBoxGroup}>
          <Pressable
            onPress={() => setPickerTarget('from')}
            style={styles.stationSelector}
          >
            <View style={styles.stationLabelRow}>
              <Ionicons name="radio-button-on" size={14} color={COLORS.accent} />
              <Text style={styles.selectorTag}>FROM STATION</Text>
            </View>
            <View style={styles.selectorMain}>
              <Text style={styles.selectorName}>{fromStation.name}</Text>
              <Text style={styles.selectorCode}>{fromStation.code}</Text>
            </View>
          </Pressable>

          <Pressable
            onPress={handleSwap}
            style={styles.swapBtn}
            accessibilityRole="button"
            accessibilityLabel="Swap stations"
          >
            <Ionicons name="swap-vertical" size={18} color={COLORS.bg} />
          </Pressable>

          <Pressable
            onPress={() => setPickerTarget('to')}
            style={styles.stationSelector}
          >
            <View style={styles.stationLabelRow}>
              <Ionicons name="location" size={14} color={COLORS.warning} />
              <Text style={styles.selectorTag}>TO STATION</Text>
            </View>
            <View style={styles.selectorMain}>
              <Text style={styles.selectorName}>{toStation.name}</Text>
              <Text style={styles.selectorCode}>{toStation.code}</Text>
            </View>
          </Pressable>
        </View>

        {/* Date Selector */}
        <View style={styles.subSection}>
          <Text style={styles.selectorTag}>DEPARTURE DATE</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dateRow}
          >
            {days.map((d) => {
              const active = d.iso === selectedDate;
              return (
                <Pressable
                  key={d.iso}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setSelectedDate(d.iso);
                  }}
                  style={[styles.dateChip, active && styles.dateChipActive]}
                >
                  <Text style={[styles.dateDay, active && styles.dateTextActive]}>
                    {d.dayLabel}
                  </Text>
                  <Text style={[styles.dateNum, active && styles.dateTextActive]}>
                    {d.dateNum}
                  </Text>
                  <Text style={[styles.dateMonth, active && styles.dateTextActive]}>
                    {d.month}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Passenger Counter */}
        <View style={styles.paxRow}>
          <View>
            <Text style={styles.selectorTag}>PASSENGERS</Text>
            <Text style={styles.paxSubtitle}>
              {passengers} {passengers === 1 ? 'Traveler' : 'Travelers'} • Max 6
            </Text>
          </View>
          <View style={styles.counterWrap}>
            <Pressable
              onPress={() => setPassengers((p) => Math.max(1, p - 1))}
              style={styles.counterBtn}
            >
              <Ionicons name="remove" size={18} color={COLORS.textPrimary} />
            </Pressable>
            <Text style={styles.counterValue}>{passengers}</Text>
            <Pressable
              onPress={() => setPassengers((p) => Math.min(6, p + 1))}
              style={styles.counterBtn}
            >
              <Ionicons name="add" size={18} color={COLORS.textPrimary} />
            </Pressable>
          </View>
        </View>

        {validationError ? <Text style={styles.errorText}>{validationError}</Text> : null}

        <AppButton
          title="Search High-Speed Trains"
          onPress={() => void handleSearch()}
          icon={<Ionicons name="search" size={18} color={COLORS.bg} />}
        />
      </AppCard>

      {/* Upcoming Journey Card */}
      {activeBooking ? (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Active Journey</Text>
            <Pressable onPress={() => navigation.navigate('TicketsTab')}>
              <Text style={styles.seeAll}>All Tickets</Text>
            </Pressable>
          </View>

          <AppCard
            highlighted
            onPress={() => {
              if (activeBooking.journeyState === 'ONBOARD' || activeBooking.journeyState === 'ARRIVING') {
                navigation.navigate('JourneyTab', { bookingId: activeBooking.id });
              } else {
                navigation.navigate('PlatformBoarding', { bookingId: activeBooking.id });
              }
            }}
          >
            <View style={styles.activeTop}>
              <View>
                <Text style={styles.trainMeta}>
                  Train {activeBooking.trainNumber} • {activeBooking.trainName}
                </Text>
                <Text style={styles.routeLine}>
                  {activeBooking.origin.code} → {activeBooking.destination.code}
                </Text>
              </View>
              <StatusBadge
                label={JOURNEY_STATE_META[activeBooking.journeyState].label}
                color={JOURNEY_STATE_META[activeBooking.journeyState].color}
                backgroundColor={JOURNEY_STATE_META[activeBooking.journeyState].bg}
                pulse={activeBooking.journeyState === 'ONBOARD' || activeBooking.journeyState === 'BOARDING'}
              />
            </View>

            <View style={styles.activeInfoRow}>
              <Text style={styles.activeInfoText}>
                {activeBooking.travelDate} • Dep {activeBooking.origin.departureTime}
              </Text>
              <Text style={styles.activeInfoText}>
                Platform {activeBooking.assignedPlatform} • {activeBooking.boardingGate}
              </Text>
            </View>

            <View style={styles.quickBtnRow}>
              <AppButton
                title="QR Ticket"
                variant="secondary"
                compact
                style={styles.flex}
                onPress={() => navigation.navigate('QrTicket', { bookingId: activeBooking.id })}
              />
              <AppButton
                title="Station Nav"
                variant="secondary"
                compact
                style={styles.flex}
                onPress={() =>
                  navigation.navigate('StationTab', {
                    stationCode: activeBooking.origin.code,
                    bookingId: activeBooking.id,
                  })
                }
              />
              <AppButton
                title="Boarding"
                variant="ghost"
                compact
                style={styles.flex}
                onPress={() => navigation.navigate('PlatformBoarding', { bookingId: activeBooking.id })}
              />
            </View>
          </AppCard>
        </View>
      ) : null}

      {/* Recent Searches */}
      {recentSearches.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Recent Searches</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.recentRow}
          >
            {recentSearches.map((item, idx) => (
              <Pressable
                key={`${item.fromCode}-${item.toCode}-${idx}`}
                onPress={() => {
                  setFromCode(item.fromCode);
                  setToCode(item.toCode);
                  setPassengers(item.passengers);
                  navigation.navigate('TrainSearchResults', {
                    fromCode: item.fromCode,
                    toCode: item.toCode,
                    date: item.date,
                    passengers: item.passengers,
                  });
                }}
                style={styles.recentChip}
              >
                <Text style={styles.recentRoute}>
                  {item.fromCode} → {item.toCode}
                </Text>
                <Text style={styles.recentMeta}>
                  {item.date} • {item.passengers} pax
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Corridor Travel Highlights */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitle}>Corridor Travel Info</Text>
        <View style={styles.infoGrid}>
          <AppCard style={styles.infoCard}>
            <Ionicons name="speedometer-outline" size={20} color={COLORS.accent} />
            <Text style={styles.infoValue}>320 km/h</Text>
            <Text style={styles.infoLabel}>Design Operating Speed</Text>
          </AppCard>
          <AppCard style={styles.infoCard}>
            <Ionicons name="git-commit-outline" size={20} color={COLORS.info} />
            <Text style={styles.infoValue}>12 Hubs</Text>
            <Text style={styles.infoLabel}>Mumbai BKC to Sabarmati</Text>
          </AppCard>
        </View>
        <Text style={styles.illustrativeNote}>
          Timetables and fares shown in MAHSR Connect are illustrative demonstration data only.
        </Text>
      </View>

      <StationPickerModal
        visible={pickerTarget !== null}
        title={pickerTarget === 'from' ? 'Select Departure Station' : 'Select Arrival Station'}
        stations={stations}
        selectedCode={pickerTarget === 'from' ? fromCode : toCode}
        disabledCode={pickerTarget === 'from' ? toCode : fromCode}
        onSelect={(st) => {
          setValidationError(null);
          if (pickerTarget === 'from') setFromCode(st.code);
          if (pickerTarget === 'to') setToCode(st.code);
        }}
        onClose={() => setPickerTarget(null)}
      />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  greetingLabel: {
    ...TYPOGRAPHY.micro,
    color: COLORS.accent,
  },
  greetingTitle: {
    ...TYPOGRAPHY.h1,
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  syncText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  bellBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.bg,
  },
  plannerCard: {
    gap: SPACING.lg,
  },
  plannerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  plannerTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  corridorDirection: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
  },
  stationBoxGroup: {
    gap: SPACING.sm,
    position: 'relative',
  },
  stationSelector: {
    backgroundColor: COLORS.bgSecondary,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 4,
  },
  stationLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  selectorTag: {
    ...TYPOGRAPHY.micro,
    color: COLORS.textSecondary,
  },
  selectorMain: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectorName: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  selectorCode: {
    ...TYPOGRAPHY.h3,
    color: COLORS.accent,
  },
  swapBtn: {
    position: 'absolute',
    right: 16,
    top: '50%',
    marginTop: -17,
    zIndex: 4,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: COLORS.elevated,
  },
  subSection: {
    gap: SPACING.sm,
  },
  dateRow: {
    gap: SPACING.sm,
  },
  dateChip: {
    width: 60,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.md,
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 2,
  },
  dateChipActive: {
    backgroundColor: COLORS.accentMuted,
    borderColor: COLORS.accent,
  },
  dateDay: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  dateNum: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  dateMonth: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  dateTextActive: {
    color: COLORS.accent,
  },
  paxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgSecondary,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
  },
  paxSubtitle: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  counterWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  counterBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterValue: {
    ...TYPOGRAPHY.h2,
    color: COLORS.accent,
    minWidth: 20,
    textAlign: 'center',
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
  },
  sectionBlock: {
    gap: SPACING.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  seeAll: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
  },
  activeTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  trainMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  routeLine: {
    ...TYPOGRAPHY.h1,
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  activeInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  activeInfoText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  quickBtnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  recentRow: {
    gap: SPACING.sm,
  },
  recentChip: {
    backgroundColor: COLORS.card,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  recentRoute: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  recentMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  infoGrid: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  infoCard: {
    flex: 1,
    gap: SPACING.xs,
  },
  infoValue: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  infoLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  illustrativeNote: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
  },
});
