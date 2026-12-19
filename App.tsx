import { useState, useRef, useCallback, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, ActivityIndicator, Alert } from 'react-native';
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
import { Destination, LatLng } from './src/types';
import { logger } from './src/utils/logger';
import { ThemeModeProvider, useThemeMode } from './src/hooks/useThemeMode';
import { useGpsStatus } from './src/hooks/useGpsStatus';
import { useDestinations } from './src/hooks/useDestinations';
import { useBatteryExemption } from './src/hooks/useBatteryExemption';
import { parseSchedule } from './src/services/ScheduleService';
import { spacing } from './src/theme/tokens';

// Raio usado só pra pré-visualização do círculo ao redor do ponto selecionado
// no mapa antes de salvar — o raio de verdade é escolhido dentro do
// DestinationFormModal e só é aplicado quando o destino é salvo.
const DEFAULT_PREVIEW_RADIUS_METERS = 500;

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
    location, gpsServicesEnabled, foregroundPermissionDenied,
    satelliteTimeoutReached, showPermissionPrimer, isAppReady,
    finishAppSetup, retryGpsCheck, skipSatelliteWait, retrySatelliteFix,
    openLocationSettings, openAppSettings, setMonitoring,
  } = useGpsStatus();

  const {
    destinations, activeAlarm, saveDestination, deleteDestination, toggleActive,
    shareLocation, stopAlarm, nearestActiveDestination,
  } = useDestinations(location);

  const [customAudioUri, setCustomAudioUri] = useState<string | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<LatLng | null>(null);
  const [initialMapCenter, setInitialMapCenter] = useState<LatLng | null>(null);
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

  // Centro inicial do mapa fixado na primeira posição conhecida — a partir daí o
  // MapPicker não depende mais da posição a cada tick de GPS (o ponto do usuário é
  // desenhado nativamente), evitando re-render do mapa a cada segundo.
  useEffect(() => {
    if (location && !initialMapCenter) {
      setInitialMapCenter({ latitude: location.coords.latitude, longitude: location.coords.longitude });
    }
  }, [location, initialMapCenter]);

  // Título (primitivo estável) do que está sendo monitorado. Inclui o alarme tocando, pra o
  // foreground service não ser desligado antes de o usuário desligar o alarme.
  const monitoredTitle =
    activeAlarm?.title ??
    nearestActiveDestination?.destination.title ??
    destinations.find((dest) => dest.is_active === 1)?.title ??
    null;

  const scheduledDestination = destinations.find((dest) => parseSchedule(dest) !== null);
  const scheduleDescription = scheduledDestination
    ? `${scheduledDestination.title} às ${scheduledDestination.schedule_time}`
    : null;

  useEffect(() => {
    if (monitoredTitle !== null) setMonitoring('alarm', monitoredTitle);
    else if (scheduleDescription !== null) setMonitoring('schedule', scheduleDescription);
    else setMonitoring(null, '');
  }, [monitoredTitle, scheduleDescription, setMonitoring]);

  const needsBackground = monitoredTitle !== null || scheduleDescription !== null;
  const { isBatteryRestricted, requestExemption } = useBatteryExemption(isAppReady && !activeAlarm && needsBackground);

  const centerOnMe = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (location && mapRef.current) {
      mapRef.current.centerOn({ latitude: location.coords.latitude, longitude: location.coords.longitude });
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

  const handleMapPress = useCallback((coords: LatLng) => {
    setSelectedLocation(coords);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    openCreateModal();
  }, [openCreateModal]);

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
        {initialMapCenter ? (
          <MapPicker
            ref={mapRef}
            initialCenter={initialMapCenter}
            selectedLocation={selectedLocation}
            radius={DEFAULT_PREVIEW_RADIUS_METERS}
            destinations={destinations}
            onPressMap={handleMapPress}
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
          {isBatteryRestricted && needsBackground && (
            <StatusPill state="warning" label="Bateria restrita • Toque para liberar" onPress={requestExemption} />
          )}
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
          mapRef.current?.centerOn(coords);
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
  pillWrapper: { flex: 1, alignItems: 'flex-start', gap: spacing.sm },
  rightColumn: { position: 'absolute', top: 50, right: spacing.lg, alignItems: 'center', gap: spacing.md },
});
