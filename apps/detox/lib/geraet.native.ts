import * as SecureStore from 'expo-secure-store';

/** Kennung und Geheimnis des Geräts für den Notfall, im geschützten Speicher des iPhones */
const KEY = 'detox-geraet';

export async function readDevice(): Promise<string | null> {
  return SecureStore.getItemAsync(KEY);
}
export async function writeDevice(value: string): Promise<void> {
  await SecureStore.setItemAsync(KEY, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
}
