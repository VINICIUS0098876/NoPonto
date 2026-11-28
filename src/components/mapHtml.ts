import { LEAFLET_JS, LEAFLET_CSS } from './vendor/leafletAssets';
import { isValidCoordinate } from '../utils/validation';
import { mapMarkerColors } from '../theme/tokens';

const FALLBACK_LATITUDE = -23.5225;
const FALLBACK_LONGITUDE = -46.8354;

function hexToRgbComponents(hex: string): string {
  const normalized = hex.replace('#', '');
  const r = parseInt(normalized.substring(0, 2), 16);
  const g = parseInt(normalized.substring(2, 4), 16);
  const b = parseInt(normalized.substring(4, 6), 16);
  return `${r},${g},${b}`;
}

const USER_MARKER_COLOR = mapMarkerColors.user;
const SELECTED_MARKER_COLOR = mapMarkerColors.selected;
const SELECTED_STROKE_RGB = hexToRgbComponents(mapMarkerColors.selected);
const ACTIVE_MARKER_COLOR = mapMarkerColors.active;
const ACTIVE_STROKE_RGB = hexToRgbComponents(mapMarkerColors.active);
const INACTIVE_MARKER_COLOR = mapMarkerColors.inactive;
const INACTIVE_STROKE_RGB = hexToRgbComponents(mapMarkerColors.inactive);

export interface BuildMapHtmlOptions {
  apiKey: string;
  initialLatitude: number;
  initialLongitude: number;
  isNightTime: boolean;
}

// Página HTML autocontida que roda dentro do WebView. O Leaflet (JS/CSS) vem
// vendorizado em ./vendor/leafletAssets.ts em vez de um <script src="cdn...">
// pra não depender da disponibilidade de um CDN externo pra sequer inicializar o mapa.
// Os tiles (imagens do mapa em si) continuam vindo de rede (CARTO) — isso é inevitável
// com qualquer provedor de mapas, mas a biblioteca do mapa em si funciona offline.
export function buildMapHtml({ apiKey, initialLatitude, initialLongitude, isNightTime }: BuildMapHtmlOptions): string {
  const safeLat = isValidCoordinate(initialLatitude, initialLongitude) ? initialLatitude : FALLBACK_LATITUDE;
  const safeLng = isValidCoordinate(initialLatitude, initialLongitude) ? initialLongitude : FALLBACK_LONGITUDE;
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<style>${LEAFLET_CSS}</style>
<style>
  html, body, #map { height: 100%; width: 100%; margin: 0; padding: 0; background: ${isNightTime ? '#1a1a1a' : '#e0e0e0'}; }
  .leaflet-control-attribution { font-size: 9px; }
</style>
</head>
<body>
<div id="map"></div>
<script>${LEAFLET_JS}</script>
<script>
(function () {
  var API_KEY = ${JSON.stringify(apiKey)};
  var map = L.map('map', { zoomControl: false, attributionControl: true })
    .setView([${JSON.stringify(safeLat)}, ${JSON.stringify(safeLng)}], 15);

  var TILE_URLS = {
    light: 'https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=' + API_KEY,
    dark: 'https://api.maptiler.com/maps/streets-v2-dark/256/{z}/{x}/{y}.png?key=' + API_KEY
  };
  var ATTRIBUTION = '&copy; <a href="https://www.maptiler.com/copyright/">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

  var tileLayer = L.tileLayer(TILE_URLS[${isNightTime ? "'dark'" : "'light'"}], { attribution: ATTRIBUTION, maxZoom: 20 }).addTo(map);

  function postToRN(payload) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(payload));
  }

  map.on('click', function (e) {
    postToRN({ type: 'pick', latitude: e.latlng.lat, longitude: e.latlng.lng });
  });

  function makeDotIcon(color) {
    var el = document.createElement('div');
    el.style.width = '16px';
    el.style.height = '16px';
    el.style.borderRadius = '50%';
    el.style.background = color;
    el.style.border = '2px solid #fff';
    el.style.boxShadow = '0 0 4px rgba(0,0,0,0.4)';
    return L.divIcon({
      className: '',
      html: el,
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    });
  }

  var userMarker = null;
  window.rnSetUserPosition = function (lat, lng) {
    var latlng = [lat, lng];
    if (!userMarker) {
      userMarker = L.marker(latlng, { icon: makeDotIcon(${JSON.stringify(USER_MARKER_COLOR)}), zIndexOffset: 1000 }).addTo(map);
    } else {
      userMarker.setLatLng(latlng);
    }
  };

  var selectedMarker = null;
  var selectedCircle = null;
  window.rnSetSelected = function (lat, lng, radius) {
    var latlng = [lat, lng];
    if (!selectedMarker) {
      selectedMarker = L.marker(latlng, { icon: makeDotIcon(${JSON.stringify(SELECTED_MARKER_COLOR)}), zIndexOffset: 900 }).addTo(map);
      selectedCircle = L.circle(latlng, { radius: radius, color: 'rgba(${SELECTED_STROKE_RGB},0.7)', fillColor: ${JSON.stringify(SELECTED_MARKER_COLOR)}, fillOpacity: 0.2, weight: 2 }).addTo(map);
    } else {
      selectedMarker.setLatLng(latlng);
      selectedCircle.setLatLng(latlng);
      selectedCircle.setRadius(radius);
    }
  };

  var destinationLayers = {};
  window.rnSetDestinations = function (destinationsJson) {
    var destinations = JSON.parse(destinationsJson);
    var seenIds = {};
    destinations.forEach(function (dest) {
      seenIds[dest.id] = true;
      var color = dest.isActive ? ${JSON.stringify(ACTIVE_MARKER_COLOR)} : ${JSON.stringify(INACTIVE_MARKER_COLOR)};
      var strokeColor = dest.isActive ? 'rgba(${ACTIVE_STROKE_RGB},0.6)' : 'rgba(${INACTIVE_STROKE_RGB},0.6)';
      var fillColor = color;
      var existing = destinationLayers[dest.id];
      if (!existing) {
        var marker = L.marker([dest.latitude, dest.longitude], { icon: makeDotIcon(color) }).addTo(map);
        var circle = L.circle([dest.latitude, dest.longitude], { radius: dest.radiusMeters, color: strokeColor, fillColor: fillColor, fillOpacity: 0.15, weight: 2 }).addTo(map);
        destinationLayers[dest.id] = { marker: marker, circle: circle };
      } else {
        existing.marker.setLatLng([dest.latitude, dest.longitude]);
        existing.marker.setIcon(makeDotIcon(color));
        existing.circle.setLatLng([dest.latitude, dest.longitude]);
        existing.circle.setRadius(dest.radiusMeters);
        existing.circle.setStyle({ color: strokeColor, fillColor: fillColor });
      }
    });
    Object.keys(destinationLayers).forEach(function (id) {
      if (!seenIds[id]) {
        map.removeLayer(destinationLayers[id].marker);
        map.removeLayer(destinationLayers[id].circle);
        delete destinationLayers[id];
      }
    });
  };

  window.rnSetView = function (lat, lng, zoom) {
    map.setView([lat, lng], zoom || map.getZoom(), { animate: true });
  };

  window.rnSetDarkMode = function (isDark) {
    document.body.style.background = isDark ? '#1a1a1a' : '#e0e0e0';
    map.removeLayer(tileLayer);
    tileLayer = L.tileLayer(TILE_URLS[isDark ? 'dark' : 'light'], { attribution: ATTRIBUTION, maxZoom: 20 }).addTo(map);
  };

  postToRN({ type: 'ready' });
})();
</script>
</body>
</html>`;
}
