import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// O Android congela som, importância e vibração de um canal depois de criado: pra mudar
// qualquer um deles é preciso um id novo (e apagar o antigo).
const ALARM_CHANNEL_ID = 'arrival-alarm-v2';
const SILENT_ALARM_CHANNEL_ID = 'arrival-alarm-silent-v2';
const LEGACY_CHANNEL_IDS = ['alarm'];

const VIBRATION_PATTERN = [0, 1000, 400, 1000, 400, 1000, 400, 1000];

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

  const baseChannel = {
    importance: Notifications.AndroidImportance.MAX,
    enableVibrate: true,
    vibrationPattern: VIBRATION_PATTERN,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    // Só tem efeito se o usuário liberar o app em "Não perturbe" nos ajustes do Android.
    bypassDnd: true,
  };

  await Notifications.setNotificationChannelAsync(ALARM_CHANNEL_ID, {
    ...baseChannel,
    name: 'Alarme de Chegada',
    sound: 'alarme.mp3',
    // Toca no volume de alarme do aparelho, e não no de notificações.
    audioAttributes: {
      usage: Notifications.AndroidAudioUsage.ALARM,
      contentType: Notifications.AndroidAudioContentType.SONIFICATION,
    },
  });
  await Notifications.setNotificationChannelAsync(SILENT_ALARM_CHANNEL_ID, {
    ...baseChannel,
    name: 'Alarme de Chegada (só vibração)',
    sound: null,
  });

  await Promise.all(LEGACY_CHANNEL_IDS.map((id) => Notifications.deleteNotificationChannelAsync(id)));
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

export interface AlarmNotification {
  title: string;
  body: string;
  soundEnabled: boolean;
  data: AlarmNotificationPayload;
}

function buildAlarmContent({ title, body, soundEnabled, data }: AlarmNotification): Notifications.NotificationContentInput {
  return {
    title,
    body,
    data: { ...data },
    sound: soundEnabled ? 'alarme.mp3' : false,
    priority: Notifications.AndroidNotificationPriority.MAX,
    vibrate: VIBRATION_PATTERN,
  };
}

function getChannelId({ soundEnabled }: AlarmNotification): string {
  return soundEnabled ? ALARM_CHANNEL_ID : SILENT_ALARM_CHANNEL_ID;
}

// O canal precisa ir no `trigger`: dentro de `content` ele é ignorado e a notificação cai
// no canal genérico do Expo, com o som padrão do aparelho.
export async function fireAlarmNotification(notification: AlarmNotification) {
  await Notifications.scheduleNotificationAsync({
    content: buildAlarmContent(notification),
    trigger: Platform.OS === 'android' ? { channelId: getChannelId(notification) } : null,
  });
}

// Agendada no nível do SO (via AlarmManager/WorkManager por baixo do expo-notifications),
// então continua disparando mesmo que o contexto JS da task de background seja encerrado
// entre uma atualização de localização e outra — diferente de um setInterval em JS.
export async function scheduleDelayedAlarmNotification(notification: AlarmNotification, delaySeconds: number) {
  return Notifications.scheduleNotificationAsync({
    content: buildAlarmContent(notification),
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: delaySeconds,
      repeats: false,
      channelId: getChannelId(notification),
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
