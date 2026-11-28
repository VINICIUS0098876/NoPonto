import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const ALARM_CHANNEL_ID = 'alarm';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function configureAlarmChannelAsync() {
  if (Platform.OS !== 'android') return;

  await Notifications.setNotificationChannelAsync(ALARM_CHANNEL_ID, {
    name: 'Alarme de Chegada',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'alarme.mp3',
    vibrationPattern: [0, 1000, 500, 1000],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: true,
  });
}

export async function requestNotificationPermissionAsync(): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export interface AlarmNotificationPayload {
  destinationId: number;
  title: string;
  contactPhone?: string;
  contactMessage?: string;
}

function buildAlarmContent(title: string, body: string, data: AlarmNotificationPayload) {
  return {
    title,
    body,
    data: data as unknown as Record<string, unknown>,
    sound: 'alarme.mp3',
    ...(Platform.OS === 'android' ? { channelId: ALARM_CHANNEL_ID } : {}),
  };
}

export async function fireAlarmNotification(title: string, body: string, data: AlarmNotificationPayload) {
  await Notifications.scheduleNotificationAsync({
    content: buildAlarmContent(title, body, data),
    trigger: null,
  });
}

// Agendada no nível do SO (via AlarmManager/WorkManager por baixo do expo-notifications),
// então continua disparando mesmo que o contexto JS da task de background seja encerrado
// entre uma atualização de localização e outra — diferente de um setInterval em JS.
export async function scheduleDelayedAlarmNotification(title: string, body: string, data: AlarmNotificationPayload, delaySeconds: number) {
  return Notifications.scheduleNotificationAsync({
    content: buildAlarmContent(title, body, data),
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: delaySeconds,
      repeats: false,
    },
  });
}

export async function cancelAlarmNotificationsFor(destinationId: number) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const scheduledToCancel = scheduled.filter((n) => (n.content.data as any)?.destinationId === destinationId);
  await Promise.all(scheduledToCancel.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));

  const presented = await Notifications.getPresentedNotificationsAsync();
  const presentedToDismiss = presented.filter((n) => (n.request.content.data as any)?.destinationId === destinationId);
  await Promise.all(presentedToDismiss.map((n) => Notifications.dismissNotificationAsync(n.request.identifier)));
}

export function addNotificationResponseListener(callback: (data: AlarmNotificationPayload) => void) {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    callback(response.notification.request.content.data as unknown as AlarmNotificationPayload);
  });
}

// Cobre o caso do app ter sido aberto a partir de um toque na notificação (cold start) —
// addNotificationResponseListener sozinho não pega esse toque, porque o listener só é
// registrado depois que o app já terminou de subir.
export async function getLastNotificationResponseAsync(): Promise<AlarmNotificationPayload | null> {
  const response = await Notifications.getLastNotificationResponseAsync();
  if (!response) return null;
  return response.notification.request.content.data as unknown as AlarmNotificationPayload;
}
