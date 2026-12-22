import { AppState } from 'react-native';
import type { LocationObject } from 'expo-location';
import * as GeolocationService from './GeolocationService';
import * as AlarmService from './AlarmService';
import * as ScheduleService from './ScheduleService';
import * as StorageService from './StorageService';
import { logger } from '../utils/logger';

// Vive fora do React, de propósito. Ao fechar o app nos recentes, o Android destrói a tela e o
// React desmonta o App (os efeitos dos hooks rodam a limpeza), mas o motor JS continua vivo
// enquanto o foreground service segura o processo. O GPS e a checagem do alarme não podem
// depender de componente montado.

type PositionListener = (location: LocationObject) => void;

const IDLE_CHECK_INTERVAL_MS = 30 * 1000;

const listeners = new Set<PositionListener>();
let lastIdleCheck = 0;

export const positionWatcher = GeolocationService.createPositionWatcher(handlePositions);

function handlePositions(locations: LocationObject[]) {
  const latest = locations[locations.length - 1];
  listeners.forEach((listener) => {
    try { listener(latest); } catch (e) { logger.log('Erro num ouvinte de posição:', e); }
  });

  try {
    if (ScheduleService.activateDueSchedules().length > 0) {
      positionWatcher.setProfile('precise').catch((e) => logger.log('Erro ao aumentar a precisão:', e));
    }
  } catch (e) { logger.log('Erro ao checar agendamentos:', e); }

  AlarmService.processPositions(locations)
    .catch((e) => logger.log('Erro ao checar proximidade:', e))
    .finally(reduceWhenIdle);
}

// Com o app fora da tela, ninguém mais ajusta o perfil. Se não há mais nada pra monitorar
// (alarme desligado pela notificação, por exemplo), o GPS cai pro modo de espera ou para.
// Com o app aberto, quem decide é o useGpsStatus.
function reduceWhenIdle() {
  if (AppState.currentState === 'active') return;
  const now = Date.now();
  if (now - lastIdleCheck < IDLE_CHECK_INTERVAL_MS) return;
  lastIdleCheck = now;
  try {
    if (AlarmService.getRingingAlarm() !== null) return;
    const destinations = StorageService.getAllDestinations();
    if (destinations.some((dest) => dest.is_active === 1)) return;
    const hasSchedule = destinations.some((dest) => ScheduleService.parseSchedule(dest) !== null);
    positionWatcher.setProfile(hasSchedule ? 'standby' : null)
      .catch((e) => logger.log('Erro ao reduzir o rastreamento:', e));
  } catch (e) { logger.log('Erro ao checar se ainda há alarmes:', e); }
}

export function addPositionListener(listener: PositionListener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
