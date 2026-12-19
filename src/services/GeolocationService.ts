import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

export const LOCATION_TASK_NAME = 'background-location-task';

// precise: com alarme ativo ou app aberto. standby: só esperando o horário de um alarme
// agendado, usando rede/Wi-Fi em vez de GPS e uma posição por minuto.
export type TrackingProfile = 'precise' | 'standby';

const STANDBY_CONFIG = {
  accuracy: Location.Accuracy.Balanced,
  timeInterval: 60000,
  distanceInterval: 0,
};

// O Android não deixa reconfigurar a task com o app fora da tela. Quando um agendamento
// ativa um alarme em segundo plano, quem passa pra alta precisão é o GPS direto (abaixo).
const BACKGROUND_TASK_CONFIG: Record<TrackingProfile, typeof STANDBY_CONFIG> = {
  precise: { accuracy: Location.Accuracy.High, timeInterval: 3000, distanceInterval: 5 },
  standby: STANDBY_CONFIG,
};

const WATCH_CONFIG: Record<TrackingProfile, Location.LocationOptions> = {
  precise: { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 2 },
  standby: STANDBY_CONFIG,
};

export function hasServicesEnabled() {
  return Location.hasServicesEnabledAsync();
}

export function requestForegroundPermission() {
  return Location.requestForegroundPermissionsAsync();
}

export function requestBackgroundPermission() {
  return Location.requestBackgroundPermissionsAsync();
}

export function getForegroundPermissionStatus() {
  return Location.getForegroundPermissionsAsync();
}

export function getBackgroundPermissionStatus() {
  return Location.getBackgroundPermissionsAsync();
}

export function getLastKnownPosition() {
  return Location.getLastKnownPositionAsync();
}

export interface PositionWatcher {
  setProfile: (profile: TrackingProfile | null) => Promise<void>;
}

// Entrega as posições direto pro JS. Sustentado pelo foreground service, continua funcionando
// (e pode trocar de perfil) com a tela bloqueada. As trocas são serializadas, e a assinatura
// nova começa antes de a antiga ser encerrada.
export function createPositionWatcher(onUpdate: (location: Location.LocationObject) => void): PositionWatcher {
  let currentProfile: TrackingProfile | null = null;
  let subscription: Location.LocationSubscription | null = null;
  let pendingChange: Promise<void> = Promise.resolve();

  const applyProfile = async (profile: TrackingProfile | null) => {
    if (profile === currentProfile) return;
    const previous = subscription;
    if (profile) {
      const { status } = await getForegroundPermissionStatus();
      if (status !== 'granted') return;
      subscription = await Location.watchPositionAsync(WATCH_CONFIG[profile], onUpdate);
    } else {
      subscription = null;
    }
    currentProfile = profile;
    previous?.remove();
  };

  return {
    setProfile(profile) {
      const result = pendingChange.then(() => applyProfile(profile));
      pendingChange = result.catch(() => undefined);
      return result;
    },
  };
}

// Serializa início/parada: sem isso, uma parada ainda em andamento poderia terminar depois
// de um início mais recente e derrubar o monitoramento com um alarme ativo.
let pendingOperation: Promise<void> = Promise.resolve();

function enqueue(operation: () => Promise<void>): Promise<void> {
  const result = pendingOperation.then(operation);
  pendingOperation = result.catch(() => undefined);
  return result;
}

// Chamar de novo com a task já registrada só atualiza as opções, sem derrubar o serviço.
// Só pode ser chamada com o app visível (restrição do Android pra foreground services).
export function startBackgroundUpdates(profile: TrackingProfile, notificationTitle: string, notificationBody: string) {
  return enqueue(() =>
    Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
      ...BACKGROUND_TASK_CONFIG[profile],
      foregroundService: { notificationTitle, notificationBody },
    })
  );
}

export function stopBackgroundUpdates() {
  return enqueue(async () => {
    if (await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME)) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    }
  });
}
