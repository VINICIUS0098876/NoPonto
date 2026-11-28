import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Modal, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Switch, Alert } from 'react-native';
import Slider from '@react-native-community/slider';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Feather, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Destination } from '../types';
import { useThemeMode } from '../hooks/useThemeMode';
import { radii, spacing } from '../theme/tokens';
import { featureFlags } from '../config/featureFlags';
import IconButton from './IconButton';

const RADIUS_CHIPS = [300, 500, 800, 1000];
const CUSTOM_RADIUS_MIN = 100;
const CUSTOM_RADIUS_MAX = 2000;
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
  initialCoords: { latitude: number; longitude: number } | null;
  initialValues: Destination | null;
  isPremium: boolean;
  customAudioUri: string | null;
  onPickCustomAudio: () => void;
  onBuyPremium: () => void;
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

export default function DestinationFormModal({
  visible, mode, initialCoords, initialValues, isPremium, customAudioUri,
  onPickCustomAudio, onBuyPremium, onDismiss, onSave,
}: DestinationFormModalProps) {
  const { colors } = useThemeMode();

  const [title, setTitle] = useState('');
  const [radius, setRadius] = useState(500);
  const [isCustomRadius, setIsCustomRadius] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [contactPhone, setContactPhone] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [showWhatsAppFields, setShowWhatsAppFields] = useState(false);
  const [scheduleDays, setScheduleDays] = useState<number[]>([]);
  const [scheduleTime, setScheduleTime] = useState<Date | null>(null);
  const [showTimePicker, setShowTimePicker] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (mode === 'edit' && initialValues) {
      setTitle(initialValues.title);
      setRadius(initialValues.radius_meters);
      setIsCustomRadius(!RADIUS_CHIPS.includes(initialValues.radius_meters));
      setSoundEnabled(initialValues.sound_enabled === 1);
      setVibrationEnabled(initialValues.vibration_enabled === 1);
      setContactPhone(initialValues.contact_phone ?? '');
      setContactMessage(initialValues.contact_message ?? '');
      setShowWhatsAppFields(!!initialValues.contact_phone);
      setScheduleDays(initialValues.schedule_days ? initialValues.schedule_days.split(',').map(Number) : []);
      setScheduleTime(initialValues.schedule_time ? parseTimeStringToDate(initialValues.schedule_time) : null);
    } else {
      setTitle('');
      setRadius(500);
      setIsCustomRadius(false);
      setSoundEnabled(true);
      setVibrationEnabled(true);
      setContactPhone('');
      setContactMessage('');
      setShowWhatsAppFields(false);
      setScheduleDays([]);
      setScheduleTime(null);
    }
    setShowTimePicker(false);
  }, [visible, mode, initialValues]);

  const toggleDay = (dayId: number) => {
    if (featureFlags.schedulingRequiresPremium && !isPremium) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert("Recurso Premium", "A automação de alarmes por dia e hora é exclusiva da versão PRO. Deseja conhecer?", [
        { text: "Depois", style: "cancel" },
        { text: "Ver Premium", onPress: onBuyPremium },
      ]);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setScheduleDays((prev) => (prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]));
  };

  const handleTimeButtonPress = () => {
    if (featureFlags.schedulingRequiresPremium && !isPremium) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert("Recurso Premium", "A automação é exclusiva da versão PRO.");
      return;
    }
    setShowTimePicker(true);
  };

  const handleTimeChange = (_event: unknown, selectedDate?: Date) => {
    setShowTimePicker(Platform.OS === 'ios');
    if (selectedDate) setScheduleTime(selectedDate);
  };

  const handleAudioButtonPress = () => {
    if (featureFlags.customAudioRequiresPremium && !isPremium) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert("Recurso Premium", "A escolha de áudios personalizados é exclusiva da versão PRO. Deseja conhecer?", [
        { text: "Depois", style: "cancel" },
        { text: "Ver Premium", onPress: onBuyPremium },
      ]);
      return;
    }
    onPickCustomAudio();
  };

  const coords = mode === 'edit' && initialValues
    ? { latitude: initialValues.latitude, longitude: initialValues.longitude }
    : initialCoords;

  const canSave = title.trim().length > 0 && !!coords;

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
        contactPhone,
        contactMessage,
        customAudioUri,
        scheduleDaysCsv: scheduleDays.length > 0 ? scheduleDays.join(',') : null,
        scheduleTime: scheduleTime ? formatDateToTimeString(scheduleTime) : null,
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

          <TextInput
            style={[styles.input, { backgroundColor: colors.background, color: colors.textPrimary, borderColor: colors.border }]}
            placeholder="Nome do ponto (obrigatório)"
            placeholderTextColor={colors.textSecondary}
            value={title}
            onChangeText={setTitle}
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

          <View style={[styles.premiumSection, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <View style={styles.premiumHeader}>
              <Feather name="bell" size={16} color={colors.warning} />
              <Text style={[styles.premiumTitle, { color: colors.textPrimary }]}>Agendamento Inteligente</Text>
            </View>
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
            <Pressable onPress={handleTimeButtonPress} style={[styles.timeButton, { backgroundColor: colors.surfaceElevated }]}>
              <Feather name="clock" size={18} color={colors.textSecondary} />
              <Text style={[styles.timeButtonText, { color: colors.textSecondary }]}>
                {scheduleTime ? `Ligar automaticamente às ${formatDateToTimeString(scheduleTime)}` : 'Definir hora (opcional)'}
              </Text>
            </Pressable>
            {showTimePicker && (
              <DateTimePicker value={scheduleTime || new Date()} mode="time" is24Hour display="default" onChange={handleTimeChange} />
            )}
          </View>

          {!showWhatsAppFields ? (
            <Pressable onPress={() => setShowWhatsAppFields(true)} style={styles.whatsappToggle}>
              <Ionicons name="logo-whatsapp" size={16} color={colors.active} />
              <Text style={[styles.whatsappToggleText, { color: colors.active }]}>Avisar alguém no WhatsApp (opcional)</Text>
            </Pressable>
          ) : (
            <>
              <TextInput
                style={[styles.input, { backgroundColor: colors.background, color: colors.textPrimary, borderColor: colors.border }]}
                placeholder="WhatsApp para avisar"
                placeholderTextColor={colors.textSecondary}
                keyboardType="phone-pad"
                value={contactPhone}
                onChangeText={setContactPhone}
              />
              <TextInput
                style={[styles.input, { backgroundColor: colors.background, color: colors.textPrimary, borderColor: colors.border }]}
                placeholder="Mensagem automática..."
                placeholderTextColor={colors.textSecondary}
                value={contactMessage}
                onChangeText={setContactMessage}
              />
            </>
          )}

          <Pressable
            onPress={handleAudioButtonPress}
            style={[styles.audioButton, { backgroundColor: customAudioUri ? colors.active + '22' : colors.background, borderColor: colors.border }]}
          >
            <Feather name="headphones" size={18} color={customAudioUri ? colors.active : colors.textSecondary} />
            <Text style={{ color: customAudioUri ? colors.active : colors.textSecondary, fontWeight: '600', marginLeft: spacing.sm }}>
              {customAudioUri ? 'Áudio personalizado selecionado' : 'Escolher toque personalizado (PRO)'}
            </Text>
          </Pressable>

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
  premiumSection: { padding: spacing.md, borderRadius: radii.input, borderWidth: 1, marginBottom: spacing.md },
  premiumHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  premiumTitle: { fontSize: 14, fontWeight: 'bold' },
  daysContainer: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md },
  dayCircle: { width: 35, height: 35, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  timeButton: { flexDirection: 'row', alignItems: 'center', padding: spacing.sm, borderRadius: radii.input, justifyContent: 'center', gap: spacing.sm, minHeight: 48 },
  timeButtonText: { fontWeight: '600', fontSize: 13 },
  whatsappToggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md, padding: spacing.sm, minHeight: 48 },
  whatsappToggleText: { fontWeight: '600', fontSize: 14 },
  audioButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: spacing.md, borderRadius: radii.input, borderWidth: 1, marginBottom: spacing.md, minHeight: 48 },
  saveButton: { padding: spacing.md, borderRadius: radii.input, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  saveButtonText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 16 },
});
