import React from 'react';
import { View, Text, StyleSheet, Switch } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useThemeMode } from '../hooks/useThemeMode';
import { radii, spacing } from '../theme/tokens';
import IconButton from './IconButton';

interface Props {
  title: string;
  radius_meters: number;
  sound_enabled: number;
  vibration_enabled: number;
  is_active: number;
  onToggle: () => void;
  onDelete: () => void;
  onShare: () => void;
}

export default function DestinationCard({ title, radius_meters, sound_enabled, vibration_enabled, is_active, onToggle, onDelete, onShare }: Props) {
  const { colors } = useThemeMode();
  const isActive = is_active === 1;
  // Quando inativo, o card inteiro ganha opacity 0.6 (cardInactive) — usar
  // textSecondary nesse estado deixava os ícones quase invisíveis no fundo
  // escuro (a opacidade do card multiplica em cima da própria cor já clara).
  // textPrimary compensa essa multiplicação e mantém o contraste adequado.
  const iconColor = isActive ? colors.textSecondary : colors.textPrimary;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, !isActive && styles.cardInactive]}>
      <View style={styles.infoContainer}>
        <Text
          style={[
            styles.title,
            { color: colors.textPrimary },
            !isActive && { color: colors.textSecondary, textDecorationLine: 'line-through' },
          ]}
        >
          {title}
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Raio: {radius_meters}m</Text>
        <View style={styles.iconsRow}>
          {sound_enabled === 1 && <Feather name="volume-2" size={16} color={iconColor} />}
          {vibration_enabled === 1 && <Feather name="activity" size={16} color={iconColor} style={styles.secondIcon} />}
        </View>
      </View>

      <View style={styles.actionsContainer}>
        <Switch value={isActive} onValueChange={onToggle} trackColor={{ false: colors.border, true: colors.primary }} />
        <IconButton icon="share-2" onPress={onShare} accessibilityLabel="Compartilhar ponto" variant="ghost" color={colors.primary} size={40} />
        <IconButton icon="trash-2" onPress={onDelete} accessibilityLabel="Excluir ponto" variant="ghost" color={colors.danger} size={40} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    padding: spacing.lg,
    borderRadius: radii.card,
    borderWidth: 1,
    marginBottom: spacing.md,
    alignItems: 'center',
  },
  cardInactive: { opacity: 0.6 },
  infoContainer: { flex: 1 },
  title: { fontSize: 16, fontWeight: 'bold' },
  subtitle: { fontSize: 13, marginTop: 2 },
  iconsRow: { flexDirection: 'row', marginTop: spacing.sm },
  secondIcon: { marginLeft: spacing.sm },
  actionsContainer: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
