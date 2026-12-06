import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { formatLocalizedNotification } from '../i18n/notificationFormatter';
import { COLORS, RADII, SHADOWS, SPACING, TYPOGRAPHY } from '../theme/tokens';

export const InAppAlertBanner: React.FC<{ onPress?: () => void }> = ({ onPress }) => {
  const { t } = useTranslation();
  const { bannerNotification, dismissBanner } = useApp();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!bannerNotification) return;
    const t = setTimeout(dismissBanner, 4500);
    return () => clearTimeout(t);
  }, [bannerNotification, dismissBanner]);

  if (!bannerNotification) return null;

  const formatted = formatLocalizedNotification(bannerNotification, t);

  return (
    <Animated.View
      entering={FadeInUp.duration(260)}
      exiting={FadeOutUp.duration(200)}
      style={[styles.wrapper, { top: insets.top + 8 }]}
    >
      <Pressable
        onPress={() => {
          dismissBanner();
          onPress?.();
        }}
        style={styles.banner}
      >
        <View style={styles.iconWrap}>
          <Ionicons name="notifications" size={18} color={COLORS.onPrimary} />
        </View>
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={1}>
            {formatted.title}
          </Text>
          <Text style={styles.message} numberOfLines={2}>
            {formatted.body}
          </Text>
        </View>
        <Pressable onPress={dismissBanner} hitSlop={10}>
          <Ionicons name="close" size={18} color={COLORS.textSecondary} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
    zIndex: 999,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.bg,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    padding: SPACING.md,
    ...SHADOWS.elevated,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  message: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
});
