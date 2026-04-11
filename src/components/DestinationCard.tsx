import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

interface Props {
  title: string;
  radius_meters: number;
  sound_enabled: number;
  vibration_enabled: number;
  is_active: number; 
  onToggle: () => void; 
  onDelete: () => void;
  onShare: () => void; // 📍 NOVA FUNÇÃO DE COMPARTILHAR
}

export default function DestinationCard({ title, radius_meters, sound_enabled, vibration_enabled, is_active, onToggle, onDelete, onShare }: Props) {
  return (
    <View style={[styles.card, is_active === 0 && styles.cardInactive]}>
      <View style={styles.infoContainer}>
        <Text style={[styles.title, is_active === 0 && styles.textInactive]}>{title}</Text>
        <Text style={styles.subtitle}>Raio: {radius_meters}m</Text>
        <View style={styles.iconsRow}>
          {sound_enabled === 1 && <MaterialIcons name="volume-up" size={16} color={is_active === 1 ? "#666" : "#aaa"} />}
          {vibration_enabled === 1 && <MaterialIcons name="vibration" size={16} color={is_active === 1 ? "#666" : "#aaa"} style={{ marginLeft: 8 }} />}
        </View>
      </View>

      <View style={styles.actionsContainer}>
        <Switch
          value={is_active === 1}
          onValueChange={onToggle}
          trackColor={{ false: '#ccc', true: '#007BFF' }}
        />
        {/* 📍 NOVO BOTÃO DE COMPARTILHAR */}
        <TouchableOpacity onPress={onShare} style={styles.actionBtn}>
          <MaterialIcons name="share" size={24} color="#007BFF" />
        </TouchableOpacity>
        
        <TouchableOpacity onPress={onDelete} style={styles.actionBtn}>
          <MaterialIcons name="delete" size={24} color="#FF3B30" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', backgroundColor: '#FFF', padding: 15, borderRadius: 10, marginBottom: 10, elevation: 2, alignItems: 'center' },
  cardInactive: { opacity: 0.6, backgroundColor: '#F9F9F9' },
  infoContainer: { flex: 1 },
  title: { fontSize: 16, fontWeight: 'bold', color: '#333' },
  textInactive: { textDecorationLine: 'line-through', color: '#888' },
  subtitle: { fontSize: 13, color: '#666', marginTop: 2 },
  iconsRow: { flexDirection: 'row', marginTop: 5 },
  actionsContainer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actionBtn: { padding: 5 }
});