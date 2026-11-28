import React, { useEffect } from 'react';
import { View, Text, Pressable, StyleSheet, BackHandler } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { useThemeMode } from '../hooks/useThemeMode';
import { radii, spacing, minHitArea } from '../theme/tokens';

export interface AlarmTarget {
  id: number;
  title: string;
  contactPhone?: string | null;
  contactMessage?: string | null;
}

interface Props {
  target: AlarmTarget;
  onStop: () => void;
  onNotifyWhatsApp: () => void;
}

export default function AlarmScreen({ target, onStop, onNotifyWhatsApp }: Props) {
  const { colors } = useThemeMode();

  useEffect(() => {
    // Impede que o botão físico de voltar do Android feche a tela sem desligar o alarme.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, []);

  const hasContact = !!target.contactPhone && target.contactPhone.trim() !== '';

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

      {hasContact && (
        <Pressable style={[styles.whatsappButton, { backgroundColor: colors.active }]} onPress={onNotifyWhatsApp}>
          <Ionicons name="logo-whatsapp" size={24} color="#FFFFFF" />
          <Text style={styles.whatsappButtonText}>Avisar no WhatsApp</Text>
        </Pressable>
      )}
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
  whatsappButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.card,
    marginTop: spacing.lg,
    width: '100%',
    minHeight: minHitArea,
  },
  whatsappButtonText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 16, marginLeft: spacing.sm },
});
