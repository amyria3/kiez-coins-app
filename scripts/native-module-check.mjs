// Prüft vor einem Build oder Update, ob der JavaScript-Code ein Paket mit nativem Teil lädt, das im Build fehlt.
// Anlass: Kalender-Build 4 und 5 stürzten beim Start ab („Cannot find native module 'ExpoLocation'“), weil
// geteilter Code expo-location lud, das nicht in apps/kalender/package.json stand.
// Aufruf im App-Ordner: node <pfad>/scripts/native-module-check.mjs [ios|android]
// Baut das Bündel mit Source-Map, liest daraus die genutzten Pakete und vergleicht die mit nativem Teil
// mit dem Autolinking des Fingerabdrucks. Fehlt eines, endet das Skript mit Fehler.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

const platform = process.argv[2] ?? 'ios';
const out = mkdtempSync(path.join(tmpdir(), 'native-check-'));
const require = createRequire(path.join(process.cwd(), 'package.json'));

try {
  execFileSync('npx', ['expo', 'export', '-p', platform, '--output-dir', out, '--no-bytecode', '--source-maps'], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const dir = path.join(out, '_expo/static/js', platform);
  const sources = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.map'))) {
    const map = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
    for (const section of map.sections ?? [{ map }]) sources.push(...section.map.sources);
  }

  const used = new Set();
  for (const source of sources) {
    const at = source.lastIndexOf('node_modules/');
    if (at < 0) continue;
    const parts = source.slice(at + 'node_modules/'.length).split('/');
    used.add(parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0]);
  }

  const withNative = [...used].filter((name) => {
    let root;
    try {
      root = path.dirname(require.resolve(`${name}/package.json`));
    } catch {
      return false;
    }
    return existsSync(path.join(root, 'expo-module.config.json')) || readdirSync(root).some((f) => f.endsWith('.podspec') || f === 'android');
  });

  const fingerprint = execFileSync('npx', ['expo-updates', 'runtimeversion:resolve', '--platform', platform], { encoding: 'utf8' });
  const linked = new Set(
    JSON.parse(fingerprint)
      .fingerprintSources.filter((s) => s.type === 'package')
      .map((s) => s.name),
  );

  // react-native selbst steht im Fingerabdruck nicht als Autolinking, ist aber immer im Build
  const missing = withNative.filter((name) => name !== 'react-native' && !linked.has(name)).sort();
  if (missing.length) {
    console.error(`Im Build fehlt der native Teil von: ${missing.join(', ')}`);
    console.error('In die package.json der App aufnehmen (neuer Build) oder in metro.config.js ersetzen (Update).');
    process.exit(1);
  }
  console.log(`Native Module vollständig (${withNative.length} Pakete mit nativem Teil, ${platform}).`);
} finally {
  rmSync(out, { recursive: true, force: true });
}
