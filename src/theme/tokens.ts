export type ThemeMode = 'dark' | 'light';

export interface ColorTokens {
  background: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  primary: string;
  active: string;
  warning: string;
  danger: string;
  overlay: string;
}

const semantic = {
  primary: '#2563EB',
  active: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
};

export const darkColors: ColorTokens = {
  background: '#0B0F19',
  surface: '#151C2C',
  surfaceElevated: '#1E293B',
  border: '#232D42',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  overlay: 'rgba(0,0,0,0.6)',
  ...semantic,
};

export const lightColors: ColorTokens = {
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceElevated: '#F1F5F9',
  border: '#E2E8F0',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  overlay: 'rgba(15,23,42,0.5)',
  ...semantic,
};

export function getColors(mode: ThemeMode): ColorTokens {
  return mode === 'dark' ? darkColors : lightColors;
}

export const radii = {
  input: 8,
  chip: 8,
  card: 14,
  sheet: 24,
  pill: 999,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const tabularNums: { fontVariant: 'tabular-nums'[] } = { fontVariant: ['tabular-nums'] };

export const minHitArea = 48;

export const layout = {
  // Altura visível do MainBottomSheet recolhido; o mapa usa pra posicionar a
  // atribuição do MapTiler acima do painel.
  sheetCollapsedHeight: 150,
};

// Cores dos destinos desenhados no mapa — únicas nos dois modos, já que só o
// estilo vetorial do MapTiler muda entre claro/escuro.
export const mapMarkerColors = {
  selected: darkColors.warning,
  active: darkColors.active,
  inactive: '#94A3B8',
};
