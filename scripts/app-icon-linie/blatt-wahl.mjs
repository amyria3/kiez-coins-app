// Auswahlblatt Federstärke (Koordinator 29.12.2026, 11:30): oben Marias Figma-Fassung, daneben der Kater in drei Stärken, darunter der
// Kalender in denselben drei; unter jeder Stärke die App-Größe hell und dunkel; einmal Glocke und Lupe als Maßstab; Beschriftung nur
// dünn / mittel / kräftig; ringsum gleicher Rand. Aufruf: node blatt-wahl.mjs <app-repo> <ordner-der-1.5-fassung> <blatt.png>
import fs from 'fs'; import path from 'path'; import {createRequire} from 'module';
const {chromium} = createRequire('/opt/node-tools/node_modules/playwright/package.json')('playwright');
const [REPO, DIR, OUT] = process.argv.slice(2);
const ktSrc = fs.readFileSync(path.join(REPO, 'packages/ui/components/icons/klartextSvgs.ts'), 'utf8');
const kt = (n) => { const m = ktSrc.match(new RegExp(`klartextSvgs\\.${n} = make\\('([^']+)', '([^']+)'\\)`)); const [x, y, w, h] = m[1].split(' ').map(Number); return { w, h, svg: (c, stroke, pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}" fill="none"><g stroke="${c}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${m[2]}</g></svg>` }; };
const ktCell = (n, h, c) => { const d = kt(n); const ww = d.w / d.h * h, unit = d.h / 36; return `<span class="ic" style="width:${ww + h / 9}px;height:${h + h / 9}px">${d.svg(c, 1.5 * unit, 2 * unit)}</span>`; };
const DPS = [['1.0', 'dünn'], ['1.25', 'mittel'], ['1.5', 'kräftig']]; const dirOf = (dp) => DIR.replace(/[\d.]+\/?$/, '') + dp;
const readDp = (dp, f) => fs.readFileSync(path.join(dirOf(dp), f), 'utf8');
const ink = (s, c) => s.replace(/stroke="#000"/g, `stroke="${c}"`).replace(/fill="#000"/g, `fill="${c}"`);
const vb = (s) => s.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
const dpH = (t) => Number((t.match(/data-hoehe-dp="([\d.]+)"/) || [])[1] || 20);
const appCell = (s, h, c) => { const [, , w, hh] = vb(s); return `<span class="ic" style="width:${w / hh * h}px;height:${h}px">${ink(s, c)}</span>`; };
const G = 300;
const strip = (inner) => `<div class="strips"><div class="strip" style="background:#F4F1EA;color:#1b1b1b">${inner('#1b1b1b')}</div><div class="strip" style="background:#191716;color:#F3EEE8">${inner('#F3EEE8')}</div></div>`;
const col = (dp, f, label) => { const s = readDp(dp, f); return `<div class="col">${appCell(s, G, '#1b1b1b')}${strip((c) => appCell(s, dpH(s), c))}<div class="cap">${label}</div></div>`; };
const maria = fs.readFileSync(path.join(DIR, 'pruefung/maria-598-337-stand.svg'), 'utf8').replace(/<rect[^>]*\/>/, '');
const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;padding:48px;font:15px Inter,system-ui,sans-serif;background:#F5F4EF;color:#222;width:1420px;box-sizing:border-box}
.row{display:grid;grid-template-columns:repeat(4,${G}px);gap:40px;align-items:start;margin-bottom:44px}.row:last-child{margin-bottom:0}.col{display:flex;flex-direction:column;align-items:center;gap:14px}
.ic{display:inline-block;vertical-align:middle}.ic svg{width:100%;height:100%;display:block}.cap{font-weight:600;font-size:16px}.t{opacity:.65;font-size:13px;text-align:center}
.strips{display:flex;gap:10px}.strip{width:${G/2-5}px;height:88px;border-radius:12px;display:flex;align-items:center;justify-content:center;gap:12px}
h2{font-size:17px;margin:0 0 26px;font-weight:600}</style>
<h2>Welche Federstärke für Kater und Kalender? Deine Figma-Fassung links, daneben dieselben Linien in drei Stärken, jeweils in App-Größe hell und dunkel. Der Kreis ist neu von Hand.</h2>
<div class="row"><div class="col"><span class="ic" style="width:${G}px;height:${G}px">${maria}</span><div class="t">Deine Fassung in Figma, Strich wie dort</div></div>${DPS.map(([dp, l]) => col(dp, 'kater-B-themen.svg', l)).join('')}</div>
<div class="row"><div class="col"><div style="height:${G}px;display:flex;align-items:flex-end"><div class="t">Glocke und Lupe aus der App als Maßstab, Zeilengröße, dieselbe Feder wie „kräftig“</div></div>${strip((c) => ktCell('bell', 36, c) + ktCell('search', 36, c))}<div class="cap">&nbsp;</div></div>${DPS.map(([dp, l]) => col(dp, 'kalender-B-themen.svg', l)).join('')}</div>`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1420, height: 900 }, deviceScaleFactor: 2 }); await p.setContent(html); await p.waitForTimeout(200);
const box = await p.evaluate(() => { const r = document.body.getBoundingClientRect(); const els = [...document.querySelectorAll('.col, h2')].map(e => e.getBoundingClientRect()); return { w: r.width, h: document.documentElement.scrollHeight, minx: Math.min(...els.map(e => e.left)), maxx: Math.max(...els.map(e => e.right)), maxy: Math.max(...els.map(e => e.bottom)) }; });
await p.screenshot({ path: OUT, fullPage: true }); await b.close();
console.log('Blatt:', OUT, '| Rand links', box.minx, 'rechts', box.w - box.maxx, 'unten', box.h - box.maxy);
