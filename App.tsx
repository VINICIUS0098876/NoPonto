import { useEffect, useState, useRef, useCallback } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, TextInput, ActivityIndicator, Alert, TouchableOpacity, Platform, Animated, Easing, Dimensions, KeyboardAvoidingView } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import Purchases from 'react-native-purchases';
import * as Haptics from 'expo-haptics';
import { MaterialIcons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';

import BottomPanel from './src/components/buttomPanel';
import PermissionPrimer from './src/components/PermissionPrimer';
import AlarmScreen from './src/components/AlarmScreen';
import MapPicker, { MapPickerHandle } from './src/components/MapPicker';
import LocationBlockedScreen from './src/components/LocationBlockedScreen';
import * as StorageService from './src/services/StorageService';
import { LOCATION_TASK_NAME } from './src/services/GeolocationService';
import * as AlarmService from './src/services/AlarmService';
import { featureFlags } from './src/config/featureFlags';
import { logger } from './src/utils/logger';
import { useThemeMode } from './src/hooks/useThemeMode';
import { useGpsStatus } from './src/hooks/useGpsStatus';
import { useDestinations } from './src/hooks/useDestinations';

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
  const { isNightTime } = useThemeMode();
  const [isPremium, setIsPremium] = useState(false);

  const {
    location, isHighAccuracy, setIsHighAccuracy, gpsServicesEnabled, foregroundPermissionDenied,
    satelliteTimeoutReached, showPermissionPrimer, isAppReady,
    finishAppSetup, retryGpsCheck, skipSatelliteWait, retrySatelliteFix,
    openLocationSettings, openAppSettings,
  } = useGpsStatus(setIsPremium);

  const {
    destinations, activeAlarm, saveDestination, deleteDestination, toggleActive,
    shareLocation, stopAlarm, notifyFromAlarm,
  } = useDestinations(location, isHighAccuracy, setIsHighAccuracy);

  const [customAudioUri, setCustomAudioUri] = useState<string | null>(null);
  const [scheduleDays, setScheduleDays] = useState<number[]>([]);
  const [scheduleTime, setScheduleTime] = useState<Date | null>(null);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [title, setTitle] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [radius, setRadius] = useState(500);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [selectedLocation, setSelectedLocation] = useState<{ latitude: number, longitude: number } | null>(null);
  const [isPanelExpanded, setIsPanelExpanded] = useState(true);
  const mapAnimatedHeight = useRef(new Animated.Value(MAP_COLLAPSED_PIXELS)).current;
  const mapRef = useRef<MapPickerHandle>(null);

  // Preenche o ponto selecionado com a primeira localização disponível, caso o
  // usuário ainda não tenha escolhido nenhum local manualmente.
  useEffect(() => {
    if (location && !selectedLocation) {
      setSelectedLocation({ latitude: location.coords.latitude, longitude: location.coords.longitude });
    }
  }, [location, selectedLocation]);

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

  const handleSave = useCallback(() => {
    if (title.trim() === '' || !selectedLocation) {
      Alert.alert("Aviso", "Escolha um local no mapa e digite um nome antes de salvar.");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    const daysString = scheduleDays.length > 0 ? scheduleDays.join(',') : null;
    const timeString = scheduleTime ? `${scheduleTime.getHours().toString().padStart(2, '0')}:${scheduleTime.getMinutes().toString().padStart(2, '0')}` : null;

    const saved = saveDestination(
      {
        title,
        latitude: selectedLocation.latitude,
        longitude: selectedLocation.longitude,
        radiusMeters: radius,
        soundEnabled,
        vibrationEnabled,
        contactPhone,
        contactMessage,
        customAudioUri,
        scheduleDaysCsv: daysString,
        scheduleTime: timeString,
      },
      isPremium,
      () => {
        Alert.alert(
          "Limite atingido! 🚀",
          `Na versão gratuita você pode salvar até ${featureFlags.maxFreePoints} pontos. \n\nQue tal se tornar Premium para salvar destinos ilimitados e apoiar a ideia da Rebeca?`,
          [
            { text: "Depois", style: "cancel" },
            { text: "CONHECER O PRO", onPress: handleBuyPremium } // 📍 AGORA CHAMA O PAGAMENTO REAL
          ]
        );
      }
    );

    if (saved) {
      setTitle('');
      setContactPhone('');
      setContactMessage('');
      setCustomAudioUri(null);
      setScheduleDays([]);
      setScheduleTime(null);
      setIsModalVisible(false);
    }
  }, [title, selectedLocation, isPremium, radius, soundEnabled, vibrationEnabled, contactPhone, contactMessage, customAudioUri, scheduleDays, scheduleTime, saveDestination, handleBuyPremium]);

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
        onStop={stopAlarm}
        onNotifyWhatsApp={notifyFromAlarm}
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
        onRetry={retryGpsCheck}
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
        onRetry={retryGpsCheck}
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
              <TouchableOpacity onPress={retrySatelliteFix} style={{ marginTop: 16, backgroundColor: '#007BFF', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 }}>
                <Text style={{ color: '#FFF', fontWeight: 'bold' }}>Tentar Novamente</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={skipSatelliteWait} style={{ marginTop: 12, backgroundColor: '#FF3B30', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 }}>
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
        handleToggleActive={toggleActive}
        handleDelete={deleteDestination}
        handleShare={shareLocation}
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
