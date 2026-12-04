import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StatusBadge } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { AccessibilityPrefs, LanguageCode, NotificationPrefs } from '../types/models';

type ProfileNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'ProfileTab'>,
  NativeStackNavigationProp<RootStackParamList>
>;

const LANG_OPTIONS: Array<{ code: LanguageCode; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'gu', label: 'ગુજરાતી' },
  { code: 'mr', label: 'मराठी' },
];

export const ProfileSettingsScreen: React.FC = () => {
  const navigation = useNavigation<ProfileNav>();
  const { user, language, setLanguage, updatePreferences, signOut, unreadCount } = useApp();
  const [saving, setSaving] = useState(false);

  const toggleNotif = async (key: keyof NotificationPrefs, val: boolean) => {
    setSaving(true);
    try {
      await updatePreferences({ notificationPrefs: { [key]: val } });
    } catch (e) {
      Alert.alert('Save Failed', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const toggleAccess = async (key: keyof AccessibilityPrefs, val: boolean) => {
    setSaving(true);
    try {
      await updatePreferences({ accessibilityPrefs: { [key]: val } });
    } catch (e) {
      Alert.alert('Save Failed', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer
      title="Profile & Settings"
      subtitle="Passenger Preferences & Support"
    >
      {/* Profile Identity */}
      <AppCard highlighted>
        <View style={styles.profileRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(user?.fullName || 'P').charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.name}>{user?.fullName || 'Passenger'}</Text>
            <Text style={styles.email}>
              {user?.email || (user?.isGuest ? 'Guest Corridor Session' : 'MAHSR Passenger')}
            </Text>
          </View>
          <StatusBadge label={user?.isGuest ? 'GUEST' : 'VERIFIED'} />
        </View>

        <View style={styles.quickLinks}>
          <AppButton
            title="My Tickets"
            variant="secondary"
            compact
            style={styles.flex}
            onPress={() => navigation.navigate('TicketsTab')}
          />
          <AppButton
            title={`Alerts (${unreadCount})`}
            variant="ghost"
            compact
            style={styles.flex}
            onPress={() => navigation.navigate('NotificationCentre')}
          />
        </View>
      </AppCard>

      {/* Language Preference */}
      <AppCard>
        <Text style={styles.cardHeading}>Language Preference</Text>
        <View style={styles.langRow}>
          {LANG_OPTIONS.map((l) => {
            const active = language === l.code;
            return (
              <Pressable
                key={l.code}
                onPress={() => void setLanguage(l.code)}
                style={[styles.langChip, active && styles.langChipActive]}
              >
                <Text style={[styles.langText, active && styles.langTextActive]}>{l.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </AppCard>

      {/* Notification Preferences */}
      <AppCard>
        <Text style={styles.cardHeading}>Notification Preferences</Text>
        {(
          [
            { key: 'departureReminder', label: 'Train Departure Reminders' },
            { key: 'boardingAlerts', label: 'Boarding Gate Open Alerts' },
            { key: 'platformChanges', label: 'Platform Change Alerts' },
            { key: 'delayAlerts', label: 'Delay & ETA Updates' },
            { key: 'arrivalAlerts', label: 'Destination Approaching & Arrival' },
          ] as Array<{ key: keyof NotificationPrefs; label: string }>
        ).map((item) => (
          <View key={item.key} style={styles.switchRow}>
            <Text style={styles.switchLabel}>{item.label}</Text>
            <Switch
              disabled={saving}
              value={Boolean(user?.notificationPrefs?.[item.key])}
              onValueChange={(v) => void toggleNotif(item.key, v)}
              trackColor={{ false: COLORS.border, true: COLORS.accentMuted }}
              thumbColor={user?.notificationPrefs?.[item.key] ? COLORS.accent : COLORS.textSecondary}
            />
          </View>
        ))}
      </AppCard>

      {/* Accessibility Preferences */}
      <AppCard>
        <Text style={styles.cardHeading}>Accessibility Preferences</Text>
        {(
          [
            { key: 'wheelchairAssistance', label: 'Default Wheelchair Assistance' },
            { key: 'stepFreeRouteOnly', label: 'Step-Free Lift Routes Only' },
            { key: 'visualHighContrast', label: 'High Contrast Wayfinding Labels' },
            { key: 'audioGuidance', label: 'Audio Boarding Announcements' },
          ] as Array<{ key: keyof AccessibilityPrefs; label: string }>
        ).map((item) => (
          <View key={item.key} style={styles.switchRow}>
            <Text style={styles.switchLabel}>{item.label}</Text>
            <Switch
              disabled={saving}
              value={Boolean(user?.accessibilityPrefs?.[item.key])}
              onValueChange={(v) => void toggleAccess(item.key, v)}
              trackColor={{ false: COLORS.border, true: COLORS.accentMuted }}
              thumbColor={user?.accessibilityPrefs?.[item.key] ? COLORS.accent : COLORS.textSecondary}
            />
          </View>
        ))}
      </AppCard>

      {/* Help & About */}
      <AppCard>
        <Pressable
          onPress={() =>
            Alert.alert(
              'MAHSR Passenger Assistance',
              'For station wheelchair escorts, lost baggage, or platform guidance along the 12-station Mumbai–Ahmedabad corridor, tap "Request Assistance" in Station Navigation or contact Station Control Desk.'
            )
          }
          style={styles.menuRow}
        >
          <Ionicons name="help-buoy-outline" size={20} color={COLORS.accent} />
          <Text style={styles.menuLabel}>Help & Station Assistance</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
        </Pressable>

        <Pressable
          onPress={() =>
            Alert.alert(
              'About MAHSR Connect',
              'MAHSR Connect v1.0.0\nNavUtkarsh × Leo Hackathon 2026\n\nExclusive digital passenger platform for the Mumbai–Ahmedabad High-Speed Rail corridor. All timetables, fares, and station maps shown are illustrative demonstration prototypes.'
            )
          }
          style={[styles.menuRow, styles.menuLast]}
        >
          <Ionicons name="information-circle-outline" size={20} color={COLORS.info} />
          <Text style={styles.menuLabel}>About MAHSR Connect</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
        </Pressable>
      </AppCard>

      <AppButton
        title="Sign Out"
        variant="danger"
        onPress={() => void signOut()}
        icon={<Ionicons name="log-out-outline" size={18} color={COLORS.error} />}
      />
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.bg,
  },
  name: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  email: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  quickLinks: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
  },
  cardHeading: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  langRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  langChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.md,
    backgroundColor: COLORS.bgSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  langChipActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentMuted,
  },
  langText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  langTextActive: {
    color: COLORS.accent,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  switchLabel: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    flex: 1,
    paddingRight: SPACING.md,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  menuLast: {
    borderBottomWidth: 0,
  },
  menuLabel: {
    ...TYPOGRAPHY.bodyMedium,
    color: COLORS.textPrimary,
    flex: 1,
  },
});
