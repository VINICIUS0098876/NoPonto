import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

interface Props {
  isNightTime: boolean;
  icon: keyof typeof MaterialIcons.glyphMap;
  title: string;
  message: string;
  settingsButtonLabel: string;
  onOpenSettings: () => void;
  onRetry: () => void;
}

export default function LocationBlockedScreen({
  isNightTime,
  icon,
  title,
  message,
  settingsButtonLabel,
  onOpenSettings,
  onRetry,
}: Props) {
  return (
    <View style={[styles.container, { backgroundColor: isNightTime ? '#121212' : '#FFF' }]}>
      <MaterialIcons name={icon} size={56} color="#FF3B30" />
      <Text style={[styles.title, { color: isNightTime ? '#FFF' : '#1A1A1A' }]}>{title}</Text>
      <Text style={[styles.message, { color: isNightTime ? '#AAA' : '#555' }]}>{message}</Text>

      <TouchableOpacity style={styles.primaryButton} onPress={onOpenSettings}>
        <Text style={styles.primaryButtonText}>{settingsButtonLabel}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.secondaryButton} onPress={onRetry}>
        <Text style={[styles.secondaryButtonText, { color: isNightTime ? '#4da6ff' : '#007BFF' }]}>
          Já resolvi, tentar de novo
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  title: { fontSize: 20, fontWeight: 'bold', textAlign: 'center', marginTop: 16, marginBottom: 12 },
  message: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 32 },
  primaryButton: { backgroundColor: '#007BFF', paddingVertical: 14, paddingHorizontal: 32, borderRadius: 10, width: '100%', alignItems: 'center' },
  primaryButtonText: { color: '#FFF', fontWeight: 'bold', fontSize: 16 },
  secondaryButton: { marginTop: 16, padding: 10 },
  secondaryButtonText: { fontWeight: 'bold', fontSize: 14 },
});
