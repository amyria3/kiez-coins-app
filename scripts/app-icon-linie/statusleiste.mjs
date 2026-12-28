import fs from 'fs'; import {createRequire} from 'module'; const {chromium} = createRequire('/opt/node-tools/node_modules/playwright/package.json')('playwright');
const [DIR, OUT] = process.argv.slice(2);
const vb = (s) => s.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
const ink = (s, c) => s.replace(/stroke="#000"/g, `stroke="${c}"`).replace(/fill="#000"/g, `fill="${c}"`);
const cell = (s, h, c) => { const [, , w, hh] = vb(s); return `<span class="ic" style="width:${w / hh * h}px;height:${h}px">${ink(s, c)}</span>`; };
const files = ['varianten/kater-A-mitteilung-1.0dp.svg', 'varianten/kater-A-mitteilung-1.25dp.svg', 'varianten/kater-A-mitteilung-1.5dp.svg', 'varianten/kalender-A-mitteilung-1.0dp.svg', 'varianten/kalender-A-mitteilung-1.25dp.svg', 'varianten/kalender-A-mitteilung-1.5dp.svg'];
const sb = (bg, c) => `<div class="sb" style="background:${bg};color:${c}">21:00 ${files.map(f => cell(fs.readFileSync(DIR + '/' + f, 'utf8'), 20, c)).join(' ')}</div>`;
const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;font:11px system-ui;background:#ddd;padding:6px;display:inline-block}.sb{width:420px;height:30px;border-radius:10px;display:flex;align-items:center;gap:10px;padding:0 12px;font-weight:600;font-size:14px;margin-bottom:6px}.ic{display:inline-block}.ic svg{width:100%;height:100%;display:block}</style>${sb('#1E1F24', '#fff')}${sb('#F2F3F7', '#111')}<div>Reihenfolge je Icon: 1,0 · 1,25 · 1,5 dp</div>`;
const b = await chromium.launch();
for (const dpr of [1.5, 2.625, 3]) { const p = await b.newPage({ viewport: { width: 460, height: 120 }, deviceScaleFactor: dpr }); await p.setContent(html); const el = await p.$('body'); await el.screenshot({ path: OUT.replace('.png', `-${dpr}x.png`) }); await p.close(); }
await b.close();
