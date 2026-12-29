import Constants from 'expo-constants';

/**
 * Pfad, unter dem die Web-App liegt: „/network“ auf app.kiezcoins.de (seit 29.12.2026, vorher „“ an der Wurzel).
 * Kommt aus experiments.baseUrl (app.config.js, gesetzt über EXPO_WEB_BASE_URL beim Web-Build), im Kalender „/calendar“
 * (apps/kalender/app.config.js über scripts/build-web-app.mjs).
 */
export const webBase = () => String(Constants.expoConfig?.experiments?.baseUrl ?? '').replace(/\/$/, '');
