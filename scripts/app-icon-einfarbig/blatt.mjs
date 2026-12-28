import fs from 'fs'; import {createRequire} from 'module'; const {chromium}=createRequire(import.meta.url)('playwright');
const R='/home/user/kiez-coins-app', A=R+'/design/app-icon', F=A+'/fertig';
const src=fs.readFileSync(R+'/packages/ui/components/icons/svgs.ts','utf8');
const kiez=(n,c)=>{const m=src.match(new RegExp(`'?${n}'?: \\{\\s*width: (\\d+),\\s*height: (\\d+),\\s*svg: \\(c\\) =>\\s*\`([^\`]+)\``));return {w:+m[1],h:+m[2],svg:m[3].replace(/\$\{c\}/g,c)};};
const b64=(p)=>'data:image/png;base64,'+fs.readFileSync(p).toString('base64');
const app=process.argv[2]; const K=app==='kiezcoins';
const farbe=b64(K?A+'/kiezcoins-erweitert-ohne-herzen.png':A+'/kalender-ohne-herzen.png');
const neu=b64(K?A+'/kiezcoins-erweitert-monochrom.png':A+'/kalender-monochrom.png');
const neuK=b64(K?A+'/kiezcoins-erweitert-mitteilung.png':A+'/kalender-mitteilung.png');
const alt=b64('/tmp/mono2/alt-'+(K?'kater':'kalender')+'.png');
const mono=b64(F+`/${app}/assets/android-icon-monochrome.png`), noti=b64(F+`/${app}/assets/notification-icon.png`);
// Monochrom-Ebene wie Android: 108 dp, sichtbar die Mitte 72 dp im Kreis, eingefärbt per Maske
const themed=(s,bg,ink)=>`<span class="th" style="width:${s}px;height:${s}px;background:${bg}"><span style="width:${s*1.5}px;height:${s*1.5}px;left:${-s*.25}px;top:${-s*.25}px;background:${ink};-webkit-mask:url(${mono}) center/100% 100%"></span></span>`;
const tint=(img,s,ink)=>`<span class="ti" style="width:${s}px;height:${s}px;background:${ink};-webkit-mask:url(${img}) center/contain no-repeat"></span>`;
const lay=(s,ink)=>`<span class="th" style="width:${s}px;height:${s}px;border-radius:0"><span style="width:${s*1.5}px;height:${s*1.5}px;left:${-s*.25}px;top:${-s*.25}px;background:${ink};-webkit-mask:url(${mono}) center/100% 100%"></span></span>`;
const nb=(n,s,c)=>{const i=kiez(n,c);const h=Math.round(s*(n==='camera'?1.2:1.5)*0.62);return `<span class="nb" style="height:${h}px;width:${i.w/i.h*h}px">${i.svg}</span>`;};
const NB=['camera','behausung','heart','bell'];
const zeile=(bg,ink,label)=>`<div class="z" style="background:${bg};color:${ink}"><div class="l">${label}</div>
 ${[72,48,24].map(s=>`<div class="c">${s===24?tint(noti,s,ink):lay(s,ink)}<div class="t">${s===24?'24 px Mitteilung':s+' px Startbildschirm (Mitte der Ebene)'}</div></div>`).join('')}
 <div class="c"><div class="row">${NB.map(n=>nb(n,48,ink)).join('')}</div><div class="t">Kamera, Haus, Herz, Glocke (48)</div></div>
 <div class="c"><div class="row">${tint(noti,24,ink)}${NB.map(n=>nb(n,24,ink)).join('')}</div><div class="t">daneben in 24</div></div></div>`;
const html=`<!doctype html><meta charset=utf-8><style>body{margin:0;font:14px Inter,system-ui,sans-serif;width:1500px;background:#F5F4EF;color:#222}
h2{font-size:18px;margin:22px 28px 6px}.big{display:flex;gap:24px;padding:8px 28px}.big div{display:flex;flex-direction:column;gap:6px}.big img{width:300px;height:300px;display:block}
.t{opacity:.65;font-size:12px}.z{display:flex;align-items:flex-end;gap:34px;padding:18px 28px}.l{width:150px;align-self:center;font-weight:600}.c{display:flex;flex-direction:column;align-items:center;gap:8px}
.row{display:flex;gap:14px;align-items:center}.ti,.nb{display:inline-block}.nb svg{width:100%;height:100%;display:block}.th{display:inline-block;border-radius:50%;overflow:hidden;position:relative}.th span{position:absolute}
.ph{display:flex;gap:28px;padding:10px 28px 24px}.sb{width:360px;height:30px;border-radius:10px;display:flex;align-items:center;gap:8px;padding:0 14px;font-weight:600;font-size:14px}
.home{width:360px;padding:18px;border-radius:14px;display:flex;gap:26px;align-items:center}</style>
<h2>${K?'KiezCoins':'Kalender'}: einfarbig, neu gezeichnet</h2>
<div class="big"><div><img src="${farbe}"><span class="t">Deine Zeichnung</span></div><div><img src="${neu}" style="background:#000"><span class="t">Neu, Startbildschirm (48 dp)</span></div>
<div><img src="${neuK}" style="background:#000"><span class="t">Neu, Mitteilung (24 dp, kräftiger)</span></div><div><img src="${alt}" style="background:#000;opacity:.9"><span class="t">Verworfen (Umriss als Maske)</span></div></div>
${zeile('#1E1F24','#FFFFFF','Dunkel, weiß')}${zeile('#ECEFF5','#1B2347','Hell, dunkel')}
<div class="ph"><div><div class="sb" style="background:#1E1F24;color:#fff">21:00 ${tint(noti,18,'#fff')}</div><div class="t" style="margin-top:6px">Statusleiste dunkel, 18 px wie Android</div></div>
<div><div class="sb" style="background:#F2F3F7;color:#111">21:00 ${tint(noti,18,'#111')}</div><div class="t" style="margin-top:6px">Statusleiste hell</div></div>
<div><div class="home" style="background:linear-gradient(#A9B4C6,#6B7790)">${themed(48,'#D8E2F5','#1B2347')}${themed(48,'#2B3240','#C9D6F2')}${themed(58,'#D8E2F5','#1B2347')}</div><div class="t" style="margin-top:6px">Designfarben an (Android 13+), 48 dp und Pixel-Größe 58</div></div></div>`;
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:900},deviceScaleFactor:2});await p.setContent(html);await p.waitForTimeout(300);
await p.screenshot({path:process.argv[3],fullPage:true});await b.close();
