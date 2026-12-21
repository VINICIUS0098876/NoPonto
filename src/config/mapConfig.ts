import type { ThemeMode } from '../theme/tokens';

const MAPTILER_BASE_URL = 'https://api.maptiler.com';

// Centro do mapa quando ele abre sem a sua posição (centro de São Paulo). Só enquadra o mapa:
// nunca é usado como posição do usuário.
export const DEFAULT_MAP_CENTER = { latitude: -23.5505, longitude: -46.6333 };

const STYLE_ID_BY_MODE: Record<ThemeMode, string> = {
  light: 'streets-v2',
  dark: 'streets-v2-dark',
};

// Único ponto do app que lê a chave. O Expo só inlina EXPO_PUBLIC_* com acesso
// estático (process.env.NOME), por isso não dá pra parametrizar o nome da variável.
function readApiKey(): string | null {
  const raw = process.env.EXPO_PUBLIC_MAP_TILES_API_KEY?.trim();
  return raw ? raw : null;
}

const MAPTILER_API_KEY = readApiKey();

export const isMapApiKeyConfigured = MAPTILER_API_KEY !== null;

export function getMapStyleUrl(mode: ThemeMode): string | null {
  if (!MAPTILER_API_KEY) return null;
  return `${MAPTILER_BASE_URL}/maps/${STYLE_ID_BY_MODE[mode]}/style.json?key=${encodeURIComponent(MAPTILER_API_KEY)}`;
}

export function getGeocodingUrl(query: string, limit: number): string | null {
  if (!MAPTILER_API_KEY) return null;
  return `${MAPTILER_BASE_URL}/geocoding/${encodeURIComponent(query)}.json?key=${encodeURIComponent(MAPTILER_API_KEY)}&limit=${limit}&language=pt`;
}
