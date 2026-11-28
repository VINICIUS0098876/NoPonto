import React, { useEffect } from 'react';
import { View, Text, Pressable, StyleSheet, BackHandler } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { useThemeMode } from '../hooks/useThemeMode';
import { radii, spacing, minHitArea } from '../theme/tokens';

export interface AlarmTarget {
  id: number;
  title: string;
}

interface Props {
  target: AlarmTarget;
  onStop: () => void;
}

export default function AlarmScreen({ target, onStop }: Props) {
  const { colors } = useThemeMode();

  useEffect(() => {
    // Impede que o botão físico de voltar do Android feche a tela sem desligar o alarme.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Ionicons name="bus-outline" size={64} color={colors.danger} />
      <Text style={[styles.wakeUpText, { color: colors.danger }]}>ACORDA!</Text>
      <Text style={[styles.destinationText, { color: colors.textPrimary }]}>
        Chegou em: {target.title}
      </Text>

      <Pressable style={[styles.stopButton, { backgroundColor: colors.danger }]} onPress={onStop}>
        <Feather name="bell-off" size={36} color="#FFFFFF" />
        <Text style={styles.stopButtonText}>DESLIGAR ALARME</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  wakeUpText: { fontSize: 32, fontWeight: 'bold', marginTop: spacing.lg },
  destinationText: { fontSize: 18, textAlign: 'center', marginTop: spacing.sm, marginBottom: spacing.xxl * 1.5 },
  stopButton: {
    width: '100%',
    paddingVertical: 28,
    borderRadius: radii.sheet,
    alignItems: 'center',
    minHeight: minHitArea,
  },
  stopButtonText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 22, marginTop: spacing.sm, letterSpacing: 1 },
});
