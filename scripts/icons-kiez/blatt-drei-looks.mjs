// Blatt: jedes Icon in allen drei Looks (Maria, 2026-12-23: „die Outline-Funktion sehe ich hier nicht“), hell und dunkel,
// groß und in Zeilengröße, aus den Icon-Quellen der App gelesen und so skaliert wie Icon.tsx. Ein neues Icon kommt
// neben Kamera, Haus und Herz (Doku: design/Icons_zeichnen.md, „So entsteht ein neues Icon“).
// Aufruf: node scripts/icons-kiez/blatt-drei-looks.mjs <app-repo> <blatt.png> [name:phosphor-name:Beschriftung …]
// Beispiel: node scripts/icons-kiez/blatt-drei-looks.mjs . /tmp/blatt.png bell:bell:Glocke   (SENDEN=1 hängt den Senden-Knopf an)
import fs from 'fs'; import path from 'path';
const pw = await import('playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.js'));
const { chromium } = pw.default ?? pw;
const REPO = path.resolve(process.argv[2] || '.'), OUTPNG = path.resolve(process.argv[3] || 'drei-looks.png');
const read = (f) => fs.readFileSync(path.join(REPO, 'packages/ui/components/icons', f), 'utf8');
const kiezSrc = read('svgs.ts'), ktSrc = read('klartextSvgs.ts'), phSrc = read('phosphorSvgs.ts');
const NACHBARN = [['camera', 'camera', 'Kamera'], ['behausung', 'house', 'Haus'], ['heart', 'heart', 'Herz']];
const EXTRA = process.argv.slice(4).map((a) => { const [n, ph, t] = a.split(':'); return [n, ph || n, t || n]; });
const ICONS = EXTRA.length ? [...NACHBARN, ...EXTRA] : [...NACHBARN, ['bell', 'bell', 'Glocke'], ['submit', 'paper-plane', 'Abschicken'], ['attach', 'paperclip', 'Anhang']];
const kiez = (n) => { const m = kiezSrc.match(new RegExp(`'?${n}'?: \\{\\s*width: ([\\d.]+),\\s*height: ([\\d.]+),\\s*svg: \\(c\\) =>\\s*\`([^\`]+)\``)); return { w: +m[1], h: +m[2], svg: (c) => m[3].replace(/\$\{c\}/g, c) }; };
const kt = (n) => { const m = ktSrc.match(new RegExp(`'?${n}'?(?: = make\\(| : make\\(|: make\\()'([^']+)', '([^']+)'\\)`)) || ktSrc.match(new RegExp(`klartextSvgs\\.${n} = make\\('([^']+)', '([^']+)'\\)`)) || ktSrc.match(new RegExp(`klartextSvgs\\['${n}'\\] = make\\('([^']+)', '([^']+)'\\)`)); if (!m) throw new Error(`${n}: nicht in klartextSvgs.ts`); const [x, y, w, h] = m[1].split(' ').map(Number); return { w, h, svg: (c, stroke, pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}" fill="none"><g stroke="${c}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${m[2]}</g></svg>` }; };
const ph = (n) => { const m = phSrc.match(new RegExp(`'${n}': \\[([^\\]]+)\\]`)); if (!m) throw new Error(`${n}: nicht in phosphorSvgs.ts. Nächstliegendes Phosphor-Icon nehmen oder es in phosphorSvgs.ts aufnehmen (Doku Icons_zeichnen.md, Schritt 10)`); const ds = JSON.parse('[' + m[1] + ']'); return (c) => `<svg viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" fill="${c}">${ds.map((d) => `<path d="${d}"/>`).join('')}</svg>`; };
const cell = (name, size, look, ink) => {
  if (look === 'mono') { const h = Math.round(size * 1.3); return `<span class="ic" style="width:${h}px;height:${h}px">${ph(ICONS.find((i) => i[0] === name)[1])(ink)}</span>`; }
  const ic = kiez(name); const h = Math.round(size * (name === 'camera' ? 1.2 : 1.5)); const w = ic.w / ic.h * h;
  if (look === 'kiez') return `<span class="ic" style="width:${w}px;height:${h}px">${ic.svg(ink)}</span>`;
  const d = kt(name); const hh = h, ww = d.w / d.h * hh, unit = d.h / hh; return `<span class="ic" style="width:${ww + 4}px;height:${hh + 4}px">${d.svg(ink, 1.5 * unit, 2 * unit)}</span>`;
};
const PAGE_W = Math.max(1500, 160 + ICONS.length * (172 + 54) + 160);
const LOOKS = [['kiez', 'Kiez', '#EEE9E0', '#1b1b1b', '#191716', '#EEE0C9'], ['klartext', 'Klartext', '#F4F1EA', '#1b1b1b', '#191716', '#F3EEE8'], ['mono', 'Mono', '#ffffff', '#111111', '#111111', '#ffffff']];
const block = (bgKey, inkKey) => LOOKS.map(([look, label, lbg, lin, dbg, din]) => { const bg = bgKey === 'light' ? lbg : dbg, ink = inkKey === 'light' ? lin : din; return `<div class="row" style="background:${bg};color:${ink}"><div class="lab">${label}</div>${ICONS.map(([n, , t]) => `<div class="col">${cell(n, 100, look, ink)}<div class="t">${t}</div></div>`).join('')}<div class="col small"><div class="ics">${ICONS.map(([n]) => cell(n, 24, look, ink)).join("")}</div><div class="t">Zeilengröße 24 pt, nebeneinander</div></div></div>`; }).join('');
// Senden-Knopf: Primary-Form 48×32 mit dem Flieger (size.icon × 0,9), wie ComposerSend
const send = (bg, fg) => `<span class="btn" style="background:${bg}">${cell('submit', 18, 'kiez', fg)}</span>`;
const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:15px Inter,system-ui,sans-serif;width:${PAGE_W}px}.row{display:flex;align-items:flex-end;gap:36px;padding:26px 28px 18px}.lab{width:80px;font-weight:600;align-self:center}.col{display:flex;flex-direction:column;align-items:center;gap:10px;min-width:130px}.small{align-items:flex-start;gap:8px}.small .ics{display:flex;align-items:center;gap:14px;height:40px}.ic{display:inline-block;vertical-align:middle}.ic svg{width:100%;height:100%;display:block}.t{opacity:.65;font-size:13px}.btn{display:inline-flex;align-items:center;justify-content:center;width:48px;height:32px;border-radius:12px}.foot{display:flex;gap:40px;align-items:center;padding:14px 28px 26px;background:#EEE9E0;color:#1b1b1b}</style>
<div class="half">${block('light', 'light')}</div><div class="half">${block('dark', 'dark')}</div>
${process.env.SENDEN ? `<div class="foot"><div>Senden-Knopf, Linie im Raster:</div>${send('#1b1b1b', '#EEE9E0')} ${send('#7ED99A', '#1b1b1b')}</div>` : ''}`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: PAGE_W, height: 900 }, deviceScaleFactor: 2 });
await p.setContent(html); await p.screenshot({ path: OUTPNG, fullPage: true }); await b.close(); console.log('Blatt:', OUTPNG);
