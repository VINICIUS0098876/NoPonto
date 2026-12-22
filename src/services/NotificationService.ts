import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// O Android congela som, importância e vibração de um canal depois de criado: pra mudar
// qualquer um deles é preciso um id novo (e apagar o antigo).
const ALARM_CHANNEL_ID = 'arrival-alarm-v2';
const SILENT_ALARM_CHANNEL_ID = 'arrival-alarm-silent-v2';
const LEGACY_CHANNEL_IDS = ['alarm'];
const SCHEDULE_CHANNEL_ID = 'schedule-reminder';
const SCHEDULE_REMINDER_PREFIX = 'schedule-reminder-';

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
  await Notifications.setNotificationChannelAsync(SCHEDULE_CHANNEL_ID, {
    name: 'Lembrete de alarme agendado',
    importance: Notifications.AndroidImportance.HIGH,
  });

  await Promise.all(LEGACY_CHANNEL_IDS.map((id) => Notifications.deleteNotificationChannelAsync(id)));
}

export interface NotificationPermissionState {
  granted: boolean;
  // false: o sistema não mostra mais o pedido (negado de vez); só pelos Ajustes.
  canAskAgain: boolean;
}

// granted (do response) é a permissão em si; status também considera as notificações
// desligadas nos Ajustes. Com a permissão dada e as notificações desligadas, pedir de novo
// não mostra nada: só os Ajustes resolvem.
function toPermissionState(response: Notifications.NotificationPermissionsStatus): NotificationPermissionState {
  return {
    granted: response.status === 'granted',
    canAskAgain: response.canAskAgain && !response.granted,
  };
}

export async function getNotificationPermissionAsync(): Promise<NotificationPermissionState> {
  return toPermissionState(await Notifications.getPermissionsAsync());
}

// Já respondido, o sistema devolve a resposta sem mostrar nada.
export async function requestNotificationPermissionAsync(): Promise<NotificationPermissionState> {
  return toPermissionState(await Notifications.requestPermissionsAsync());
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

export interface ScheduleReminder {
  destinationId: number;
  title: string;
  weekday: number; // 0 = domingo, como em Date.getDay()
  hour: number;
  minute: number;
}

let pendingReminderSync: Promise<void> = Promise.resolve();

// Lembretes semanais agendados no SO: chegam mesmo com o app encerrado ou após reiniciar o
// celular, casos em que a ativação automática não tem como rodar.
export function syncScheduleReminders(reminders: ScheduleReminder[]): Promise<void> {
  const result = pendingReminderSync.then(() => replaceScheduleReminders(reminders));
  pendingReminderSync = result.catch(() => undefined);
  return result;
}

async function replaceScheduleReminders(reminders: ScheduleReminder[]) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter(({ identifier }) => identifier.startsWith(SCHEDULE_REMINDER_PREFIX))
      .map(({ identifier }) => Notifications.cancelScheduledNotificationAsync(identifier))
  );

  for (const { destinationId, title, weekday, hour, minute } of reminders) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${SCHEDULE_REMINDER_PREFIX}${destinationId}-${weekday}`,
      content: { title: `Hora do seu alarme: ${title}`, body: 'Toque para conferir se o monitoramento está ativo.' },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: weekday + 1, // o Expo conta a partir de 1 = domingo
        hour,
        minute,
        channelId: SCHEDULE_CHANNEL_ID,
      },
    });
  }
}

// Só notificações de chegada carregam destinationId; tocar num lembrete de agendamento apenas
// abre o app, sem mostrar a tela de alarme.
function getAlarmPayload(response: Notifications.NotificationResponse): AlarmNotificationPayload | null {
  const data = response.notification.request.content.data;
  return typeof data?.destinationId === 'number' ? (data as unknown as AlarmNotificationPayload) : null;
}

export function addNotificationResponseListener(callback: (data: AlarmNotificationPayload) => void) {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    const payload = getAlarmPayload(response);
    if (!payload) return;
    // O toque também fica guardado como "último"; sem limpar, a tela de alarme voltaria a
    // abrir quando a tela do app fosse recriada (ex.: depois de fechar nos recentes).
    Notifications.clearLastNotificationResponse();
    callback(payload);
  });
}

// Cobre o caso do app ter sido aberto a partir de um toque na notificação (cold start) —
// addNotificationResponseListener sozinho não pega esse toque, porque o listener só é
// registrado depois que o app já terminou de subir.
// Consome o toque: depois de lido, é limpo, pra não reabrir um alarme já desligado.
export function consumeLastNotificationResponse(): AlarmNotificationPayload | null {
  const response = Notifications.getLastNotificationResponse();
  const payload = response ? getAlarmPayload(response) : null;
  if (payload) Notifications.clearLastNotificationResponse();
  return payload;
}
