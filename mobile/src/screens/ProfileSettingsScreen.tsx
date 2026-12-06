import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { AppButton } from '../components/AppButton';
import { AppCard } from '../components/AppCard';
import { ScreenContainer } from '../components/ScreenContainer';
import { StatusBadge } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { LANGUAGE_META } from '../i18n';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { AccessibilityPrefs, NotificationPrefs } from '../types/models';

type ProfileNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'ProfileTab'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export const ProfileSettingsScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<ProfileNav>();
  const { user, language, setLanguage, updatePreferences, signOut, unreadCount } = useApp();
  const [saving, setSaving] = useState(false);

  const toggleNotif = async (key: keyof NotificationPrefs, val: boolean) => {
    setSaving(true);
    try {
      await updatePreferences({ notificationPrefs: { [key]: val } });
    } catch (e) {
      Alert.alert(t('profile.saveFailed'), (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const toggleAccess = async (key: keyof AccessibilityPrefs, val: boolean) => {
    setSaving(true);
    try {
      await updatePreferences({ accessibilityPrefs: { [key]: val } });
    } catch (e) {
      Alert.alert(t('profile.saveFailed'), (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const identityName =
    user?.isGuest || !user?.fullName ? t('common.passenger') : user.fullName;
  const identitySub =
    user?.phone ||
    user?.email ||
    (user?.isGuest ? t('profile.guestSession') : t('profile.mahsrPassenger'));

  return (
    <ScreenContainer
      title={t('profile.title')}
      subtitle={t('profile.subtitle')}
    >
      {/* Profile Identity */}
      <AppCard highlighted>
        <View style={styles.profileRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {identityName.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.name}>{identityName}</Text>
            <Text style={styles.email}>{identitySub}</Text>
          </View>
          <StatusBadge label={user?.isGuest ? t('common.guest') : t('common.verified')} />
        </View>

        <View style={styles.quickLinks}>
          <AppButton
            title={t('profile.myTicketsBtn')}
            variant="secondary"
            compact
            style={styles.flex}
            onPress={() => navigation.navigate('TicketsTab')}
          />
          <AppButton
            title={t('profile.alertsBtn', { count: unreadCount })}
            variant="ghost"
            compact
            style={styles.flex}
            onPress={() => navigation.navigate('NotificationCentre')}
          />
        </View>
      </AppCard>

      {/* Language Preference */}
      <AppCard>
        <Text style={styles.cardHeading}>{t('profile.languageHeading')}</Text>
        <View style={styles.langRow}>
          {LANGUAGE_META.map((l) => {
            const active = language === l.code;
            return (
              <Pressable
                key={l.code}
                onPress={() => void setLanguage(l.code)}
                style={[styles.langChip, active && styles.langChipActive]}
              >
                <Text style={[styles.langText, active && styles.langTextActive]}>
                  {l.nativeLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </AppCard>

      {/* Notification Preferences */}
      <AppCard>
        <Text style={styles.cardHeading}>{t('profile.notifHeading')}</Text>
        {(
          [
            { key: 'departureReminder', label: t('profile.notifOptions.departureReminder') },
            { key: 'boardingAlerts', label: t('profile.notifOptions.boardingAlerts') },
            { key: 'platformChanges', label: t('profile.notifOptions.platformChanges') },
            { key: 'delayAlerts', label: t('profile.notifOptions.delayAlerts') },
            { key: 'arrivalAlerts', label: t('profile.notifOptions.arrivalAlerts') },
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
        <Text style={styles.cardHeading}>{t('profile.accessHeading')}</Text>
        {(
          [
            { key: 'wheelchairAssistance', label: t('profile.accessOptions.wheelchairAssistance') },
            { key: 'stepFreeRouteOnly', label: t('profile.accessOptions.stepFreeRouteOnly') },
            { key: 'visualHighContrast', label: t('profile.accessOptions.visualHighContrast') },
            { key: 'audioGuidance', label: t('profile.accessOptions.audioGuidance') },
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
            Alert.alert(t('profile.helpTitle'), t('profile.helpBody'))
          }
          style={styles.menuRow}
        >
          <Ionicons name="help-buoy-outline" size={20} color={COLORS.accent} />
          <Text style={styles.menuLabel}>{t('profile.helpAssistance')}</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
        </Pressable>

        <Pressable
          onPress={() =>
            Alert.alert(t('profile.aboutTitle'), t('profile.aboutBody'))
          }
          style={[styles.menuRow, styles.menuLast]}
        >
          <View style={styles.aboutLogoWrap}>
            <Image
              source={require('../../assets/images/pravaha-logo.jpeg')}
              style={styles.aboutLogo}
              contentFit="contain"
            />
          </View>
          <Text style={styles.menuLabel}>{t('profile.aboutApp')}</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
        </Pressable>
      </AppCard>

      <AppButton
        title={t('profile.signOutBtn')}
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
    color: COLORS.onPrimary,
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
  aboutLogoWrap: {
    width: 48,
    height: 36,
    borderRadius: 8,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 5,
  },
  aboutLogo: {
    width: 36,
    height: 24,
  },
});
