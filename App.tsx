import { useState, useRef, useCallback, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, ActivityIndicator, Alert } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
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
import SatelliteSearchScreen from './src/components/SatelliteSearchScreen';
import { Destination } from './src/types';
import * as StorageService from './src/services/StorageService';
import { LOCATION_TASK_NAME } from './src/services/GeolocationService';
import * as AlarmService from './src/services/AlarmService';
import { logger } from './src/utils/logger';
import { ThemeModeProvider, useThemeMode } from './src/hooks/useThemeMode';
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
  return (
    <ThemeModeProvider>
      <AppContent />
    </ThemeModeProvider>
  );
}

function AppContent() {
  const { isNightTime, mode, colors, toggleMode } = useThemeMode();

  const {
    location, isHighAccuracy, setIsHighAccuracy, gpsServicesEnabled, foregroundPermissionDenied,
    satelliteTimeoutReached, showPermissionPrimer, isAppReady,
    finishAppSetup, retryGpsCheck, skipSatelliteWait, retrySatelliteFix,
    openLocationSettings, openAppSettings, updateForegroundNotificationText,
  } = useGpsStatus();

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

  // Deriva primitivos estáveis (id/título) em vez de usar o objeto
  // `nearestActiveDestination` inteiro como dependência — ele é recalculado a
  // cada atualização de GPS (a distância muda), o que reiniciaria a notificação
  // de monitoramento a cada tick de localização.
  const nearestActiveDestinationId = nearestActiveDestination?.destination.id ?? null;
  const nearestActiveDestinationTitle = nearestActiveDestination?.destination.title ?? null;

  useEffect(() => {
    if (nearestActiveDestinationId !== null && nearestActiveDestinationTitle) {
      updateForegroundNotificationText('Monitoramento de Viagem', `Acompanhando trajeto até ${nearestActiveDestinationTitle}`);
    } else {
      updateForegroundNotificationText('BusAlerta', 'Pronto para monitorar seu destino');
    }
  }, [nearestActiveDestinationId, nearestActiveDestinationTitle, updateForegroundNotificationText]);

  const centerOnMe = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (location && mapRef.current) {
      mapRef.current.centerOnMe({ latitude: location.coords.latitude, longitude: location.coords.longitude });
    }
  };

  const handlePickCustomAudio = useCallback(async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'audio/*' });
      if (!result.canceled && result.assets.length > 0) {
        setCustomAudioUri(result.assets[0].uri);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert("Sucesso", "Áudio personalizado selecionado com sucesso!");
      }
    } catch (error) { logger.log("Erro ao escolher áudio", error); }
  }, []);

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
    const saved = saveDestination(values, editingId);
    if (saved) {
      setIsFormModalVisible(false);
      setCustomAudioUri(null);
    }
  }, [saveDestination]);

  if (activeAlarm) {
    return (
      <AlarmScreen
        target={activeAlarm}
        onStop={stopAlarm}
        onNotifyWhatsApp={notifyFromAlarm}
      />
    );
  }

  if (showPermissionPrimer) {
    return <PermissionPrimer onContinue={finishAppSetup} />;
  }

  if (isAppReady && !gpsServicesEnabled) {
    return (
      <LocationBlockedScreen
        icon="map-pin"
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
        icon="navigation"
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
          <SatelliteSearchScreen
            timeoutReached={satelliteTimeoutReached}
            onRetry={retrySatelliteFix}
            onSkip={skipSatelliteWait}
          />
        )}
      </View>

      <View style={styles.topBar} pointerEvents="box-none">
        <View style={styles.pillWrapper}>
          <StatusPill state={statusPillState} label={statusPillLabel} onPress={() => setIsSheetExpanded(true)} />
        </View>
      </View>

      <View style={styles.rightColumn} pointerEvents="box-none">
        <IconButton icon="search" onPress={() => setIsSearchModalVisible(true)} accessibilityLabel="Buscar endereço" />
        {location && (
          <IconButton
            icon="navigation"
            onPress={centerOnMe}
            accessibilityLabel="Centralizar no meu local"
            variant="outline"
            backgroundColor={colors.surface}
            color={colors.primary}
          />
        )}
        <IconButton
          icon={mode === 'dark' ? 'sun' : 'moon'}
          onPress={toggleMode}
          accessibilityLabel={mode === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
          variant="outline"
          backgroundColor={colors.surface}
          color={colors.primary}
        />
      </View>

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
        customAudioUri={customAudioUri}
        onPickCustomAudio={handlePickCustomAudio}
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
  topBar: { position: 'absolute', top: 50, left: spacing.lg, right: 64, flexDirection: 'row', alignItems: 'center' },
  pillWrapper: { flex: 1, alignItems: 'flex-start' },
  rightColumn: { position: 'absolute', top: 50, right: spacing.lg, alignItems: 'center', gap: spacing.md },
});
