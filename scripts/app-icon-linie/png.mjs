// Rendert die gewählten Linien-SVGs (Weg B) weiß auf durchsichtig als Quellen für scripts/app-icon-figma.py.
// Die viewBox wird so hoch gerendert, wie ihr Attribut data-hoehe-dp sagt, mal 4 zum sauberen Verkleinern:
// themen im 108-dp-Bild (1024 px), mitteilung im 24-dp-Bild (192 px). Die Maße setzt der Icon-Thread in linie.py.
// Aufruf im Repo-Ordner: node scripts/app-icon-linie/png.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const ORDNER = 'design/app-icon/linie';
const PX_JE_DP = { themen: 1024 / 108, mitteilung: 192 / 24 };
const b = await chromium.launch();
const p = await b.newPage();
for (const motiv of ['kater', 'kalender']) for (const fassung of ['themen', 'mitteilung']) {
  const datei = `${ORDNER}/${motiv}-B-${fassung}.svg`;
  const svg = fs.readFileSync(datei, 'utf8').replaceAll('#000', '#fff');
  const [, , vw, vh] = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
  const dp = Number(svg.match(/data-hoehe-dp="([^"]+)"/)[1]);
  const h = Math.round(4 * dp * PX_JE_DP[fassung]), w = Math.round(h * vw / vh);
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(`<style>*{margin:0}svg{width:${w}px;height:${h}px;display:block}</style>${svg}`);
  await p.locator('svg').screenshot({ path: datei.replace('.svg', '.png'), omitBackground: true });
}
await b.close();
