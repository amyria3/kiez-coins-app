// Rechteckiger Ausschnitt einer Szene für die Abzeichen-Karten (Daria, 2026-12-02): ein Bild je Zeitpunkt aus der SVG.
// Der Ausschnitt liegt ganz in der runden Scheibe. Aufruf: node kframes.mjs <svg> <ordner> <start s> <bilder> <breite>
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [name, out, t0, n, width] = process.argv.slice(2);
const FPS = 25;
// Muss zu CARD_CROP in src/components/BadgeCardScene.tsx passen: gleiche Breite und Höhe, die Höhe je Abzeichen so, dass
// die Wellen bei allen im unteren Drittel stehen. Tiefer geht nicht, dort wird die Scheibe zu schmal.
const CARD_Y = { pionier: 250, lotse: 210, anfuehrer: 260, seebaer: 210, macher: 260 };
const kind = name.split('/').pop().split('-')[0];
const [X, Y, CW, CH] = [130, CARD_Y[kind], 610, 390];
const W = Number(width);
const H = Math.round((W * CH) / CW / 2) * 2;
const svg = readFileSync(name, 'utf8').replace(
  '<svg width="870" height="819" viewBox="0 0 870 819"',
  `<svg width="${W}" height="${H}" viewBox="${X} ${Y} ${CW} ${CH}" preserveAspectRatio="xMidYMid slice"`,
);
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: W, height: H } });
await pg.setContent(`<html><body style="margin:0;background:#000;overflow:hidden">${svg}</body></html>`);
await pg.waitForTimeout(500);
mkdirSync(out, { recursive: true });
for (let i = 0; i < Number(n); i++) {
  const t = Number(t0) + i / FPS;
  await pg.evaluate((t) => {
    document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t * 1000; });
    document.querySelectorAll('svg').forEach((s) => { s.pauseAnimations(); s.setCurrentTime(t); });
  }, t);
  await pg.screenshot({ path: `${out}/${String(i).padStart(4, '0')}.png` });
}
await b.close();
