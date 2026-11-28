import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Linking } from 'react-native';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { Destination } from '../types';
import type { AlarmTarget } from '../components/AlarmScreen';
import * as StorageService from '../services/StorageService';
import * as AlarmService from '../services/AlarmService';
import * as NotificationService from '../services/NotificationService';
import { featureFlags } from '../config/featureFlags';
import { sanitizeTitle, clampRadius, isValidCoordinate, sanitizePhone } from '../utils/validation';
import { getDistanceInMeters } from '../utils/distance';
import { logger } from '../utils/logger';

const HIGH_ACCURACY_SWITCH_METERS = 3000;
const SCHEDULE_CHECK_INTERVAL_MS = 30000;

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
  saveDestination: (input: SaveDestinationInput, isPremium: boolean, onLimitReached: () => void, editingId?: number) => boolean;
  deleteDestination: (id: number) => void;
  toggleActive: (id: number, currentStatus: number) => void;
  shareLocation: (dest: Destination) => void;
  stopAlarm: () => void;
  notifyFromAlarm: () => void;
}

function sendWhatsApp(phone: string, message: string) {
  const cleanPhone = sanitizePhone(phone);
  if (!cleanPhone) {
    logger.warn('Número de telefone inválido, WhatsApp não será aberto', phone);
    return;
  }
  const url = `whatsapp://send?phone=${cleanPhone}&text=${encodeURIComponent(message)}`;
  Linking.openURL(url).catch(() => Alert.alert("Aviso", "Não foi possível abrir o WhatsApp."));
}

export function useDestinations(
  location: Location.LocationObject | null,
  isHighAccuracy: boolean,
  setIsHighAccuracy: (value: boolean) => void
): UseDestinationsResult {
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [triggeredAlarms, setTriggeredAlarms] = useState<number[]>([]);
  const [activeAlarm, setActiveAlarm] = useState<AlarmTarget | null>(null);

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

  const saveDestination = useCallback((input: SaveDestinationInput, isPremium: boolean, onLimitReached: () => void, editingId?: number): boolean => {
    try {
      if (!editingId) {
        const totalPoints = StorageService.countDestinations();
        if (!isPremium && totalPoints >= featureFlags.maxFreePoints) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          onLimitReached();
          return false;
        }
      }

      const sanitizedInput = {
        ...input,
        title: sanitizeTitle(input.title),
        radiusMeters: clampRadius(input.radiusMeters),
      };

      if (editingId) {
        StorageService.updateDestination({ ...sanitizedInput, id: editingId });
      } else {
        StorageService.insertDestination(sanitizedInput);
      }

      loadDestinations();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return true;
    } catch (error) {
      Alert.alert("Erro ao Salvar", "Não foi possível salvar o ponto.");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return false;
    }
  }, [loadDestinations]);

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
      StorageService.updateIsActive(id, newStatus);
      if (newStatus === 1) setTriggeredAlarms((prev) => prev.filter((alarmId) => alarmId !== id));
      loadDestinations();
    } catch (error) {}
  }, [loadDestinations]);

  const shareLocation = useCallback((dest: Destination) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!isValidCoordinate(dest.latitude, dest.longitude)) {
      logger.warn('shareLocation: destino com coordenadas inválidas, compartilhamento cancelado', dest);
      return;
    }
    const safeTitle = sanitizeTitle(dest.title);
    const safeRadius = clampRadius(dest.radius_meters);
    const link = `https://vinicius0098876.github.io/BusAlert/?title=${encodeURIComponent(safeTitle)}&lat=${dest.latitude}&lng=${dest.longitude}&radius=${safeRadius}`;
    const message = `📍 Salva esse ponto no seu Alarme de Ônibus:\n\n${link}`;
    Linking.openURL(`whatsapp://send?text=${encodeURIComponent(message)}`).catch(() => Alert.alert("Aviso", "Ocorreu um erro ao tentar abrir o WhatsApp."));
  }, []);

  const stopAlarm = useCallback(() => {
    setActiveAlarm((current) => {
      if (current) AlarmService.stopAlarm(current.id);
      return null;
    });
  }, []);

  const notifyFromAlarm = useCallback(() => {
    setActiveAlarm((current) => {
      if (current) {
        AlarmService.stopAlarm(current.id);
        sendWhatsApp(current.contactPhone || '', current.contactMessage || `Já estou chegando em ${current.title}!`);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    const openAlarmFromPayload = (data: NotificationService.AlarmNotificationPayload) => {
      setActiveAlarm({
        id: data.destinationId,
        title: data.title,
        contactPhone: data.contactPhone,
        contactMessage: data.contactMessage,
      });
    };

    // Cobre o app sendo aberto a partir de um toque na notificação com o processo já morto.
    NotificationService.getLastNotificationResponseAsync().then((data) => {
      if (data) openAlarmFromPayload(data);
    });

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
              "Novo Ponto Recebido! 📍",
              `Deseja salvar o alarme para "${sharedTitle}"?`,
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

  useEffect(() => {
    if (location && destinations.length > 0) {
      const { hits, minDistanceToActiveAlarm } = AlarmService.checkProximity(
        { latitude: location.coords.latitude, longitude: location.coords.longitude },
        destinations,
        triggeredAlarms
      );

      hits.forEach(({ destination: item }) => {
        setTriggeredAlarms((prev) => [...prev, item.id]);
        AlarmService.triggerAlarm(item, 'foreground');
        loadDestinations();

        setActiveAlarm({
          id: item.id,
          title: item.title,
          contactPhone: item.contact_phone,
          contactMessage: item.contact_message,
        });
      });

      if (minDistanceToActiveAlarm !== Infinity) {
        if (minDistanceToActiveAlarm > HIGH_ACCURACY_SWITCH_METERS && isHighAccuracy) {
          setIsHighAccuracy(false);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        } else if (minDistanceToActiveAlarm <= HIGH_ACCURACY_SWITCH_METERS && !isHighAccuracy) {
          setIsHighAccuracy(true);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location, destinations, triggeredAlarms]);

  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      const currentDay = now.getDay();
      const currentTimeString = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

      let activatedAny = false;

      destinations.forEach(dest => {
        if (dest.is_active === 0 && dest.schedule_time && dest.schedule_days) {
          const daysArray = dest.schedule_days.split(',').map(Number);

          if (daysArray.includes(currentDay) && dest.schedule_time === currentTimeString) {
            try {
              StorageService.updateIsActive(dest.id, 1);
              activatedAny = true;

              setTriggeredAlarms((prev) => prev.filter((alarmId) => alarmId !== dest.id));

              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              Alert.alert(
                "Automação Premium 🤖",
                `O seu alarme para "${dest.title}" foi ativado automaticamente!`
              );
            } catch (err) {
              logger.log("Erro ao ligar o alarme automático:", err);
            }
          }
        }
      });

      if (activatedAny) {
        loadDestinations();
      }
    }, SCHEDULE_CHECK_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [destinations, loadDestinations]);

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
    notifyFromAlarm,
  };
}
