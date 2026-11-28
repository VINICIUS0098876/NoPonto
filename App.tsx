import { useState, useRef, useCallback, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, ActivityIndicator, Alert, TouchableOpacity } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import Purchases from 'react-native-purchases';
import * as Haptics from 'expo-haptics';
import * as DocumentPicker from 'expo-document-picker';

import MapPicker, { MapPickerHandle } from './src/components/MapPicker';
import MainBottomSheet, { MainBottomSheetHandle } from './src/components/MainBottomSheet';
import DestinationFormModal from './src/components/DestinationFormModal';
import AddressSearchModal from './src/components/AddressSearchModal';
import StatusPill, { StatusPillState } from './src/components/StatusPill';
import IconButton from './src/components/IconButton';
import PermissionPrimer from './src/components/PermissionPrimer';
import AlarmScreen from './src/components/AlarmScreen';
import LocationBlockedScreen from './src/components/LocationBlockedScreen';
import { Destination } from './src/types';
import * as StorageService from './src/services/StorageService';
import { LOCATION_TASK_NAME } from './src/services/GeolocationService';
import * as AlarmService from './src/services/AlarmService';
import { featureFlags } from './src/config/featureFlags';
import { logger } from './src/utils/logger';
import { useThemeMode } from './src/hooks/useThemeMode';
import { useGpsStatus } from './src/hooks/useGpsStatus';
import { useDestinations } from './src/hooks/useDestinations';
import { spacing } from './src/theme/tokens';

// Raio usado só pra pré-visualização do círculo ao redor do ponto selecionado
// no mapa antes de salvar — o raio de verdade é escolhido dentro do
// DestinationFormModal e só é aplicado quando o destino é salvo.
const DEFAULT_PREVIEW_RADIUS_METERS = 500;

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
  const { isNightTime, colors } = useThemeMode();
  const [isPremium, setIsPremium] = useState(false);

  const {
    location, isHighAccuracy, setIsHighAccuracy, gpsServicesEnabled, foregroundPermissionDenied,
    satelliteTimeoutReached, showPermissionPrimer, isAppReady,
    finishAppSetup, retryGpsCheck, skipSatelliteWait, retrySatelliteFix,
    openLocationSettings, openAppSettings,
  } = useGpsStatus(setIsPremium);

  const {
    destinations, activeAlarm, saveDestination, deleteDestination, toggleActive,
    shareLocation, stopAlarm, notifyFromAlarm, nearestActiveDestination,
  } = useDestinations(location, isHighAccuracy, setIsHighAccuracy);

  const [customAudioUri, setCustomAudioUri] = useState<string | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<{ latitude: number, longitude: number } | null>(null);
  const [isSheetExpanded, setIsSheetExpanded] = useState(false);
  const [isFormModalVisible, setIsFormModalVisible] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingDestination, setEditingDestination] = useState<Destination | null>(null);
  const [isSearchModalVisible, setIsSearchModalVisible] = useState(false);

  const mapRef = useRef<MapPickerHandle>(null);
  const sheetRef = useRef<MainBottomSheetHandle>(null);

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
        const { customerInfo } = await Purchases.purchasePackage(offerings.current.availablePackages[0]);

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
    if (featureFlags.customAudioRequiresPremium && !isPremium) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'audio/*' });
      if (!result.canceled && result.assets.length > 0) {
        setCustomAudioUri(result.assets[0].uri);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert("Sucesso", "Áudio personalizado selecionado com sucesso!");
      }
    } catch (error) { logger.log("Erro ao escolher áudio", error); }
  }, [isPremium]);

  const openCreateModal = useCallback(() => {
    setFormMode('create');
    setEditingDestination(null);
    setIsFormModalVisible(true);
  }, []);

  const openEditModal = useCallback((dest: Destination) => {
    setFormMode('edit');
    setEditingDestination(dest);
    setIsFormModalVisible(true);
  }, []);

  const handleSaveDestination = useCallback((values: Parameters<typeof saveDestination>[0], editingId?: number) => {
    const saved = saveDestination(
      values,
      isPremium,
      () => {
        Alert.alert(
          "Limite atingido! 🚀",
          `Na versão gratuita você pode salvar até ${featureFlags.maxFreePoints} pontos. \n\nQue tal se tornar Premium para salvar destinos ilimitados e apoiar a ideia da Rebeca?`,
          [
            { text: "Depois", style: "cancel" },
            { text: "CONHECER O PRO", onPress: handleBuyPremium }
          ]
        );
      },
      editingId
    );
    if (saved) {
      setIsFormModalVisible(false);
      setCustomAudioUri(null);
    }
  }, [saveDestination, isPremium, handleBuyPremium]);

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
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={{ marginTop: 10, color: colors.textSecondary }}>Iniciando GPS e Mapas...</Text>
      </View>
    );
  }

  const statusPillState: StatusPillState = nearestActiveDestination ? 'monitoring' : 'idle';
  const statusPillLabel = nearestActiveDestination
    ? `Monitorando • ${nearestActiveDestination.distanceMeters} m até ${nearestActiveDestination.destination.title}`
    : 'Nenhum alarme ativo';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.mapFill}>
        {location ? (
          <MapPicker
            ref={mapRef}
            isNightTime={isNightTime}
            location={{ latitude: location.coords.latitude, longitude: location.coords.longitude }}
            selectedLocation={selectedLocation}
            radius={DEFAULT_PREVIEW_RADIUS_METERS}
            destinations={destinations}
            onPressMap={(coords) => {
              setSelectedLocation(coords);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              openCreateModal();
            }}
          />
        ) : (
          <View style={[styles.loadingMap, { backgroundColor: colors.surfaceElevated }]}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={{ marginTop: 10, color: colors.textSecondary, fontWeight: 'bold' }}>Buscando satélites...</Text>
            {satelliteTimeoutReached && (
              <Text style={{ marginTop: 8, color: colors.textSecondary, fontSize: 12, textAlign: 'center', paddingHorizontal: 30 }}>
                Isso está demorando mais que o normal. Tente se mover para um local mais aberto.
              </Text>
            )}
            {satelliteTimeoutReached && (
              <TouchableOpacity onPress={retrySatelliteFix} style={[styles.inlineButton, { backgroundColor: colors.primary, marginTop: 16 }]}>
                <Text style={styles.inlineButtonText}>Tentar Novamente</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={skipSatelliteWait} style={[styles.inlineButton, { backgroundColor: colors.danger, marginTop: 12 }]}>
              <Text style={styles.inlineButtonText}>Pular e Abrir Mapa</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.topBar} pointerEvents="box-none">
        <View style={styles.pillWrapper}>
          <StatusPill state={statusPillState} label={statusPillLabel} onPress={() => setIsSheetExpanded(true)} />
        </View>
        <IconButton icon="search" onPress={() => setIsSearchModalVisible(true)} accessibilityLabel="Buscar endereço" />
      </View>

      {location && (
        <IconButton
          icon="navigation"
          onPress={centerOnMe}
          accessibilityLabel="Centralizar no meu local"
          variant="outline"
          backgroundColor={colors.surface}
          color={colors.primary}
          style={styles.centerButton}
        />
      )}

      <MainBottomSheet
        ref={sheetRef}
        destinations={destinations}
        expanded={isSheetExpanded}
        onExpandedChange={setIsSheetExpanded}
        onAddPress={openCreateModal}
        onEdit={openEditModal}
        onDelete={deleteDestination}
        onToggleActive={toggleActive}
        onShare={shareLocation}
      />

      <DestinationFormModal
        visible={isFormModalVisible}
        mode={formMode}
        initialCoords={selectedLocation}
        initialValues={editingDestination}
        isPremium={isPremium}
        customAudioUri={customAudioUri}
        onPickCustomAudio={handlePickCustomAudio}
        onBuyPremium={handleBuyPremium}
        onDismiss={() => setIsFormModalVisible(false)}
        onSave={handleSaveDestination}
      />

      <AddressSearchModal
        visible={isSearchModalVisible}
        onDismiss={() => setIsSearchModalVisible(false)}
        onSelectResult={(result) => {
          const coords = { latitude: result.latitude, longitude: result.longitude };
          setSelectedLocation(coords);
          mapRef.current?.centerOnMe(coords);
        }}
      />

      <StatusBar style={isNightTime ? "light" : "dark"} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  mapFill: { ...StyleSheet.absoluteFillObject },
  loadingMap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topBar: { position: 'absolute', top: 50, left: spacing.lg, right: spacing.lg, flexDirection: 'row', alignItems: 'center' },
  pillWrapper: { flex: 1, marginRight: spacing.sm, alignItems: 'flex-start' },
  centerButton: { position: 'absolute', top: 110, right: spacing.lg },
  inlineButton: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  inlineButtonText: { color: '#FFF', fontWeight: 'bold' },
});
