import * as Haptics from 'expo-haptics';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface AppButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
  compact?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const AppButton: React.FC<AppButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  icon,
  style,
  compact = false,
}) => {
  const scale = useSharedValue(1);
  const isDisabled = disabled || loading;

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    if (isDisabled) return;
    scale.value = withSpring(0.97, { damping: 16, stiffness: 280 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 16, stiffness: 280 });
  };

  const handlePress = () => {
    if (isDisabled) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  };

  const bgStyle =
    variant === 'primary'
      ? styles.primaryBg
      : variant === 'secondary'
      ? styles.secondaryBg
      : variant === 'danger'
      ? styles.dangerBg
      : styles.ghostBg;

  const textStyle =
    variant === 'primary'
      ? styles.primaryText
      : variant === 'danger'
      ? styles.dangerText
      : styles.secondaryText;

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={isDisabled}
      style={[
        styles.base,
        compact ? styles.compact : styles.regular,
        bgStyle,
        isDisabled && styles.disabled,
        animStyle,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' ? COLORS.bg : COLORS.accent}
        />
      ) : (
        <>
          {icon}
          <Text style={[styles.label, textStyle]}>{title}</Text>
        </>
      )}
    </AnimatedPressable>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    borderRadius: RADII.md,
  },
  regular: {
    minHeight: 48,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  compact: {
    minHeight: 38,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  primaryBg: {
    backgroundColor: COLORS.accent,
  },
  secondaryBg: {
    backgroundColor: COLORS.elevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  ghostBg: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  dangerBg: {
    backgroundColor: COLORS.errorMuted,
    borderWidth: 1,
    borderColor: COLORS.error,
  },
  disabled: {
    opacity: 0.45,
  },
  label: {
    ...TYPOGRAPHY.h3,
  },
  primaryText: {
    color: COLORS.bg,
    fontWeight: '700',
  },
  secondaryText: {
    color: COLORS.textPrimary,
  },
  dangerText: {
    color: COLORS.error,
  },
});
