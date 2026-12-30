import AsyncStorage from '@react-native-async-storage/async-storage';

/** Im Browser (nur zum Ansehen der Seiten): Kennung im lokalen Speicher */
const KEY = 'detox-geraet';

export const readDevice = () => AsyncStorage.getItem(KEY);
export const writeDevice = (value: string) => AsyncStorage.setItem(KEY, value);
