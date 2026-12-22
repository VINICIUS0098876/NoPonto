import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

export type StreamProfile = 'precise' | 'standby';

export interface StreamPosition {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  timestamp: number;
}

interface PositionStreamNativeModule {
  start(profile: StreamProfile): void;
  stop(): void;
  addListener(eventName: 'onPositions', listener: (event: { positions: StreamPosition[] }) => void): EventSubscription;
}

// Só existe no Android (e num build nativo que inclua o módulo). Fora disso é null e o app
// usa o watchPositionAsync do expo-location.
const PositionStream = Platform.OS === 'android'
  ? requireOptionalNativeModule<PositionStreamNativeModule>('PositionStream')
  : null;

export default PositionStream;
