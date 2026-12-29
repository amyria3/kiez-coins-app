// Rendert jede SVG eines Ordners schwarz auf weiß in einer festen Höhe (Standard 1000 px) als PNG, für die Strichbreiten-Messung.
// node render.mjs <svg-ordner> <png-ordner> [höhe]
import fs from 'fs'; import path from 'path'; import {createRequire} from 'module';
const {chromium} = createRequire('/opt/node-tools/node_modules/playwright/package.json')('playwright');
const [DIR, OUT, HS] = process.argv.slice(2); const H = Number(HS || 1000);
fs.mkdirSync(OUT, {recursive: true});
const b = await chromium.launch();
for (const f of fs.readdirSync(DIR).filter(n => n.endsWith('.svg')).sort()) {
  const s = fs.readFileSync(path.join(DIR, f), 'utf8');
  const [, , w, h] = s.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const W = Math.round(w / h * H);
  const p = await b.newPage({viewport: {width: W, height: H}, deviceScaleFactor: 1});
  await p.setContent(`<!doctype html><style>html,body{margin:0;background:#fff}svg{display:block;width:${W}px;height:${H}px}</style>${s}`);
  await p.screenshot({path: path.join(OUT, f.replace('.svg', '.png'))}); await p.close();
  console.log(f, W, H);
}
await b.close();
