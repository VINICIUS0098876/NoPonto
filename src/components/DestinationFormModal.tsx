import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Modal, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch } from 'react-native';
import Slider from '@react-native-community/slider';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Destination, LatLng } from '../types';
import { useThemeMode } from '../hooks/useThemeMode';
import { radii, spacing } from '../theme/tokens';
import { getDistanceInMeters } from '../utils/distance';
import IconButton from './IconButton';

const RADIUS_CHIPS = [300, 500, 800, 1000];
const CUSTOM_RADIUS_MIN = 100;
const CUSTOM_RADIUS_MAX = 2000;
const TITLE_MAX_LENGTH = 60;
const WEEK_DAYS = [
  { id: 0, label: 'D' }, { id: 1, label: 'S' }, { id: 2, label: 'T' },
  { id: 3, label: 'Q' }, { id: 4, label: 'Q' }, { id: 5, label: 'S' }, { id: 6, label: 'S' },
];

export interface DestinationFormValues {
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

interface DestinationFormModalProps {
  visible: boolean;
  mode: 'create' | 'edit';
  // Ponto escolhido pelo usuário (toque no mapa ou busca). Nunca a posição atual.
  initialCoords: LatLng | null;
  initialValues: Destination | null;
  userCoords: LatLng | null;
  // Abre o seletor de arquivo e devolve o áudio escolhido, ou null se cancelado.
  onPickCustomAudio: () => Promise<string | null>;
  onDismiss: () => void;
  onSave: (values: DestinationFormValues, editingId?: number) => void;
}

function parseTimeStringToDate(timeString: string): Date {
  const [hours, minutes] = timeString.split(':').map(Number);
  const date = new Date();
  date.setHours(hours || 0, minutes || 0, 0, 0);
  return date;
}

function formatDateToTimeString(date: Date): string {
  return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m de você`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km de você`;
}

export default function DestinationFormModal({
  visible, mode, initialCoords, initialValues, userCoords,
  onPickCustomAudio, onDismiss, onSave,
}: DestinationFormModalProps) {
  const { colors } = useThemeMode();

  const [title, setTitle] = useState('');
  const [radius, setRadius] = useState(500);
  const [isCustomRadius, setIsCustomRadius] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [scheduleDays, setScheduleDays] = useState<number[]>([]);
  const [scheduleTime, setScheduleTime] = useState<Date | null>(null);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [customAudioUri, setCustomAudioUri] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    if (mode === 'edit' && initialValues) {
      setTitle(initialValues.title);
      setRadius(initialValues.radius_meters);
      setIsCustomRadius(!RADIUS_CHIPS.includes(initialValues.radius_meters));
      setSoundEnabled(initialValues.sound_enabled === 1);
      setVibrationEnabled(initialValues.vibration_enabled === 1);
      setScheduleDays(initialValues.schedule_days ? initialValues.schedule_days.split(',').map(Number) : []);
      setScheduleTime(initialValues.schedule_time ? parseTimeStringToDate(initialValues.schedule_time) : null);
      setCustomAudioUri(initialValues.custom_audio_uri ?? null);
    } else {
      setTitle('');
      setRadius(500);
      setIsCustomRadius(false);
      setSoundEnabled(true);
      setVibrationEnabled(true);
      setScheduleDays([]);
      setScheduleTime(null);
      setCustomAudioUri(null);
    }
    setShowTimePicker(false);
  }, [visible, mode, initialValues]);

  const toggleDay = (dayId: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setScheduleDays((prev) => (prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]));
  };

  // No Android, cancelar o relógio também chama onChange (type 'dismissed', com o valor
  // anterior). Só um 'set' muda o horário.
  const handleTimeChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS !== 'ios') setShowTimePicker(false);
    if (event.type === 'set' && selectedDate) setScheduleTime(selectedDate);
  };

  const handlePickAudio = async () => {
    const uri = await onPickCustomAudio();
    if (uri) setCustomAudioUri(uri);
  };

  const coords = mode === 'edit' && initialValues
    ? { latitude: initialValues.latitude, longitude: initialValues.longitude }
    : initialCoords;

  const distanceFromUser = coords && userCoords
    ? getDistanceInMeters(userCoords.latitude, userCoords.longitude, coords.latitude, coords.longitude)
    : null;

  const hasDays = scheduleDays.length > 0;
  const hasTime = scheduleTime !== null;
  const scheduleIncomplete = hasDays !== hasTime;
  const isScheduled = hasDays && hasTime;

  // Mesmo critério do useDestinations.saveDestination: aqui só antecipa o aviso.
  const wouldStartActive = mode === 'create' ? !isScheduled : initialValues?.is_active === 1;
  const showInsideRadiusWarning = distanceFromUser !== null && distanceFromUser <= radius && wouldStartActive;

  const canSave = title.trim().length > 0 && !!coords && !scheduleIncomplete;

  const handleSavePress = () => {
    if (!canSave || !coords) return;
    onSave(
      {
        title,
        latitude: coords.latitude,
        longitude: coords.longitude,
        radiusMeters: radius,
        soundEnabled,
        vibrationEnabled,
        contactPhone: '',
        contactMessage: '',
        customAudioUri,
        scheduleDaysCsv: isScheduled ? [...scheduleDays].sort((a, b) => a - b).join(',') : null,
        scheduleTime: isScheduled && scheduleTime ? formatDateToTimeString(scheduleTime) : null,
      },
      mode === 'edit' ? initialValues?.id : undefined
    );
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onDismiss}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
        <View style={[styles.content, { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>
              {mode === 'edit' ? 'Editar Alarme' : 'Novo Alarme'}
            </Text>
            <IconButton icon="x" onPress={onDismiss} accessibilityLabel="Fechar" variant="ghost" color={colors.textSecondary} size={40} />
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
          >
            <View style={[styles.locationRow, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Feather name="map-pin" size={18} color={coords ? colors.primary : colors.danger} />
              <View style={styles.locationTextWrapper}>
                <Text style={[styles.locationTitle, { color: colors.textPrimary }]}>
                  {coords ? (mode === 'edit' ? 'Local salvo' : 'Ponto escolhido no mapa') : 'Nenhum local escolhido'}
                </Text>
                <Text style={[styles.locationSubtitle, { color: colors.textSecondary }]}>
                  {!coords
                    ? 'Feche e toque no mapa ou busque um endereço.'
                    : distanceFromUser !== null
                      ? formatDistance(distanceFromUser)
                      : 'Distância indisponível'}
                </Text>
              </View>
            </View>

            {showInsideRadiusWarning && (
              <View style={[styles.warningBox, { borderColor: colors.warning, backgroundColor: colors.warning + '1A' }]}>
                <Feather name="alert-triangle" size={16} color={colors.warning} />
                <Text style={[styles.warningText, { color: colors.textPrimary }]}>
                  Você já está dentro desse raio. O alarme será salvo desligado para não tocar agora.
                </Text>
              </View>
            )}

            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.textPrimary, borderColor: colors.border }]}
              placeholder="Nome do ponto (obrigatório)"
              placeholderTextColor={colors.textSecondary}
              value={title}
              onChangeText={setTitle}
              maxLength={TITLE_MAX_LENGTH}
            />

            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Raio do alarme</Text>
            <View style={styles.chipsRow}>
              {RADIUS_CHIPS.map((value) => {
                const selected = !isCustomRadius && radius === value;
                return (
                  <Pressable
                    key={value}
                    onPress={() => { setIsCustomRadius(false); setRadius(value); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
                    style={[
                      styles.chip,
                      { borderColor: colors.border, backgroundColor: selected ? colors.primary : colors.background },
                    ]}
                  >
                    <Text style={{ color: selected ? '#FFFFFF' : colors.textPrimary, fontWeight: '600', fontSize: 13 }}>{value}m</Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => setIsCustomRadius(true)}
                style={[
                  styles.chip,
                  { borderColor: colors.border, backgroundColor: isCustomRadius ? colors.primary : colors.background },
                ]}
              >
                <Feather name="sliders" size={14} color={isCustomRadius ? '#FFFFFF' : colors.textPrimary} />
                <Text style={{ color: isCustomRadius ? '#FFFFFF' : colors.textPrimary, fontWeight: '600', fontSize: 13, marginLeft: 4 }}>
                  Personalizado
                </Text>
              </Pressable>
            </View>

            {isCustomRadius && (
              <View style={styles.customRadiusContainer}>
                <Text style={[styles.customRadiusValue, { color: colors.textPrimary }]}>{radius}m</Text>
                <Slider
                  style={styles.slider}
                  minimumValue={CUSTOM_RADIUS_MIN}
                  maximumValue={CUSTOM_RADIUS_MAX}
                  step={50}
                  value={radius}
                  onValueChange={setRadius}
                  onSlidingComplete={() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)}
                  minimumTrackTintColor={colors.primary}
                  thumbTintColor={colors.primary}
                />
              </View>
            )}

            <View style={styles.switchesRow}>
              <View style={styles.switchItem}>
                <Feather name="volume-2" size={18} color={colors.textSecondary} />
                <Text style={[styles.switchLabel, { color: colors.textSecondary }]}>Som</Text>
                <Switch value={soundEnabled} onValueChange={setSoundEnabled} trackColor={{ false: colors.border, true: colors.primary }} />
              </View>
              <View style={styles.switchItem}>
                <Feather name="activity" size={18} color={colors.textSecondary} />
                <Text style={[styles.switchLabel, { color: colors.textSecondary }]}>Vibrar</Text>
                <Switch value={vibrationEnabled} onValueChange={setVibrationEnabled} trackColor={{ false: colors.border, true: colors.primary }} />
              </View>
            </View>

            <View style={[styles.scheduleSection, { backgroundColor: colors.background, borderColor: scheduleIncomplete ? colors.warning : colors.border }]}>
              <View style={styles.scheduleHeader}>
                <Feather name="bell" size={16} color={colors.warning} />
                <Text style={[styles.scheduleTitle, { color: colors.textPrimary }]}>Agendamento Inteligente</Text>
              </View>
              <Text style={[styles.scheduleHint, { color: colors.textSecondary }]}>
                Opcional. O alarme fica desligado e liga sozinho nos dias e horário escolhidos.
              </Text>
              <View style={styles.daysContainer}>
                {WEEK_DAYS.map((day) => {
                  const isSelected = scheduleDays.includes(day.id);
                  return (
                    <Pressable
                      key={day.id}
                      onPress={() => toggleDay(day.id)}
                      style={[styles.dayCircle, { backgroundColor: isSelected ? colors.primary : colors.surfaceElevated }]}
                    >
                      <Text style={{ color: isSelected ? '#FFFFFF' : colors.textSecondary, fontWeight: 'bold' }}>{day.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.timeRow}>
                <Pressable onPress={() => setShowTimePicker(true)} style={[styles.timeButton, { backgroundColor: colors.surfaceElevated }]}>
                  <Feather name="clock" size={18} color={colors.textSecondary} />
                  <Text style={[styles.timeButtonText, { color: colors.textSecondary }]}>
                    {scheduleTime ? `Ligar automaticamente às ${formatDateToTimeString(scheduleTime)}` : 'Definir horário'}
                  </Text>
                </Pressable>
                {scheduleTime && (
                  <IconButton
                    icon="x"
                    onPress={() => setScheduleTime(null)}
                    accessibilityLabel="Remover horário"
                    variant="ghost"
                    color={colors.textSecondary}
                    size={40}
                  />
                )}
              </View>
              {showTimePicker && (
                <DateTimePicker value={scheduleTime || new Date()} mode="time" is24Hour display="default" onChange={handleTimeChange} />
              )}
              {scheduleIncomplete && (
                <Text style={[styles.scheduleError, { color: colors.warning }]}>
                  {hasDays ? 'Escolha o horário' : 'Escolha os dias'} (ou deixe os dois vazios para não agendar).
                </Text>
              )}
            </View>

            <View style={[styles.audioRow, { backgroundColor: customAudioUri ? colors.active + '22' : colors.background, borderColor: colors.border }]}>
              <Pressable onPress={handlePickAudio} style={styles.audioButton}>
                <Feather name="headphones" size={18} color={customAudioUri ? colors.active : colors.textSecondary} />
                <Text style={{ color: customAudioUri ? colors.active : colors.textSecondary, fontWeight: '600', marginLeft: spacing.sm }}>
                  {customAudioUri ? 'Toque personalizado (trocar)' : 'Escolher toque personalizado'}
                </Text>
              </Pressable>
              {customAudioUri && (
                <IconButton
                  icon="x"
                  onPress={() => setCustomAudioUri(null)}
                  accessibilityLabel="Usar toque padrão"
                  variant="ghost"
                  color={colors.textSecondary}
                  size={40}
                />
              )}
            </View>
          </ScrollView>

          <Pressable
            onPress={handleSavePress}
            disabled={!canSave}
            style={[styles.saveButton, { backgroundColor: colors.primary, opacity: canSave ? 1 : 0.5 }]}
          >
            <Text style={styles.saveButtonText}>SALVAR PONTO</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  content: { width: '90%', maxHeight: '85%', padding: spacing.lg, borderRadius: radii.card },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  // Só o meio rola; cabeçalho e botão de salvar ficam sempre visíveis.
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollContent: { paddingBottom: spacing.sm },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radii.input, borderWidth: 1, marginBottom: spacing.md },
  locationTextWrapper: { flex: 1 },
  locationTitle: { fontSize: 14, fontWeight: '600' },
  locationSubtitle: { fontSize: 13, marginTop: 2 },
  warningBox: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: radii.input, borderWidth: 1, marginBottom: spacing.md },
  warningText: { flex: 1, fontSize: 13 },
  input: { padding: spacing.md, borderRadius: radii.input, borderWidth: 1, marginBottom: spacing.md, fontSize: 15 },
  sectionLabel: { fontSize: 13, fontWeight: '600', marginBottom: spacing.sm },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  chip: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radii.chip, borderWidth: 1, minHeight: 40 },
  customRadiusContainer: { marginBottom: spacing.md },
  customRadiusValue: { fontSize: 14, fontWeight: 'bold', marginBottom: spacing.xs },
  slider: { width: '100%', height: 40 },
  switchesRow: { flexDirection: 'row', gap: spacing.xl, marginBottom: spacing.md },
  switchItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  switchLabel: { fontSize: 13, fontWeight: '600' },
  scheduleSection: { padding: spacing.md, borderRadius: radii.input, borderWidth: 1, marginBottom: spacing.md },
  scheduleHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  scheduleTitle: { fontSize: 14, fontWeight: 'bold' },
  scheduleHint: { fontSize: 12, marginBottom: spacing.md },
  scheduleError: { fontSize: 12, fontWeight: '600', marginTop: spacing.sm },
  daysContainer: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md },
  dayCircle: { width: 35, height: 35, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  timeButton: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: spacing.sm, borderRadius: radii.input, justifyContent: 'center', gap: spacing.sm, minHeight: 48 },
  timeButtonText: { fontWeight: '600', fontSize: 13 },
  audioRow: { flexDirection: 'row', alignItems: 'center', borderRadius: radii.input, borderWidth: 1, minHeight: 48 },
  audioButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: spacing.md, minHeight: 48 },
  saveButton: { padding: spacing.md, borderRadius: radii.input, alignItems: 'center', minHeight: 48, justifyContent: 'center', marginTop: spacing.md },
  saveButtonText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 16 },
});
