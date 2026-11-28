import React from 'react';
import { View, Text, ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useThemeMode } from '../hooks/useThemeMode';
import { radii, spacing, minHitArea } from '../theme/tokens';

interface SatelliteSearchScreenProps {
  timeoutReached: boolean;
  onRetry: () => void;
  onSkip: () => void;
}

export default function SatelliteSearchScreen({ timeoutReached, onRetry, onSkip }: SatelliteSearchScreenProps) {
  const { colors } = useThemeMode();

  return (
    <View style={[styles.container, { backgroundColor: colors.surfaceElevated }]}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={[styles.title, { color: colors.textPrimary }]}>Buscando satélites...</Text>

      {timeoutReached && (
        <>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Isso está demorando mais que o normal. Tente se mover para um local mais aberto.
          </Text>
          <Pressable onPress={onRetry} style={[styles.button, { backgroundColor: colors.primary }]}>
            <Feather name="refresh-cw" size={18} color="#FFFFFF" />
            <Text style={styles.buttonText}>Tentar Novamente</Text>
          </Pressable>
        </>
      )}

      <Pressable onPress={onSkip} style={[styles.button, { backgroundColor: colors.danger, marginTop: spacing.md }]}>
        <Feather name="map" size={18} color="#FFFFFF" />
        <Text style={styles.buttonText}>Pular e Abrir Mapa</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  title: { marginTop: spacing.md, fontWeight: 'bold', fontSize: 16 },
  hint: { marginTop: spacing.sm, fontSize: 12, textAlign: 'center', paddingHorizontal: spacing.lg },
  button: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    paddingHorizontal: spacing.lg, borderRadius: radii.input, marginTop: spacing.lg, minHeight: minHitArea,
  },
  buttonText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 15 },
});
