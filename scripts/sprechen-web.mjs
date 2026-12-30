// Sprechen im Browser (Maria Arkadieff, 2026-12-29): transformers.js und die WASM-Dateien von onnxruntime kommen aus
// unserem eigenen Bündel, nicht von einem CDN. Feste Versionen, beim Bauen frisch von npm (npm prüft die Prüfsumme),
// ohne sie als Abhängigkeit ins Projekt zu holen: transformers.js zöge onnxruntime-node und sharp mit, die niemand braucht.
// Aufruf: node scripts/sprechen-web.mjs <Zielordner>, z. B. web-app/dist/kalender/sprechen
import { execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TRANSFORMERS = '@huggingface/transformers@4.4.0';
// Die Version, gegen die transformers.js 4.4.0 gebaut ist
const ORT = 'onnxruntime-web@1.31.1';
// Bei WebGPU lädt onnxruntime diese beiden (geprüft im Browser, siehe PR 1326)
const ORT_FILES = ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm'];

export function copySpeechFiles(target) {
  const work = mkdtempSync(join(tmpdir(), 'sprechen-'));
  try {
    for (const pkg of [TRANSFORMERS, ORT]) {
      const file = execSync(`npm pack ${pkg} --silent`, { cwd: work, encoding: 'utf8' }).trim().split('\n').pop();
      const dir = join(work, pkg.startsWith('@') ? 'transformers' : 'ort');
      mkdirSync(dir);
      execSync(`tar xzf ${join(work, file)} -C ${dir}`);
    }
    mkdirSync(target, { recursive: true });
    copyFileSync(join(work, 'transformers/package/dist/transformers.min.js'), join(target, 'transformers.min.js'));
    for (const f of ORT_FILES) copyFileSync(join(work, 'ort/package/dist', f), join(target, f));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!process.argv[2]) {
    console.error('Zielordner fehlt');
    process.exit(1);
  }
  copySpeechFiles(process.argv[2]);
  console.log(`Sprechen-Dateien in ${process.argv[2]}`);
}
