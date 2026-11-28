import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import WebView from 'react-native-webview';
import { buildMapHtml } from './mapHtml';
import { Destination } from '../types';
import { isValidCoordinate } from '../utils/validation';
import { logger } from '../utils/logger';

const MAP_TILES_API_KEY = process.env.EXPO_PUBLIC_MAP_TILES_API_KEY ?? '';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface MapPickerHandle {
  centerOnMe: (coords: LatLng) => void;
}

interface Props {
  isNightTime: boolean;
  location: LatLng | null;
  selectedLocation: LatLng | null;
  radius: number;
  destinations: Destination[];
  onPressMap: (coords: LatLng) => void;
}

const FALLBACK_CENTER: LatLng = { latitude: -23.5225, longitude: -46.8354 };

const MapPicker = forwardRef<MapPickerHandle, Props>(function MapPicker(
  { isNightTime, location, selectedLocation, radius, destinations, onPressMap },
  ref
) {
  const webviewRef = useRef<WebView>(null);
  const [isMapReady, setIsMapReady] = useState(false);

  // Centro/tema inicial são fixados no primeiro render — mudanças depois disso vão
  // por injectJavaScript (abaixo), nunca recriando o HTML (isso recarregaria o WebView
  // inteiro e perderia o zoom/posição que o usuário já tinha ajustado no mapa).
  const initialCenterRef = useRef<LatLng>(location ?? selectedLocation ?? FALLBACK_CENTER);
  const initialIsNightTimeRef = useRef(isNightTime);

  const html = useMemo(
    () =>
      buildMapHtml({
        apiKey: MAP_TILES_API_KEY,
        initialLatitude: initialCenterRef.current.latitude,
        initialLongitude: initialCenterRef.current.longitude,
        isNightTime: initialIsNightTimeRef.current,
      }),
    []
  );

  useImperativeHandle(ref, () => ({
    centerOnMe: (coords: LatLng) => {
      webviewRef.current?.injectJavaScript(`window.rnSetView(${coords.latitude}, ${coords.longitude}, 16); true;`);
    },
  }));

  useEffect(() => {
    if (!isMapReady || !location) return;
    webviewRef.current?.injectJavaScript(`window.rnSetUserPosition(${location.latitude}, ${location.longitude}); true;`);
  }, [isMapReady, location]);

  useEffect(() => {
    if (!isMapReady || !selectedLocation) return;
    webviewRef.current?.injectJavaScript(
      `window.rnSetSelected(${selectedLocation.latitude}, ${selectedLocation.longitude}, ${radius}); true;`
    );
  }, [isMapReady, selectedLocation, radius]);

  useEffect(() => {
    if (!isMapReady) return;
    const payload = destinations.map((dest) => ({
      id: dest.id,
      latitude: dest.latitude,
      longitude: dest.longitude,
      radiusMeters: dest.radius_meters,
      isActive: dest.is_active === 1,
    }));
    webviewRef.current?.injectJavaScript(`window.rnSetDestinations(${JSON.stringify(JSON.stringify(payload))}); true;`);
  }, [isMapReady, destinations]);

  useEffect(() => {
    if (!isMapReady) return;
    webviewRef.current?.injectJavaScript(`window.rnSetDarkMode(${isNightTime}); true;`);
  }, [isMapReady, isNightTime]);

  return (
    <View style={styles.container}>
      <WebView
        ref={webviewRef}
        originWhitelist={['about:blank']}
        allowFileAccess={false}
        allowUniversalAccessFromFileURLs={false}
        mixedContentMode="never"
        javaScriptCanOpenWindowsAutomatically={false}
        source={{ html }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        onMessage={(event: { nativeEvent: { data: string } }) => {
          let data: unknown;
          try {
            data = JSON.parse(event.nativeEvent.data);
          } catch (e) {
            logger.warn('MapPicker: mensagem malformada do WebView', e);
            return;
          }

          if (!data || typeof data !== 'object') return;
          const { type } = data as { type?: unknown };

          if (type === 'ready') {
            setIsMapReady(true);
            return;
          }

          if (type === 'pick') {
            const { latitude, longitude } = data as { latitude?: unknown; longitude?: unknown };
            if (typeof latitude === 'number' && typeof longitude === 'number' && isValidCoordinate(latitude, longitude)) {
              onPressMap({ latitude, longitude });
            } else {
              logger.warn('MapPicker: coordenadas inválidas recebidas do WebView', data);
            }
          }
        }}
      />
    </View>
  );
});

export default MapPicker;

const styles = StyleSheet.create({
  container: { ...StyleSheet.absoluteFillObject },
  webview: { flex: 1, backgroundColor: 'transparent' },
});
