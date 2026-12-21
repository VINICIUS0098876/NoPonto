import { AppState, Vibration } from 'react-native';
import { Audio, AVPlaybackSource } from 'expo-av';
import { Destination } from '../types';
import { PositionFix, isAccurate } from '../utils/positionQuality';
import { getDistanceInMeters } from '../utils/distance';
import { logger } from '../utils/logger';
import * as StorageService from './StorageService';
import * as NotificationService from './NotificationService';
import AlarmPlayer from '../../modules/alarm-player';

export interface RingingAlarm {
  id: number;
  title: string;
}

type AlarmListener = (alarm: RingingAlarm) => void;

// Reenvia a notificação por até 5 minutos, a cada 6s. São notificações pré-agendadas no SO
// (não um setInterval), então continuam mesmo se o processo do app for encerrado, e tocam
// no volume de alarme mesmo com o volume de mídia zerado.
const REPOST_INTERVAL_SECONDS = 6;
const REPOST_SAFETY_CUTOFF_SECONDS = 5 * 60;
const REPOST_COUNT = Math.floor(REPOST_SAFETY_CUTOFF_SECONDS / REPOST_INTERVAL_SECONDS);

const DEFAULT_SOUND: AVPlaybackSource = require('../../assets/alarme.mp3');

const listeners = new Set<AlarmListener>();
let ringingAlarm: RingingAlarm | null = null;
let currentSound: Audio.Sound | null = null;

export function configureAudioMode() {
  return Audio.setAudioModeAsync({ staysActiveInBackground: true, playsInSilentModeIOS: true });
}

// Permite à UI abrir a tela de alarme mesmo que ele tenha disparado antes de ela existir.
export function getRingingAlarm(): RingingAlarm | null {
  return ringingAlarm;
}

export function addAlarmListener(listener: AlarmListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Só conta posição medida depois de o alarme ser ligado: a última posição guardada pelo
// Android pode ser de horas atrás, em outro lugar.
function isInsideRadius(destination: Destination, fixes: PositionFix[]): boolean {
  const activatedAt = StorageService.getActivatedAt(destination.id) ?? 0;
  return fixes.some(
    ({ coords, timestamp }) =>
      timestamp >= activatedAt &&
      getDistanceInMeters(coords.latitude, coords.longitude, destination.latitude, destination.longitude) <= destination.radius_meters
  );
}

// Ponto único de checagem, usado pelo GPS direto e pela task de segundo plano. Descarta
// leituras imprecisas (antena, localização aproximada). Lê do banco e desativa o destino de
// forma síncrona, antes de qualquer await: se duas fontes entregarem a mesma posição, só a
// primeira dispara o alarme.
export async function processPositions(positions: PositionFix[]): Promise<void> {
  const fixes = positions.filter(isAccurate);
  if (fixes.length === 0) return;

  const hits = StorageService.getAllDestinations().filter(
    (destination) => destination.is_active === 1 && isInsideRadius(destination, fixes)
  );
  hits.forEach(({ id }) => StorageService.updateIsActive(id, 0));

  for (const destination of hits) {
    await triggerAlarm(destination);
  }
}

async function triggerAlarm(destination: Destination) {
  const alarm: RingingAlarm = { id: destination.id, title: destination.title };
  const soundEnabled = destination.sound_enabled === 1;
  const isAppVisible = AppState.currentState === 'active';

  ringingAlarm = alarm;
  listeners.forEach((listener) => listener(alarm));

  const notification: NotificationService.AlarmNotification = {
    title: 'ACORDA! 🚌',
    body: `Chegou em: ${destination.title}`,
    soundEnabled,
    data: {
      destinationId: destination.id,
      title: destination.title,
      contactPhone: destination.contact_phone,
      contactMessage: destination.contact_message,
    },
  };

  // Cada canal de aviso é independente: a falha de um não pode calar os outros.
  if (!isAppVisible) {
    await attempt(() => NotificationService.fireAlarmNotification(notification));
  }
  if (destination.vibration_enabled === 1) Vibration.vibrate([1000, 1000], true);
  if (soundEnabled) await playLoopingSound(alarm, destination.custom_audio_uri);
  if (!isAppVisible) await attempt(() => scheduleReposts(alarm, notification));
}

async function attempt(action: () => Promise<void>) {
  try {
    await action();
  } catch (error) {
    logger.warn('Falha em um dos avisos do alarme:', (error as Error).message);
  }
}

async function scheduleReposts(alarm: RingingAlarm, notification: NotificationService.AlarmNotification) {
  for (let i = 1; i <= REPOST_COUNT && ringingAlarm === alarm; i++) {
    await NotificationService.scheduleDelayedAlarmNotification(notification, i * REPOST_INTERVAL_SECONDS);
  }
  // Desligado durante o agendamento: remove o que entrou depois do cancelamento.
  if (ringingAlarm !== alarm) await NotificationService.cancelAlarmNotificationsFor(alarm.id);
}

async function playLoopingSound(alarm: RingingAlarm, customAudioUri?: string | null) {
  await stopSound();
  if (AlarmPlayer) {
    await playOnAlarmStream(alarm, customAudioUri ?? null);
  } else {
    await playWithExpoAv(alarm, customAudioUri);
  }
}

// Android: player nativo no volume de ALARME. Toca mesmo com o volume de mídia no zero.
async function playOnAlarmStream(alarm: RingingAlarm, customAudioUri: string | null) {
  const player = AlarmPlayer!;
  try {
    const source = await player.play(customAudioUri);
    if (source === 'default' && customAudioUri) {
      logger.warn('Toque personalizado indisponível, tocando o padrão');
    }
    // Desligado enquanto o áudio carregava.
    if (ringingAlarm !== alarm) player.stop();
  } catch (error) {
    logger.warn('Falha ao tocar o alarme no volume de alarme:', (error as Error).message);
    if (ringingAlarm === alarm) Vibration.vibrate([500, 500, 500], true);
  }
}

// Reserva (iOS ou build sem o módulo nativo): toca pelo volume de mídia.
async function playWithExpoAv(alarm: RingingAlarm, customAudioUri?: string | null) {
  const sources: AVPlaybackSource[] = customAudioUri ? [{ uri: customAudioUri }, DEFAULT_SOUND] : [DEFAULT_SOUND];

  for (const source of sources) {
    try {
      await configureAudioMode();
      const { sound } = await Audio.Sound.createAsync(source, { shouldPlay: true, isLooping: true });
      // Desligado enquanto o áudio carregava.
      if (ringingAlarm !== alarm) {
        await sound.unloadAsync();
        return;
      }
      currentSound = sound;
      return;
    } catch (error) {
      logger.warn('Falha ao tocar o áudio do alarme:', (error as Error).message);
    }
  }
  if (ringingAlarm === alarm) Vibration.vibrate([500, 500, 500], true);
}

async function stopSound() {
  if (AlarmPlayer) {
    try {
      AlarmPlayer.stop();
    } catch (error) {
      logger.warn('Falha ao parar o alarme:', (error as Error).message);
    }
  }
  const sound = currentSound;
  currentSound = null;
  // unloadAsync já interrompe a reprodução.
  if (sound) await attempt(async () => { await sound.unloadAsync(); });
}

export async function stopAlarm(destinationId?: number) {
  ringingAlarm = null;
  Vibration.cancel();
  await stopSound();

  if (destinationId !== undefined) {
    await NotificationService.cancelAlarmNotificationsFor(destinationId);
  }
}
