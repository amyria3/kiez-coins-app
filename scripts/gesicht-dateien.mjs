// Kopiert MediaPipe (Face Landmarker, @mediapipe/tasks-vision) für die Messseite des Stimmungsknopfs nach
// public/gesicht/mediapipe/, damit die Web-App sie von unserem eigenen Server ausliefert (kein CDN, Maria Arkadieff,
// 2026-12-22). Läuft in scripts/build-web-app.mjs vor dem Export; für `npx expo start` einmal von Hand:
// `node scripts/gesicht-dateien.mjs`. Der Zielordner steht in .gitignore. Das Modell face_landmarker.task liegt fest
// im Repo (Apache 2.0, Quelle storage.googleapis.com/mediapipe-models/face_landmarker/…/float16/1).
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'node_modules/@mediapipe/tasks-vision');
const to = join(root, 'public/gesicht/mediapipe');

export function copyFaceFiles() {
  mkdirSync(to, { recursive: true });
  for (const file of ['vision_bundle.mjs', 'wasm/vision_wasm_internal.js', 'wasm/vision_wasm_internal.wasm']) {
    copyFileSync(join(from, file), join(to, file.replace('wasm/', '')));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  copyFaceFiles();
  console.log('MediaPipe nach public/gesicht/mediapipe/ kopiert.');
}
