import { Ionicons } from '@expo/vector-icons';
import { computeBookingFareBreakdown } from '@pravaha/contracts';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { AppInput } from '../components/AppInput';
import { ScreenContainer } from '../components/ScreenContainer';
import { formatCurrencyInr } from '../constants/stations';
import { useApp } from '../context/AppContext';
import { RootStackParamList } from '../navigation/types';
import { apiClient } from '../services/apiClient';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { CoachLayout, SeatItem } from '../types/models';

type SeatRoute = RouteProp<RootStackParamList, 'CoachSeatSelection'>;
type SeatNav = NativeStackNavigationProp<RootStackParamList, 'CoachSeatSelection'>;

interface PassengerFormItem {
  fullName: string;
  age: string;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  idLast4: string;
}

export const CoachSeatSelectionScreen: React.FC = () => {
  const { t } = useTranslation();
  const route = useRoute<SeatRoute>();
  const navigation = useNavigation<SeatNav>();
  const { train, passengers: passengerCount, initialClass = 'STANDARD' } = route.params;
  const { user, refreshBookings, refreshNotifications } = useApp();

  const [coaches, setCoaches] = useState<CoachLayout[]>([]);
  const [selectedCoachCode, setSelectedCoachCode] = useState<string>('');
  const [selectedSeatIds, setSelectedSeatIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const attemptIdempotencyRef = useRef<string | null>(null);
  const seatSelectionKey = selectedSeatIds.join('_');

  useEffect(() => {
    attemptIdempotencyRef.current = null;
  }, [train.scheduleId, train.travelDate, seatSelectionKey]);

  const [paxForms, setPaxForms] = useState<PassengerFormItem[]>(() =>
    Array.from({ length: passengerCount }, (_, idx) => ({
      fullName: idx === 0 && user?.fullName && !user.isGuest ? user.fullName : '',
      age: '28',
      gender: 'MALE',
      idLast4: '4321',
    }))
  );

  const loadSeatMap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getSeatMap(
        train.scheduleId,
        train.travelDate,
        train.origin.code,
        train.destination.code
      );
      setCoaches(res.coaches);
      setSelectedCoachCode((prev) => {
        if (prev && res.coaches.some((c) => c.coachCode === prev)) return prev;
        const preferred = res.coaches.find((c) => c.coachClass === initialClass);
        return preferred?.coachCode ?? res.coaches[0]?.coachCode ?? '';
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [train.scheduleId, train.travelDate, initialClass]);

  useEffect(() => {
    void loadSeatMap();
  }, [loadSeatMap]);

  const activeCoach = useMemo(
    () => coaches.find((c) => c.coachCode === selectedCoachCode) ?? coaches[0],
    [coaches, selectedCoachCode]
  );

  const seatLookup = useMemo(() => {
    const map = new Map<number, { seat: SeatItem; coach: CoachLayout }>();
    for (const c of coaches) {
      for (const s of c.seats) {
        map.set(s.id, { seat: s, coach: c });
      }
    }
    return map;
  }, [coaches]);

  const toggleSeat = (seat: SeatItem) => {
    if (seat.status === 'OCCUPIED') return;
    setError(null);
    void Haptics.selectionAsync();

    setSelectedSeatIds((prev) => {
      if (prev.includes(seat.id)) {
        return prev.filter((id) => id !== seat.id);
      }
      if (prev.length >= passengerCount) {
        return [...prev.slice(1), seat.id];
      }
      return [...prev, seat.id];
    });
  };

  // Group seats by row for interactive coach matrix
  const rows = useMemo(() => {
    if (!activeCoach) return [];
    const byRow = new Map<number, SeatItem[]>();
    for (const s of activeCoach.seats) {
      const list = byRow.get(s.rowNum) ?? [];
      list.push(s);
      byRow.set(s.rowNum, list);
    }
    return Array.from(byRow.entries()).sort((a, b) => a[0] - b[0]);
  }, [activeCoach]);

  // Fare Calculation based on selected seats' coach classes via @pravaha/contracts
  const fareSummary = useMemo(() => {
    const selectedFares = selectedSeatIds
      .map((sid) => seatLookup.get(sid))
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
      .map((entry) => train.classes[entry.coach.coachClass].fareInr);

    const perSeatFares =
      selectedFares.length > 0
        ? [
            ...selectedFares,
            ...Array(Math.max(0, passengerCount - selectedFares.length)).fill(0),
          ]
        : activeCoach
          ? Array(passengerCount).fill(train.classes[activeCoach.coachClass].fareInr)
          : Array(passengerCount).fill(0);

    const breakdown = computeBookingFareBreakdown(perSeatFares);
    return {
      base: breakdown.baseFareTotal,
      convenienceFee: breakdown.convenienceFee,
      gst: breakdown.gstInr,
      total: breakdown.totalFareInr,
    };
  }, [selectedSeatIds, seatLookup, train.classes, activeCoach, passengerCount]);

  const handleConfirmBooking = async () => {
    if (submittingRef.current) return;
    setError(null);
    if (selectedSeatIds.length !== passengerCount) {
      setError(t('seatSelection.errors.selectSeats', { count: passengerCount }));
      return;
    }

    for (let i = 0; i < paxForms.length; i++) {
      const p = paxForms[i];
      if (p.fullName.trim().length < 2) {
        setError(t('seatSelection.errors.enterName', { num: i + 1 }));
        return;
      }
      const ageNum = parseInt(p.age, 10);
      if (Number.isNaN(ageNum) || ageNum < 1 || ageNum > 120) {
        setError(t('seatSelection.errors.invalidAge', { num: i + 1 }));
        return;
      }
      if (!/^\d{4}$/.test(p.idLast4)) {
        setError(t('seatSelection.errors.invalidId', { num: i + 1 }));
        return;
      }
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      // 1. Lock segment seats to prevent concurrent duplicate booking
      await apiClient.lockSeats(
        train.scheduleId,
        train.travelDate,
        selectedSeatIds,
        train.origin.code,
        train.destination.code
      );

      // 2. Determine coach class from first selected seat
      const firstEntry = seatLookup.get(selectedSeatIds[0]);
      const coachClass = firstEntry?.coach.coachClass ?? initialClass;

      // 3. Create persistent booking with attempt-stable idempotency key
      if (!attemptIdempotencyRef.current) {
        attemptIdempotencyRef.current = `mob-${train.scheduleId}-${train.travelDate}-${selectedSeatIds.join('_')}-${Date.now()}`;
      }
      const res = await apiClient.createBooking({
        scheduleId: train.scheduleId,
        originCode: train.origin.code,
        destinationCode: train.destination.code,
        travelDate: train.travelDate,
        coachClass,
        idempotencyKey: attemptIdempotencyRef.current,
        passengers: paxForms.map((p, idx) => ({
          fullName: p.fullName.trim(),
          age: parseInt(p.age, 10),
          gender: p.gender,
          idType: 'AADHAAR',
          idLast4: p.idLast4,
          seatId: selectedSeatIds[idx],
          accessibilityNeed: user?.accessibilityPrefs.wheelchairAssistance ?? false,
        })),
      });

      if (res.booking.paymentStatus !== 'CONFIRMED') {
        attemptIdempotencyRef.current = null;
        await Promise.all([refreshBookings(), refreshNotifications()]);
        navigation.reset({
          index: 1,
          routes: [
            { name: 'MainTabs', params: { screen: 'TicketsTab' } },
            { name: 'BookingConfirmation', params: { bookingId: res.booking.id } },
          ],
        });
        return;
      }

      attemptIdempotencyRef.current = null;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await Promise.all([
        refreshBookings(),
        refreshNotifications({ announceConfirmedBookingId: res.booking.id }),
      ]);
      navigation.reset({
        index: 1,
        routes: [
          { name: 'MainTabs', params: { screen: 'HomeTab' } },
          { name: 'BookingConfirmation', params: { bookingId: res.booking.id } },
        ],
      });
    } catch (e) {
      setError((e as Error).message);
      // Reload seat map in case another passenger took the seat
      await loadSeatMap();
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const aisleAfterColIndex =
    activeCoach?.layoutType === '2+1'
      ? 1
      : activeCoach?.layoutType === '2+2'
      ? 1
      : 2; // 3+2 -> aisle after 3rd col (index 2)

  return (
    <ScreenContainer
      title={t('seatSelection.title')}
      subtitle={t('seatSelection.subtitle', {
        from: train.origin.code,
        to: train.destination.code,
        count: passengerCount,
      })}
      onBack={() => navigation.goBack()}
    >
      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.accent} />
          <Text style={styles.mutedText}>{t('seatSelection.loadingSeats')}</Text>
        </View>
      ) : (
        <>
          {/* Coach Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.coachTabs}
          >
            {coaches.map((c) => {
              const active = c.coachCode === activeCoach?.coachCode;
              const availCount = c.seats.filter((s) => s.status === 'AVAILABLE').length;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setSelectedCoachCode(c.coachCode);
                  }}
                  style={[styles.coachTab, active && styles.coachTabActive]}
                >
                  <Text style={[styles.coachCode, active && styles.coachCodeActive]}>
                    {c.coachCode}
                  </Text>
                  <Text style={styles.coachClass}>
                    {t(`trainDetails.classes.${c.coachClass}.short`)}
                  </Text>
                  <Text style={styles.coachAvail}>
                    {t('seatSelection.freeCount', { count: availCount })}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Seat Legend */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendSwatch, styles.seatAvailable]} />
              <Text style={styles.legendText}>{t('seatSelection.available')}</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendSwatch, styles.seatSelected]} />
              <Text style={styles.legendText}>{t('seatSelection.selected')}</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendSwatch, styles.seatOccupied]} />
              <Text style={styles.legendText}>{t('seatSelection.occupied')}</Text>
            </View>
            <View style={styles.legendItem}>
              <Ionicons name="accessibility" size={14} color={COLORS.info} />
              <Text style={styles.legendText}>{t('seatSelection.accessible')}</Text>
            </View>
          </View>

          {/* Interactive Coach Seat Map */}
          {activeCoach ? (
            <AppCard style={styles.coachCard}>
              <View style={styles.coachNose}>
                <Ionicons name="arrow-up" size={14} color={COLORS.accent} />
                <Text style={styles.coachNoseText}>
                  {t('seatSelection.coachHeader', {
                    code: activeCoach.coachCode,
                    className: t(`trainDetails.classes.${activeCoach.coachClass}.title`),
                    layout: activeCoach.layoutType,
                    fare: formatCurrencyInr(train.classes[activeCoach.coachClass].fareInr),
                  })}
                </Text>
              </View>

              <View style={styles.seatGrid}>
                {rows.map(([rowNum, seats]) => (
                  <View key={rowNum} style={styles.seatRow}>
                    <Text style={styles.rowLabel}>{rowNum}</Text>
                    <View style={styles.rowSeats}>
                      {seats.map((seat, colIdx) => {
                        const isSelected = selectedSeatIds.includes(seat.id);
                        const isOccupied = seat.status === 'OCCUPIED';
                        return (
                          <React.Fragment key={seat.id}>
                            <Pressable
                              disabled={isOccupied}
                              onPress={() => toggleSeat(seat)}
                              style={[
                                styles.seatBox,
                                isOccupied
                                  ? styles.seatOccupied
                                  : isSelected
                                  ? styles.seatSelected
                                  : styles.seatAvailable,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.seatNumText,
                                  isSelected && styles.seatNumSelected,
                                  isOccupied && styles.seatNumOccupied,
                                ]}
                              >
                                {seat.seatNumber}
                              </Text>
                              {seat.isAccessible && !isOccupied ? (
                                <Ionicons
                                  name="accessibility"
                                  size={9}
                                  color={isSelected ? COLORS.bg : COLORS.info}
                                />
                              ) : null}
                            </Pressable>
                            {colIdx === aisleAfterColIndex ? (
                              <View style={styles.aisleGap} />
                            ) : null}
                          </React.Fragment>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </View>
            </AppCard>
          ) : null}

          {/* Passenger Forms */}
          <View style={styles.formsSection}>
            <Text style={styles.sectionTitle}>{t('seatSelection.passengerDetails')}</Text>
            {paxForms.map((pax, idx) => {
              const assignedId = selectedSeatIds[idx];
              const assigned = assignedId ? seatLookup.get(assignedId) : undefined;
              return (
                <AppCard key={idx} style={styles.paxCard}>
                  <View style={styles.paxCardHeader}>
                    <Text style={styles.paxCardTitle}>
                      {t('seatSelection.passengerNum', { num: idx + 1 })}
                    </Text>
                    <Text style={styles.assignedSeatPill}>
                      {assigned
                        ? t('seatSelection.coachSeatLabel', {
                            coach: assigned.coach.coachCode,
                            seat: assigned.seat.seatNumber,
                          })
                        : t('seatSelection.selectSeatAbove')}
                    </Text>
                  </View>

                  <AppInput
                    label={t('seatSelection.fullNameLabel')}
                    placeholder={t('seatSelection.fullNamePlaceholder')}
                    value={pax.fullName}
                    onChangeText={(text) =>
                      setPaxForms((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, fullName: text } : item))
                      )
                    }
                  />

                  <View style={styles.twoCol}>
                    <AppInput
                      label={t('seatSelection.ageLabel')}
                      keyboardType="number-pad"
                      maxLength={3}
                      value={pax.age}
                      containerStyle={styles.flex}
                      onChangeText={(text) =>
                        setPaxForms((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, age: text } : item))
                        )
                      }
                    />
                    <AppInput
                      label={t('seatSelection.idLast4Label')}
                      keyboardType="number-pad"
                      maxLength={4}
                      value={pax.idLast4}
                      containerStyle={styles.flex}
                      onChangeText={(text) =>
                        setPaxForms((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, idLast4: text } : item))
                        )
                      }
                    />
                  </View>

                  <View style={styles.genderRow}>
                    {(['MALE', 'FEMALE', 'OTHER'] as const).map((g) => (
                      <Pressable
                        key={g}
                        onPress={() =>
                          setPaxForms((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, gender: g } : item))
                          )
                        }
                        style={[
                          styles.genderChip,
                          pax.gender === g && styles.genderChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.genderText,
                            pax.gender === g && styles.genderTextActive,
                          ]}
                        >
                          {t(`seatSelection.gender.${g}`)}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </AppCard>
              );
            })}
          </View>

          {/* Fare Breakdown */}
          <AppCard elevated style={styles.fareCard}>
            <Text style={styles.sectionTitle}>{t('seatSelection.fareSummaryTitle')}</Text>
            <View style={styles.fareLine}>
              <Text style={styles.fareLabel}>
                {t('seatSelection.baseFare', {
                  count: selectedSeatIds.length || passengerCount,
                })}
              </Text>
              <Text style={styles.fareVal}>{formatCurrencyInr(fareSummary.base)}</Text>
            </View>
            <View style={styles.fareLine}>
              <Text style={styles.fareLabel}>{t('seatSelection.platformFee')}</Text>
              <Text style={styles.fareVal}>{formatCurrencyInr(fareSummary.convenienceFee)}</Text>
            </View>
            <View style={styles.fareLine}>
              <Text style={styles.fareLabel}>{t('seatSelection.gst')}</Text>
              <Text style={styles.fareVal}>{formatCurrencyInr(fareSummary.gst)}</Text>
            </View>
            <View style={styles.fareDivider} />
            <View style={styles.fareLine}>
              <Text style={styles.fareTotalLabel}>{t('seatSelection.totalPayable')}</Text>
              <Text style={styles.fareTotalVal}>{formatCurrencyInr(fareSummary.total)}</Text>
            </View>
          </AppCard>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <AppButton
            title={t('seatSelection.confirmBtn', {
              amount: formatCurrencyInr(fareSummary.total),
            })}
            onPress={() => void handleConfirmBooking()}
            loading={submitting}
            disabled={selectedSeatIds.length !== passengerCount}
          />
        </>
      )}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xxxl,
    gap: SPACING.md,
  },
  mutedText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
  },
  coachTabs: {
    gap: SPACING.sm,
  },
  coachTab: {
    minWidth: 74,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  coachTabActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.elevated,
  },
  coachCode: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  coachCodeActive: {
    color: COLORS.accent,
  },
  coachClass: {
    fontSize: 10,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  coachAvail: {
    fontSize: 10,
    color: COLORS.accent,
    marginTop: 2,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendSwatch: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderWidth: 1,
  },
  legendText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  coachCard: {
    gap: SPACING.md,
  },
  coachNose: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingBottom: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  coachNoseText: {
    ...TYPOGRAPHY.micro,
    color: COLORS.textSecondary,
  },
  seatGrid: {
    gap: SPACING.sm,
  },
  seatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  rowLabel: {
    width: 20,
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  rowSeats: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  aisleGap: {
    width: 18,
  },
  seatBox: {
    width: 42,
    height: 40,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatAvailable: {
    backgroundColor: COLORS.bgSecondary,
    borderColor: COLORS.border,
  },
  seatSelected: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  seatOccupied: {
    backgroundColor: COLORS.border,
    borderColor: COLORS.controlBorder,
    opacity: 0.45,
  },
  seatNumText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  seatNumSelected: {
    color: COLORS.bg,
  },
  seatNumOccupied: {
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  formsSection: {
    gap: SPACING.md,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  paxCard: {
    gap: SPACING.md,
  },
  paxCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  paxCardTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  assignedSeatPill: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
    fontWeight: '700',
  },
  twoCol: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  genderRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  genderChip: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bgSecondary,
    alignItems: 'center',
  },
  genderChipActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentMuted,
  },
  genderText: {
    ...TYPOGRAPHY.micro,
    color: COLORS.textSecondary,
  },
  genderTextActive: {
    color: COLORS.accent,
  },
  fareCard: {
    gap: SPACING.sm,
  },
  fareLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fareLabel: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
  },
  fareVal: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
  },
  fareDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.xs,
  },
  fareTotalLabel: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  fareTotalVal: {
    ...TYPOGRAPHY.h1,
    color: COLORS.accent,
  },
  errorText: {
    ...TYPOGRAPHY.body,
    color: COLORS.error,
    textAlign: 'center',
  },
});
