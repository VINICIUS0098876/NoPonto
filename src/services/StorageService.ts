import * as SQLite from 'expo-sqlite';
import { Destination } from '../types';

const db = SQLite.openDatabaseSync('alarmeOnibusFinal.db');

export function initDatabase() {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS destinations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      radius_meters INTEGER NOT NULL,
      sound_enabled INTEGER DEFAULT 1,
      vibration_enabled INTEGER DEFAULT 1,
      is_active INTEGER DEFAULT 1,
      contact_phone TEXT,
      contact_message TEXT
    );
  `);

  try { db.execSync('ALTER TABLE destinations ADD COLUMN is_active INTEGER DEFAULT 1;'); } catch (e) { }
  try { db.execSync('ALTER TABLE destinations ADD COLUMN contact_phone TEXT;'); } catch (e) { }
  try { db.execSync('ALTER TABLE destinations ADD COLUMN contact_message TEXT;'); } catch (e) { }
  try { db.execSync('ALTER TABLE destinations ADD COLUMN custom_audio_uri TEXT;'); } catch (e) { }
  try { db.execSync('ALTER TABLE destinations ADD COLUMN schedule_days TEXT;'); } catch (e) { }
  try { db.execSync('ALTER TABLE destinations ADD COLUMN schedule_time TEXT;'); } catch (e) { }

  db.execSync('CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT);');
}

export function getAllDestinations(): Destination[] {
  return db.getAllSync('SELECT * FROM destinations ORDER BY id DESC') as Destination[];
}

export function getSetting(key: string): string | null {
  const result = db.getFirstSync('SELECT value FROM app_settings WHERE key = ?', [key]) as { value: string } | null;
  return result ? result.value : null;
}

export function setSetting(key: string, value: string): void {
  db.runSync('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', [key, value]);
}

// Momento em que cada destino foi ligado. Posições medidas antes disso não disparam o alarme
// (ex.: a última posição guardada pelo Android, ou um lote atrasado). Toda ativação passa por
// insertDestination/updateIsActive, então o registro não depende de quem ligou.
function activatedAtKey(destinationId: number): string {
  return `activated_at_${destinationId}`;
}

// null para destinos ligados antes desta versão existir.
export function getActivatedAt(destinationId: number): number | null {
  const value = getSetting(activatedAtKey(destinationId));
  return value === null ? null : Number(value);
}

function recordActivation(destinationId: number) {
  setSetting(activatedAtKey(destinationId), String(Date.now()));
}

export interface NewDestinationInput {
  title: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  contactPhone: string;
  contactMessage: string;
  customAudioUri: string | null;
  scheduleDaysCsv: string | null;
  scheduleTime: string | null;
}

// Devolve o id do destino criado.
export function insertDestination(input: NewDestinationInput, isActive: 0 | 1): number {
  const result = db.runSync(
    'INSERT INTO destinations (title, latitude, longitude, radius_meters, sound_enabled, vibration_enabled, is_active, contact_phone, contact_message, custom_audio_uri, schedule_days, schedule_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      input.title,
      input.latitude,
      input.longitude,
      input.radiusMeters,
      input.soundEnabled ? 1 : 0,
      input.vibrationEnabled ? 1 : 0,
      isActive,
      input.contactPhone,
      input.contactMessage,
      input.customAudioUri,
      input.scheduleDaysCsv,
      input.scheduleTime,
    ]
  );
  const id = result.lastInsertRowId;
  if (isActive === 1) recordActivation(id);
  return id;
}

// Destino recebido por link entra desligado: quem recebe decide quando usar.
export function insertSharedDestination(title: string, latitude: number, longitude: number, radiusMeters: number) {
  db.runSync(
    'INSERT INTO destinations (title, latitude, longitude, radius_meters, sound_enabled, vibration_enabled, is_active) VALUES (?, ?, ?, ?, 1, 1, 0)',
    [title, latitude, longitude, radiusMeters]
  );
}

export function updateIsActive(id: number, isActive: 0 | 1) {
  db.runSync('UPDATE destinations SET is_active = ? WHERE id = ?', [isActive, id]);
  if (isActive === 1) recordActivation(id);
}

export interface UpdateDestinationInput extends NewDestinationInput {
  id: number;
}

export function updateDestination(input: UpdateDestinationInput) {
  db.runSync(
    'UPDATE destinations SET title = ?, latitude = ?, longitude = ?, radius_meters = ?, sound_enabled = ?, vibration_enabled = ?, contact_phone = ?, contact_message = ?, custom_audio_uri = ?, schedule_days = ?, schedule_time = ? WHERE id = ?',
    [
      input.title,
      input.latitude,
      input.longitude,
      input.radiusMeters,
      input.soundEnabled ? 1 : 0,
      input.vibrationEnabled ? 1 : 0,
      input.contactPhone,
      input.contactMessage,
      input.customAudioUri,
      input.scheduleDaysCsv,
      input.scheduleTime,
      input.id,
    ]
  );
}

export function deleteDestination(id: number) {
  db.runSync('DELETE FROM destinations WHERE id = ?', [id]);
  db.runSync('DELETE FROM app_settings WHERE key IN (?, ?)', [activatedAtKey(id), `schedule_handled_${id}`]);
}
