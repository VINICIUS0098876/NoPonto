import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

export const LOCATION_TASK_NAME = 'background-location-task';

// Task de segundo plano. Precisão alta fixa: o Android não deixa reconfigurar um foreground
// service com o app fora da tela, então um perfil econômico escolhido longe do destino
// continuaria valendo até a chegada. A economia vem de só rastrear com alarme ativo.
const BACKGROUND_TASK_CONFIG = {
  accuracy: Location.Accuracy.High,
  timeInterval: 3000,
  distanceInterval: 5,
};

const WATCH_CONFIG: Location.LocationOptions = {
  accuracy: Location.Accuracy.BestForNavigation,
  timeInterval: 1000,
  distanceInterval: 2,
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

// Entrega as posições direto pro JS. Sustentado pelo foreground service, continua
// funcionando com a tela bloqueada.
export function watchPosition(onUpdate: (location: Location.LocationObject) => void) {
  return Location.watchPositionAsync(WATCH_CONFIG, onUpdate);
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
export function startBackgroundUpdates(notificationTitle: string, notificationBody: string) {
  return enqueue(() =>
    Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
      ...BACKGROUND_TASK_CONFIG,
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
