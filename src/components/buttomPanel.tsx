import React from 'react';
import { View, Text, TextInput, Button, FlatList, TouchableOpacity, Switch, StyleSheet } from 'react-native';
import Slider from '@react-native-community/slider';
import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import DestinationCard from './DestinationCard';

// 📍 Define tudo que o App.tsx vai passar para este painel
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
  handleSave: () => void;
  destinations: any[];
  handleToggleActive: (id: number, status: number) => void;
  handleDelete: (id: number) => void;
}

export default function BottomPanel({
  isNightTime, isPanelExpanded, togglePanel, radius, setRadius, 
  soundEnabled, setSoundEnabled, vibrationEnabled, setVibrationEnabled, 
  title, setTitle, handleSave, destinations, handleToggleActive, handleDelete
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

          <View style={styles.inputContainer}>
            <TextInput 
              style={[styles.input, { backgroundColor: isNightTime ? '#333' : '#FFF', color: isNightTime ? '#FFF' : '#000', borderColor: isNightTime ? '#444' : '#DDD' }]} 
              placeholder="Nome do ponto" 
              placeholderTextColor={isNightTime ? '#AAA' : '#888'}
              value={title} 
              onChangeText={setTitle} 
            />
            <Button title="Salvar Ponto" onPress={handleSave} color={isNightTime ? "#4da6ff" : "#007BFF"} />
          </View>

          <FlatList
            data={destinations}
            keyExtractor={(item) => String(item.id)}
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
              />
            )}
          />
        </>
      )}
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
  inputContainer: { flexDirection: 'row', marginBottom: 15 },
  input: { flex: 1, padding: 10, borderRadius: 8, marginRight: 10, borderWidth: 1 },
  emptyStateContainer: { alignItems: 'center', justifyContent: 'center', marginTop: 30, padding: 20 },
  emptyStateText: { textAlign: 'center', marginTop: 10, fontSize: 14 }
});