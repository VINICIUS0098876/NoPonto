import React from 'react';
import { Pressable, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { useThemeMode } from '../hooks/useThemeMode';
import { minHitArea } from '../theme/tokens';

export type IconLibrary = 'feather' | 'ionicons';
export type IconButtonVariant = 'filled' | 'outline' | 'ghost';

interface IconButtonProps {
  icon: string;
  iconLibrary?: IconLibrary;
  onPress: () => void;
  accessibilityLabel: string;
  size?: number;
  variant?: IconButtonVariant;
  color?: string;
  backgroundColor?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export default function IconButton({
  icon,
  iconLibrary = 'feather',
  onPress,
  accessibilityLabel,
  size = 48,
  variant = 'filled',
  color,
  backgroundColor,
  disabled,
  style,
}: IconButtonProps) {
  const { colors } = useThemeMode();
  const IconComponent = iconLibrary === 'ionicons' ? Ionicons : Feather;

  const resolvedColor = color ?? (variant === 'filled' ? '#FFFFFF' : colors.primary);
  const resolvedBackground = backgroundColor ?? (variant === 'filled' ? colors.primary : 'transparent');
  const hitSlopAmount = Math.max(0, Math.ceil((minHitArea - size) / 2));

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={hitSlopAmount}
      style={({ pressed }) => [
        styles.button,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: resolvedBackground,
          borderWidth: variant === 'outline' ? 1 : 0,
          borderColor: colors.border,
          opacity: pressed ? 0.7 : disabled ? 0.4 : 1,
        },
        style,
      ]}
    >
      <IconComponent name={icon as never} size={Math.round(size * 0.5)} color={resolvedColor} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center' },
});
