import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface StatusBadgeProps {
  label: string;
  color?: string;
  backgroundColor?: string;
  pulse?: boolean;
  style?: ViewStyle;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  color = COLORS.accent,
  backgroundColor = COLORS.accentMuted,
  pulse = false,
  style,
}) => {
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor, borderColor: `${color}55` },
        style,
      ]}
    >
      {pulse ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
      <Text style={[styles.text, { color }]}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    ...TYPOGRAPHY.micro,
    textTransform: 'uppercase',
  },
});
