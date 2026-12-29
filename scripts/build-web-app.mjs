// Baut die Web-App für app.kiezcoins.de (Vercel-Projekt mit Root Directory `web-app`, siehe web-app/vercel.json).
// Aufruf vom Repo-Ordner aus: `node scripts/build-web-app.mjs`. Ergebnis: web-app/dist/.
// Kein npm-Skript dafür: Die Skripte in package.json zählen zum Fingerprint von expo-updates.
//
// Adressen gespiegelt (Daria, 29.12.2026: „Die App Network sollte genauso nach dem Slash kommen … wir spiegeln die
// Logik“): Die Netzwerk-App liegt unter app.kiezcoins.de/network/, der Kalender unter app.kiezcoins.de/calendar/
// (Maria Arkadieff, 29.12.2026: „calender with c no?“, wie der Name KiezCoins Calendar). Jede alte Adresse ohne /network leitet web-app/vercel.json samt Pfad und Parametern dorthin weiter.
// Den Pfad setzt EXPO_WEB_BASE_URL nur für diesen Export (app.config.js), so bleibt der Fingerabdruck der Apps gleich.
//
// An der Wurzel bleiben Dateien, die unter ihrer festen Adresse gebraucht werden (ROOT_FILES): Service Worker mit
// Scope „/“ (Mitteilungen im Browser, für beide Apps), Manifest und Icons des Home-Bildschirms, Universal Links in
// .well-known, die Messseite gesicht/ (die Apps laden https://app.kiezcoins.de/gesicht/ in einer WebView) und start.js
// (index.html lädt /start.js). Auch die übrigen Dateien aus public/ (animations/, vorfuehrung/) und favicon.ico bleiben
// unter ihrer alten Adresse erreichbar, ohne Umleitung. Dieselbe Liste steht in web-app/vercel.json als Ausnahme der Weiterleitung.
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';

import { copyFaceFiles } from './gesicht-dateien.mjs';
import { copySpeechFiles } from './sprechen-web.mjs';

const out = 'web-app/dist';
const base = '/network';
const ROOT_FILES = ['.well-known', 'sw.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'start.js', 'gesicht', 'animations', 'vorfuehrung'];
const env = { ...process.env, EXPO_WEB_BASE_URL: base };

rmSync(out, { recursive: true, force: true });
// MediaPipe für die Messseite des Stimmungsknopfs (public/gesicht/), wird mit public/ exportiert
copyFaceFiles();
execSync(`npx expo export -p web --output-dir ${out}${base}`, { stdio: 'inherit', env });

const index = readFileSync(`${out}${base}/index.html`, 'utf8');
if (!index.includes(`${base}/_expo/`)) {
  console.error(`${out}${base}/index.html lädt die App nicht aus ${base}/_expo/. EXPO_WEB_BASE_URL kam nicht an.`);
  process.exit(1);
}
// Inline-Skripte in index.html (Look vor dem ersten Bild) erlaubt die Content-Security-Policy nur über ihren Hash
// (web-app/vercel.json, script-src), nie über 'unsafe-inline'. Wer das Skript ändert, trägt den neuen Hash dort ein.
const csp = readFileSync('web-app/vercel.json', 'utf8');
for (const [, code] of index.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  const hash = `'sha256-${createHash('sha256').update(code, 'utf8').digest('base64')}'`;
  if (!csp.includes(hash)) {
    console.error(`Inline-Skript in index.html ohne Hash in web-app/vercel.json (script-src). Neuer Hash: ${hash}`);
    process.exit(1);
  }
}
for (const name of [...ROOT_FILES, 'favicon.ico']) cpSync(`${out}${base}/${name}`, `${out}/${name}`, { recursive: true });

// Jede Datei, die public/ an die Wurzel legt, muss dort bleiben oder bewusst unter /network wandern. Neue Einträge
// in public/ hier und in web-app/vercel.json einordnen.
const UNDER_NETWORK = ['index.html'];
const unknown = readdirSync('public').filter((n) => !ROOT_FILES.includes(n) && !UNDER_NETWORK.includes(n));
if (unknown.length) {
  console.error(`public/ hat neue Einträge ohne Platz: ${unknown.join(', ')}. In scripts/build-web-app.mjs und web-app/vercel.json einordnen.`);
  process.exit(1);
}
const routes = readFileSync('web-app/vercel.json', 'utf8');
const missing = ROOT_FILES.filter((n) => !routes.includes(n.replace(/\./g, '\\\\.')));
if (missing.length) {
  console.error(`web-app/vercel.json leitet ${missing.join(', ')} nach ${base} weiter. In die Ausnahme der Weiterleitung aufnehmen.`);
  process.exit(1);
}

// Kalender (apps/kalender) unter app.kiezcoins.de/calendar/. Gleicher Ursprung wie die Netzwerk-App: Wer dort angemeldet
// ist, ist es im Kalender auch (gleiche Sitzung im Browser). Alte Adressen unter /kalender leitet web-app/vercel.json
// dauerhaft weiter. Den Pfad setzt EXPO_WEB_BASE_URL (apps/kalender/app.config.js), app.json bleibt beim Fingerabdruck.
const calendarEnv = { ...process.env, EXPO_WEB_BASE_URL: '/calendar' };
execSync(`npx expo export -p web --output-dir ../../${out}/calendar`, { stdio: 'inherit', env: calendarEnv, cwd: 'apps/kalender' });
if (!existsSync(`${out}/calendar/index.html`)) process.exit(1);
// Sprechen im Kalender (Maria Arkadieff, 2026-12-29): transformers.js und onnxruntime-WASM aus unserem Bündel, nicht vom
// CDN. Das Modell selbst lädt der Browser erst nach dem Einschalten von Hugging Face; dafür stehen in web-app/vercel.json
// huggingface.co und *.hf.co (Weiterleitung auf deren Speicher) in connect-src, und microphone=(self) im Permissions-Policy.
copySpeechFiles(`${out}/calendar/sprechen`);
console.log(`Web-App für app.kiezcoins.de gebaut: ${out}${base}/ (Netzwerk), ${out}/calendar/ (Kalender), Wurzel: ${ROOT_FILES.join(', ')}`);
