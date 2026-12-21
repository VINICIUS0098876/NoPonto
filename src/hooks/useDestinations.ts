import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Linking } from 'react-native';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { Destination } from '../types';
import type { AlarmTarget } from '../components/AlarmScreen';
import * as StorageService from '../services/StorageService';
import * as AlarmService from '../services/AlarmService';
import * as NotificationService from '../services/NotificationService';
import * as ScheduleService from '../services/ScheduleService';
import { sanitizeTitle, clampRadius, isValidCoordinate } from '../utils/validation';
import { getDistanceInMeters } from '../utils/distance';
import { logger } from '../utils/logger';
import { isCurrentPosition } from '../utils/positionQuality';

const SCHEDULE_CHECK_INTERVAL_MS = 30000;
// Página (docs/share) que abre o app pelo deep link. Os dados vão depois do "#" pra as
// coordenadas não serem enviadas ao servidor que hospeda a página.
const SHARE_PAGE_URL = 'https://vinicius0098876.github.io/NoPonto/docs/share/';

export interface NearestActiveDestination {
  destination: Destination;
  distanceMeters: number;
}

export interface SaveDestinationInput {
  title: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  contactPhone: string;
  contactMessage: string;
  customAudioUri: string | null;
  scheduleDaysCsv: string | null;
  scheduleTime: string | null;
}

export interface UseDestinationsResult {
  destinations: Destination[];
  activeAlarm: AlarmTarget | null;
  nearestActiveDestination: NearestActiveDestination | null;
  loadDestinations: () => void;
  saveDestination: (input: SaveDestinationInput, editingId?: number) => boolean;
  deleteDestination: (id: number) => void;
  toggleActive: (id: number, currentStatus: number) => void;
  shareLocation: (dest: Destination) => void;
  stopAlarm: () => void;
}

export function useDestinations(location: Location.LocationObject | null): UseDestinationsResult {
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [activeAlarm, setActiveAlarm] = useState<AlarmTarget | null>(AlarmService.getRingingAlarm);

  const loadDestinations = useCallback(() => {
    try {
      setDestinations(StorageService.getAllDestinations());
    } catch (error) { logger.log("Erro ao carregar dados:", error); }
  }, []);

  useEffect(() => {
    StorageService.initDatabase();
    loadDestinations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ref pra o save ler a posição mais recente sem ser recriado a cada sinal de GPS.
  const locationRef = useRef(location);
  locationRef.current = location;

  // Você está dentro do raio agora? Só com posição precisa e recente; sem ela, não dá pra
  // afirmar, e o alarme segue a regra normal.
  const isUserInsideRadius = useCallback((latitude: number, longitude: number, radiusMeters: number): boolean => {
    const current = locationRef.current;
    if (!isCurrentPosition(current)) return false;
    return getDistanceInMeters(current.coords.latitude, current.coords.longitude, latitude, longitude) <= radiusMeters;
  }, []);

  // Regras de ativação ao salvar:
  // - sem agendamento: entra ligado;
  // - com agendamento: entra desligado e liga sozinho no próximo horário;
  // - se você já está dentro do raio: entra (ou fica) desligado, pra não tocar na hora.
  const saveDestination = useCallback((input: SaveDestinationInput, editingId?: number): boolean => {
    try {
      const sanitizedInput = {
        ...input,
        title: sanitizeTitle(input.title),
        radiusMeters: clampRadius(input.radiusMeters),
      };
      const isScheduled = ScheduleService.parseSchedule({
        schedule_days: sanitizedInput.scheduleDaysCsv,
        schedule_time: sanitizedInput.scheduleTime,
      }) !== null;
      const userInsideRadius = isUserInsideRadius(sanitizedInput.latitude, sanitizedInput.longitude, sanitizedInput.radiusMeters);

      let savedInactiveBecauseInside = false;
      if (editingId) {
        const wasActive = StorageService.getAllDestinations().find((dest) => dest.id === editingId)?.is_active === 1;
        StorageService.updateDestination({ ...sanitizedInput, id: editingId });
        ScheduleService.markScheduleHandled(editingId);
        if (wasActive && userInsideRadius) {
          StorageService.updateIsActive(editingId, 0);
          savedInactiveBecauseInside = true;
        }
      } else {
        const id = StorageService.insertDestination(sanitizedInput, isScheduled || userInsideRadius ? 0 : 1);
        // Marca já agora: se a primeira checagem só rodasse depois do horário, o alarme de hoje se perderia.
        if (isScheduled) ScheduleService.markScheduleHandled(id);
        savedInactiveBecauseInside = userInsideRadius && !isScheduled;
      }

      loadDestinations();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (savedInactiveBecauseInside) {
        Alert.alert(
          "Você já está dentro do raio",
          "O alarme foi salvo desligado para não tocar agora. Ligue pelo card quando for usar."
        );
      } else if (!editingId && isScheduled) {
        Alert.alert(
          "Alarme agendado",
          `"${sanitizedInput.title}" fica desligado e liga sozinho nos dias escolhidos, às ${sanitizedInput.scheduleTime}.`
        );
      }
      return true;
    } catch (error) {
      logger.log("Erro ao salvar destino:", error);
      Alert.alert("Erro ao Salvar", "Não foi possível salvar o ponto.");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return false;
    }
  }, [loadDestinations, isUserInsideRadius]);

  const deleteDestination = useCallback((id: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert("Excluir", "Deseja apagar este ponto?", [
      { text: "Não" },
      { text: "Sim", onPress: () => {
        try {
          StorageService.deleteDestination(id);
          loadDestinations();
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        }
        catch (error) {}
      }}
    ]);
  }, [loadDestinations]);

  const toggleActive = useCallback((id: number, currentStatus: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newStatus = currentStatus === 1 ? 0 : 1;
    try {
      if (newStatus === 1) {
        const destination = StorageService.getAllDestinations().find((dest) => dest.id === id);
        if (destination && isUserInsideRadius(destination.latitude, destination.longitude, destination.radius_meters)) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          Alert.alert(
            "Você já está dentro do raio",
            `Ligar "${destination.title}" agora faria o alarme tocar na hora. Ligue quando estiver a caminho.`
          );
          return;
        }
      }
      StorageService.updateIsActive(id, newStatus);
      loadDestinations();
    } catch (error) { logger.log("Erro ao ligar/desligar destino:", error); }
  }, [loadDestinations, isUserInsideRadius]);

  const shareLocation = useCallback((dest: Destination) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!isValidCoordinate(dest.latitude, dest.longitude)) {
      logger.warn('shareLocation: destino com coordenadas inválidas, compartilhamento cancelado', dest);
      return;
    }
    const safeTitle = sanitizeTitle(dest.title);
    const safeRadius = clampRadius(dest.radius_meters);
    const link = `${SHARE_PAGE_URL}#title=${encodeURIComponent(safeTitle)}&lat=${dest.latitude}&lng=${dest.longitude}&radius=${safeRadius}`;
    const message = `📍 Salve este destino no seu NoPonto:\n\n${link}`;
    Linking.openURL(`whatsapp://send?text=${encodeURIComponent(message)}`).catch(() => Alert.alert("Aviso", "Ocorreu um erro ao tentar abrir o WhatsApp."));
  }, []);

  const stopAlarm = useCallback(() => {
    setActiveAlarm((current) => {
      if (current) AlarmService.stopAlarm(current.id);
      return null;
    });
  }, []);

  useEffect(() => {
    const openAlarmFromPayload = (data: NotificationService.AlarmNotificationPayload) => {
      setActiveAlarm({
        id: data.destinationId,
        title: data.title,
      });
    };

    // Cobre o app sendo aberto a partir de um toque na notificação com o processo já morto.
    const coldStartPayload = NotificationService.consumeLastNotificationResponse();
    if (coldStartPayload) openAlarmFromPayload(coldStartPayload);

    // Cobre o toque na notificação com o app já rodando (foreground ou background).
    const subscription = NotificationService.addNotificationResponseListener(openAlarmFromPayload);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const handleDeepLink = (event: { url: string }) => {
      let { url } = event;
      if (!url) return;

      if (url.includes("busalert://share")) {
        try {
          const queryString = url.split('?')[1];
          if (!queryString) return;

          const params = queryString.split('&').reduce((acc, current) => {
            const [key, value] = current.split('=');
            acc[key] = decodeURIComponent(value);
            return acc;
          }, {} as Record<string, string>);

          const sharedTitle = sanitizeTitle(params.title || "Ponto Recebido");
          const sharedLat = parseFloat(params.lat || "0");
          const sharedLng = parseFloat(params.lng || "0");
          const sharedRadius = clampRadius(parseInt(params.radius || "500", 10));

          if (sharedLat !== 0 && isValidCoordinate(sharedLat, sharedLng)) {
            Alert.alert(
              "Novo Ponto Recebido!",
              `Deseja salvar "${sharedTitle}"? Ele fica desligado até você ligar pelo card.`,
              [
                { text: "Cancelar", style: "cancel" },
                { text: "Salvar", onPress: () => {
                  try {
                    StorageService.insertSharedDestination(sharedTitle, sharedLat, sharedLng, sharedRadius);
                    loadDestinations();
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  } catch (e) { logger.log(e); }
                }}
              ]
            );
          } else if (sharedLat !== 0) {
            logger.warn('Deep link com coordenadas fora do intervalo válido, ignorado', params);
            Alert.alert("Aviso", "Não foi possível processar esse link.");
          }
        } catch (e) { logger.log("Erro ao interceptar Link", e); }
      }
    };

    const subscription = Linking.addEventListener('url', handleDeepLink);
    Linking.getInitialURL().then((url) => { if (url) handleDeepLink({ url }); });
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => AlarmService.addAlarmListener((alarm) => {
    setActiveAlarm(alarm);
    loadDestinations();
  }), [loadDestinations]);

  useEffect(() => ScheduleService.addActivationListener((titles) => {
    loadDestinations();
    if (AppState.currentState !== 'active') return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert("Alarme Automático", `Ativado no horário agendado: ${titles.join(', ')}.`);
  }), [loadDestinations]);

  // Com o app aberto. Fora da tela os timers do React Native param, e quem checa os horários
  // é cada atualização de localização (useGpsStatus e locationTask).
  useEffect(() => {
    const checkSchedules = () => {
      try {
        ScheduleService.activateDueSchedules();
      } catch (e) { logger.log("Erro ao checar agendamentos:", e); }
    };

    checkSchedules();
    const interval = setInterval(checkSchedules, SCHEDULE_CHECK_INTERVAL_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkSchedules();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [destinations]);

  // Serializado pra só refazer os lembretes quando um agendamento muda de fato, e não a cada
  // recarga da lista.
  const remindersKey = useMemo(() => {
    const reminders = destinations.flatMap((dest): NotificationService.ScheduleReminder[] => {
      const schedule = ScheduleService.parseSchedule(dest);
      if (!schedule) return [];
      const { days, hour, minute } = schedule;
      return days.map((weekday) => ({ destinationId: dest.id, title: dest.title, weekday, hour, minute }));
    });
    return JSON.stringify(reminders);
  }, [destinations]);

  useEffect(() => {
    const reminders = JSON.parse(remindersKey) as NotificationService.ScheduleReminder[];
    NotificationService.syncScheduleReminders(reminders).catch((e) => logger.log("Erro ao agendar lembretes:", e));
  }, [remindersKey]);

  const nearestActiveDestination = useMemo<NearestActiveDestination | null>(() => {
    if (!location) return null;
    let nearest: NearestActiveDestination | null = null;
    destinations.forEach((dest) => {
      if (dest.is_active !== 1) return;
      const distanceMeters = getDistanceInMeters(location.coords.latitude, location.coords.longitude, dest.latitude, dest.longitude);
      if (!nearest || distanceMeters < nearest.distanceMeters) {
        nearest = { destination: dest, distanceMeters };
      }
    });
    return nearest;
  }, [location, destinations]);

  return {
    destinations,
    activeAlarm,
    nearestActiveDestination,
    loadDestinations,
    saveDestination,
    deleteDestination,
    toggleActive,
    shareLocation,
    stopAlarm,
  };
}
