// Prüfblatt Ovale (Maria 2026-12-29: „kann man sie runder machen?“): Themen als Ei (oval: true) in echter Größe um die echten
// Wörter, neben Kamera, Lupe, Glocke und Herz, dazu eine Blase dreifach neben der Lupe.
// node scripts/site/pruefung/blase-oval-blatt.mjs <ausgabe.png>
// Schriften: Ordner mit SpaceGrotesk_400Regular.ttf, SpaceGrotesk_500Medium.ttf, SpaceMono_400Regular.ttf (wie auf kiezcoins.de/fonts/),
// Umgebungsvariable SCHRIFTEN, Standard /tmp/blasen/fonts.
import { createRequire } from 'node:module'; const { chromium } = createRequire('/opt/node-tools/node_modules/playwright/package.json')('playwright');
import fs from 'node:fs';
const aus = process.argv[2] || 'blatt.png';
const SCHRIFTEN = process.env.SCHRIFTEN || '/tmp/blasen/fonts';
const modul = fs.readFileSync(process.env.MODUL || new URL('../blase-hand.mjs', import.meta.url), 'utf8');
const modulAlt = process.env.MODUL_ALT ? fs.readFileSync(process.env.MODUL_ALT, 'utf8') : null;
const src = fs.readFileSync(new URL('../../../packages/ui/components/icons/klartextSvgs.ts', import.meta.url), 'utf8');
const icon = (k) => { const m = src.match(new RegExp("'?" + k + "'?\\s*[:=]\\s*make\\('([^']*)',\\s*'((?:[^'\\\\]|\\\\.)*)'")); const [x, y, w, h] = m[1].split(' ').map(Number);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x - 1} ${y - 1} ${w + 2} ${h + 2}" fill="none" style="height:${(h + 2) / 36 * 24}px"><g stroke="#0D0E19" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${m[2]}</g></svg>`; };
const DE = ['Dein Tag', 'Termine', 'Aufgaben und Habits', 'Gemeinsam', 'Andere Kalender'];
const EN = ['Your day', 'Events', 'Tasks and habits', 'Together', 'Other calendars'];
const PUNKTE = ['Du siehst nur, was heute und morgen dran ist.', 'Gewohnheiten bekommen einen Platz im Tag, nicht nur einen Haken. Wenn Du einen Tag auslässt, ist nichts verloren.', 'Freundinnen sehen Deinen Termin erst, wenn Du ihn teilst.'];
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Space Grotesk'; font-weight: 500; src: url(file://${SCHRIFTEN}/SpaceGrotesk_500Medium.ttf); }
@font-face { font-family: 'Space Grotesk'; font-weight: 400; src: url(file://${SCHRIFTEN}/SpaceGrotesk_400Regular.ttf); }
@font-face { font-family: 'Space Mono'; font-weight: 400; src: url(file://${SCHRIFTEN}/SpaceMono_400Regular.ttf); }
body { margin: 0; padding: 40px 48px; background: #F8F7F3; color: #0D0E19; font-family: 'Space Grotesk', sans-serif; width: 1200px; box-sizing: border-box; }
h1 { font: 500 16px/1.3 'Space Grotesk'; margin: 0 0 28px; }
.z { font: 400 12px/1.5 'Space Mono'; color: #5C5F70; margin: 26px 0 12px; }
.reihe { display: flex; flex-wrap: wrap; gap: 18px 22px; align-items: center; }
.b { display: inline-block; font: 500 20px/1.2 'Space Grotesk'; letter-spacing: -.01em; padding: 8px 15px 8px 14px; background: center / 100% 100% no-repeat; white-space: nowrap; }
.b.hoch { padding: 15px 28px 16px; } .b.zweizeilig { white-space: normal; width: 300px; text-align: center; padding: 16px 30px; }
.p { display: inline-block; width: 300px; font: 400 16px/1.4 'Space Grotesk'; padding: 10px 16px 11px; background: center / 100% 100% no-repeat; box-sizing: border-box; }
.zoom, .zoom6 { display: inline-block; }
.icons { display: inline-flex; gap: 22px; align-items: center; }
</style></head><body>
<h1>Themen-Blasen in der Linie der Icons, echte Größe (Schrift 20 px / 16 px, Feder 1,5 px)</h1>
<div class="z">Themen, Deutsch, Linie nah am Wort</div><div class="reihe" id="de"></div>
<div class="z">Themen, Englisch; das vierte Thema ist das offene (Senf)</div><div class="reihe" id="en"></div>
<div class="z">Ovale mit mehr Luft und eine zweizeilige</div><div class="reihe" id="hoch"></div>
<div class="z">Punkte als eigene Blasen, ein bis drei Zeilen</div><div class="reihe" id="punkte"></div>
<div class="z">Neben Kamera, Lupe, Glocke und Herz in Zeilengröße</div><div class="reihe"><span class="icons">${icon('camera')}${icon('search')}${icon('bell')}${icon('heart')}</span><span style="width:30px"></span><span id="neben" class="reihe"></span></div>
<div class="z">Dreifach vergrößert: die abgenommenen Linien (Glocke, Lupe, Abschicken, Anhang) und die Blase „Termine“, oben Pille, unten Oval</div>
<div class="reihe" style="align-items:flex-start;margin-bottom:24px"><span class="zoom icons">${icon('bell')}${icon('search')}${icon('submit')}${icon('attach')}</span><span style="width:40px"></span><span class="zoom" id="zoomalt"></span></div>
<div class="reihe" style="align-items:flex-start;margin-bottom:24px"><span class="zoom icons">${icon('bell')}${icon('search')}${icon('submit')}${icon('attach')}</span><span style="width:40px"></span><span class="zoom" id="zoom"></span></div>
<div class="z">Sechsfach: zwei Ovale</div>
<div class="reihe" style="align-items:flex-start"><span class="zoom6" id="zoom6alt"></span><span style="width:60px"></span><span class="zoom6" id="zoom6"></span></div>
<script type="module">
${modul.replace(/^export /gm, '')}
const ALT = (() => { ${modulAlt ? modulAlt.replace(/^export /gm, '') : 'const cssUri = null;'}; return { cssUri }; })();
await document.fonts.load('500 20px "Space Grotesk"'); await document.fonts.load('400 16px "Space Grotesk"'); await document.fonts.ready;
let saat = 11;
function setz(el, opt = {}, alt = false, festeSaat) { const r = el.getBoundingClientRect(); const w = Math.round(r.width), h = Math.round(r.height); const sa = festeSaat ?? saat++; el.style.backgroundImage = (alt ? ALT.cssUri : cssUri)(w, h, sa, opt); el.title = w + '×' + h; }
const mach = (ziel, worte, cls, opt, aktiv = -1, alt = false, festeSaat) => { const z = document.getElementById(ziel); worte.forEach((t, i) => { const s = document.createElement('span'); s.className = cls; s.textContent = t; z.appendChild(s); setz(s, i === aktiv ? { ...opt, fuellung: '#F0D266' } : opt, alt, festeSaat); }); };
mach('de', ${JSON.stringify(DE)}, 'b', { oval: true });
mach('en', ${JSON.stringify(EN)}, 'b', { oval: true }, 3);
mach('hoch', ['Aufgaben und Habits', 'Gemeinsam'], 'b hoch', { oval: true }); mach('hoch', ['Aufgaben und Habits, Gemeinsam und Andere Kalender in einer langen Blase'], 'b hoch zweizeilig', { oval: true });
mach('punkte', ${JSON.stringify(PUNKTE)}, 'p', { ecke: 16 });
mach('neben', ['Termine', 'Gemeinsam'], 'b', { oval: true });
mach('zoomalt', ['Termine'], 'b', {}, -1, false, 3);
mach('zoom', ['Termine'], 'b', { oval: true }, -1, false, 3);
mach('zoom6alt', ['Dein Tag'], 'b', { oval: true }, -1, false, 5);
mach('zoom6', ['Gemeinsam'], 'b', { oval: true }, -1, false, 7);
document.querySelectorAll('.zoom').forEach(e => e.style.zoom = 3); document.querySelectorAll('.zoom6').forEach(e => e.style.zoom = 6);
document.body.dataset.fertig = '1';
</script></body></html>`;
const seite = aus.replace(/\.png$/, '') + '.html'; fs.writeFileSync(seite, html);
const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1200, height: 1400 }, deviceScaleFactor: 2 });
await pg.goto('file://' + (seite.startsWith('/') ? seite : process.cwd() + '/' + seite)); await pg.waitForSelector('body[data-fertig]'); await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(200);
await pg.screenshot({ path: aus, fullPage: true }); await br.close(); console.log('ok', aus);
