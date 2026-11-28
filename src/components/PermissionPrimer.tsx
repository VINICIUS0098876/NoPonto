import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

interface Props {
  isNightTime: boolean;
  onContinue: () => void;
}

const REASONS = [
  {
    icon: 'my-location' as const,
    title: 'Localização em primeiro plano',
    body: 'Pra calcular a distância até o seu ponto enquanto o app está aberto.',
  },
  {
    icon: 'location-history' as const,
    title: 'Localização em segundo plano',
    body: 'Pra continuar monitorando e tocar o alarme mesmo com a tela bloqueada ou o celular no bolso.',
  },
  {
    icon: 'notifications-active' as const,
    title: 'Notificações',
    body: 'Pra garantir que o alarme toque com som e vibração mesmo se o app estiver em segundo plano.',
  },
];

export default function PermissionPrimer({ isNightTime, onContinue }: Props) {
  return (
    <View style={[styles.container, { backgroundColor: isNightTime ? '#121212' : '#FFF' }]}>
      <MaterialIcons name="notifications-active" size={48} color={isNightTime ? '#4da6ff' : '#007BFF'} />
      <Text style={[styles.title, { color: isNightTime ? '#FFF' : '#1A1A1A' }]}>
        Pra funcionar direito, o app precisa de algumas permissões
      </Text>

      {REASONS.map((reason) => (
        <View key={reason.title} style={styles.reasonRow}>
          <MaterialIcons name={reason.icon} size={24} color={isNightTime ? '#4da6ff' : '#007BFF'} />
          <View style={styles.reasonTextContainer}>
            <Text style={[styles.reasonTitle, { color: isNightTime ? '#FFF' : '#1A1A1A' }]}>{reason.title}</Text>
            <Text style={[styles.reasonBody, { color: isNightTime ? '#AAA' : '#555' }]}>{reason.body}</Text>
          </View>
        </View>
      ))}

      <Text style={[styles.footnote, { color: isNightTime ? '#777' : '#888' }]}>
        {Platform.OS === 'android'
          ? 'Na próxima tela, escolha "Permitir o tempo todo" na localização pra garantir que o alarme funcione com o celular no bolso.'
          : 'Na próxima tela, escolha "Permitir sempre" na localização pra garantir que o alarme funcione em segundo plano.'}
      </Text>

      <TouchableOpacity style={styles.continueButton} onPress={onContinue}>
        <Text style={styles.continueButtonText}>Entendi, continuar</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  title: { fontSize: 18, fontWeight: 'bold', textAlign: 'center', marginTop: 16, marginBottom: 24 },
  reasonRow: { flexDirection: 'row', alignItems: 'flex-start', width: '100%', marginBottom: 18 },
  reasonTextContainer: { flex: 1, marginLeft: 12 },
  reasonTitle: { fontSize: 15, fontWeight: 'bold' },
  reasonBody: { fontSize: 13, marginTop: 2, lineHeight: 18 },
  footnote: { fontSize: 12, textAlign: 'center', marginTop: 8, marginBottom: 24, fontStyle: 'italic' },
  continueButton: { backgroundColor: '#007BFF', paddingVertical: 14, paddingHorizontal: 32, borderRadius: 10, width: '100%', alignItems: 'center' },
  continueButtonText: { color: '#FFF', fontWeight: 'bold', fontSize: 16 },
});
