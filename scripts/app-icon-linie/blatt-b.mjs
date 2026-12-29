// Kurzes Blatt, nur Weg B (Marias Wahl 2026-12-28, 23:10): Kater und Kalender groß neben Klartext-Glocke und Lupe, dieselbe Feder;
// hell und dunkel; 24 pt; Statusleiste; Startbildschirm wie auf dem Handy. Aufruf: node blatt-b.mjs <app-repo> <svg-ordner> <blatt.png>
import fs from 'fs'; import path from 'path'; import {createRequire} from 'module';
const {chromium} = createRequire('/opt/node-tools/node_modules/playwright/package.json')('playwright');
const [REPO, DIR, OUT] = process.argv.slice(2);
const ktSrc = fs.readFileSync(path.join(REPO, 'packages/ui/components/icons/klartextSvgs.ts'), 'utf8');
const kt = (n) => { const m = ktSrc.match(new RegExp(`klartextSvgs\\.${n} = make\\('([^']+)', '([^']+)'\\)`)); const [x, y, w, h] = m[1].split(' ').map(Number); return { w, h, svg: (c, stroke, pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}" fill="none"><g stroke="${c}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${m[2]}</g></svg>` }; };
const NB = [['bell', 'Glocke'], ['search', 'Lupe']];
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const ink = (s, c) => s.replace(/stroke="#000"/g, `stroke="${c}"`).replace(/fill="#000"/g, `fill="${c}"`);
const S = {}; for (const w of ['B']) for (const i of ['kater', 'kalender']) for (const f of ['themen', 'mitteilung']) S[`${i}-${w}-${f}`] = read(`${i}-${w}-${f}.svg`);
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
 <div class="c">${appCell(S[`kater-${w}-themen`], dpH(S[`kater-${w}-themen`]) * 150 / 36, c)}<div class="t">Kater</div></div><div class="c">${appCell(S[`kalender-${w}-themen`], dpH(S[`kalender-${w}-themen`]) * 150 / 36, c)}<div class="t">Kalender</div></div>
 <div class="c small"><div class="ics">${NB.map(([n]) => ktCell(n, 36, c)).join('')}${appCell(S[`kater-${w}-themen`], dpH(S[`kater-${w}-themen`]), c)}${appCell(S[`kalender-${w}-themen`], dpH(S[`kalender-${w}-themen`]), c)}</div><div class="t">Glocke und Lupe in Zeilengröße 24 pt, die App-Icons in ihrer Größe (60 dp), dieselbe Feder</div></div></div>`;
const sb = (bg, c, w) => `<div class="sb" style="background:${bg};color:${c}">21:00 ${appCell(S[`kater-${w}-mitteilung`], dpH(S[`kater-${w}-mitteilung`]), c)} ${appCell(S[`kalender-${w}-mitteilung`], dpH(S[`kalender-${w}-mitteilung`]), c)}</div>`;
const unten = (w) => `<div class="ph"><div class="l"></div><div>${sb('#1E1F24', '#fff', w)}${sb('#F2F3F7', '#111', w)}<div class="t">Statusleiste, Mitteilungssymbol (Kopf und Brille, Kalender mit kleinen Punkten), dieselbe Feder</div></div>
<div><div class="home" style="background:linear-gradient(#A9B4C6,#6B7790)">${themed(S[`kater-${w}-themen`], 72, '#D8E2F5', '#1B2347')}${themed(S[`kalender-${w}-themen`], 72, '#D8E2F5', '#1B2347')}${themed(S[`kater-${w}-themen`], 72, '#2B3240', '#C9D6F2')}${themed(S[`kalender-${w}-themen`], 72, '#2B3240', '#C9D6F2')}</div><div class="t">Startbildschirm mit Designfarben (Android 13+): sichtbarer Kreis 72 dp aus dem 108er-Bild, Motiv in dp wie auf dem Handy, Beschnitt am Kreis</div></div></div>`;
const abgleich = () => `<div class="ph"><div class="l"></div><div><div class="ics" style="display:flex;gap:32px;align-items:center">
 <div style="display:flex;flex-direction:column;align-items:center;gap:6px">${appCell(read('pruefung/kater-B-themen-rot.svg'), 520, '#1b1b1b')}<span class="t">Neue Fassung, Deine roten Linien halb durchsichtig darüber</span></div>
 <div style="display:flex;flex-direction:column;align-items:center;gap:6px"><img src="${b64(path.join(DIR, 'pruefung/maria-rot-2026-12-29.png'))}" style="height:520px;width:auto;border-radius:0">
 <span class="t">Deine Zeichnung vom 29.12., 10:01, auf dem Blatt vom Morgen</span></div>
 <div style="display:flex;flex-direction:column;align-items:center;gap:14px">${appCell(S['kater-B-themen'], dpH(S['kater-B-themen']), '#1b1b1b')}${themed(S['kater-B-themen'], 72, '#D8E2F5', '#1B2347')}${themed(S['kater-B-themen'], 72, '#2B3240', '#C9D6F2')}<span class="t">60 dp und Startbildschirm</span></div>
</div></div></div>`;
const alt = `<h3>Abgleich mit Deinen roten Linien (29.12., 10:01)</h3>${abgleich()}`;
const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;font:15px Inter,system-ui,sans-serif;width:1700px;background:#F5F4EF;color:#222}
h2{font-size:18px;margin:22px 28px 6px;font-weight:600}h3{font-size:16px;margin:18px 28px 0;font-weight:600}.big{display:flex;gap:24px;padding:8px 28px 10px;align-items:flex-end}.big div{display:flex;flex-direction:column;gap:6px;align-items:center}.big img{width:160px;height:160px;display:block;border-radius:30px}
.t{opacity:.65;font-size:13px}.z{display:flex;align-items:flex-end;gap:30px;padding:24px 28px 16px}.l{width:60px;align-self:center;font-weight:600}.c{display:flex;flex-direction:column;align-items:center;gap:10px;min-width:120px;flex:0 0 auto}
.small{align-items:flex-start;gap:8px}.small .ics{display:flex;align-items:center;gap:14px;height:70px}.ic{display:inline-block;vertical-align:middle}.ic svg{width:100%;height:100%;display:block}
.th{display:inline-flex;align-items:center;justify-content:center;border-radius:50%}.ph{display:flex;gap:28px;padding:12px 28px 20px;align-items:center}.sb{width:300px;height:30px;border-radius:10px;display:flex;align-items:center;gap:10px;padding:0 14px;font-weight:600;font-size:14px;margin-bottom:6px}
.home{padding:14px;border-radius:14px;display:flex;gap:22px;align-items:center}</style>
<h2>App-Icons einfarbig als Linie, Weg B: Kater (KiezCoins) und Kalender neben Klartext-Glocke und Lupe. Dieselbe Feder; das App-Icon ist größer als ein Bedien-Icon und sitzt in einem gezeichneten Kreis.</h2>
<div class="big"><div><img src="${farbe.k}"><span class="t">Deine Zeichnung</span></div><div><img src="${farbe.c}"><span class="t">Deine Zeichnung</span></div><div style="align-items:flex-start;max-width:700px;gap:4px"><span class="t">Großes Icon im gezeichneten Kreis, alles Linie, nach Deinen roten Linien: Die Brille sitzt vorn und läuft durch, Gläser und Steg ein Strich; vom Auge nur der Bogen über dem Glas, er endet auf dem Glasrand, die Pupille bleibt darüber; Nase als flacher Strich mit kurzen Enden und Steg zum Mund; Körperlinie mit Ecken; rechts liegt das Glas auf der Kopflinie, die dort aussetzt. Kalender: die Kastenlinie setzt an den Laschen aus.</span><span class="t">Mitteilungssymbol (Statusleiste): unverändert, wie von Dir abgenommen. Eine Feder überall.</span></div></div>
${row('#F4F1EA', '#1b1b1b', 'Hell', 'B')}${row('#191716', '#F3EEE8', 'Dunkel', 'B')}${unten('B')}${alt}`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1700, height: 900 }, deviceScaleFactor: 2 }); await p.setContent(html); await p.waitForTimeout(200);
// Prüfung der Startbildschirm-Vorschau: jede Kreiszelle hat ihre volle Größe (Flex darf sie nicht schrumpfen) und das Motiv liegt ganz darin.
const zellen = await p.evaluate(() => [...document.querySelectorAll('.th')].map((th) => { const r = th.getBoundingClientRect(), i = th.firstElementChild.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, soll: parseFloat(th.style.width), bg: th.style.background || th.style.backgroundColor, tinte: (th.querySelector('svg [stroke]') || {}).getAttribute ? th.querySelector('svg [stroke]').getAttribute('stroke') : null, motiv: { x: i.x, y: i.y, w: i.width, h: i.height }, innen: i.left >= r.left && i.right <= r.right && i.top >= r.top && i.bottom <= r.bottom }; }));
const fehler = zellen.filter((z) => Math.abs(z.w - z.soll) > 0.5 || Math.abs(z.h - z.soll) > 0.5 || !z.innen);
await p.screenshot({ path: OUT, fullPage: true }); await b.close();
fs.writeFileSync(OUT + '.zellen.json', JSON.stringify({ scale: 2, zellen }, null, 1));
console.log('Blatt:', OUT, '| Vorschauzellen:', zellen.length, fehler.length ? 'FEHLER: ' + JSON.stringify(fehler) : 'alle in voller Größe, Motiv innen');
if (fehler.length) process.exit(1);
