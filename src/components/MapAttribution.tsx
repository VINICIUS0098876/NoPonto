import React from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { layout, radii, spacing } from '../theme/tokens';

const MAPTILER_URL = 'https://www.maptiler.com/copyright/';
const OPENSTREETMAP_URL = 'https://www.openstreetmap.org/copyright';

function openLink(url: string) {
  Linking.openURL(url).catch(() => undefined);
}

// Logo e créditos exigidos pelo MapTiler e pelo OpenStreetMap: precisam ficar sempre visíveis
// sobre o mapa. Fundo claro fixo nos dois temas porque o logo oficial tem texto escuro.
export default function MapAttribution() {
  return (
    <View style={styles.container}>
      <Pressable onPress={() => openLink(MAPTILER_URL)} hitSlop={spacing.sm} accessibilityRole="link" accessibilityLabel="MapTiler">
        <Image source={require('../../assets/maptiler-logo.png')} style={styles.logo} />
      </Pressable>
      <Text style={styles.text}>
        <Text onPress={() => openLink(MAPTILER_URL)}>© MapTiler</Text>
        {'  '}
        <Text onPress={() => openLink(OPENSTREETMAP_URL)}>© OpenStreetMap contributors</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: spacing.sm,
    bottom: layout.sheetCollapsedHeight + spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.input,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  logo: { width: 67, height: 20 },
  text: { fontSize: 10, color: '#334155' },
});
