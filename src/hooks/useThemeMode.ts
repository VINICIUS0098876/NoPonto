import { ColorTokens, ThemeMode, getColors } from '../theme/tokens';

export interface ThemeModeResult {
  isNightTime: boolean;
  mode: ThemeMode;
  colors: ColorTokens;
}

export function useThemeMode(): ThemeModeResult {
  const currentHour = new Date().getHours();
  const isNightTime = currentHour >= 18 || currentHour < 6;
  const mode: ThemeMode = isNightTime ? 'dark' : 'light';
  return { isNightTime, mode, colors: getColors(mode) };
}
