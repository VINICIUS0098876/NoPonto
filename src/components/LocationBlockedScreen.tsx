import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useThemeMode } from '../hooks/useThemeMode';
import { radii, spacing, minHitArea } from '../theme/tokens';

interface Props {
  icon: keyof typeof Feather.glyphMap;
  title: string;
  message: string;
  settingsButtonLabel: string;
  onOpenSettings: () => void;
  onRetry: () => void;
}

export default function LocationBlockedScreen({
  icon,
  title,
  message,
  settingsButtonLabel,
  onOpenSettings,
  onRetry,
}: Props) {
  const { colors } = useThemeMode();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Feather name={icon} size={56} color={colors.warning} />
      <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
      <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>

      <Pressable style={[styles.primaryButton, { backgroundColor: colors.primary }]} onPress={onOpenSettings}>
        <Text style={styles.primaryButtonText}>{settingsButtonLabel}</Text>
      </Pressable>

      <Pressable style={styles.secondaryButton} onPress={onRetry}>
        <Text style={[styles.secondaryButtonText, { color: colors.primary }]}>
          Já resolvi, tentar de novo
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  title: { fontSize: 20, fontWeight: 'bold', textAlign: 'center', marginTop: spacing.lg, marginBottom: spacing.md },
  message: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: spacing.xxl },
  primaryButton: { paddingVertical: 14, paddingHorizontal: spacing.xxl, borderRadius: radii.input, width: '100%', alignItems: 'center', minHeight: minHitArea, justifyContent: 'center' },
  primaryButtonText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 16 },
  secondaryButton: { marginTop: spacing.lg, padding: spacing.sm, minHeight: minHitArea, justifyContent: 'center' },
  secondaryButtonText: { fontWeight: 'bold', fontSize: 14 },
});
