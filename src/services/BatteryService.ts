import { Linking, Platform } from 'react-native';
import * as Application from 'expo-application';
import * as Battery from 'expo-battery';
import * as IntentLauncher from 'expo-intent-launcher';

// Fabricantes como Samsung e Xiaomi suspendem apps em segundo plano mesmo com foreground
// service; só o usuário pode liberar.
export async function isBatteryRestricted(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  return Battery.isBatteryOptimizationEnabledAsync();
}

// Abre a janela do sistema com "Permitir"/"Negar"; se o aparelho não a oferecer, cai nos
// ajustes do app.
export async function requestBatteryExemption(): Promise<void> {
  try {
    await IntentLauncher.startActivityAsync(
      IntentLauncher.ActivityAction.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
      { data: `package:${Application.applicationId}` }
    );
  } catch {
    await Linking.openSettings();
  }
}
