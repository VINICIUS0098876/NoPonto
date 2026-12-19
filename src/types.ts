export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface Destination {
  id: number;
  title: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
  sound_enabled: number;
  vibration_enabled: number;
  is_active: number;
  contact_phone?: string;
  contact_message?: string;
  custom_audio_uri?: string | null;
  schedule_days?: string | null;
  schedule_time?: string | null;
}
