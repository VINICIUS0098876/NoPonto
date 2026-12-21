import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import AlarmPlayer from '../../modules/alarm-player';
import { logger } from '../utils/logger';

// O Android não avisa o app quando o volume muda; com o app aberto, uma leitura a cada
// poucos segundos é barata e pega o ajuste feito pelos botões do aparelho.
const POLL_INTERVAL_MS = 3000;

function readIsMuted(): boolean {
  if (!AlarmPlayer) return false;
  try {
    return AlarmPlayer.getAlarmVolume() === 0;
  } catch (error) {
    logger.warn('Não foi possível ler o volume de alarme:', (error as Error).message);
    return false;
  }
}

// Volume de alarme no zero silencia o alarme (o som do app e o da notificação).
export function useAlarmVolume(enabled: boolean) {
  const [isAlarmVolumeMuted, setIsAlarmVolumeMuted] = useState(false);

  useEffect(() => {
    if (!enabled || !AlarmPlayer) {
      setIsAlarmVolumeMuted(false);
      return;
    }
    const check = () => setIsAlarmVolumeMuted(readIsMuted());
    check();
    let interval: ReturnType<typeof setInterval> | null = AppState.currentState === 'active'
      ? setInterval(check, POLL_INTERVAL_MS)
      : null;
    const subscription = AppState.addEventListener('change', (state) => {
      if (interval) clearInterval(interval);
      interval = null;
      if (state === 'active') {
        check();
        interval = setInterval(check, POLL_INTERVAL_MS);
      }
    });
    return () => {
      if (interval) clearInterval(interval);
      subscription.remove();
    };
  }, [enabled]);

  const showAlarmVolumeControl = useCallback(() => {
    try {
      AlarmPlayer?.showAlarmVolumeControl();
    } catch (error) {
      logger.warn('Não foi possível abrir o controle de volume:', (error as Error).message);
    }
  }, []);

  return { isAlarmVolumeMuted, showAlarmVolumeControl };
}
