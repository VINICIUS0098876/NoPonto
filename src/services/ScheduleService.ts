import { Destination } from '../types';
import * as StorageService from './StorageService';

// Se o app só voltar a rodar depois do horário (celular sem sinal, processo encerrado), ainda
// ativa o alarme dentro desta janela. Depois disso a viagem provavelmente já passou.
const CATCH_UP_WINDOW_MS = 2 * 60 * 60 * 1000;

type Schedulable = Pick<Destination, 'schedule_days' | 'schedule_time'>;
type ActivationListener = (titles: string[]) => void;

export interface Schedule {
  days: number[]; // 0 = domingo, como em Date.getDay()
  hour: number;
  minute: number;
}

const listeners = new Set<ActivationListener>();

export function addActivationListener(listener: ActivationListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function parseSchedule({ schedule_days, schedule_time }: Schedulable): Schedule | null {
  if (!schedule_days || !schedule_time) return null;
  const [hour, minute] = schedule_time.split(':').map(Number);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  return { days: schedule_days.split(',').map(Number), hour, minute };
}

function getLastOccurrence({ days, hour, minute }: Schedule, now: Date): number | null {
  for (let daysAgo = 0; daysAgo <= 7; daysAgo++) {
    const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, minute);
    if (candidate <= now && days.includes(candidate.getDay())) return candidate.getTime();
  }
  return null;
}

function handledSettingKey(destinationId: number): string {
  return `schedule_handled_${destinationId}`;
}

// Horários anteriores a este momento deixam de contar. Usado ao editar um destino, pra um
// horário que já passou hoje não ativar o alarme na hora.
export function markScheduleHandled(destinationId: number, now = new Date()) {
  StorageService.setSetting(handledSettingKey(destinationId), String(now.getTime()));
}

// Ativa os destinos cujo horário chegou desde a última checagem e devolve seus títulos. Cada
// ocorrência conta uma única vez, então o alarme não volta depois de tocar ou ser desligado.
export function activateDueSchedules(now = new Date()): string[] {
  const activated: string[] = [];

  for (const destination of StorageService.getAllDestinations()) {
    const schedule = parseSchedule(destination);
    if (!schedule) continue;

    const handledAt = StorageService.getSetting(handledSettingKey(destination.id));
    if (handledAt === null) {
      markScheduleHandled(destination.id, now);
      continue;
    }

    const occurrence = getLastOccurrence(schedule, now);
    if (occurrence === null || occurrence <= Number(handledAt)) continue;

    markScheduleHandled(destination.id, now);
    if (destination.is_active === 0 && now.getTime() - occurrence <= CATCH_UP_WINDOW_MS) {
      StorageService.updateIsActive(destination.id, 1);
      activated.push(destination.title);
    }
  }

  if (activated.length > 0) listeners.forEach((listener) => listener(activated));
  return activated;
}
