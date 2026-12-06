import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StationPickerModal } from '../components/StationPickerModal';
import { StatusBadge } from '../components/StatusBadge';
import { getLocalizedJourneyStateMeta } from '../constants/journeyStates';
import { getStationLocalizedName } from '../constants/stations';
import { useApp } from '../context/AppContext';
import { LOCALE_BY_LANGUAGE } from '../i18n';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { LanguageCode } from '../types/models';

type HomeNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'HomeTab'>,
  NativeStackNavigationProp<RootStackParamList>
>;

function getNextDays(
  count: number,
  lang: LanguageCode,
  todayLabel: string,
  tomorrowLabel: string
) {
  const list: Array<{ iso: string; dayLabel: string; dateNum: string; month: string }> = [];
  const base = new Date();
  const locale = LOCALE_BY_LANGUAGE[lang] || 'en-IN';
  for (let i = 0; i < count; i++) {
    const d = new Date(base.getTime() + i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const dayLabel =
      i === 0 ? todayLabel : i === 1 ? tomorrowLabel : d.toLocaleDateString(locale, { weekday: 'short' });
    const dateNum = d.getDate().toString();
    const month = d.toLocaleDateString(locale, { month: 'short' });
    list.push({ iso, dayLabel, dateNum, month });
  }
  return list;
}

export const HomePlannerScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<HomeNavProp>();
  const {
    user,
    language,
    stations,
    activeBooking,
    unreadCount,
    recentSearches,
    addRecentSearch,
    isRealtimeConnected,
  } = useApp();

  const [fromCode, setFromCode] = useState('MUM');
  const [toCode, setToCode] = useState('SBR');
  const days = useMemo(
    () => getNextDays(7, language, t('home.today'), t('home.tomorrow')),
    [language, t]
  );
  const [selectedDate, setSelectedDate] = useState(days[0].iso);
  const [passengers, setPassengers] = useState(1);
  const [pickerTarget, setPickerTarget] = useState<'from' | 'to' | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const fromStation = stations.find((s) => s.code === fromCode) ?? stations[0];
  const toStation = stations.find((s) => s.code === toCode) ?? stations[stations.length - 1];
  const fromDisplayName = getStationLocalizedName(t, fromStation.code, fromStation.name);
  const toDisplayName = getStationLocalizedName(t, toStation.code, toStation.name);

  const handleSwap = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFromCode(toCode);
    setToCode(fromCode);
    setValidationError(null);
  };

  const handleSearch = async () => {
    if (fromCode === toCode) {
      setValidationError(t('home.sameStationError'));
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

  const activeStateMeta = activeBooking
    ? getLocalizedJourneyStateMeta(activeBooking.journeyState, t)
    : null;
  const passengerFirstName =
    user?.isGuest || !user?.fullName
      ? t('common.passenger')
      : user.fullName.split(' ')[0];

  return (
    <ScreenContainer>
      {/* Top Greeting & Notification Trigger */}
      <View style={styles.topRow}>
        <View style={[styles.flex, styles.topBrandRow]}>
          <View style={styles.topLogoBadge}>
            <Image
              source={require('../../assets/images/pravaha-logo.jpeg')}
              style={styles.topLogoImg}
              contentFit="contain"
            />
          </View>
          <View style={styles.flex}>
            <Text style={styles.greetingLabel}>
              {t('common.appName')} • {t('common.corridorShort')}
            </Text>
            <Text style={styles.greetingTitle} numberOfLines={1}>
              {t('home.hello', { name: passengerFirstName })}
            </Text>
          </View>
        </View>
        <View style={styles.topActions}>
          <View style={styles.syncPill}>
            <View
              style={[
                styles.syncDot,
                { backgroundColor: isRealtimeConnected ? COLORS.success : COLORS.warning },
              ]}
            />
            <Text style={styles.syncText}>
              {isRealtimeConnected ? t('common.live') : t('common.sync')}
            </Text>
          </View>
          <Pressable
            onPress={() => navigation.navigate('NotificationCentre')}
            style={styles.bellBtn}
            accessibilityRole="button"
            accessibilityLabel={t('home.notificationsA11y')}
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
          <Text style={[styles.plannerTitle, styles.flex]} numberOfLines={1}>
            {t('home.planTitle')}
          </Text>
          <Text style={styles.corridorDirection}>
            {toStation.sequenceOrder > fromStation.sequenceOrder
              ? t('home.northbound')
              : t('home.southbound')}
          </Text>
        </View>

        <View style={styles.stationBoxGroup}>
          <Pressable
            onPress={() => setPickerTarget('from')}
            style={styles.stationSelector}
          >
            <View style={styles.stationLabelRow}>
              <Ionicons name="radio-button-on" size={14} color={COLORS.accent} />
              <Text style={styles.selectorTag}>{t('home.fromStation')}</Text>
            </View>
            <View style={styles.selectorMain}>
              <Text style={styles.selectorName} numberOfLines={1}>
                {fromDisplayName}
              </Text>
              <Text style={styles.selectorCode}>{fromStation.code}</Text>
            </View>
          </Pressable>

          <Pressable
            onPress={handleSwap}
            style={styles.swapBtn}
            accessibilityRole="button"
            accessibilityLabel={t('home.swapA11y')}
          >
            <Ionicons name="swap-vertical" size={18} color={COLORS.onPrimary} />
          </Pressable>

          <Pressable
            onPress={() => setPickerTarget('to')}
            style={styles.stationSelector}
          >
            <View style={styles.stationLabelRow}>
              <Ionicons name="location" size={14} color={COLORS.warning} />
              <Text style={styles.selectorTag}>{t('home.toStation')}</Text>
            </View>
            <View style={styles.selectorMain}>
              <Text style={styles.selectorName} numberOfLines={1}>
                {toDisplayName}
              </Text>
              <Text style={styles.selectorCode}>{toStation.code}</Text>
            </View>
          </Pressable>
        </View>

        {/* Date Selector */}
        <View style={styles.subSection}>
          <Text style={styles.selectorTag}>{t('home.departureDate')}</Text>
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
                  <Text style={[styles.dateDay, active && styles.dateTextActive]} numberOfLines={1}>
                    {d.dayLabel}
                  </Text>
                  <Text style={[styles.dateNum, active && styles.dateTextActive]}>
                    {d.dateNum}
                  </Text>
                  <Text style={[styles.dateMonth, active && styles.dateTextActive]} numberOfLines={1}>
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
            <Text style={styles.selectorTag}>{t('home.passengersLabel')}</Text>
            <Text style={styles.paxSubtitle}>
              {passengers}{' '}
              {passengers === 1 ? t('common.traveler') : t('common.travelers')} •{' '}
              {t('home.maxSix')}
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
          title={t('home.searchBtn')}
          onPress={() => void handleSearch()}
          icon={<Ionicons name="search" size={18} color={COLORS.onPrimary} />}
        />
      </AppCard>

      {/* Upcoming Journey Card */}
      {activeBooking && activeStateMeta ? (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('home.activeJourney')}</Text>
            <Pressable onPress={() => navigation.navigate('TicketsTab')}>
              <Text style={styles.seeAll}>{t('home.allTickets')}</Text>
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
              <View style={styles.flex}>
                <Text style={styles.trainMeta}>
                  {t('home.trainPrefix', { number: activeBooking.trainNumber })} •{' '}
                  {activeBooking.trainName}
                </Text>
                <Text style={styles.routeLine}>
                  {activeBooking.origin.code} → {activeBooking.destination.code}
                </Text>
              </View>
              <StatusBadge
                label={activeStateMeta.label}
                color={activeStateMeta.color}
                backgroundColor={activeStateMeta.bg}
                pulse={activeBooking.journeyState === 'ONBOARD' || activeBooking.journeyState === 'BOARDING'}
              />
            </View>

            <View style={styles.activeInfoRow}>
              <Text style={styles.activeInfoText}>
                {activeBooking.travelDate} • {t('common.dep')}{' '}
                {activeBooking.origin.departureTime}
              </Text>
              <Text style={styles.activeInfoText}>
                {t('common.platform')} {activeBooking.assignedPlatform} •{' '}
                {activeBooking.boardingGate}
              </Text>
            </View>

            <View style={styles.quickBtnRow}>
              <AppButton
                title={t('home.qrTicketBtn')}
                variant="secondary"
                compact
                style={styles.flex}
                onPress={() => navigation.navigate('QrTicket', { bookingId: activeBooking.id })}
              />
              <AppButton
                title={t('home.stationNavBtn')}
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
                title={t('home.boardingBtn')}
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
          <Text style={styles.sectionTitle}>{t('home.recentSearches')}</Text>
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
                  {item.date} • {t('home.paxShort', { count: item.passengers })}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Corridor Travel Highlights */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitle}>{t('home.corridorInfo')}</Text>
        <View style={styles.infoGrid}>
          <AppCard style={styles.infoCard}>
            <Ionicons name="speedometer-outline" size={20} color={COLORS.accent} />
            <Text style={styles.infoValue}>{t('home.designSpeedVal')}</Text>
            <Text style={styles.infoLabel}>{t('home.designSpeedLabel')}</Text>
          </AppCard>
          <AppCard style={styles.infoCard}>
            <Ionicons name="git-commit-outline" size={20} color={COLORS.info} />
            <Text style={styles.infoValue}>{t('home.hubsVal')}</Text>
            <Text style={styles.infoLabel}>{t('home.hubsLabel')}</Text>
          </AppCard>
        </View>
        <Text style={styles.illustrativeNote}>{t('home.illustrativeNote')}</Text>
      </View>

      <StationPickerModal
        visible={pickerTarget !== null}
        title={pickerTarget === 'from' ? t('home.selectDeparture') : t('home.selectArrival')}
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
    gap: SPACING.sm,
  },
  topBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  topLogoBadge: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  topLogoImg: {
    height: 28,
    width: 42,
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
    color: COLORS.onPrimary,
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
