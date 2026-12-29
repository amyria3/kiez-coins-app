// Passt der Stand noch zur Store-Version von KiezCoins? (28.12.2026)
// Updates per `eas update` erreichen nur Builds mit gleichem Fingerabdruck. Ändert ein Commit ihn (natives Paket,
// app.json, Icons, aber auch die Wurzel-.gitignore wie in #1191), läuft das Update grün durch und kommt auf keinem
// iPhone an. Dieses Skript rechnet den Abdruck für iOS und Android und vergleicht ihn mit scripts/store-fingerabdruck.json.
// Bei einer Abweichung nennt es die Quellen, die sich gegenüber dem Store-Commit geändert haben.
// Aufruf vom Repo-Ordner aus: `node scripts/fingerabdruck-pruefen.mjs`. Kein npm-Skript: package.json zählt zum Abdruck.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const store = JSON.parse(readFileSync(new URL('./store-fingerabdruck.json', import.meta.url), 'utf8'));
const github = !!process.env.GITHUB_ACTIONS;

function fingerprint(platform) {
  const out = execFileSync('npx', ['expo-updates', 'fingerprint:generate', '--platform', platform], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(out);
}

let ok = true;
for (const platform of ['ios', 'android']) {
  const now = fingerprint(platform);
  if (now.hash === store[platform]) {
    console.log(`${platform}: ${now.hash} passt zur Store-Version.`);
    continue;
  }
  ok = false;
  const what =
    platform === 'ios'
      ? 'Updates erreichen die iPhones aus dem App Store nicht mehr'
      : 'die installierten APKs bekommen keine Updates mehr, bis eine neue APK gebaut ist';
  const msg = `${platform}: Fingerabdruck ${now.hash}, Store-Version ${store[platform]} (${store.stand}). Damit gilt: ${what}. Nur mergen, wenn ein neuer Store-Build geplant ist; sonst die Änderung zurücknehmen. Ursache finden: \`npx expo-updates fingerprint:generate --platform ${platform}\` hier und am Store-Commit rechnen und die Quellen (sources) vergleichen.`;
  console.log(github ? `::error title=Fingerabdruck ${platform} geändert::${msg}` : `FEHLER ${msg}`);
}
process.exit(ok ? 0 : 1);
