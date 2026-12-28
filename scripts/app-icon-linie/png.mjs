// Rendert die gewählten Linien-SVGs (Weg B) weiß auf durchsichtig als Quellen für scripts/app-icon-figma.py.
// Die viewBox (Umriss plus Strich) wird so hoch gerendert wie das Motiv in der Zieldatei, mal 4 zum sauberen Verkleinern:
// themen = 37 dp im 108-dp-Bild (1024 px), mitteilung = 20 dp im 24-dp-Bild (192 px).
// Aufruf im Repo-Ordner: node scripts/app-icon-linie/png.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const ORDNER = 'design/app-icon/linie';
const HOEHE = { themen: 4 * 1024 * 37 / 108, mitteilung: 4 * 192 * 20 / 24 };
const b = await chromium.launch();
const p = await b.newPage();
for (const motiv of ['kater', 'kalender']) for (const fassung of ['themen', 'mitteilung']) {
  const datei = `${ORDNER}/${motiv}-B-${fassung}.svg`;
  const svg = fs.readFileSync(datei, 'utf8').replaceAll('#000', '#fff');
  const [, , vw, vh] = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
  const h = Math.round(HOEHE[fassung]), w = Math.round(h * vw / vh);
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(`<style>*{margin:0}svg{width:${w}px;height:${h}px;display:block}</style>${svg}`);
  await p.locator('svg').screenshot({ path: datei.replace('.svg', '.png'), omitBackground: true });
}
await b.close();
