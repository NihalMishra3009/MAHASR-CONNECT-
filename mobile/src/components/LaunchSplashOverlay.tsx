import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useApp } from '../context/AppContext';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

/**
 * Full-screen MAHSR Connect launch splash displaying the flagship bullet train,
 * brand mark, and animated corridor progress with a smooth fade-to-home transition.
 */
export const LaunchSplashOverlay: React.FC = () => {
  const { isHydrating } = useApp();
  const [visible, setVisible] = useState(true);
  const [minDelayElapsed, setMinDelayElapsed] = useState(false);

  const overlayOpacity = useSharedValue(1);
  const heroScale = useSharedValue(1.06);
  const logoOpacity = useSharedValue(0);
  const logoTranslateY = useSharedValue(12);
  const streakX = useSharedValue(-110);

  useEffect(() => {
    heroScale.value = withTiming(1, { duration: 1500, easing: Easing.out(Easing.cubic) });
    logoOpacity.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) });
    logoTranslateY.value = withTiming(0, { duration: 520, easing: Easing.out(Easing.cubic) });
    streakX.value = withRepeat(
      withSequence(
        withTiming(260, { duration: 1050, easing: Easing.inOut(Easing.cubic) }),
        withTiming(-110, { duration: 0 })
      ),
      -1,
      false
    );

    const minTimer = setTimeout(() => {
      setMinDelayElapsed(true);
    }, 1350);

    return () => clearTimeout(minTimer);
  }, [heroScale, logoOpacity, logoTranslateY, streakX]);

  useEffect(() => {
    if (!minDelayElapsed || isHydrating) return;

    overlayOpacity.value = withTiming(0, {
      duration: 420,
      easing: Easing.out(Easing.cubic),
    });

    const hideTimer = setTimeout(() => {
      setVisible(false);
    }, 440);

    return () => clearTimeout(hideTimer);
  }, [minDelayElapsed, isHydrating, overlayOpacity]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const heroImageStyle = useAnimatedStyle(() => ({
    transform: [{ scale: heroScale.value }],
  }));

  const brandStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ translateY: logoTranslateY.value }],
  }));

  const streakStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: streakX.value }],
  }));

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents={minDelayElapsed && !isHydrating ? 'none' : 'auto'}
      style={[styles.overlay, containerStyle]}
    >
      <Animated.View style={[styles.heroBackdrop, heroImageStyle]}>
        <Image
          source={require('../../assets/images/bullet-train-hero.jpg')}
          style={styles.heroImage}
          contentFit="cover"
        />
      </Animated.View>

      <LinearGradient
        colors={['rgba(9,14,22,0.28)', 'rgba(9,14,22,0.72)', 'rgba(9,14,22,0.96)', COLORS.bg]}
        locations={[0, 0.42, 0.72, 1]}
        style={StyleSheet.absoluteFill}
      />

      <Animated.View style={[styles.brandBlock, brandStyle]}>
        <View style={styles.logoFrame}>
          <Image
            source={require('../../assets/splash-icon.png')}
            style={styles.logoImage}
            contentFit="contain"
          />
        </View>

        <View style={styles.corridorPill}>
          <View style={styles.corridorDot} />
          <Text style={styles.corridorText}>MUMBAI BKC ↔ SABARMATI • 508 KM</Text>
        </View>

        <Text style={styles.brandTitle}>MAHSR CONNECT</Text>
        <Text style={styles.brandSubtitle}>Mumbai–Ahmedabad High-Speed Rail</Text>

        <View style={styles.trackContainer}>
          <View style={styles.trackBase} />
          <Animated.View style={[styles.trainPulse, streakStyle]} />
        </View>
        <Text style={styles.statusLabel}>Preparing High-Speed Corridor…</Text>
      </Animated.View>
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
  heroBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '66%',
    overflow: 'hidden',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  brandBlock: {
    alignItems: 'center',
    paddingHorizontal: SPACING.xxl,
    paddingBottom: 68,
  },
  logoFrame: {
    width: 88,
    height: 88,
    borderRadius: 24,
    backgroundColor: 'rgba(20, 35, 51, 0.88)',
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  logoImage: {
    width: 68,
    height: 68,
  },
  corridorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(9, 14, 22, 0.85)',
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
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 1.8,
    color: COLORS.textPrimary,
  },
  brandSubtitle: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    marginTop: 6,
  },
  trackContainer: {
    width: 240,
    height: 4,
    backgroundColor: COLORS.bgSecondary,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: SPACING.xl,
  },
  trackBase: {
    ...StyleSheet.absoluteFill,
    backgroundColor: COLORS.border,
  },
  trainPulse: {
    width: 92,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.accent,
  },
  statusLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    marginTop: SPACING.sm + 4,
  },
});
