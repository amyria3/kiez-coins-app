// Kopfzeile der Kalender-Seitenleiste: x (offen) und Seitenleisten-Zeichen (zu) nebeneinander in den drei Looks, hell/dunkel,
// so skaliert wie Icon.tsx (Klartext/Kiez: size×1,5, Glyph close ×0,55; Mono: size×1,3). Zur Wahl der Größe im Einbau.
// Aufruf: node scripts/icons-kiez/2026-12-29_seitenleiste-kopfzeile.mjs (schreibt /tmp/blasen/sl-kopf.png)
import fs from 'fs'; import { createRequire } from 'node:module'; const { chromium } = createRequire('/opt/node-tools/node_modules/playwright/package.json')('playwright');
const D='/home/user/kiez-coins-app/packages/ui/components/icons/'; const kiezSrc=fs.readFileSync(D+'svgs.ts','utf8'), ktSrc=fs.readFileSync(D+'klartextSvgs.ts','utf8'), phSrc=fs.readFileSync(D+'phosphorSvgs.ts','utf8');
const kiez=(n)=>{const m=kiezSrc.match(new RegExp(`'?${n}'?: \\{\\s*width: ([\\d.]+),\\s*height: ([\\d.]+),\\s*svg: \\(c\\) =>\\s*\`([^\`]+)\``)); return {w:+m[1],h:+m[2],svg:(c)=>m[3].replace(/\$\{c\}/g,c)};};
const kt=(n)=>{const m=ktSrc.match(new RegExp(`klartextSvgs\\.${n} = make\\('([^']+)', '([^']+)'\\)`))||ktSrc.match(new RegExp(`'?${n}'?: make\\('([^']+)', '([^']+)'\\)`)); const [x,y,w,h]=m[1].split(' ').map(Number); return {w,h,svg:(c,st,pad)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x-pad} ${y-pad} ${w+2*pad} ${h+2*pad}" fill="none"><g stroke="${c}" stroke-width="${st}" stroke-linecap="round" stroke-linejoin="round">${m[2]}</g></svg>`};};
const ph=(n)=>{const m=phSrc.match(new RegExp(`'${n}': \\[([^\\]]+)\\]`)); const ds=JSON.parse('['+m[1]+']'); return (c)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">${ds.map(d=>`<path d="${d}" fill="${c}"/>`).join('')}</svg>`;};
const GLYPH=0.55;
function cell(name,size,look,ink){
  if(look==='mono'){const h=Math.round(size*1.3); return `<span class="ic" style="width:${h}px;height:${h}px">${ph(name==='close'?'x':'sidebar-simple')(ink)}</span>`;}
  const ic=kiez(name); const h=Math.round(size*1.5*(name==='close'&&look==='klartext'?GLYPH:1)); 
  if(look==='kiez'){const w=ic.w/ic.h*h; return `<span class="ic" style="width:${w}px;height:${h}px">${ic.svg(ink)}</span>`;}
  const d=kt(name); const w=d.w/d.h*h, unit=d.h/h; return `<span class="ic" style="width:${w+4}px;height:${h+4}px">${d.svg(ink,1.5*unit,2*unit)}</span>`;
}
const LOOKS=[['kiez','Kiez','#EEE9E0','#1b1b1b','#191716','#EEE0C9'],['klartext','Klartext','#F4F1EA','#0D0E19','#191716','#F3EEE8'],['mono','Mono','#ffffff','#111','#111','#fff']];
const PAARE=[[24,14],[24,16],[24,18],[22,16]];  // [size x, size Seitenleiste]
const knopf=(inner,bg)=>`<span class="k" style="background:${bg}">${inner}</span>`;
let html=`<!doctype html><meta charset="utf-8"><style>body{margin:0;font:13px Inter,system-ui,sans-serif;width:1500px}.row{display:flex;align-items:center;gap:30px;padding:22px 28px}.lab{width:70px;font-weight:600}.ic{display:inline-flex;align-items:center;justify-content:center}.ic svg{width:100%;height:100%}.k{display:inline-flex;width:40px;height:40px;border-radius:20px;align-items:center;justify-content:center}.paar{display:flex;align-items:center;gap:8px;margin-right:18px}.t{opacity:.6;font-size:11px;margin-left:6px}.titel{font:600 17px Inter,system-ui;margin-right:30px;letter-spacing:-.01em}</style>`;
for(const dunkel of [false,true]) for(const [look,label,lbg,lin,dbg,din] of LOOKS){const bg=dunkel?dbg:lbg, ink=dunkel?din:lin;
  html+=`<div class="row" style="background:${bg};color:${ink}"><span class="lab">${label}</span><span class="titel">KiezCoins Calendar</span>`;
  for(const [sx,ss] of PAARE){const k=(look==='mono'?'#0000000c':'#0000000a'); html+=`<span class="paar">${knopf(cell('close',sx,look,ink),dunkel?'#ffffff14':k)}${knopf(cell('sidebar',ss,look,ink),dunkel?'#ffffff14':k)}<span class="t">x ${sx} · Leiste ${ss}</span></span>`;}
  html+=`</div>`;}
fs.writeFileSync('/tmp/blasen/kopf.html',html);
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1500,height:600},deviceScaleFactor:2}); await p.goto('file:///tmp/blasen/kopf.html'); await p.screenshot({path:'/tmp/blasen/sl-kopf.png',fullPage:true}); await b.close(); console.log('ok');
