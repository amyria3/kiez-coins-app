// Blatt: Kater und Kalender als Linie neben Klartext-Glocke, Abschicken, Anhang, Lupe; hell und dunkel; groß und in echter Größe;
// dazu Statusleiste (18 px) und Startbildschirm mit Designfarben (48 dp). Aufruf: node blatt.mjs <app-repo> <svg-ordner> <blatt.png>
import fs from 'fs'; import path from 'path'; import {createRequire} from 'module';
const {chromium} = createRequire('/opt/node-tools/node_modules/playwright/package.json')('playwright');
const [REPO, DIR, OUT] = process.argv.slice(2);
const ktSrc = fs.readFileSync(path.join(REPO, 'packages/ui/components/icons/klartextSvgs.ts'), 'utf8');
const kt = (n) => { const m = ktSrc.match(new RegExp(`klartextSvgs\\.${n} = make\\('([^']+)', '([^']+)'\\)`)); const [x, y, w, h] = m[1].split(' ').map(Number); return { w, h, svg: (c, stroke, pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}" fill="none"><g stroke="${c}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${m[2]}</g></svg>` }; };
const NB = [['bell', 'Glocke'], ['submit', 'Abschicken'], ['attach', 'Anhang'], ['search', 'Lupe']];
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const ink = (s, c) => s.replace(/stroke="#000"/g, `stroke="${c}"`).replace(/fill="#000"/g, `fill="${c}"`);
const S = { kt: read('kater-themen.svg'), km: read('kater-mitteilung.svg'), ct: read('kalender-themen.svg'), cm: read('kalender-mitteilung.svg') };
const vb = (s) => s.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
const ktCell = (n, size, c) => { const d = kt(n); const hh = Math.round(size * 1.5), ww = d.w / d.h * hh, unit = d.h / hh; return `<span class="ic" style="width:${ww + 4}px;height:${hh + 4}px">${d.svg(c, 1.5 * unit, 2 * unit)}</span>`; };
const appCell = (s, h, c) => { const [, , w, hh] = vb(s); return `<span class="ic" style="width:${w / hh * h}px;height:${h}px">${ink(s, c)}</span>`; };
const b64 = (p) => 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
const farbe = { k: b64(path.join(REPO, 'design/app-icon/kiezcoins-erweitert-ohne-herzen.png')), c: b64(path.join(REPO, 'design/app-icon/kalender-ohne-herzen.png')) };
// Startbildschirm: Monochrom-Ebene 108 dp, sichtbar 72 dp im Kreis, Motiv 56 dp hoch (wie app-icon-figma.py)
const themed = (s, size, bg, c) => { const [, , w, hh] = vb(s); const h = size * 56 / 72; return `<span class="th" style="width:${size}px;height:${size}px;background:${bg}"><span class="ic" style="width:${w / hh * h}px;height:${h}px">${ink(s, c)}</span></span>`; };
const row = (bg, c, label) => `<div class="z" style="background:${bg};color:${c}"><div class="l">${label}</div>
 ${NB.map(([n, t]) => `<div class="c">${ktCell(n, 100, c)}<div class="t">${t}</div></div>`).join('')}
 <div class="c">${appCell(S.kt, 150, c)}<div class="t">Kater, Startbildschirm</div></div><div class="c">${appCell(S.ct, 150, c)}<div class="t">Kalender, Startbildschirm</div></div>
 <div class="c">${appCell(S.km, 150, c)}<div class="t">Kater, Mitteilung</div></div><div class="c">${appCell(S.cm, 150, c)}<div class="t">Kalender, Mitteilung</div></div>
 <div class="c small"><div class="ics">${NB.map(([n]) => ktCell(n, 24, c)).join('')}${appCell(S.km, 24, c)}${appCell(S.cm, 24, c)}</div><div class="t">Zeilengröße 24 pt, Mitteilungsfassung daneben</div></div></div>`;
const sb = (bg, c, t) => `<div><div class="sb" style="background:${bg};color:${c}">21:00 ${appCell(S.km, 18, c)} ${appCell(S.cm, 18, c)}</div><div class="t" style="margin-top:6px">${t}</div></div>`;
const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;font:15px Inter,system-ui,sans-serif;width:1700px;background:#F5F4EF;color:#222}
h2{font-size:18px;margin:22px 28px 6px;font-weight:600}.big{display:flex;gap:24px;padding:8px 28px 18px;align-items:flex-end}.big div{display:flex;flex-direction:column;gap:6px;align-items:center}.big img{width:200px;height:200px;display:block;border-radius:36px}
.t{opacity:.65;font-size:13px}.z{display:flex;align-items:flex-end;gap:34px;padding:26px 28px 18px}.l{width:70px;align-self:center;font-weight:600}.c{display:flex;flex-direction:column;align-items:center;gap:10px;min-width:110px}
.small{align-items:flex-start;gap:8px}.small .ics{display:flex;align-items:center;gap:14px;height:40px}.ic{display:inline-block;vertical-align:middle}.ic svg{width:100%;height:100%;display:block}
.th{display:inline-flex;align-items:center;justify-content:center;border-radius:50%}.ph{display:flex;gap:28px;padding:10px 28px 26px;align-items:flex-start}.sb{width:360px;height:30px;border-radius:10px;display:flex;align-items:center;gap:10px;padding:0 14px;font-weight:600;font-size:14px}
.home{padding:18px;border-radius:14px;display:flex;gap:26px;align-items:center}</style>
<h2>App-Icons einfarbig als Linie: Kater (KiezCoins) und Kalender, neben Klartext-Glocke, Abschicken, Anhang und Lupe</h2>
<div class="big"><div><img src="${farbe.k}"><span class="t">Deine Zeichnung (Vorlage)</span></div><div><img src="${farbe.c}"><span class="t">Deine Zeichnung (Vorlage)</span></div>
<div>${appCell(S.kt, 200, '#111')}<span class="t">Kater, Startbildschirm (eine Linie)</span></div><div>${appCell(S.ct, 200, '#111')}<span class="t">Kalender, Startbildschirm</span></div>
<div>${appCell(S.km, 200, '#111')}<span class="t">Kater, Mitteilung (kräftiger, weniger)</span></div><div>${appCell(S.cm, 200, '#111')}<span class="t">Kalender, Mitteilung</span></div></div>
${row('#F4F1EA', '#1b1b1b', 'Hell')}${row('#191716', '#F3EEE8', 'Dunkel')}
<div class="ph">${sb('#1E1F24', '#fff', 'Statusleiste dunkel, 18 px wie Android')}${sb('#F2F3F7', '#111', 'Statusleiste hell')}
<div><div class="home" style="background:linear-gradient(#A9B4C6,#6B7790)">${themed(S.kt, 48, '#D8E2F5', '#1B2347')}${themed(S.ct, 48, '#D8E2F5', '#1B2347')}${themed(S.kt, 48, '#2B3240', '#C9D6F2')}${themed(S.ct, 48, '#2B3240', '#C9D6F2')}${themed(S.kt, 58, '#D8E2F5', '#1B2347')}${themed(S.ct, 58, '#D8E2F5', '#1B2347')}</div><div class="t" style="margin-top:6px">Startbildschirm mit Designfarben (Android 13+), 48 dp und Pixel-Größe 58</div></div></div>`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1700, height: 900 }, deviceScaleFactor: 2 }); await p.setContent(html); await p.waitForTimeout(200);
await p.screenshot({ path: OUT, fullPage: true }); await b.close(); console.log('Blatt:', OUT);
