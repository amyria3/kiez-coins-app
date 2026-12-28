// Baut die Web-App für app.kiezcoins.de (Vercel-Projekt mit Root Directory `web-app`, siehe web-app/vercel.json).
// Aufruf vom Repo-Ordner aus: `node scripts/build-web-app.mjs`. Ergebnis: web-app/dist/.
// Kein npm-Skript dafür: Die Skripte in package.json zählen zum Fingerprint von expo-updates.
// Die App liegt an der Wurzel der Domain. Deshalb läuft der Export ohne EXPO_WEB_BASE_URL.
import { execSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';

import { copyFaceFiles } from './gesicht-dateien.mjs';

const out = 'web-app/dist';
const env = { ...process.env };
delete env.EXPO_WEB_BASE_URL;

rmSync(out, { recursive: true, force: true });
// MediaPipe für die Messseite des Stimmungsknopfs (public/gesicht/), wird mit public/ exportiert
copyFaceFiles();
execSync(`npx expo export -p web --output-dir ${out}`, { stdio: 'inherit', env });

if (/["']\/app\//.test(readFileSync(`${out}/index.html`, 'utf8'))) {
  console.error('web-app/dist/index.html enthält Pfade mit /app/. Die Web-App liegt an der Wurzel von app.kiezcoins.de.');
  process.exit(1);
}
// Kalender (apps/kalender) unter app.kiezcoins.de/kalender/, bis er eine eigene Adresse hat. Gleicher Ursprung wie die
// Web-App: Wer dort angemeldet ist, ist es im Kalender auch (gleiche Sitzung im Browser).
execSync(`npx expo export -p web --output-dir ../../${out}/kalender`, { stdio: 'inherit', env, cwd: 'apps/kalender' });
console.log('Web-App für app.kiezcoins.de gebaut: web-app/dist/, Kalender in web-app/dist/kalender/');
