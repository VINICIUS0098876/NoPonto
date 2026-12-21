import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as GeolocationService from '../services/GeolocationService';
import * as NotificationService from '../services/NotificationService';
import * as AlarmService from '../services/AlarmService';
import * as ScheduleService from '../services/ScheduleService';
import { logger } from '../utils/logger';

const SATELLITE_TIMEOUT_MS = 18000;

// alarm: há alarme ativo ou tocando. schedule: só esperando o horário de um agendamento.
export type MonitoringMode = 'alarm' | 'schedule';

export interface UseGpsStatusResult {
  location: Location.LocationObject | null;
  gpsServicesEnabled: boolean;
  foregroundPermissionDenied: boolean;
  satelliteTimeoutReached: boolean;
  // O usuário abriu o mapa sem esperar o GPS. Nenhuma posição é inventada: location segue null.
  satelliteWaitSkipped: boolean;
  // Permissão concedida só como "Aproximada": o alarme não consegue disparar.
  isApproximateLocation: boolean;
  requestPreciseLocation: () => void;
  showPermissionPrimer: boolean;
  isAppReady: boolean;
  finishAppSetup: () => Promise<void>;
  retryGpsCheck: () => void;
  skipSatelliteWait: () => void;
  retrySatelliteFix: () => Promise<void>;
  openLocationSettings: () => void;
  openAppSettings: () => void;
  setMonitoring: (mode: MonitoringMode | null, description: string) => void;
}

function isApproximate(response: Location.LocationPermissionResponse): boolean {
  return response.status === 'granted' && response.android?.accuracy === 'coarse';
}

export function useGpsStatus(): UseGpsStatusResult {
  const [isAppReady, setIsAppReady] = useState(false);
  const [showPermissionPrimer, setShowPermissionPrimer] = useState(false);
  const [gpsServicesEnabled, setGpsServicesEnabled] = useState(true);
  const [foregroundPermissionDenied, setForegroundPermissionDenied] = useState(false);
  const [satelliteTimeoutReached, setSatelliteTimeoutReached] = useState(false);
  const [satelliteWaitSkipped, setSatelliteWaitSkipped] = useState(false);
  const [isApproximateLocation, setIsApproximateLocation] = useState(false);
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');
  const [monitoringMode, setMonitoringMode] = useState<MonitoringMode | null>(null);
  const [monitoringDescription, setMonitoringDescription] = useState('');
  const watcherRef = useRef<GeolocationService.PositionWatcher | null>(null);

  const setMonitoring = useCallback((mode: MonitoringMode | null, description: string) => {
    setMonitoringMode(mode);
    setMonitoringDescription(description);
  }, []);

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

      const fgResponse = await GeolocationService.requestForegroundPermission();
      const fgStatus = fgResponse.status;
      setForegroundPermissionDenied(fgStatus !== 'granted');
      setIsApproximateLocation(isApproximate(fgResponse));

      if (fgStatus === 'granted') {
        const { status: bgStatus } = await GeolocationService.requestBackgroundPermission();
        if (bgStatus !== 'granted') {
          Alert.alert(
            "Confiabilidade reduzida",
            "Sem a permissão de localização \"o tempo todo\", o alarme pode não disparar com o app minimizado ou a tela bloqueada. Dá pra ativar depois em Ajustes > Apps > NoPonto > Permissões > Localização."
          );
        }
        await AlarmService.configureAudioMode();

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
    setSatelliteWaitSkipped(true);
  }, []);

  // No Android 12+, pedir de novo mostra a opção de trocar "Aproximada" por "Precisa". Se o
  // sistema não mostrar (o usuário já recusou antes), só resta o app de Ajustes.
  const requestPreciseLocation = useCallback(() => {
    Alert.alert(
      "Localização aproximada",
      "Com a localização aproximada, o erro é de quilômetros e o alarme não consegue saber quando você chega. Permita a localização precisa.",
      [
        { text: "Agora não", style: "cancel" },
        { text: "Permitir precisa", onPress: async () => {
          try {
            const response = await GeolocationService.requestForegroundPermission();
            const stillApproximate = isApproximate(response);
            setIsApproximateLocation(stillApproximate);
            if (stillApproximate) {
              Alert.alert(
                "Ative a localização precisa",
                "Em Ajustes > Permissões > Localização, ligue \"Usar localização precisa\".",
                [
                  { text: "Cancelar", style: "cancel" },
                  { text: "Abrir Ajustes", onPress: () => Linking.openSettings() },
                ]
              );
            }
          } catch (e) { logger.log('Erro ao pedir localização precisa:', e); }
        }},
      ]
    );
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
    const subscription = AppState.addEventListener('change', (nextState) => {
      setIsAppActive(nextState === 'active');
      // O usuário pode ter trocado a precisão nos Ajustes.
      if (nextState === 'active') {
        GeolocationService.getForegroundPermissionStatus()
          .then((response) => setIsApproximateLocation(isApproximate(response)))
          .catch(() => undefined);
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    // Tudo checado aqui, e não em efeitos: o React não garante renderizar com a tela apagada.
    const watcher = GeolocationService.createPositionWatcher((newLocation) => {
      setLocation(newLocation);
      try {
        if (ScheduleService.activateDueSchedules().length > 0) {
          watcher.setProfile('precise').catch((e) => logger.log('Erro ao aumentar a precisão:', e));
        }
      } catch (e) { logger.log('Erro ao checar agendamentos:', e); }
      AlarmService.processPositions([newLocation]).catch((e) => logger.log('Erro ao checar proximidade:', e));
    });
    watcherRef.current = watcher;
    return () => {
      watcherRef.current = null;
      watcher.setProfile(null).catch(() => undefined);
    };
  }, []);

  // Com um alarme ativo, o GPS direto continua com a tela bloqueada: ele não passa pela fila
  // de jobs do Android, que atrasa as entregas da task.
  const needsPreciseWatch = isAppActive || monitoringMode === 'alarm';
  const watchProfile = !isAppReady ? null : needsPreciseWatch ? 'precise' : monitoringMode === 'schedule' ? 'standby' : null;

  useEffect(() => {
    watcherRef.current?.setProfile(watchProfile).catch((e) => logger.log('Erro ao iniciar rastreamento:', e));
  }, [watchProfile]);

  // O foreground service mantém processo e GPS vivos com a tela apagada. Só é ligado ou
  // desligado com o app visível, então um alarme que dispare em segundo plano não perde o
  // serviço que sustenta o áudio. Iniciado com o app aberto, funciona até sem a permissão
  // de localização "o tempo todo".
  useEffect(() => {
    if (!isAppReady || !isAppActive) return;
    (async () => {
      if (monitoringMode === null) {
        await GeolocationService.stopBackgroundUpdates();
        return;
      }
      const { status: fgStatus } = await GeolocationService.getForegroundPermissionStatus();
      if (fgStatus !== 'granted') return;
      if (monitoringMode === 'alarm') {
        await GeolocationService.startBackgroundUpdates('precise', 'NoPonto ativo', `Monitorando sua chegada: ${monitoringDescription}`);
      } else {
        await GeolocationService.startBackgroundUpdates('standby', 'NoPonto', `Alarme agendado: ${monitoringDescription}`);
      }
    })().catch((e) => logger.log('Erro ao atualizar monitoramento em segundo plano:', e));
  }, [isAppReady, isAppActive, monitoringMode, monitoringDescription]);

  return {
    location,
    gpsServicesEnabled,
    foregroundPermissionDenied,
    satelliteTimeoutReached,
    satelliteWaitSkipped,
    isApproximateLocation,
    requestPreciseLocation,
    showPermissionPrimer,
    isAppReady,
    finishAppSetup,
    retryGpsCheck,
    skipSatelliteWait,
    retrySatelliteFix,
    openLocationSettings,
    openAppSettings,
    setMonitoring,
  };
}
