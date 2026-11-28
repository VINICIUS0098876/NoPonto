import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ColorTokens, ThemeMode, getColors } from '../theme/tokens';
import * as StorageService from '../services/StorageService';
import { logger } from '../utils/logger';

const THEME_PREFERENCE_KEY = 'theme_preference';

function getDefaultModeFromClock(): ThemeMode {
  const currentHour = new Date().getHours();
  const isNightTime = currentHour >= 18 || currentHour < 6;
  return isNightTime ? 'dark' : 'light';
}

export interface ThemeModeResult {
  isNightTime: boolean;
  mode: ThemeMode;
  colors: ColorTokens;
  toggleMode: () => void;
}

const ThemeModeContext = createContext<ThemeModeResult | null>(null);

export function ThemeModeProvider({ children }: { children: React.ReactNode }) {
  // O horário noturno continua sendo o padrão inicial — a preferência salva
  // (se existir) só é aplicada depois, assim que o banco responde.
  const [mode, setMode] = useState<ThemeMode>(getDefaultModeFromClock);

  useEffect(() => {
    try {
      const saved = StorageService.getSetting(THEME_PREFERENCE_KEY);
      if (saved === 'dark' || saved === 'light') {
        setMode(saved);
      }
    } catch (e) {
      logger.log('Erro ao carregar preferência de tema salva:', e);
    }
  }, []);

  const toggleMode = useCallback(() => {
    setMode((current) => {
      const next: ThemeMode = current === 'dark' ? 'light' : 'dark';
      try {
        StorageService.setSetting(THEME_PREFERENCE_KEY, next);
      } catch (e) {
        logger.log('Erro ao salvar preferência de tema:', e);
      }
      return next;
    });
  }, []);

  const value: ThemeModeResult = {
    isNightTime: mode === 'dark',
    mode,
    colors: getColors(mode),
    toggleMode,
  };

  return <ThemeModeContext.Provider value={value}>{children}</ThemeModeContext.Provider>;
}

export function useThemeMode(): ThemeModeResult {
  const context = useContext(ThemeModeContext);
  if (!context) {
    throw new Error('useThemeMode precisa ser usado dentro de um ThemeModeProvider');
  }
  return context;
}
