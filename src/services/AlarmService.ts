import { Vibration } from 'react-native';
import { Audio } from 'expo-av';
import { Destination } from '../types';
import { getDistanceInMeters } from '../utils/distance';
import * as StorageService from './StorageService';
import * as NotificationService from './NotificationService';

export type AlarmSource = 'foreground' | 'background';

export interface ProximityHit {
  destination: Destination;
  distanceMeters: number;
}

export interface ProximityResult {
  hits: ProximityHit[];
  minDistanceToActiveAlarm: number; // Infinity quando não há nenhum alarme ativo
}

export function checkProximity(
  position: { latitude: number; longitude: number },
  destinations: Destination[],
  triggeredIds: number[]
): ProximityResult {
  let minDistanceToActiveAlarm = Infinity;
  const hits: ProximityHit[] = [];

  destinations.forEach((item) => {
    if (item.is_active === 1 && !triggeredIds.includes(item.id)) {
      const dist = getDistanceInMeters(position.latitude, position.longitude, item.latitude, item.longitude);
      if (dist < minDistanceToActiveAlarm) minDistanceToActiveAlarm = dist;
      if (dist <= item.radius_meters) {
        hits.push({ destination: item, distanceMeters: dist });
      }
    }
  });

  return { hits, minDistanceToActiveAlarm };
}

// Reenvia a notificação por até 5 minutos, a cada 6s, simulando o loop que em foreground
// vem do expo-av. São notificações pré-agendadas no SO (não um setInterval), já que o
// contexto JS de uma task de background pode ser encerrado entre uma execução e outra.
const REPOST_INTERVAL_SECONDS = 6;
const REPOST_SAFETY_CUTOFF_SECONDS = 5 * 60;
const REPOST_COUNT = Math.floor(REPOST_SAFETY_CUTOFF_SECONDS / REPOST_INTERVAL_SECONDS);

let currentSound: Audio.Sound | null = null;

async function playLoopingSound(customAudioUri?: string | null) {
  try {
    const source = customAudioUri ? { uri: customAudioUri } : require('../../assets/alarme.mp3');
    const { sound } = await Audio.Sound.createAsync(source, { shouldPlay: true, isLooping: true });
    currentSound = sound;
    await currentSound.playAsync();
  } catch (error) {
    Vibration.vibrate([500, 500, 500], true);
  }
}

export async function triggerAlarm(destination: Destination, source: AlarmSource) {
  StorageService.updateIsActive(destination.id, 0);

  if (source === 'foreground') {
    if (destination.vibration_enabled === 1) Vibration.vibrate([1000, 1000], true);
    if (destination.sound_enabled === 1) await playLoopingSound(destination.custom_audio_uri);
    return;
  }

  const payload: NotificationService.AlarmNotificationPayload = {
    destinationId: destination.id,
    title: destination.title,
    contactPhone: destination.contact_phone,
    contactMessage: destination.contact_message,
  };
  const title = 'ACORDA! 🚌';
  const body = `Chegou em: ${destination.title}`;

  await NotificationService.fireAlarmNotification(title, body, payload);

  for (let i = 1; i <= REPOST_COUNT; i++) {
    await NotificationService.scheduleDelayedAlarmNotification(title, body, payload, i * REPOST_INTERVAL_SECONDS);
  }
}

export async function stopAlarm(destinationId?: number) {
  if (currentSound) {
    await currentSound.stopAsync();
    await currentSound.unloadAsync();
    currentSound = null;
  }
  Vibration.cancel();

  if (destinationId !== undefined) {
    await NotificationService.cancelAlarmNotificationsFor(destinationId);
  }
}
