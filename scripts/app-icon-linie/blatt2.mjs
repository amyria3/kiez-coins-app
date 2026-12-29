// Blatt: Kater und Kalender als Linie (Weg A: ihr Pfad, feine Feder; Weg B: frei vereinfacht) neben Klartext-Glocke, Abschicken,
// Anhang, Lupe, alle gleich hoch und mit derselben Feder (1,5 zu 36); hell und dunkel; 24 pt; Statusleiste; Startbildschirm.
// Aufruf: node blatt2.mjs <app-repo> <svg-ordner> <blatt.png>
import fs from 'fs'; import path from 'path'; import {createRequire} from 'module';
const {chromium} = createRequire('/opt/node-tools/node_modules/playwright/package.json')('playwright');
const [REPO, DIR, OUT] = process.argv.slice(2);
const ktSrc = fs.readFileSync(path.join(REPO, 'packages/ui/components/icons/klartextSvgs.ts'), 'utf8');
const kt = (n) => { const m = ktSrc.match(new RegExp(`klartextSvgs\\.${n} = make\\('([^']+)', '([^']+)'\\)`)); const [x, y, w, h] = m[1].split(' ').map(Number); return { w, h, svg: (c, stroke, pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}" fill="none"><g stroke="${c}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${m[2]}</g></svg>` }; };
const NB = [['bell', 'Glocke'], ['submit', 'Abschicken'], ['attach', 'Anhang'], ['search', 'Lupe']];
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const ink = (s, c) => s.replace(/stroke="#000"/g, `stroke="${c}"`).replace(/fill="#000"/g, `fill="${c}"`);
const S = {}; for (const w of ['A', 'B']) for (const i of ['kater', 'kalender']) for (const f of ['themen', 'mitteilung']) S[`${i}-${w}-${f}`] = read(`${i}-${w}-${f}.svg`);
const vb = (s) => s.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
// Klartext-Icon wie in der App bei 24 pt (36 pt hoch, Strich 1,5 pt), gleichmäßig auf Höhe h skaliert, Feder skaliert mit
const ktCell = (n, h, c) => { const d = kt(n); const ww = d.w / d.h * h, unit = d.h / 36; return `<span class="ic" style="width:${ww + h / 9}px;height:${h + h / 9}px">${d.svg(c, 1.5 * unit, 2 * unit)}</span>`; };
const dpH = (t) => Number((t.match(/data-hoehe-dp="([\d.]+)"/) || [])[1] || 20);   // Höhe in dp steht in der SVG (1 dp = 1 px im Mock)
const appCell = (s, h, c) => { const [, , w, hh] = vb(s); return `<span class="ic" style="width:${w / hh * h}px;height:${h}px">${ink(s, c)}</span>`; };
const b64 = (p) => 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
const farbe = { k: b64(path.join(REPO, 'design/app-icon/kiezcoins-erweitert-ohne-herzen.png')), c: b64(path.join(REPO, 'design/app-icon/kalender-ohne-herzen.png')) };
const themed = (s, size, bg, c) => { const [, , w, hh] = vb(s); const h = dpH(s) * size / 72; return `<span class="th" style="width:${size}px;height:${size}px;background:${bg};overflow:hidden"><span class="ic" style="width:${w / hh * h}px;height:${h}px">${ink(s, c)}</span></span>`; };   // size = sichtbarer 72-dp-Kreis; Motiv in dp aus der SVG; Beschnitt wie Android
const row = (bg, c, label, w) => `<div class="z" style="background:${bg};color:${c}"><div class="l">${label}</div>
 ${NB.map(([n, t]) => `<div class="c">${ktCell(n, 150, c)}<div class="t">${t}</div></div>`).join('')}
 <div class="c">${appCell(S[`kater-${w}-themen`], 150, c)}<div class="t">Kater</div></div><div class="c">${appCell(S[`kalender-${w}-themen`], 150, c)}<div class="t">Kalender</div></div>
 <div class="c small"><div class="ics">${NB.map(([n]) => ktCell(n, 36, c)).join('')}${appCell(S[`kater-${w}-themen`], 36, c)}${appCell(S[`kalender-${w}-themen`], 36, c)}</div><div class="t">dieselben sechs in Zeilengröße 24 pt</div></div></div>`;
const sb = (bg, c, w) => `<div class="sb" style="background:${bg};color:${c}">21:00 ${appCell(S[`kater-${w}-mitteilung`], dpH(S[`kater-${w}-mitteilung`]), c)} ${appCell(S[`kalender-${w}-mitteilung`], dpH(S[`kalender-${w}-mitteilung`]), c)}</div>`;
const unten = (w) => `<div class="ph"><div class="l">Weg ${w}</div><div>${sb('#1E1F24', '#fff', w)}${sb('#F2F3F7', '#111', w)}<div class="t">Statusleiste, Mitteilungssymbol (Kopf und Brille, Kalender mit kleinen Punkten), dieselbe Feder</div></div>
<div><div class="home" style="background:linear-gradient(#A9B4C6,#6B7790)">${themed(S[`kater-${w}-themen`], 72, '#D8E2F5', '#1B2347')}${themed(S[`kalender-${w}-themen`], 72, '#D8E2F5', '#1B2347')}${themed(S[`kater-${w}-themen`], 72, '#2B3240', '#C9D6F2')}${themed(S[`kalender-${w}-themen`], 72, '#2B3240', '#C9D6F2')}</div><div class="t">Startbildschirm mit Designfarben (Android 13+): sichtbarer Kreis 72 dp aus dem 108er-Bild, Motiv in dp wie auf dem Handy, Beschnitt am Kreis</div></div></div>`;
const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;font:15px Inter,system-ui,sans-serif;width:1760px;background:#F5F4EF;color:#222}
h2{font-size:18px;margin:22px 28px 6px;font-weight:600}h3{font-size:16px;margin:18px 28px 0;font-weight:600}.big{display:flex;gap:24px;padding:8px 28px 10px;align-items:flex-end}.big div{display:flex;flex-direction:column;gap:6px;align-items:center}.big img{width:160px;height:160px;display:block;border-radius:30px}
.t{opacity:.65;font-size:13px}.z{display:flex;align-items:flex-end;gap:30px;padding:24px 28px 16px}.l{width:60px;align-self:center;font-weight:600}.c{display:flex;flex-direction:column;align-items:center;gap:10px;min-width:120px}
.small{align-items:flex-start;gap:8px}.small .ics{display:flex;align-items:center;gap:14px;height:44px}.ic{display:inline-block;vertical-align:middle}.ic svg{width:100%;height:100%;display:block}
.th{display:inline-flex;align-items:center;justify-content:center;border-radius:50%}.ph{display:flex;gap:28px;padding:12px 28px 20px;align-items:center}.sb{width:300px;height:30px;border-radius:10px;display:flex;align-items:center;gap:10px;padding:0 14px;font-weight:600;font-size:14px;margin-bottom:6px}
.home{padding:14px;border-radius:14px;display:flex;gap:22px;align-items:center}</style>
<h2>App-Icons einfarbig als Linie: Kater (KiezCoins) und Kalender neben Klartext-Glocke, Abschicken, Anhang und Lupe. Alle sechs gleich hoch, dieselbe Feder.</h2>
<div class="big"><div><img src="${farbe.k}"><span class="t">Deine Zeichnung</span></div><div><img src="${farbe.c}"><span class="t">Deine Zeichnung</span></div><div style="align-items:flex-start;max-width:900px;gap:4px"><span class="t">Weg A: Dein Pfad aus Figma, mit der feinen Feder nachgezogen. Brille ein durchgezogener Strich mit Steg, Mund als kleiner Bogen.</span><span class="t">Weg B: frei vereinfacht, Punkte von Hand gesetzt, weniger Knoten, Ohren etwas größer.</span><span class="t">Mitteilungssymbol (Statusleiste): nur Kopf und Brille, Kalender mit kleinen Punkten. Eine Feder überall, im Startbildschirm wie in der Mitteilung.</span></div></div>
<h3>Weg A: Dein Pfad, feine Feder</h3>${row('#F4F1EA', '#1b1b1b', 'Hell', 'A')}${row('#191716', '#F3EEE8', 'Dunkel', 'A')}${unten('A')}
<h3>Weg B: frei vereinfacht</h3>${row('#F4F1EA', '#1b1b1b', 'Hell', 'B')}${row('#191716', '#F3EEE8', 'Dunkel', 'B')}${unten('B')}`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1760, height: 900 }, deviceScaleFactor: 2 }); await p.setContent(html); await p.waitForTimeout(200);
await p.screenshot({ path: OUT, fullPage: true }); await b.close(); console.log('Blatt:', OUT);
