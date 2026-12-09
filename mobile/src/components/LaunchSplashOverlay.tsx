import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

/**
 * Full-screen edge-to-edge MAHSR Connect launch transition shown strictly while
 * hydrating the persisted session, fading immediately once ready.
 */
export const LaunchSplashOverlay: React.FC = () => {
  const { isHydrating } = useApp();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(true);

  const overlayOpacity = useSharedValue(1);
  const heroScale = useSharedValue(1.03);

  useEffect(() => {
    heroScale.value = withTiming(1, {
      duration: 500,
      easing: Easing.out(Easing.cubic),
    });
  }, [heroScale]);

  useEffect(() => {
    if (isHydrating) return;

    overlayOpacity.value = withTiming(0, {
      duration: 280,
      easing: Easing.out(Easing.cubic),
    });

    const hideTimer = setTimeout(() => {
      setVisible(false);
    }, 300);

    return () => clearTimeout(hideTimer);
  }, [isHydrating, overlayOpacity]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const heroImageStyle = useAnimatedStyle(() => ({
    transform: [{ scale: heroScale.value }],
  }));

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents={isHydrating ? 'auto' : 'none'}
      style={[styles.overlay, containerStyle]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, heroImageStyle]}>
        <Image
          source={require('../../assets/images/bullet-train-hero-portrait.jpg')}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition="center"
        />
      </Animated.View>

      <LinearGradient
        colors={[
          'rgba(255, 255, 255, 0.35)',
          'rgba(255, 255, 255, 0.25)',
          'rgba(255, 255, 255, 0.78)',
          'rgba(255, 255, 255, 0.96)',
        ]}
        locations={[0, 0.42, 0.76, 1]}
        style={StyleSheet.absoluteFill}
      />

      <View
        style={[
          styles.brandBlock,
          { paddingBottom: Math.max(insets.bottom, 24) + SPACING.xxl },
        ]}
      >
        <View style={styles.corridorPill}>
          <View style={styles.corridorDot} />
          <Text style={styles.corridorText}>{t('splash.corridorBadge')}</Text>
        </View>
        <Text style={styles.brandTitle}>{t('splash.title')}</Text>
        <Text style={styles.brandSubtitle}>{t('splash.subtitle')}</Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.bg,
    zIndex: 999,
    justifyContent: 'flex-end',
  },
  brandBlock: {
    alignItems: 'center',
    paddingHorizontal: SPACING.xxl,
  },
  corridorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    marginBottom: SPACING.md,
  },
  corridorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.accent,
  },
  corridorText: {
    ...TYPOGRAPHY.micro,
    color: COLORS.accent,
    letterSpacing: 1.1,
  },
  brandTitle: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: 2,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  brandSubtitle: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    marginTop: 6,
    textAlign: 'center',
  },
});
