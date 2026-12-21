import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

export type AlarmSoundSource = 'custom' | 'default';

interface AlarmPlayerNativeModule {
  play(customUri: string | null): Promise<AlarmSoundSource>;
  stop(): void;
  getAlarmVolume(): number;
  showAlarmVolumeControl(): void;
}

// Só existe no Android (e num build nativo que inclua o módulo). Fora disso é null e o app
// usa o expo-av como reserva.
const AlarmPlayer = Platform.OS === 'android'
  ? requireOptionalNativeModule<AlarmPlayerNativeModule>('AlarmPlayer')
  : null;

export default AlarmPlayer;
