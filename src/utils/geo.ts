import type { LatLng } from '../types';

const EARTH_RADIUS_METERS = 6371008.8;
const DEFAULT_CIRCLE_STEPS = 64;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function toDegrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

// MapLibre não tem um "círculo em metros" nativo (circle-radius é em pixels), então o
// raio do alarme é desenhado como um polígono geodésico aproximado.
export function circlePolygon(center: LatLng, radiusMeters: number, steps = DEFAULT_CIRCLE_STEPS): GeoJSON.Polygon {
  const lat1 = toRadians(center.latitude);
  const lng1 = toRadians(center.longitude);
  const angularDistance = radiusMeters / EARTH_RADIUS_METERS;
  const ring: GeoJSON.Position[] = [];

  for (let i = 0; i <= steps; i++) {
    const bearing = (2 * Math.PI * i) / steps;
    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(angularDistance) +
        Math.cos(lat1) * Math.sin(angularDistance) * Math.cos(bearing)
    );
    const lng2 =
      lng1 +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(lat1),
        Math.cos(angularDistance) - Math.sin(lat1) * Math.sin(lat2)
      );
    ring.push([toDegrees(lng2), toDegrees(lat2)]);
  }

  return { type: 'Polygon', coordinates: [ring] };
}

export function toLngLat({ latitude, longitude }: LatLng): [number, number] {
  return [longitude, latitude];
}
