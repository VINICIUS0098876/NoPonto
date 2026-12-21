// Regras para decidir se uma leitura de GPS é confiável o bastante.

// GPS: 5 a 30 m. Wi-Fi: 20 a 100 m. Antena de celular: 500 a 3.000 m. Localização
// "Aproximada" do Android: ~2 km. O menor raio de alarme do app é 100 m.
export const MAX_ACCURACY_METERS = 100;

// Só para a pergunta "onde você está agora?" (avisos ao salvar/ligar). A checagem do alarme
// não usa corte de idade: um lote entregue atrasado com a tela apagada ainda é uma passagem real.
export const CURRENT_POSITION_MAX_AGE_MS = 2 * 60 * 1000;

export interface PositionFix {
  coords: { latitude: number; longitude: number; accuracy: number | null };
  timestamp: number;
}

export function isAccurate(fix: PositionFix): boolean {
  const { accuracy } = fix.coords;
  return typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy <= MAX_ACCURACY_METERS;
}

// Precisa e recente: serve como "posição atual".
export function isCurrentPosition(fix: PositionFix | null, now = Date.now()): fix is PositionFix {
  return fix !== null && isAccurate(fix) && now - fix.timestamp <= CURRENT_POSITION_MAX_AGE_MS;
}
