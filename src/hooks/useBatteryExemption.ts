import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState } from 'react-native';
import * as BatteryService from '../services/BatteryService';
import * as StorageService from '../services/StorageService';
import { logger } from '../utils/logger';

const PROMPT_SETTING = 'battery_exemption_prompted';

export interface UseBatteryExemptionResult {
  isBatteryRestricted: boolean;
  requestExemption: () => void;
}

// Pede a liberação uma única vez, quando o primeiro alarme é ativado (o momento em que o
// motivo fica claro). Depois disso, só o aviso na tela lembra o usuário.
export function useBatteryExemption(hasActiveAlarm: boolean): UseBatteryExemptionResult {
  const [isBatteryRestricted, setIsBatteryRestricted] = useState(false);

  const refresh = useCallback(() => {
    BatteryService.isBatteryRestricted()
      .then(setIsBatteryRestricted)
      .catch((e) => logger.log('Erro ao consultar restrição de bateria:', e));
  }, []);

  const requestExemption = useCallback(() => {
    BatteryService.requestBatteryExemption()
      .then(refresh)
      .catch((e) => logger.log('Erro ao pedir liberação de bateria:', e));
  }, [refresh]);

  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  useEffect(() => {
    if (!hasActiveAlarm || !isBatteryRestricted || StorageService.getSetting(PROMPT_SETTING)) return;
    StorageService.setSetting(PROMPT_SETTING, '1');
    Alert.alert(
      'Garanta que o alarme toque',
      'Pra economizar bateria, o Android pode pausar o NoPonto com a tela bloqueada. Permita que ele funcione em segundo plano pra não perder seu ponto.',
      [
        { text: 'Agora não', style: 'cancel' },
        { text: 'Continuar', onPress: requestExemption },
      ]
    );
  }, [hasActiveAlarm, isBatteryRestricted, requestExemption]);

  return { isBatteryRestricted, requestExemption };
}
