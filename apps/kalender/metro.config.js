// Metro-Einstellungen des Kalenders: Standard von Expo, dazu ein Ersatz für Pakete ohne natives Modul im Build.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Diese Pakete nutzt geteilter Code aus KiezCoins (Ort, Fotos). Steht eines nicht in package.json des Kalenders,
// fehlt sein natives Modul im Build; sein Laden ließ Build 4 und 5 beim Start abstürzen. Der Ersatz greift nur
// dann: Sobald ein Paket in package.json steht (nächster Build), lädt Metro das echte. Im Browser gibt es kein
// natives Modul, dort bleibt immer das echte Paket.
const { dependencies = {} } = require('./package.json');
const SHARED_NATIVE = ['expo-location', 'expo-image-picker', 'expo-image-manipulator'];
const MISSING_NATIVE = new Set(SHARED_NATIVE.filter((name) => !(name in dependencies)));
const stub = path.join(__dirname, 'lib/missingNative/index.js');

const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform !== 'web' && MISSING_NATIVE.has(moduleName)) return { type: 'sourceFile', filePath: stub };
  return (resolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
