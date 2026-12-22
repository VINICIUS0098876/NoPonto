import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as GeolocationService from '../services/GeolocationService';
import * as NotificationService from '../services/NotificationService';
import * as AlarmService from '../services/AlarmService';
import * as PositionPipeline from '../services/positionPipeline';
import * as StorageService from '../services/StorageService';
import { logger } from '../utils/logger';

const SATELLITE_TIMEOUT_MS = 18000;
const NOTIFICATION_PROMPT_SHOWN_KEY = 'notification_prompt_shown';

// No Android, "negado uma vez" e "nunca pedido" têm o mesmo status. Sem guardar que o pedido
// já foi feito, ele reapareceria a cada abertura. Se o banco falhar, pede (inofensivo).
function wasNotificationPromptShown(): boolean {
  try {
    StorageService.initDatabase();
    return StorageService.getSetting(NOTIFICATION_PROMPT_SHOWN_KEY) !== null;
  } catch (e) { return false; }
}

function markNotificationPromptShown() {
  try { StorageService.setSetting(NOTIFICATION_PROMPT_SHOWN_KEY, '1'); } catch (e) { logger.log('Erro ao salvar pedido de notificação:', e); }
}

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
  // Notificações negadas: o alarme toca, mas sem notificação nem lembrete de agendamento.
  notificationsDenied: boolean;
  requestNotifications: () => void;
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
  const [notificationsDenied, setNotificationsDenied] = useState(false);
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');
  const [monitoringMode, setMonitoringMode] = useState<MonitoringMode | null>(null);
  const [monitoringDescription, setMonitoringDescription] = useState('');
  // O pedido de localização do sistema já foi mostrado nesta sessão. Ao voltar pro app, só
  // os botões da tela de bloqueio pedem de novo.
  const foregroundRequestedRef = useRef(false);

  const setMonitoring = useCallback((mode: MonitoringMode | null, description: string) => {
    setMonitoringMode(mode);
    setMonitoringDescription(description);
  }, []);

  const finishAppSetup = useCallback(async () => {
    try {
      await NotificationService.configureAlarmChannelAsync();
      try {
        let notificationState: NotificationService.NotificationPermissionState;
        if (wasNotificationPromptShown()) {
          notificationState = await NotificationService.getNotificationPermissionAsync();
        } else {
          notificationState = await NotificationService.requestNotificationPermissionAsync();
          markNotificationPromptShown();
        }
        setNotificationsDenied(!notificationState.granted);
      } catch (e) { logger.log('Erro ao checar notificações:', e); }

      const servicesEnabled = await GeolocationService.hasServicesEnabled();
      setGpsServicesEnabled(servicesEnabled);
      if (!servicesEnabled) {
        setShowPermissionPrimer(false);
        setIsAppReady(true);
        return;
      }

      foregroundRequestedRef.current = true;
      const fgResponse = await GeolocationService.requestForegroundPermission();
      const fgStatus = fgResponse.status;
      setForegroundPermissionDenied(fgStatus !== 'granted');
      setIsApproximateLocation(isApproximate(fgResponse));

      if (fgStatus === 'granted') {
        // No Android, o serviço de primeiro plano (iniciado com o app aberto) basta, sem
        // localização "o tempo todo". No iOS, o segundo plano precisa de "Sempre"; o sistema
        // só mostra esse pedido uma vez.
        if (Platform.OS === 'ios') {
          await GeolocationService.requestBackgroundPermission();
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

  const requestNotifications = useCallback(async () => {
    try {
      const current = await NotificationService.getNotificationPermissionAsync();
      if (current.granted) {
        setNotificationsDenied(false);
        return;
      }
      // Negado de vez, ou desligado nos Ajustes: o sistema não mostra mais o pedido.
      if (!current.canAskAgain) {
        Alert.alert(
          "Notificações desligadas",
          "Sem notificações, o alarme toca sem o botão de desligar na tela bloqueada e os alarmes agendados não são lembrados. Ative em Ajustes > Notificações.",
          [
            { text: "Agora não", style: "cancel" },
            { text: "Abrir Ajustes", onPress: () => Linking.openSettings() },
          ]
        );
        return;
      }
      const response = await NotificationService.requestNotificationPermissionAsync();
      setNotificationsDenied(!response.granted);
    } catch (e) { logger.log('Erro ao pedir notificações:', e); }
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
  // apertar manualmente em "tentar de novo". Só confere o estado: um pedido do sistema
  // reaparecendo a cada volta pro app seria insistente. A exceção é quando o GPS estava
  // desligado e a localização ainda nunca foi pedida.
  useEffect(() => {
    if (!isAppReady || (gpsServicesEnabled && !foregroundPermissionDenied)) return;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      (async () => {
        const servicesEnabled = await GeolocationService.hasServicesEnabled();
        if (!servicesEnabled) {
          setGpsServicesEnabled(false);
          return;
        }
        const { status } = await GeolocationService.getForegroundPermissionStatus();
        if (status === 'granted' || !foregroundRequestedRef.current) {
          await finishAppSetup();
        } else {
          setGpsServicesEnabled(true);
          setForegroundPermissionDenied(true);
        }
      })().catch((e) => logger.log('Erro ao reconferir permissões:', e));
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
      // O usuário pode ter trocado a precisão ou as notificações nos Ajustes.
      if (nextState === 'active') {
        GeolocationService.getForegroundPermissionStatus()
          .then((response) => setIsApproximateLocation(isApproximate(response)))
          .catch(() => undefined);
        NotificationService.getNotificationPermissionAsync()
          .then((state) => setNotificationsDenied(!state.granted))
          .catch(() => undefined);
      }
    });
    return () => subscription.remove();
  }, []);

  // Só mostra a posição na tela. A checagem do alarme fica no positionPipeline, fora do React.
  useEffect(() => PositionPipeline.addPositionListener(setLocation), []);

  // Com um alarme ativo, o GPS direto continua com a tela bloqueada: ele não passa pela fila
  // de jobs do Android, que atrasa as entregas da task. Não para ao desmontar: fechar o app
  // nos recentes desmonta o React, mas o alarme precisa continuar.
  const needsPreciseWatch = isAppActive || monitoringMode === 'alarm';
  const watchProfile = needsPreciseWatch ? 'precise' : monitoringMode === 'schedule' ? 'standby' : null;

  useEffect(() => {
    // Antes de o app ficar pronto o modo ainda não é conhecido: não mexe no que já está rodando
    // (ao reabrir o app com um alarme ativo, o GPS não pode piscar).
    if (!isAppReady) return;
    PositionPipeline.positionWatcher.setProfile(watchProfile).catch((e) => logger.log('Erro ao iniciar rastreamento:', e));
  }, [isAppReady, watchProfile]);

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
    notificationsDenied,
    requestNotifications,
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
