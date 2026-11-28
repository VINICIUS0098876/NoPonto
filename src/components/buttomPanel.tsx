import React from 'react';
import { View, Text, TextInput, FlatList, TouchableOpacity, Switch, StyleSheet, Modal, KeyboardAvoidingView, Platform, Alert } from 'react-native'; 
import Slider from '@react-native-community/slider';
import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import DateTimePicker from '@react-native-community/datetimepicker'; // 📍 IMPORT DO RELÓGIO
import DestinationCard from './DestinationCard';
import { featureFlags } from '../config/featureFlags';

interface Props {
  isNightTime: boolean;
  isPanelExpanded: boolean;
  togglePanel: () => void;
  radius: number;
  setRadius: (val: number) => void;
  soundEnabled: boolean;
  setSoundEnabled: (val: boolean) => void;
  vibrationEnabled: boolean;
  setVibrationEnabled: (val: boolean) => void;
  title: string;
  setTitle: (val: string) => void;
  contactPhone: string;
  setContactPhone: (val: string) => void;
  contactMessage: string;
  setContactMessage: (val: string) => void;
  handleSave: () => void;
  destinations: any[];
  handleToggleActive: (id: number, status: number) => void;
  handleDelete: (id: number) => void;
  handleShare: (dest: any) => void; 
  isModalVisible: boolean;
  setIsModalVisible: (val: boolean) => void;
  
  customAudioUri: string | null;
  handlePickCustomAudio: () => void;
  
  // 📍 AS "TOMADAS" NOVAS DO AGENDAMENTO
  scheduleDays: number[];
  setScheduleDays: React.Dispatch<React.SetStateAction<number[]>>;
  scheduleTime: Date | null;
  setScheduleTime: React.Dispatch<React.SetStateAction<Date | null>>;
  showTimePicker: boolean;
  setShowTimePicker: React.Dispatch<React.SetStateAction<boolean>>;
  isPremium: boolean;
}

const WEEK_DAYS = [
  { id: 0, label: 'D' }, { id: 1, label: 'S' }, { id: 2, label: 'T' }, 
  { id: 3, label: 'Q' }, { id: 4, label: 'Q' }, { id: 5, label: 'S' }, { id: 6, label: 'S' }
];

function BottomPanel({
  isNightTime, isPanelExpanded, togglePanel, radius, setRadius, 
  soundEnabled, setSoundEnabled, vibrationEnabled, setVibrationEnabled, 
  title, setTitle, contactPhone, setContactPhone, contactMessage, setContactMessage, 
  handleSave, destinations, handleToggleActive, handleDelete, handleShare, 
  isModalVisible, setIsModalVisible, customAudioUri, handlePickCustomAudio,
  scheduleDays, setScheduleDays, scheduleTime, setScheduleTime, showTimePicker, setShowTimePicker, isPremium
}: Props) {
  
  // 📍 FUNÇÃO PARA CLICAR NAS BOLINHAS DE DIAS DA SEMANA
  const toggleDay = (dayId: number) => {
    if (featureFlags.schedulingRequiresPremium && !isPremium) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert("Recurso Premium 📅", "A automação de alarmes por dia e hora é exclusiva da versão PRO. Deseja conhecer?", [
        { text: "Depois", style: "cancel" }, { text: "Ver Premium", onPress: () => Alert.alert("Em breve", "Pagamentos em desenvolvimento!") }
      ]);
      return;
    }
    
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (scheduleDays.includes(dayId)) {
      setScheduleDays(scheduleDays.filter(d => d !== dayId));
    } else {
      setScheduleDays([...scheduleDays, dayId]);
    }
  };

  const handleTimeChange = (event: any, selectedDate?: Date) => {
    setShowTimePicker(Platform.OS === 'ios'); // iOS mantém aberto, Android fecha sozinho
    if (selectedDate) {
      setScheduleTime(selectedDate);
    }
  };

  return (
    <View style={[styles.panel, { backgroundColor: isNightTime ? '#1E1E1E' : '#F5F5F5' }]}>
      
      <TouchableOpacity style={styles.panelHandleContainer} onPress={togglePanel}>
        <View style={[styles.panelHandleBar, { backgroundColor: isNightTime ? '#555' : '#DDD' }]} />
        <MaterialIcons name={isPanelExpanded ? "keyboard-arrow-down" : "keyboard-arrow-up"} size={24} color={isNightTime ? "#AAA" : "#888"} />
      </TouchableOpacity>

      {isPanelExpanded && (
        <>
          <View style={styles.headerArea}>
            <Text style={[styles.sliderLabel, { color: isNightTime ? '#EEE' : '#333' }]}>Raio do Alarme: {radius}m</Text>
            <MaterialIcons name="notifications-active" size={20} color={isNightTime ? "#4da6ff" : "#007BFF"} />
          </View>
          <View style={styles.configContainer}>
            <Slider 
              style={styles.slider} minimumValue={100} maximumValue={2000} step={100} value={radius} onValueChange={setRadius} 
              onSlidingComplete={() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)} 
              minimumTrackTintColor={isNightTime ? "#4da6ff" : "#007BFF"} 
              thumbTintColor={isNightTime ? "#4da6ff" : "#007BFF"} 
            />
            <View style={styles.switchesContainer}>
              <View style={styles.switchRow}>
                  <MaterialIcons name="volume-up" size={20} color={isNightTime ? "#AAA" : "#555"} />
                  <Text style={[styles.switchText, { color: isNightTime ? '#CCC' : '#555' }]}>Som</Text>
                  <Switch value={soundEnabled} onValueChange={(val) => { setSoundEnabled(val); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }} />
              </View>
              <View style={styles.switchRow}>
                  <MaterialIcons name="vibration" size={20} color={isNightTime ? "#AAA" : "#555"} />
                  <Text style={[styles.switchText, { color: isNightTime ? '#CCC' : '#555' }]}>Vibrar</Text>
                  <Switch value={vibrationEnabled} onValueChange={(val) => { setVibrationEnabled(val); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }} />
              </View>
            </View>
          </View>

          <TouchableOpacity 
            style={[styles.addPointButton, { backgroundColor: isNightTime ? '#333' : '#E3EFFF' }]} 
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setIsModalVisible(true);
            }}
          >
            <MaterialIcons name="add-location-alt" size={24} color={isNightTime ? "#4da6ff" : "#007BFF"} />
            <Text style={[styles.addPointText, { color: isNightTime ? "#4da6ff" : "#007BFF" }]}>Criar Novo Alarme</Text>
          </TouchableOpacity>

          <FlatList
            data={destinations}
            keyExtractor={(item) => String(item.id)}
            style={{ marginTop: 10 }}
            ListEmptyComponent={
              <View style={styles.emptyStateContainer}>
                <MaterialIcons name="pin-drop" size={40} color={isNightTime ? "#444" : "#CCC"} />
                <Text style={[styles.emptyStateText, { color: isNightTime ? '#888' : '#999' }]}>
                  Nenhum alarme configurado.{'\n'}Pesquise um local ou toque no mapa!
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <DestinationCard 
                title={item.title}
                radius_meters={item.radius_meters}
                sound_enabled={item.sound_enabled}
                vibration_enabled={item.vibration_enabled}
                is_active={item.is_active}
                onToggle={() => handleToggleActive(item.id, item.is_active)}
                onDelete={() => handleDelete(item.id)}
                onShare={() => handleShare(item)} 
              />
            )}
          />
        </>
      )}

      <Modal visible={isModalVisible} animationType="fade" transparent={true} onRequestClose={() => setIsModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: isNightTime ? '#2C2C2C' : '#FFF' }]}>
            
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: isNightTime ? '#FFF' : '#333' }]}>Configurar Alarme</Text>
              <TouchableOpacity onPress={() => setIsModalVisible(false)}>
                <MaterialIcons name="close" size={24} color={isNightTime ? '#AAA' : '#888'} />
              </TouchableOpacity>
            </View>

            <TextInput 
              style={[styles.input, { backgroundColor: isNightTime ? '#1E1E1E' : '#F5F5F5', color: isNightTime ? '#FFF' : '#000', borderColor: isNightTime ? '#444' : '#DDD' }]} 
              placeholder="Nome do ponto (Obrigatório)" 
              placeholderTextColor={isNightTime ? '#888' : '#AAA'}
              value={title} 
              onChangeText={setTitle} 
            />

            {/* 📍 SESSÃO DE AGENDAMENTO PREMIUM */}
            <View style={styles.premiumSection}>
              <View style={styles.premiumHeader}>
                <MaterialIcons name="star" size={16} color="#FFD700" />
                <Text style={[styles.premiumTitle, { color: isNightTime ? '#FFF' : '#333' }]}> Agendamento Inteligente</Text>
              </View>
              
              <View style={styles.daysContainer}>
                {WEEK_DAYS.map((day) => {
                  const isSelected = scheduleDays.includes(day.id);
                  return (
                    <TouchableOpacity 
                      key={day.id} 
                      onPress={() => toggleDay(day.id)}
                      style={[
                        styles.dayCircle, 
                        { backgroundColor: isSelected ? '#007BFF' : (isNightTime ? '#444' : '#E0E0E0') }
                      ]}
                    >
                      <Text style={{ color: isSelected ? '#FFF' : (isNightTime ? '#AAA' : '#666'), fontWeight: 'bold' }}>
                        {day.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity 
                style={[styles.timeButton, { backgroundColor: isNightTime ? '#444' : '#E0E0E0' }]}
                onPress={() => {
                  if (featureFlags.schedulingRequiresPremium && !isPremium) {
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                    Alert.alert("Recurso Premium", "A automação é exclusiva da versão PRO.");
                    return;
                  }
                  setShowTimePicker(true);
                }}
              >
                <MaterialIcons name="access-time" size={20} color={isNightTime ? "#AAA" : "#666"} />
                <Text style={[styles.timeButtonText, { color: isNightTime ? '#AAA' : '#666' }]}>
                  {scheduleTime ? `Ligar automaticamente às ${scheduleTime.getHours().toString().padStart(2, '0')}:${scheduleTime.getMinutes().toString().padStart(2, '0')}` : "Definir Hora (Opcional)"}
                </Text>
              </TouchableOpacity>

              {showTimePicker && (
                <DateTimePicker
                  value={scheduleTime || new Date()}
                  mode="time"
                  is24Hour={true}
                  display="default"
                  onChange={handleTimeChange}
                />
              )}
            </View>

            <TextInput 
              style={[styles.input, { backgroundColor: isNightTime ? '#1E1E1E' : '#F5F5F5', color: isNightTime ? '#FFF' : '#000', borderColor: isNightTime ? '#444' : '#DDD', marginTop: 10 }]} 
              placeholder="WhatsApp para avisar (Opcional)" 
              placeholderTextColor={isNightTime ? '#888' : '#AAA'}
              keyboardType="phone-pad"
              value={contactPhone} 
              onChangeText={setContactPhone} 
            />

            {contactPhone.length > 0 && (
               <TextInput 
                 style={[styles.input, { backgroundColor: isNightTime ? '#1E1E1E' : '#F5F5F5', color: isNightTime ? '#FFF' : '#000', borderColor: isNightTime ? '#444' : '#DDD' }]} 
                 placeholder="Mensagem Automática..." 
                 placeholderTextColor={isNightTime ? '#888' : '#AAA'}
                 value={contactMessage} 
                 onChangeText={setContactMessage} 
               />
            )}

            <TouchableOpacity 
              style={[styles.audioButton, { backgroundColor: customAudioUri ? (isNightTime ? '#1A4D2E' : '#E8F5E9') : (isNightTime ? '#333' : '#F0F0F0') }]} 
              onPress={handlePickCustomAudio}
            >
              <MaterialIcons name={customAudioUri ? "library-music" : "music-note"} size={20} color={customAudioUri ? "#4CAF50" : (isNightTime ? "#4da6ff" : "#007BFF")} />
              <Text style={[styles.audioButtonText, { color: customAudioUri ? "#4CAF50" : (isNightTime ? "#4da6ff" : "#007BFF") }]}>
                {customAudioUri ? "Áudio Selecionado!" : "Escolher Toque (PRO 🎵)"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.saveModalButton} onPress={handleSave}>
              <Text style={styles.saveModalButtonText}>SALVAR PONTO</Text>
            </TouchableOpacity>

          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

export default React.memo(BottomPanel);

const styles = StyleSheet.create({
  panel: { flex: 1, paddingHorizontal: 20, paddingBottom: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20, marginTop: -20, elevation: 10 },
  panelHandleContainer: { alignItems: 'center', paddingTop: 10, paddingBottom: 5, width: '100%' },
  panelHandleBar: { width: 40, height: 5, borderRadius: 5, marginBottom: 5 },
  headerArea: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 },
  configContainer: { marginBottom: 10 },
  sliderLabel: { fontWeight: 'bold' },
  slider: { width: '100%', height: 40 },
  switchesContainer: { flexDirection: 'row', justifyContent: 'flex-start', gap: 20, marginTop: 5 },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  switchText: { marginHorizontal: 5, fontWeight: 'bold', fontSize: 13 },
  addPointButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 12, borderRadius: 10, marginVertical: 5 },
  addPointText: { fontWeight: 'bold', marginLeft: 8, fontSize: 16 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { width: '85%', padding: 20, borderRadius: 15, elevation: 10, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 4 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  modalTitle: { fontSize: 18, fontWeight: 'bold' },
  input: { padding: 12, borderRadius: 8, borderWidth: 1, marginBottom: 10, fontSize: 15 },
  
  // 📍 ESTILOS NOVOS DO AGENDAMENTO
  premiumSection: { backgroundColor: 'rgba(255, 215, 0, 0.05)', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255, 215, 0, 0.3)', marginBottom: 10 },
  premiumHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  premiumTitle: { fontSize: 14, fontWeight: 'bold' },
  daysContainer: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  dayCircle: { width: 35, height: 35, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  timeButton: { flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 8, justifyContent: 'center' },
  timeButtonText: { marginLeft: 8, fontWeight: 'bold' },

  audioButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 12, borderRadius: 8, marginBottom: 10 },
  audioButtonText: { fontWeight: 'bold', marginLeft: 8, fontSize: 14 },
  
  saveModalButton: { backgroundColor: '#007BFF', padding: 15, borderRadius: 8, alignItems: 'center', marginTop: 5 },
  saveModalButtonText: { color: '#FFF', fontWeight: 'bold', fontSize: 16 },
  emptyStateContainer: { alignItems: 'center', justifyContent: 'center', marginTop: 30, padding: 20 },
  emptyStateText: { textAlign: 'center', marginTop: 10, fontSize: 14 }
});