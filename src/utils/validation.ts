// src/utils/validation.ts

const MAX_TITLE_LENGTH = 60;
const MIN_RADIUS_METERS = 100;
const MAX_RADIUS_METERS = 5000;
const MIN_PHONE_DIGITS = 10;
const MAX_PHONE_DIGITS = 15;

export function sanitizeTitle(rawTitle: string): string {
  const stripped = rawTitle.replace(/[\x00-\x1F\x7F]/g, '');
  return stripped.trim().slice(0, MAX_TITLE_LENGTH);
}

export function clampRadius(rawRadius: number, fallback = 500): number {
  if (!Number.isFinite(rawRadius)) return fallback;
  return Math.min(MAX_RADIUS_METERS, Math.max(MIN_RADIUS_METERS, Math.round(rawRadius)));
}

export function isValidCoordinate(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) && Number.isFinite(longitude) &&
    latitude >= -90 && latitude <= 90 &&
    longitude >= -180 && longitude <= 180
  );
}

export function sanitizePhone(rawPhone: string): string | null {
  const digitsOnly = rawPhone.replace(/\D/g, '');
  if (digitsOnly.length < MIN_PHONE_DIGITS || digitsOnly.length > MAX_PHONE_DIGITS) return null;
  return digitsOnly;
}
