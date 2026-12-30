// Metro-Einstellungen des Kalenders: Standard von Expo, dazu ein Ersatz für Pakete ohne natives Modul im Build.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Diese Pakete nutzt geteilter Code aus KiezCoins (Ort, Fotos). Ihr natives Modul fehlt im Kalender bis zum
// nächsten Build; ihr Laden ließ Build 4 und 5 beim Start abstürzen. Im Browser gibt es kein natives Modul,
// dort bleibt das echte Paket.
const MISSING_NATIVE = new Set(['expo-location', 'expo-image-picker', 'expo-image-manipulator']);
const stub = path.join(__dirname, 'lib/missingNative/index.js');

const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform !== 'web' && MISSING_NATIVE.has(moduleName)) return { type: 'sourceFile', filePath: stub };
  return (resolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
