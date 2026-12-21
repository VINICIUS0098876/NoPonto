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
    ScheduleService.activateDueSchedules();

    // Com a tela apagada o Android entrega as posições em lote: todas precisam ser checadas,
    // não só a primeira (que é a mais antiga). As medidas antes de um alarme ser ligado (ex.:
    // um agendamento que acabou de ativar) são descartadas pelo próprio processPositions.
    await AlarmService.processPositions(data?.locations ?? []);
  } catch (e) {
    logger.warn('Erro ao processar localização em segundo plano:', (e as Error).message);
  }
});
