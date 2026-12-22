import React from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useThemeMode } from '../hooks/useThemeMode';
import { radii, spacing, minHitArea } from '../theme/tokens';

interface Props {
  onContinue: () => void;
}

const REASONS = [
  {
    icon: 'navigation' as const,
    title: 'Localização precisa',
    body: 'Pra calcular a distância até o seu ponto. Com a localização aproximada, o erro é grande demais pro alarme.',
  },
  {
    icon: 'map-pin' as const,
    title: 'Monitoramento com a tela bloqueada',
    body: 'Com um alarme ligado, o app mostra uma notificação fixa e continua acompanhando sua posição com o celular no bolso. Sem alarmes, ele para.',
  },
  {
    icon: 'bell' as const,
    title: 'Notificações',
    body: 'Pra mostrar o alarme com o botão de desligar na tela bloqueada e lembrar dos alarmes agendados.',
  },
];

export default function PermissionPrimer({ onContinue }: Props) {
  const { colors } = useThemeMode();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Feather name="bell" size={48} color={colors.primary} />
      <Text style={[styles.title, { color: colors.textPrimary }]}>
        Pra funcionar direito, o app precisa de algumas permissões
      </Text>

      {REASONS.map((reason) => (
        <View key={reason.title} style={styles.reasonRow}>
          <Feather name={reason.icon} size={24} color={colors.primary} />
          <View style={styles.reasonTextContainer}>
            <Text style={[styles.reasonTitle, { color: colors.textPrimary }]}>{reason.title}</Text>
            <Text style={[styles.reasonBody, { color: colors.textSecondary }]}>{reason.body}</Text>
          </View>
        </View>
      ))}

      <Text style={[styles.footnote, { color: colors.textSecondary }]}>
        {Platform.OS === 'android'
          ? 'Na próxima tela, escolha "Durante o uso do app" e deixe "Precisa" selecionado.'
          : 'Na próxima tela, escolha "Permitir sempre" na localização pra garantir que o alarme funcione em segundo plano.'}
      </Text>

      <Pressable style={[styles.continueButton, { backgroundColor: colors.primary }]} onPress={onContinue}>
        <Text style={styles.continueButtonText}>Entendi, continuar</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  title: { fontSize: 18, fontWeight: 'bold', textAlign: 'center', marginTop: spacing.lg, marginBottom: spacing.xl },
  reasonRow: { flexDirection: 'row', alignItems: 'flex-start', width: '100%', marginBottom: spacing.lg },
  reasonTextContainer: { flex: 1, marginLeft: spacing.md },
  reasonTitle: { fontSize: 15, fontWeight: 'bold' },
  reasonBody: { fontSize: 13, marginTop: 2, lineHeight: 18 },
  footnote: { fontSize: 12, textAlign: 'center', marginTop: spacing.sm, marginBottom: spacing.xl, fontStyle: 'italic' },
  continueButton: { paddingVertical: 14, paddingHorizontal: spacing.xxl, borderRadius: radii.input, width: '100%', alignItems: 'center', minHeight: minHitArea, justifyContent: 'center' },
  continueButtonText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 16 },
});
