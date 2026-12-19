import * as TaskManager from 'expo-task-manager';
import type { LocationObject } from 'expo-location';
import { LOCATION_TASK_NAME } from './GeolocationService';
import * as AlarmService from './AlarmService';
import * as ScheduleService from './ScheduleService';
import { logger } from '../utils/logger';

// Importado no index.ts: a task precisa existir no escopo global mesmo quando o Android
// recria o processo em segundo plano, sem montar nenhuma tela.
TaskManager.defineTask<{ locations?: LocationObject[] }>(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error) {
    logger.warn('Erro na task de localização:', error.message);
    return;
  }

  try {
    const positions = (data?.locations ?? []).map(({ coords }) => coords);
    const hasNewAlarm = ScheduleService.activateDueSchedules().length > 0;

    // Com a tela apagada o Android entrega as posições em lote: todas precisam ser checadas,
    // não só a primeira (que é a mais antiga). Já um alarme recém-ativado pelo horário só
    // vale pra posição atual, não pras anteriores à ativação.
    await AlarmService.processPositions(hasNewAlarm ? positions.slice(-1) : positions);
  } catch (e) {
    logger.warn('Erro ao processar localização em segundo plano:', (e as Error).message);
  }
});
