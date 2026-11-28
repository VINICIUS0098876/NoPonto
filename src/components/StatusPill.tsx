import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useThemeMode } from '../hooks/useThemeMode';
import { radii, spacing, tabularNums } from '../theme/tokens';

export type StatusPillState = 'monitoring' | 'warning' | 'idle';

interface StatusPillProps {
  state: StatusPillState;
  label: string;
  onPress?: () => void;
}

export default function StatusPill({ state, label, onPress }: StatusPillProps) {
  const { colors } = useThemeMode();
  const dotColor = state === 'monitoring' ? colors.active : state === 'warning' ? colors.warning : colors.textSecondary;

  const content = (
    <View style={[styles.container, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <Text style={[styles.label, tabularNums, { color: colors.textPrimary }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignSelf: 'center',
    maxWidth: '90%',
  },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: spacing.sm },
  label: { fontSize: 13, fontWeight: '600' },
});
