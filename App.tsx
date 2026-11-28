import { useEffect, useState, useRef, useCallback } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, TextInput, ActivityIndicator, Alert, TouchableOpacity, Platform, Animated, Easing, Dimensions, KeyboardAvoidingView, Linking, AppState } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import Purchases from 'react-native-purchases';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics'; 
import { MaterialIcons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import DateTimePicker from '@react-native-community/datetimepicker';

import BottomPanel from './src/components/buttomPanel';
import PermissionPrimer from './src/components/PermissionPrimer';
import AlarmScreen, { AlarmTarget } from './src/components/AlarmScreen';
import MapPicker, { MapPickerHandle } from './src/components/MapPicker';
import LocationBlockedScreen from './src/components/LocationBlockedScreen';
import { Destination } from './src/types';
import * as StorageService from './src/services/StorageService';
import * as GeolocationService from './src/services/GeolocationService';
import { LOCATION_TASK_NAME } from './src/services/GeolocationService';
import * as NotificationService from './src/services/NotificationService';
import * as AlarmService from './src/services/AlarmService';
import { featureFlags } from './src/config/featureFlags';
import { sanitizeTitle, clampRadius, isValidCoordinate, sanitizePhone } from './src/utils/validation';
import { logger } from './src/utils/logger';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const MAP_EXPANDED_PIXELS = SCREEN_HEIGHT * 0.85; 
const MAP_COLLAPSED_PIXELS = SCREEN_HEIGHT * 0.40; 
const ANIMATION_DURATION = 400; 

TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error) return;

  const locations = (data as { locations?: Location.LocationObject[] } | undefined)?.locations;
  const point = locations?.[0];
  if (!point) return;

  try {
    const destinations = StorageService.getAllDestinations();
    const { hits } = AlarmService.checkProximity(
      { latitude: point.coords.latitude, longitude: point.coords.longitude },
      destinations,
      []
    );

    for (const hit of hits) {
      await AlarmService.triggerAlarm(hit.destination, 'background');
    }
  } catch (e) {
    console.log('Erro na task de background:', e);
  }
});

export default function App() {

  const [isPremium, setIsPremium] = useState(false); // 📍 Mudei o padrão para FALSE para testarmos o bloqueio

  const [customAudioUri, setCustomAudioUri] = useState<string | null>(null);
  
  const [scheduleDays, setScheduleDays] = useState<number[]>([]); 
  const [scheduleTime, setScheduleTime] = useState<Date | null>(null); 
  const [showTimePicker, setShowTimePicker] = useState(false); 

  const [isAppReady, setIsAppReady] = useState(false);
  const [showPermissionPrimer, setShowPermissionPrimer] = useState(false);
  const [gpsServicesEnabled, setGpsServicesEnabled] = useState(true);
  const [foregroundPermissionDenied, setForegroundPermissionDenied] = useState(false);
  const [satelliteTimeoutReached, setSatelliteTimeoutReached] = useState(false);
  const [title, setTitle] = useState('');
  
  const [contactPhone, setContactPhone] = useState('');
  const [contactMessage, setContactMessage] = useState('');

  const [isModalVisible, setIsModalVisible] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [triggeredAlarms, setTriggeredAlarms] = useState<number[]>([]);
  const [activeAlarm, setActiveAlarm] = useState<AlarmTarget | null>(null);

  const [isHighAccuracy, setIsHighAccuracy] = useState(true);

  const [radius, setRadius] = useState(500);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [selectedLocation, setSelectedLocation] = useState<{latitude: number, longitude: number} | null>(null);
  
  const [isPanelExpanded, setIsPanelExpanded] = useState(true);
  const mapAnimatedHeight = useRef(new Animated.Value(MAP_COLLAPSED_PIXELS)).current;
  const mapRef = useRef<MapPickerHandle>(null);

  const currentHour = new Date().getHours();
  const isNightTime = currentHour >= 18 || currentHour < 6;

  const forceMapLoad = () => {
    const fallbackLocation = { coords: { latitude: -23.5225, longitude: -46.8354 } } as Location.LocationObject;
    setLocation(fallbackLocation);
    if (!selectedLocation) setSelectedLocation({ latitude: fallbackLocation.coords.latitude, longitude: fallbackLocation.coords.longitude });
    setIsAppReady(true);
  };

  const centerOnMe = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (location && mapRef.current) {
      mapRef.current.centerOnMe({ latitude: location.coords.latitude, longitude: location.coords.longitude });
    }
  };

  // 📍 FUNÇÃO DE CHECKOUT (ABRE O PAGAMENTO DO REVENUECAT)
  const handleBuyPremium = useCallback(async () => {
    try {
      const offerings = await Purchases.getOfferings();
      
      if (offerings.current !== null && offerings.current.availablePackages.length !== 0) {
        // Tenta comprar o pacote principal
        const { customerInfo } = await Purchases.purchasePackage(offerings.current.availablePackages[0]);
        
        // Verifica se a chave 'Premium' (Entitlement) foi ativada
        if (typeof customerInfo.entitlements.active['Premium'] !== "undefined") {
          setIsPremium(true);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          Alert.alert("Parabéns! 🎉", "Você agora é PRO. Aproveite os áudios e agendamentos ilimitados!");
        }
      } else {
        Alert.alert("Aviso", "Nenhum pacote de assinatura disponível no momento.");
      }
    } catch (e: any) {
      if (!e.userCancelled) {
        Alert.alert("Erro", "Ocorreu um erro ao processar o pagamento.");
      }
    }
  }, []);

  const handlePickCustomAudio = useCallback(async () => {
    if (featureFlags.customAudioRequiresPremium && !isPremium) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert("Recurso Premium 🎵", "A escolha de áudios personalizados é exclusiva da versão PRO. Deseja conhecer?", [
        { text: "Depois", style: "cancel" },
        { text: "Ver Premium", onPress: handleBuyPremium } // 📍 AGORA CHAMA O PAGAMENTO REAL
      ]);
      return;
    }

    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'audio/*' });
      if (!result.canceled && result.assets.length > 0) {
        setCustomAudioUri(result.assets[0].uri);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert("Sucesso", "Áudio personalizado selecionado com sucesso!");
      }
    } catch (error) { logger.log("Erro ao escolher áudio", error); }
  }, [isPremium, handleBuyPremium]);

  const handleSearchAddress = async () => {
    if (searchQuery.trim() === '') return;
    setIsSearching(true);
    try {
      const result = await Location.geocodeAsync(searchQuery);
      if (result.length > 0) {
        const { latitude, longitude } = result[0];
        setSelectedLocation({ latitude, longitude });
        mapRef.current?.centerOnMe({ latitude, longitude });
        setSearchQuery('');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); 
      } else {
        Alert.alert("Erro", "Endereço não encontrado.");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); 
      }
    } catch (error) { Alert.alert("Erro", "Houve um problema ao buscar o endereço."); } 
    finally { setIsSearching(false); }
  };

  const sendWhatsApp = (phone: string, message: string) => {
    const cleanPhone = sanitizePhone(phone);
    if (!cleanPhone) {
      logger.warn('Número de telefone inválido, WhatsApp não será aberto', phone);
      return;
    }
    const url = `whatsapp://send?phone=${cleanPhone}&text=${encodeURIComponent(message)}`;
    Linking.openURL(url).catch(() => Alert.alert("Aviso", "Não foi possível abrir o WhatsApp."));
  };

  const handleShareLocation = useCallback((dest: Destination) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!isValidCoordinate(dest.latitude, dest.longitude)) {
      logger.warn('handleShareLocation: destino com coordenadas inválidas, compartilhamento cancelado', dest);
      return;
    }
    const safeTitle = sanitizeTitle(dest.title);
    const safeRadius = clampRadius(dest.radius_meters);
    const link = `https://vinicius0098876.github.io/BusAlert/?title=${encodeURIComponent(safeTitle)}&lat=${dest.latitude}&lng=${dest.longitude}&radius=${safeRadius}`;
    const message = `📍 Salva esse ponto no seu Alarme de Ônibus:\n\n${link}`;
    Linking.openURL(`whatsapp://send?text=${encodeURIComponent(message)}`).catch(() => Alert.alert("Aviso", "Ocorreu um erro ao tentar abrir o WhatsApp."));
  }, []);

  const handleStopAlarm = useCallback(() => {
    if (activeAlarm) AlarmService.stopAlarm(activeAlarm.id);
    setActiveAlarm(null);
  }, [activeAlarm]);

  const handleNotifyFromAlarm = useCallback(() => {
    if (!activeAlarm) return;
    AlarmService.stopAlarm(activeAlarm.id);
    sendWhatsApp(activeAlarm.contactPhone || '', activeAlarm.contactMessage || `Já estou chegando em ${activeAlarm.title}!`);
    setActiveAlarm(null);
  }, [activeAlarm]);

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

        // 📍 1. INICIALIZANDO O REVENUECAT
        if (Platform.OS === 'android') {
          Purchases.configure({ apiKey: "goog_epxVEXerrGtRWbKVJSUtrxIvZIe" });
        }

        try {
          // Pergunta para o RevenueCat se a pessoa já assinou o Premium no passado
          const customerInfo = await Purchases.getCustomerInfo();
          if (typeof customerInfo.entitlements.active['Premium'] !== "undefined") {
            setIsPremium(true);
          }
        } catch (e) {
          logger.log("Erro ao checar status de compra do RevenueCat:", e);
        }

        try {
          let fastLocation = await GeolocationService.getLastKnownPosition();
          if (fastLocation) {
            setLocation(fastLocation);
            if (!selectedLocation) setSelectedLocation({ latitude: fastLocation.coords.latitude, longitude: fastLocation.coords.longitude });
          }
        } catch (e) { logger.log("Aguardando satélite..."); }
      }
    } catch (e) { logger.log("Erro geral:", e); }
    finally {
      setShowPermissionPrimer(false);
      setIsAppReady(true);
    }
  }, [selectedLocation]);

  const handleRetryLocationSetup = useCallback(() => {
    setIsAppReady(false);
    finishAppSetup();
  }, [finishAppSetup]);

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
    const timeoutId = setTimeout(() => setSatelliteTimeoutReached(true), 18000);
    return () => clearTimeout(timeoutId);
  }, [isAppReady, location, gpsServicesEnabled, foregroundPermissionDenied]);

  const handleRetrySatelliteFix = useCallback(async () => {
    try {
      const fastLocation = await GeolocationService.getLastKnownPosition();
      if (fastLocation) {
        setLocation(fastLocation);
        if (!selectedLocation) setSelectedLocation({ latitude: fastLocation.coords.latitude, longitude: fastLocation.coords.longitude });
        setSatelliteTimeoutReached(false);
      } else {
        Alert.alert("Ainda sem sinal", "Tente se mover para um local mais aberto, com vista pro céu.");
      }
    } catch (e) {
      Alert.alert("Ainda sem sinal", "Tente se mover para um local mais aberto, com vista pro céu.");
    }
  }, [selectedLocation]);

  useEffect(() => {
    async function prepareApp() {
      try {
        StorageService.initDatabase();
        loadDestinations();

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
        await GeolocationService.startBackgroundUpdates(
          accuracyMode,
          isHighAccuracy ? "Alarme: 🎯 Alta Precisão" : "Alarme: 🔋 Economia de Bateria",
          isHighAccuracy ? "Monitorando chegada ao destino..." : "Longe do destino. Modo cruzeiro ativo."
        );
      }
    }
    startDynamicTracking();
    return () => { if (locationSub) locationSub.remove(); };
  }, [isHighAccuracy, isAppReady]); 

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
        if (minDistanceToActiveAlarm > 3000 && isHighAccuracy) {
          setIsHighAccuracy(false);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        } else if (minDistanceToActiveAlarm <= 3000 && !isHighAccuracy) {
          setIsHighAccuracy(true);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }
      }
    }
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
    }, 30000); 

    return () => clearInterval(interval);
  }, [destinations]);

  const loadDestinations = useCallback(() => {
    try {
      setDestinations(StorageService.getAllDestinations());
    } catch (error) { logger.log("Erro ao carregar dados:", error); }
  }, []);

  const handleSave = useCallback(() => {
    if (title.trim() === '' || !selectedLocation) {
      Alert.alert("Aviso", "Escolha um local no mapa e digite um nome antes de salvar.");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    try {
      const totalPoints = StorageService.countDestinations();

      if (!isPremium && totalPoints >= featureFlags.maxFreePoints) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        Alert.alert(
          "Limite atingido! 🚀",
          `Na versão gratuita você pode salvar até ${featureFlags.maxFreePoints} pontos. \n\nQue tal se tornar Premium para salvar destinos ilimitados e apoiar a ideia da Rebeca?`,
          [
            { text: "Depois", style: "cancel" },
            { text: "CONHECER O PRO", onPress: handleBuyPremium } // 📍 AGORA CHAMA O PAGAMENTO REAL
          ]
        );
        return; 
      }

      const daysString = scheduleDays.length > 0 ? scheduleDays.join(',') : null;
      const timeString = scheduleTime ? `${scheduleTime.getHours().toString().padStart(2, '0')}:${scheduleTime.getMinutes().toString().padStart(2, '0')}` : null;

      StorageService.insertDestination({
        title: sanitizeTitle(title),
        latitude: selectedLocation.latitude,
        longitude: selectedLocation.longitude,
        radiusMeters: clampRadius(radius),
        soundEnabled,
        vibrationEnabled,
        contactPhone,
        contactMessage,
        customAudioUri,
        scheduleDaysCsv: daysString,
        scheduleTime: timeString,
      });

      setTitle('');
      setContactPhone('');     
      setContactMessage(''); 
      setCustomAudioUri(null); 
      setScheduleDays([]);     
      setScheduleTime(null);   
      
      loadDestinations();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); 
      setIsModalVisible(false); 
    } catch (error) { 
      Alert.alert("Erro ao Salvar", "Não foi possível salvar o ponto.");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  }, [title, selectedLocation, isPremium, radius, soundEnabled, vibrationEnabled, contactPhone, contactMessage, customAudioUri, scheduleDays, scheduleTime, handleBuyPremium, loadDestinations]);

  const handleDelete = useCallback((id: number) => {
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

  const handleToggleActive = useCallback((id: number, currentStatus: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newStatus = currentStatus === 1 ? 0 : 1;
    try {
      StorageService.updateIsActive(id, newStatus);
      if (newStatus === 1) setTriggeredAlarms((prev) => prev.filter((alarmId) => alarmId !== id));
      loadDestinations();
    } catch (error) {}
  }, [loadDestinations]);

  const togglePanel = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const nextExpanded = !isPanelExpanded;
    setIsPanelExpanded(nextExpanded);

    Animated.timing(mapAnimatedHeight, {
      toValue: nextExpanded ? MAP_COLLAPSED_PIXELS : MAP_EXPANDED_PIXELS,
      duration: ANIMATION_DURATION,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
      useNativeDriver: false,
    }).start();
  }, [isPanelExpanded, mapAnimatedHeight]);

  if (activeAlarm) {
    return (
      <AlarmScreen
        isNightTime={isNightTime}
        target={activeAlarm}
        onStop={handleStopAlarm}
        onNotifyWhatsApp={handleNotifyFromAlarm}
      />
    );
  }

  if (showPermissionPrimer) {
    return <PermissionPrimer isNightTime={isNightTime} onContinue={finishAppSetup} />;
  }

  if (isAppReady && !gpsServicesEnabled) {
    return (
      <LocationBlockedScreen
        isNightTime={isNightTime}
        icon="location-off"
        title="GPS Desligado"
        message="O alarme precisa do GPS ligado pra saber quando você chega no seu destino. Ative a localização do aparelho pra continuar."
        settingsButtonLabel="Abrir Configurações de Localização"
        onOpenSettings={openLocationSettings}
        onRetry={handleRetryLocationSetup}
      />
    );
  }

  if (isAppReady && foregroundPermissionDenied) {
    return (
      <LocationBlockedScreen
        isNightTime={isNightTime}
        icon="my-location"
        title="Permissão de Localização Necessária"
        message="Sem acesso à localização, o app não consegue monitorar a distância até o seu ponto. Permita o acesso à localização nas configurações do app."
        settingsButtonLabel="Abrir Configurações do App"
        onOpenSettings={openAppSettings}
        onRetry={handleRetryLocationSetup}
      />
    );
  }

  if (!isAppReady) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', backgroundColor: isNightTime ? '#1a1a1a' : '#FFF' }]}>
        <ActivityIndicator size="large" color="#007BFF" />
        <Text style={{ marginTop: 10, color: isNightTime ? '#AAA' : '#666' }}>Iniciando GPS e Mapas...</Text>
      </View>
    );
  }

  const hasActiveDestination = destinations.some(d => d.is_active === 1);

  return (
    <KeyboardAvoidingView 
      style={[styles.container, { backgroundColor: isNightTime ? '#121212' : '#FFF' }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <Animated.View style={[styles.mapContainer, { height: mapAnimatedHeight }]}>
        {location ? (
          <MapPicker
            ref={mapRef}
            isNightTime={isNightTime}
            location={{ latitude: location.coords.latitude, longitude: location.coords.longitude }}
            selectedLocation={selectedLocation}
            radius={radius}
            destinations={destinations}
            onPressMap={(coords) => {
              setSelectedLocation(coords);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
          />
        ) : (
          <View style={[styles.loadingMap, { backgroundColor: isNightTime ? '#242f3e' : '#E0E0E0' }]}>
            <ActivityIndicator size="large" color="#007BFF" />
            <Text style={{ marginTop: 10, color: isNightTime ? '#AAA' : '#666', fontWeight: 'bold' }}>Buscando satélites...</Text>
            {satelliteTimeoutReached && (
              <Text style={{ marginTop: 8, color: isNightTime ? '#888' : '#999', fontSize: 12, textAlign: 'center', paddingHorizontal: 30 }}>
                Isso está demorando mais que o normal. Tente se mover para um local mais aberto.
              </Text>
            )}
            {satelliteTimeoutReached && (
              <TouchableOpacity onPress={handleRetrySatelliteFix} style={{ marginTop: 16, backgroundColor: '#007BFF', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 }}>
                <Text style={{ color: '#FFF', fontWeight: 'bold' }}>Tentar Novamente</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={forceMapLoad} style={{ marginTop: 12, backgroundColor: '#FF3B30', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 }}>
              <Text style={{ color: '#FFF', fontWeight: 'bold' }}>Pular e Abrir Mapa</Text>
            </TouchableOpacity>
          </View>
        )}

        {hasActiveDestination && (
          <View style={[styles.accuracyBadge, { backgroundColor: isNightTime ? '#333' : '#FFF' }]}>
            <MaterialIcons 
              name={isHighAccuracy ? "gps-fixed" : "battery-charging-full"} 
              size={18} 
              color={isHighAccuracy ? "#FF3B30" : "#34C759"} 
            />
            <Text style={[styles.accuracyBadgeText, { color: isHighAccuracy ? "#FF3B30" : "#34C759" }]}>
              {isHighAccuracy ? "Sinal GPS: Alta Precisão" : "Sinal GPS: Economia"}
            </Text>
          </View>
        )}

        {location && (
          <TouchableOpacity style={[styles.centerButton, { backgroundColor: isNightTime ? '#333' : '#FFF' }]} onPress={centerOnMe}>
            <MaterialIcons name="my-location" size={24} color={isNightTime ? "#4da6ff" : "#007BFF"} />
          </TouchableOpacity>
        )}

        <View style={[styles.searchBarContainer, { backgroundColor: isNightTime ? '#333' : '#FFF' }]}>
          <TextInput 
            style={[styles.searchInput, { color: isNightTime ? '#FFF' : '#000' }]} 
            placeholder="Pesquise ou toque no mapa..." 
            placeholderTextColor={isNightTime ? '#AAA' : '#888'}
            value={searchQuery} 
            onChangeText={setSearchQuery} 
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} style={{ paddingHorizontal: 10, justifyContent: 'center' }}>
              <MaterialIcons name="close" size={20} color={isNightTime ? "#AAA" : "#888"} />
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={handleSearchAddress} style={styles.searchButton}>
            {isSearching ? <ActivityIndicator color="#FFF" /> : <MaterialIcons name="search" size={24} color="#FFF" />}
          </TouchableOpacity>
        </View>
      </Animated.View>

      <BottomPanel 
        isNightTime={isNightTime}
        isPanelExpanded={isPanelExpanded}
        togglePanel={togglePanel}
        radius={radius}
        setRadius={setRadius}
        soundEnabled={soundEnabled}
        setSoundEnabled={setSoundEnabled}
        vibrationEnabled={vibrationEnabled}
        setVibrationEnabled={setVibrationEnabled}
        title={title}
        setTitle={setTitle}
        contactPhone={contactPhone}             
        setContactPhone={setContactPhone}       
        contactMessage={contactMessage}         
        setContactMessage={setContactMessage}   
        handleSave={handleSave}
        destinations={destinations}
        handleToggleActive={handleToggleActive}
        handleDelete={handleDelete}
        handleShare={handleShareLocation}
        isModalVisible={isModalVisible}         
        setIsModalVisible={setIsModalVisible}
        
        customAudioUri={customAudioUri}
        handlePickCustomAudio={handlePickCustomAudio}   
        
        scheduleDays={scheduleDays}
        setScheduleDays={setScheduleDays}
        scheduleTime={scheduleTime}
        setScheduleTime={setScheduleTime}
        showTimePicker={showTimePicker}
        setShowTimePicker={setShowTimePicker}
        
        // 📍 O PAINEL INFERIOR AGORA REAGE AO STATUS VERDADEIRO DO REVENUECAT
        isPremium={isPremium}
      />

      <StatusBar style={isNightTime ? "light" : "dark"} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  mapContainer: { width: '100%' },
  loadingMap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  searchBarContainer: { position: 'absolute', top: 50, left: 15, right: 15, flexDirection: 'row', borderRadius: 8, elevation: 5, padding: 5, alignItems: 'center' },
  searchInput: { flex: 1, height: 40, paddingHorizontal: 15 },
  searchButton: { backgroundColor: '#007BFF', width: 40, height: 40, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  centerButton: { position: 'absolute', bottom: 40, right: 15, padding: 10, borderRadius: 30, elevation: 5 }, 
  accuracyBadge: { position: 'absolute', top: 110, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20, elevation: 6, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 3.84 },
  accuracyBadgeText: { marginLeft: 6, fontSize: 13, fontWeight: 'bold' }
});