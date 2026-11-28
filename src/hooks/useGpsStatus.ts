import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import { Audio } from 'expo-av';
import * as GeolocationService from '../services/GeolocationService';
import * as NotificationService from '../services/NotificationService';
import { logger } from '../utils/logger';

const FALLBACK_LOCATION = { coords: { latitude: -23.5225, longitude: -46.8354 } } as Location.LocationObject;
const SATELLITE_TIMEOUT_MS = 18000;

export interface UseGpsStatusResult {
  location: Location.LocationObject | null;
  isHighAccuracy: boolean;
  setIsHighAccuracy: (value: boolean) => void;
  gpsServicesEnabled: boolean;
  foregroundPermissionDenied: boolean;
  satelliteTimeoutReached: boolean;
  showPermissionPrimer: boolean;
  isAppReady: boolean;
  finishAppSetup: () => Promise<void>;
  retryGpsCheck: () => void;
  skipSatelliteWait: () => void;
  retrySatelliteFix: () => Promise<void>;
  openLocationSettings: () => void;
  openAppSettings: () => void;
  updateForegroundNotificationText: (title: string, body: string) => Promise<void>;
}

export function useGpsStatus(): UseGpsStatusResult {
  const [isAppReady, setIsAppReady] = useState(false);
  const [showPermissionPrimer, setShowPermissionPrimer] = useState(false);
  const [gpsServicesEnabled, setGpsServicesEnabled] = useState(true);
  const [foregroundPermissionDenied, setForegroundPermissionDenied] = useState(false);
  const [satelliteTimeoutReached, setSatelliteTimeoutReached] = useState(false);
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [isHighAccuracy, setIsHighAccuracy] = useState(true);
  // Guarda o último título/texto aplicado na notificação de monitoramento, pra que a
  // troca de modo de precisão (que reinicia o rastreamento em segundo plano) não
  // sobrescreva um texto já customizado (ex.: "Monitoramento de Viagem") com o padrão.
  const notificationTextRef = useRef({ title: 'BusAlerta', body: 'Pronto para monitorar seu destino' });

  const finishAppSetup = useCallback(async () => {
    try {
      await NotificationService.configureAlarmChannelAsync();
      const notificationsGranted = await NotificationService.requestNotificationPermissionAsync();
      if (!notificationsGranted) {
        Alert.alert("Aviso", "Sem permissão de notificação, o alarme pode falhar se a tela desligar.");
      }

      const servicesEnabled = await GeolocationService.hasServicesEnabled();
      setGpsServicesEnabled(servicesEnabled);
      if (!servicesEnabled) {
        setShowPermissionPrimer(false);
        setIsAppReady(true);
        return;
      }

      const { status: fgStatus } = await GeolocationService.requestForegroundPermission();
      setForegroundPermissionDenied(fgStatus !== 'granted');

      if (fgStatus === 'granted') {
        const { status: bgStatus } = await GeolocationService.requestBackgroundPermission();
        if (bgStatus !== 'granted') {
          Alert.alert(
            "Confiabilidade reduzida",
            "Sem a permissão de localização \"o tempo todo\", o alarme pode não disparar com o app minimizado ou a tela bloqueada. Dá pra ativar depois em Ajustes > Apps > Alarme de Ponto > Permissões > Localização."
          );
        }
        await Audio.setAudioModeAsync({ staysActiveInBackground: true, playsInSilentModeIOS: true });

        try {
          let fastLocation = await GeolocationService.getLastKnownPosition();
          if (fastLocation) {
            setLocation(fastLocation);
          }
        } catch (e) { logger.log("Aguardando satélite..."); }
      }
    } catch (e) { logger.log("Erro geral:", e); }
    finally {
      setShowPermissionPrimer(false);
      setIsAppReady(true);
    }
  }, []);

  const retryGpsCheck = useCallback(() => {
    setIsAppReady(false);
    finishAppSetup();
  }, [finishAppSetup]);

  const skipSatelliteWait = useCallback(() => {
    setLocation(FALLBACK_LOCATION);
    setIsAppReady(true);
  }, []);

  const retrySatelliteFix = useCallback(async () => {
    try {
      const fastLocation = await GeolocationService.getLastKnownPosition();
      if (fastLocation) {
        setLocation(fastLocation);
        setSatelliteTimeoutReached(false);
      } else {
        Alert.alert("Ainda sem sinal", "Tente se mover para um local mais aberto, com vista pro céu.");
      }
    } catch (e) {
      Alert.alert("Ainda sem sinal", "Tente se mover para um local mais aberto, com vista pro céu.");
    }
  }, []);

  const openLocationSettings = useCallback(() => {
    if (Platform.OS === 'android') {
      Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(() => Linking.openSettings());
    } else {
      // A Apple não expõe um link direto pro toggle de Serviços de Localização do sistema
      // (só pras configurações do próprio app) — por isso o texto da tela explica o caminho manual.
      Linking.openSettings();
    }
  }, []);

  const openAppSettings = useCallback(() => {
    Linking.openSettings();
  }, []);

  useEffect(() => {
    async function prepareApp() {
      try {
        const { status: currentFgStatus } = await GeolocationService.getForegroundPermissionStatus();
        if (currentFgStatus === 'granted') {
          await finishAppSetup();
        } else {
          setShowPermissionPrimer(true);
        }
      } catch (e) {
        logger.log("Erro geral:", e);
        setIsAppReady(true);
      }
    }
    prepareApp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reconfirma GPS/permissão quando o usuário volta do app de Ajustes, sem precisar
  // apertar manualmente em "tentar de novo".
  useEffect(() => {
    if (!isAppReady || (gpsServicesEnabled && !foregroundPermissionDenied)) return;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        finishAppSetup();
      }
    });
    return () => subscription.remove();
  }, [isAppReady, gpsServicesEnabled, foregroundPermissionDenied, finishAppSetup]);

  useEffect(() => {
    if (!isAppReady || location || gpsServicesEnabled === false || foregroundPermissionDenied) {
      setSatelliteTimeoutReached(false);
      return;
    }
    const timeoutId = setTimeout(() => setSatelliteTimeoutReached(true), SATELLITE_TIMEOUT_MS);
    return () => clearTimeout(timeoutId);
  }, [isAppReady, location, gpsServicesEnabled, foregroundPermissionDenied]);

  useEffect(() => {
    let locationSub: Location.LocationSubscription | null = null;

    async function startDynamicTracking() {
      if (!isAppReady) return;
      let { status: fgStatus } = await GeolocationService.getForegroundPermissionStatus();
      if (fgStatus !== 'granted') return;

      const accuracyMode: GeolocationService.AccuracyMode = isHighAccuracy ? 'high' : 'balanced';

      locationSub = await GeolocationService.watchPosition(accuracyMode, (newLocation) => {
        setLocation(newLocation);
      });

      let { status: bgStatus } = await GeolocationService.getBackgroundPermissionStatus();
      if (bgStatus === 'granted') {
        const { title, body } = notificationTextRef.current;
        await GeolocationService.startBackgroundUpdates(accuracyMode, title, body);
      }
    }
    startDynamicTracking();
    return () => { if (locationSub) locationSub.remove(); };
  }, [isHighAccuracy, isAppReady]);

  const updateForegroundNotificationText = useCallback(async (title: string, body: string) => {
    notificationTextRef.current = { title, body };
    try {
      const { status: bgStatus } = await GeolocationService.getBackgroundPermissionStatus();
      if (bgStatus !== 'granted') return;
      const accuracyMode: GeolocationService.AccuracyMode = isHighAccuracy ? 'high' : 'balanced';
      await GeolocationService.startBackgroundUpdates(accuracyMode, title, body);
    } catch (e) {
      logger.log('Erro ao atualizar notificação de monitoramento:', e);
    }
  }, [isHighAccuracy]);

  return {
    location,
    isHighAccuracy,
    setIsHighAccuracy,
    gpsServicesEnabled,
    foregroundPermissionDenied,
    satelliteTimeoutReached,
    showPermissionPrimer,
    isAppReady,
    finishAppSetup,
    retryGpsCheck,
    skipSatelliteWait,
    retrySatelliteFix,
    openLocationSettings,
    openAppSettings,
    updateForegroundNotificationText,
  };
}
