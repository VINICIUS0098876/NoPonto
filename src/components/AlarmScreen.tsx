import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, BackHandler } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

export interface AlarmTarget {
  id: number;
  title: string;
  contactPhone?: string | null;
  contactMessage?: string | null;
}

interface Props {
  isNightTime: boolean;
  target: AlarmTarget;
  onStop: () => void;
  onNotifyWhatsApp: () => void;
}

export default function AlarmScreen({ isNightTime, target, onStop, onNotifyWhatsApp }: Props) {
  useEffect(() => {
    // Impede que o botão físico de voltar do Android feche a tela sem desligar o alarme.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, []);

  const hasContact = !!target.contactPhone && target.contactPhone.trim() !== '';

  return (
    <View style={[styles.container, { backgroundColor: isNightTime ? '#1A0000' : '#FFF3F0' }]}>
      <MaterialIcons name="directions-bus" size={64} color="#FF3B30" />
      <Text style={styles.wakeUpText}>ACORDA! 🚌</Text>
      <Text style={[styles.destinationText, { color: isNightTime ? '#FFF' : '#1A1A1A' }]}>
        Chegou em: {target.title}
      </Text>

      <TouchableOpacity style={styles.stopButton} onPress={onStop} activeOpacity={0.8}>
        <MaterialIcons name="alarm-off" size={36} color="#FFF" />
        <Text style={styles.stopButtonText}>DESLIGAR ALARME</Text>
      </TouchableOpacity>

      {hasContact && (
        <TouchableOpacity style={styles.whatsappButton} onPress={onNotifyWhatsApp} activeOpacity={0.8}>
          <MaterialIcons name="chat" size={24} color="#FFF" />
          <Text style={styles.whatsappButtonText}>Avisar no WhatsApp</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  wakeUpText: { fontSize: 32, fontWeight: 'bold', color: '#FF3B30', marginTop: 16 },
  destinationText: { fontSize: 18, textAlign: 'center', marginTop: 8, marginBottom: 48 },
  stopButton: {
    width: '100%',
    backgroundColor: '#FF3B30',
    paddingVertical: 28,
    borderRadius: 20,
    alignItems: 'center',
    elevation: 8,
  },
  stopButtonText: { color: '#FFF', fontWeight: 'bold', fontSize: 22, marginTop: 8, letterSpacing: 1 },
  whatsappButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#25D366',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 14,
    marginTop: 20,
    width: '100%',
  },
  whatsappButtonText: { color: '#FFF', fontWeight: 'bold', fontSize: 16, marginLeft: 10 },
});
