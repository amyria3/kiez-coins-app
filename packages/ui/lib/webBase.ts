import Constants from 'expo-constants';

/**
 * Pfad, unter dem die Web-App liegt: „/app“ auf kiezcoins.de, „“ auf app.kiezcoins.de.
 * Kommt aus experiments.baseUrl (app.config.js, gesetzt über EXPO_WEB_BASE_URL beim Web-Build), im Kalender „/kalender“
 * (apps/kalender/app.json).
 */
export const webBase = () => String(Constants.expoConfig?.experiments?.baseUrl ?? '').replace(/\/$/, '');
