import React from 'react';
import { View, Text, TextInput, FlatList, TouchableOpacity, Switch, StyleSheet, Modal, KeyboardAvoidingView, Platform } from 'react-native'; 
import Slider from '@react-native-community/slider';
import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import DestinationCard from './DestinationCard';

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
  handleShare: (dest: any) => void; // 📍 NOVA PROP PARA RECEBER A FUNÇÃO
  isModalVisible: boolean;
  setIsModalVisible: (val: boolean) => void;
}

export default function BottomPanel({
  isNightTime, isPanelExpanded, togglePanel, radius, setRadius, 
  soundEnabled, setSoundEnabled, vibrationEnabled, setVibrationEnabled, 
  title, setTitle, contactPhone, setContactPhone, contactMessage, setContactMessage, 
  handleSave, destinations, handleToggleActive, handleDelete, handleShare, // 📍 RECEBENDO AQUI
  isModalVisible, setIsModalVisible
}: Props) {
  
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
                onShare={() => handleShare(item)} // 📍 PASSANDO A FUNÇÃO PRO CARD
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
            
            <TextInput 
              style={[styles.input, { backgroundColor: isNightTime ? '#1E1E1E' : '#F5F5F5', color: isNightTime ? '#FFF' : '#000', borderColor: isNightTime ? '#444' : '#DDD' }]} 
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

            <TouchableOpacity style={styles.saveModalButton} onPress={handleSave}>
              <Text style={styles.saveModalButtonText}>SALVAR PONTO</Text>
            </TouchableOpacity>

          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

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
  saveModalButton: { backgroundColor: '#007BFF', padding: 15, borderRadius: 8, alignItems: 'center', marginTop: 10 },
  saveModalButtonText: { color: '#FFF', fontWeight: 'bold', fontSize: 16 },
  emptyStateContainer: { alignItems: 'center', justifyContent: 'center', marginTop: 30, padding: 20 },
  emptyStateText: { textAlign: 'center', marginTop: 10, fontSize: 14 }
});