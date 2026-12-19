import React, { forwardRef, memo, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Pressable, type NativeSyntheticEvent } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  Map,
  Camera,
  GeoJSONSource,
  Layer,
  NativeUserLocation,
  type CameraRef,
  type InitialViewState,
  type PressEvent,
  type PressEventWithFeatures,
} from '@maplibre/maplibre-react-native';
import { Destination, LatLng } from '../types';
import { useThemeMode } from '../hooks/useThemeMode';
import { getMapStyleUrl } from '../config/mapConfig';
import { layout, mapMarkerColors, radii, spacing } from '../theme/tokens';
import { circlePolygon, toLngLat } from '../utils/geo';
import { isValidCoordinate } from '../utils/validation';

const INITIAL_ZOOM = 15;
const FOCUS_ZOOM = 16;
const CAMERA_ANIMATION_MS = 600;
const AREA_FILL_OPACITY = 0.15;
const AREA_OUTLINE_OPACITY = 0.6;
const POINT_RADIUS = 7;
const POINT_STROKE_WIDTH = 2;
const ORNAMENT_MARGIN = spacing.sm;

export interface MapPickerHandle {
  centerOn: (coords: LatLng) => void;
}

interface MapPickerProps {
  initialCenter: LatLng;
  selectedLocation: LatLng | null;
  radius: number;
  destinations: Destination[];
  onPressMap: (coords: LatLng) => void;
}

type MapStatus = 'loading' | 'ready' | 'error';

interface ShapeProperties {
  color: string;
}

interface MapShapes {
  areas: GeoJSON.FeatureCollection<GeoJSON.Polygon, ShapeProperties>;
  points: GeoJSON.FeatureCollection<GeoJSON.Point, ShapeProperties>;
}

type MapPressEvent = NativeSyntheticEvent<PressEvent> | NativeSyntheticEvent<PressEventWithFeatures>;

function buildShapes(entries: { id: number; center: LatLng; radiusMeters: number; color: string }[]): MapShapes {
  const areas: MapShapes['areas']['features'] = [];
  const points: MapShapes['points']['features'] = [];

  for (const { id, center, radiusMeters, color } of entries) {
    if (!isValidCoordinate(center.latitude, center.longitude)) continue;
    const properties: ShapeProperties = { color };
    areas.push({ type: 'Feature', id, properties, geometry: circlePolygon(center, radiusMeters) });
    points.push({ type: 'Feature', id, properties, geometry: { type: 'Point', coordinates: toLngLat(center) } });
  }

  return {
    areas: { type: 'FeatureCollection', features: areas },
    points: { type: 'FeatureCollection', features: points },
  };
}

function buildDestinationShapes(destinations: Destination[]): MapShapes {
  return buildShapes(
    destinations.map((dest) => ({
      id: dest.id,
      center: { latitude: dest.latitude, longitude: dest.longitude },
      radiusMeters: dest.radius_meters,
      color: dest.is_active === 1 ? mapMarkerColors.active : mapMarkerColors.inactive,
    }))
  );
}

function buildSelectedShapes(selectedLocation: LatLng | null, radius: number): MapShapes {
  const entries = selectedLocation
    ? [{ id: 0, center: selectedLocation, radiusMeters: radius, color: mapMarkerColors.selected }]
    : [];
  return buildShapes(entries);
}

function ShapeLayers({ idPrefix, shapes }: { idPrefix: string; shapes: MapShapes }) {
  return (
    <>
      <GeoJSONSource id={`${idPrefix}-areas`} data={shapes.areas}>
        <Layer
          id={`${idPrefix}-areas-fill`}
          type="fill"
          style={{ fillColor: ['get', 'color'], fillOpacity: AREA_FILL_OPACITY }}
        />
        <Layer
          id={`${idPrefix}-areas-outline`}
          type="line"
          style={{ lineColor: ['get', 'color'], lineOpacity: AREA_OUTLINE_OPACITY, lineWidth: 2 }}
        />
      </GeoJSONSource>
      <GeoJSONSource id={`${idPrefix}-points`} data={shapes.points}>
        <Layer
          id={`${idPrefix}-points-circle`}
          type="circle"
          style={{
            circleRadius: POINT_RADIUS,
            circleColor: ['get', 'color'],
            circleStrokeWidth: POINT_STROKE_WIDTH,
            circleStrokeColor: '#FFFFFF',
            circlePitchAlignment: 'map',
          }}
        />
      </GeoJSONSource>
    </>
  );
}

const MapPicker = forwardRef<MapPickerHandle, MapPickerProps>(function MapPicker(
  { initialCenter, selectedLocation, radius, destinations, onPressMap },
  ref
) {
  const { mode, colors } = useThemeMode();
  const cameraRef = useRef<CameraRef>(null);
  const [status, setStatus] = useState<MapStatus>('loading');
  const [reloadKey, setReloadKey] = useState(0);

  // Lido só na montagem: depois disso a câmera é do usuário (zoom/arrasto) e só se
  // move de novo por ação explícita (centerOn), nunca por re-render.
  const initialViewStateRef = useRef<InitialViewState>({ center: toLngLat(initialCenter), zoom: INITIAL_ZOOM });

  const styleUrl = getMapStyleUrl(mode);
  const destinationShapes = useMemo(() => buildDestinationShapes(destinations), [destinations]);
  const selectedShapes = useMemo(() => buildSelectedShapes(selectedLocation, radius), [selectedLocation, radius]);

  useImperativeHandle(ref, () => ({
    centerOn: (coords: LatLng) => {
      if (!isValidCoordinate(coords.latitude, coords.longitude)) return;
      cameraRef.current?.easeTo({ center: toLngLat(coords), zoom: FOCUS_ZOOM, duration: CAMERA_ANIMATION_MS, easing: 'ease' });
    },
  }), []);

  const handlePress = useCallback((event: MapPressEvent) => {
    const [longitude, latitude] = event.nativeEvent.lngLat;
    if (isValidCoordinate(latitude, longitude)) onPressMap({ latitude, longitude });
  }, [onPressMap]);

  const handleLoaded = useCallback(() => setStatus('ready'), []);
  const handleFailed = useCallback(() => setStatus('error'), []);

  const handleRetry = useCallback(() => {
    setStatus('loading');
    setReloadKey((key) => key + 1);
  }, []);

  if (!styleUrl) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
        <Feather name="map" size={32} color={colors.textSecondary} />
        <Text style={[styles.title, { color: colors.textPrimary }]}>Mapa indisponível</Text>
        <Text style={[styles.message, { color: colors.textSecondary }]}>
          {__DEV__
            ? 'Defina EXPO_PUBLIC_MAP_TILES_API_KEY no arquivo .env e reinicie o Metro.'
            : 'O mapa não pôde ser carregado nesta versão. Seus alarmes continuam funcionando.'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Map
        key={reloadKey}
        style={styles.map}
        mapStyle={styleUrl}
        logo={false}
        compass={false}
        attribution
        attributionPosition={{ bottom: layout.sheetCollapsedHeight + ORNAMENT_MARGIN, left: ORNAMENT_MARGIN }}
        onPress={handlePress}
        onDidFinishLoadingMap={handleLoaded}
        onDidFailLoadingMap={handleFailed}
      >
        <Camera ref={cameraRef} initialViewState={initialViewStateRef.current} />
        <ShapeLayers idPrefix="destinations" shapes={destinationShapes} />
        <ShapeLayers idPrefix="selected" shapes={selectedShapes} />
        <NativeUserLocation mode="course" />
      </Map>

      {status === 'loading' && (
        <View style={[styles.overlay, styles.centered, { backgroundColor: colors.background }]} pointerEvents="none">
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.message, { color: colors.textSecondary }]}>Carregando mapa...</Text>
        </View>
      )}

      {status === 'error' && (
        <View style={[styles.overlay, styles.centered, { backgroundColor: colors.background }]}>
          <Feather name="wifi-off" size={32} color={colors.textSecondary} />
          <Text style={[styles.title, { color: colors.textPrimary }]}>Não foi possível carregar o mapa</Text>
          <Text style={[styles.message, { color: colors.textSecondary }]}>
            Verifique sua conexão. Os alarmes salvos continuam sendo monitorados.
          </Text>
          <Pressable
            onPress={handleRetry}
            accessibilityRole="button"
            style={[styles.retryButton, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.retryText}>Tentar novamente</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
});

export default memo(MapPicker);

const styles = StyleSheet.create({
  container: { ...StyleSheet.absoluteFillObject },
  map: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject },
  centered: { justifyContent: 'center', alignItems: 'center', padding: spacing.xl, gap: spacing.sm },
  title: { fontSize: 16, fontWeight: 'bold', textAlign: 'center', marginTop: spacing.sm },
  message: { fontSize: 14, textAlign: 'center' },
  retryButton: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.xl,
    minHeight: 48,
    borderRadius: radii.input,
    justifyContent: 'center',
  },
  retryText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 15 },
});
