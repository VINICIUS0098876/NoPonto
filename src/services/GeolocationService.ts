import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

export const LOCATION_TASK_NAME = 'background-location-task';

export type AccuracyMode = 'high' | 'balanced';

const ACCURACY_CONFIG: Record<AccuracyMode, { accuracy: Location.Accuracy; distanceInterval: number; timeInterval: number }> = {
  high: { accuracy: Location.Accuracy.High, distanceInterval: 5, timeInterval: 3000 },
  balanced: { accuracy: Location.Accuracy.Balanced, distanceInterval: 50, timeInterval: 15000 },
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

export function watchPosition(mode: AccuracyMode, onUpdate: (location: Location.LocationObject) => void) {
  const { accuracy, distanceInterval, timeInterval } = ACCURACY_CONFIG[mode];
  return Location.watchPositionAsync({ accuracy, timeInterval, distanceInterval }, onUpdate);
}

export async function startBackgroundUpdates(mode: AccuracyMode, notificationTitle: string, notificationBody: string) {
  const { accuracy, distanceInterval } = ACCURACY_CONFIG[mode];

  const isRegistered = await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
  if (isRegistered) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
  }

  await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
    accuracy,
    distanceInterval,
    foregroundService: { notificationTitle, notificationBody },
  });
}
