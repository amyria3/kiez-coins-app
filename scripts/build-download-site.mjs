// Baut die Download-Seite in den Ordner `website/`: Startseite mit Formular für den Einladungscode plus
// Impressum, Datenschutz, Nutzungsbedingungen und Community-Regeln aus `src/data/legal.ts` (dieselben Texte wie in der App).
// Aufruf: `node scripts/build-download-site.mjs` (so auch in vercel.json). Die Web-App baut ein eigenes
// Vercel-Projekt für app.kiezcoins.de (scripts/build-web-app.mjs, `npm run build:web-app`).
// Die Startseite zeigt einen klickbaren Prototyp der App (scripts/site/prototyp.js) und Illustrationen
// (scripts/site/kunst.mjs). Icons, Kater und Coins kommen aus denselben SVGs wie die App.
// Vercel baut und veröffentlicht `website/` bei jedem Push (vercel.json). Ablauf: Documentation,
// kiez-coins/app/Stand_App.md, Abschnitt „Website kiezcoins.de“.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { appStoreKarte, appStoreMeldung, stickerSkript } from './site/appstore-meldung.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'website');
// TypeScript-Dateien ohne Importe (legal.ts, Icons) nach JS übersetzen und laden. `ersatz` ersetzt einzelne Importe
// durch feste Werte, z. B. den Look der App, den es beim Bauen der Website nicht gibt: { '@kiezcoins/ui/theme/look': 'const appLook = { isLight: true };' }
const ts = (await import('typescript')).default;
async function loadTs(rel, ersatz = {}) {
  let js = ts.transpileModule(readFileSync(join(root, rel), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const [von, code] of Object.entries(ersatz)) js = js.replace(new RegExp(`^import [^;]*from '${von.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}';$`, 'm'), code);
  const tmp = join(root, `scripts/.${rel.replace(/\W+/g, '-')}.tmp.mjs`);
  writeFileSync(tmp, js);
  try {
    return await import(tmp);
  } finally {
    rmSync(tmp);
  }
}
const { LEGAL_STAND, legalDocIds, legalDocs } = await loadTs('src/data/legal.ts');
// Dateinamen der Seiten
const fileOf = { impressum: 'impressum', datenschutz: 'datenschutz', bedingungen: 'nutzungsbedingungen', regeln: 'community-regeln' };
const config = JSON.parse(readFileSync(join(root, 'scripts/download-site.config.json'), 'utf8'));

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const open = JSON.stringify(legalDocs).match(/\[offen:[^\]]*\]/g);
if (open) console.warn(`Achtung, noch offen: ${[...new Set(open)].join(', ')}`);

const css = `
/* Rechtstexte und kleine Unterseiten im Look Kiez (Klartext) wie die Startseite (scripts/site/seite.css) */
@font-face { font-family:'Space Grotesk'; font-weight:400; font-display:swap; src:url(/fonts/SpaceGrotesk_400Regular.ttf) format('truetype'); }
@font-face { font-family:'Space Grotesk'; font-weight:500; font-display:swap; src:url(/fonts/SpaceGrotesk_500Medium.ttf) format('truetype'); }
@font-face { font-family:'Space Mono'; font-weight:400; font-display:swap; src:url(/fonts/SpaceMono_400Regular.ttf) format('truetype'); }
:root { --bg:#EDEBE2; --surface:#F8F7F3; --text:#0D0E19; --muted:#5C5F70; --error:#C93A1E; --line:#E2E2EA; --line-grund:rgba(13,14,25,.28); --senf:#F0D266;
  --sans:'Space Grotesk', system-ui, -apple-system, "Segoe UI", sans-serif; --mono:'Space Mono', ui-monospace, Menlo, monospace;
  --hand-knopf: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='197' height='46' viewBox='0 0 197 46' preserveAspectRatio='none'%3E%3Cpath d='M25.781 1.04927C28.1162 0.315975 28.1492 0.578472 29.5 0.526138L167.887 0.00481166C169.381 0.0569534 169.418 -0.204578 172 0.526022C172.944 0.793505 180.004 1.10211 184.903 4.35789C185.302 4.6227 185.288 4.62517 185.684 4.90209C185.886 5.06693 185.909 5.02567 186.113 5.19298C186.171 5.23999 186.165 5.23875 186.805 5.81416C188.308 7.30102 188.348 7.24189 189.965 8.60025C190.947 9.63713 190.899 9.65868 191.677 10.831C192.985 12.6548 193.267 12.5197 193.922 14.638C194.638 16.955 195.081 16.7972 195.752 19.1368C196.087 20.31 196.714 20.4766 196.51 26.8227C196.303 33.2538 191.765 37.2002 191.172 37.8577C190.272 38.9455 190.328 38.9806 189.241 39.9111C189.123 40.0117 189.103 39.9856 187.64 41.0274C184.504 43.0148 180 44.969 173.627 44.969C172 45.1324 171.249 45.1274 170.946 45.1324C168.908 45.165 167.771 45.3999 167.5 45.4559H20.4975C20.2524 45.3997 17.5 45.5261 17.5 45.5261C17.5 45.5261 16.2798 45.2993 14.9575 44.9672C10.7193 43.9021 10.8917 43.4371 8.05629 41.4424C6.7332 40.3968 6.7154 40.4229 6.60882 40.322C5.62597 39.388 5.67627 39.3528 4.86306 38.261C4.32686 37.601 0.222947 33.6401 0.0360885 27.1852C-0.148255 20.8157 0.418509 20.6484 0.721816 19.4709C1.32785 17.1226 1.72923 17.2811 2.37627 14.9555C2.96837 12.8293 3.2239 12.9649 4.40656 11.1345C5.10989 9.95776 5.06579 9.93613 5.95443 8.89542C7.41583 7.53204 7.452 7.59139 8.81107 6.09904C9.39022 5.5215 9.3848 5.52274 9.43683 5.47556C9.62118 5.30763 9.64265 5.34905 9.82467 5.1836C10.1831 4.90565 10.1703 4.90317 10.5307 4.63738C14.9604 1.36957 24.928 1.31775 25.781 1.04927Z' fill='%230D0E19'/%3E%3C/svg%3E");
  --hand-knopf-linie: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='199' height='48' viewBox='-1 -1 199 48' preserveAspectRatio='none'%3E%3Cpath d='M25.781 1.04927C28.1162 0.315975 28.1492 0.578472 29.5 0.526138L167.887 0.00481166C169.381 0.0569534 169.418 -0.204578 172 0.526022C172.944 0.793505 180.004 1.10211 184.903 4.35789C185.302 4.6227 185.288 4.62517 185.684 4.90209C185.886 5.06693 185.909 5.02567 186.113 5.19298C186.171 5.23999 186.165 5.23875 186.805 5.81416C188.308 7.30102 188.348 7.24189 189.965 8.60025C190.947 9.63713 190.899 9.65868 191.677 10.831C192.985 12.6548 193.267 12.5197 193.922 14.638C194.638 16.955 195.081 16.7972 195.752 19.1368C196.087 20.31 196.714 20.4766 196.51 26.8227C196.303 33.2538 191.765 37.2002 191.172 37.8577C190.272 38.9455 190.328 38.9806 189.241 39.9111C189.123 40.0117 189.103 39.9856 187.64 41.0274C184.504 43.0148 180 44.969 173.627 44.969C172 45.1324 171.249 45.1274 170.946 45.1324C168.908 45.165 167.771 45.3999 167.5 45.4559H20.4975C20.2524 45.3997 17.5 45.5261 17.5 45.5261C17.5 45.5261 16.2798 45.2993 14.9575 44.9672C10.7193 43.9021 10.8917 43.4371 8.05629 41.4424C6.7332 40.3968 6.7154 40.4229 6.60882 40.322C5.62597 39.388 5.67627 39.3528 4.86306 38.261C4.32686 37.601 0.222947 33.6401 0.0360885 27.1852C-0.148255 20.8157 0.418509 20.6484 0.721816 19.4709C1.32785 17.1226 1.72923 17.2811 2.37627 14.9555C2.96837 12.8293 3.2239 12.9649 4.40656 11.1345C5.10989 9.95776 5.06579 9.93613 5.95443 8.89542C7.41583 7.53204 7.452 7.59139 8.81107 6.09904C9.39022 5.5215 9.3848 5.52274 9.43683 5.47556C9.62118 5.30763 9.64265 5.34905 9.82467 5.1836C10.1831 4.90565 10.1703 4.90317 10.5307 4.63738C14.9604 1.36957 24.928 1.31775 25.781 1.04927Z' fill='none' stroke='%230D0E19' stroke-width='1.5'/%3E%3C/svg%3E");
  --hand-rahmen-1: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='160' viewBox='0 0 240 160' preserveAspectRatio='none'%3E%3Cpath d='M8.75 1.05C84.22 2.15 155.78 0.19 226.25 0.75C234.05 0.65 239.45 6.60 239.25 13.75C238.25 56.22 239.75 111.70 239.05 153.25C239.15 157.15 236.25 159.45 233.25 159.25C143.85 160.45 72.30 158.65 11.75 158.95C5.15 159.05 0.55 153.75 0.75 148.25C-0.15 95.85 1.20 48.30 0.95 8.75C0.85 3.95 4.35 0.95 8.75 1.05Z' fill='none' stroke='%230D0E19' stroke-width='1.5' /%3E%3C/svg%3E"); }
* { box-sizing:border-box; }
html { background:var(--bg); color:var(--text); -webkit-text-size-adjust:100%; }
body { margin:0; font:400 16px/1.6 var(--sans); }
b, strong { font-weight:500; }
main { max-width:620px; margin:0 auto; padding:48px 20px 32px; }
h1 { font:400 44px/1.05 var(--sans); letter-spacing:-.035em; margin:24px 0 12px; }
h2 { font:500 20px/1.25 var(--sans); letter-spacing:-.01em; margin:40px 0 8px; }
h3 { font:500 17px/1.3 var(--sans); margin:24px 0 6px; }
p { color:var(--muted); margin:0 0 12px; }
a { color:var(--text); }
::selection { background:var(--senf); color:var(--text); }
:focus-visible { outline:2px solid var(--text); outline-offset:3px; border-radius:4px; }
.logo { width:96px; height:96px; border-radius:10px; background:var(--surface); display:grid; place-items:center; }
.logo img { width:48px; height:56px; }
.card { border:1px solid transparent; border-image:var(--hand-rahmen-1) 16 / 16px; padding:24px; margin:24px 0; }
label { display:block; font-size:14px; color:var(--muted); margin-bottom:6px; }
input { width:100%; font:inherit; color:var(--text); background:var(--surface); border:1.5px solid var(--text); border-radius:8px; padding:12px 14px; }
button, .button { display:flex; align-items:center; justify-content:center; min-height:48px; text-align:center; text-decoration:none; box-sizing:border-box; width:100%; margin-top:12px;
  font:500 16px/1.2 var(--sans); color:var(--surface); background:none; padding:8px 24px; cursor:pointer;
  border:1px solid transparent; border-image:var(--hand-knopf) 0 30 fill / 0 31px; }
.button-zweit { color:var(--text); border-image-source:var(--hand-knopf-linie); }
@media (hover:hover) { button:hover, .button:hover { opacity:.85; } }
.error { color:var(--error); font-size:14px; margin:8px 0 0; }
.steps { padding-left:20px; color:var(--muted); margin:0; }
.steps li { margin-bottom:6px; }
.steps li::marker { font:400 13px var(--mono); color:var(--text); }
/* Angaben am Rand in Space Mono wie Ort und Zeit in der App */
footer { display:flex; flex-wrap:wrap; gap:16px; font:400 12px/1.5 var(--mono); margin-top:56px; padding-top:16px; border-top:1px solid var(--line-grund); }
footer a { color:var(--muted); }
.updated { font:400 12px/1.5 var(--mono); }
.zurueck { margin:0 0 24px; font:400 12px/1.5 var(--mono); }
.zurueck a { color:var(--muted); text-decoration:none; }
.zurueck a:hover { color:var(--text); text-decoration:underline; }
.stelle-ul { padding-left:20px; color:var(--muted); margin:0 0 12px; }
.stelle-ul li { margin-bottom:6px; }
.stelle-dl { margin:0; color:var(--muted); }
.stelle-dl dt { font-weight:500; color:var(--text); margin-top:12px; }
.stelle-dl dd { margin:2px 0 0; }
@media (max-width:640px) { h1 { font-size:34px; } main { padding:32px 16px 24px; } }
`;

const footer = `<footer>
  <a href="/">Start</a>
  <a href="/impressum">Impressum</a>
  <a href="/datenschutz">Datenschutz</a>
  <a href="/nutzungsbedingungen">Nutzungsbedingungen</a>
  <a href="/community-regeln">Community-Regeln</a>
  <a href="/co-founder">Co-Founder:in gesucht</a>
</footer>`;
// Jede Unterseite führt oben sichtbar zurück zur Startseite (Daria, 28.10.2026)
const zurueck = `<nav class="zurueck"><a href="/">← Zurück zur Startseite</a></nav>`;

const page = (title, body) => `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<link rel="icon" href="favicon.png">
<style>${css}</style>
</head>
<body>
<main>
${zurueck}
${body}
${footer}
</main>
</body>
</html>
`;

// ---------- Startseite mit Prototyp ----------
const { iconSvgs } = await loadTs('packages/ui/components/icons/svgs.ts');
const brand = await loadTs('packages/ui/components/icons/brandSvgs.ts');
const { crownSvg } = await loadTs('packages/ui/components/icons/crownSvg.ts');
const { diamondSvgs } = await loadTs('packages/ui/components/icons/diamondSvgs.ts');
const { brandArt } = await loadTs('packages/ui/components/icons/brandArt.ts');
// Kater wie bis 2026-11-28 im Lila der Bildmarke: appLook.isLight = true lässt die Farbe unverändert (katerAvatarSvg.ts)
const { katerRingSvg } = await loadTs('packages/ui/components/icons/katerAvatarSvg.ts', {
  '@kiezcoins/ui/theme/look': 'const appLook = { isLight: true };',
  '@kiezcoins/ui/theme/tokens': 'const palette = {};',
});
const art = (name) => ({ w: brandArt[name].width, h: brandArt[name].height, svg: brandArt[name].svg });
const { kartenbilder, filterDefs } = await import('./site/kunst.mjs');
// Farben der übrigen Startseite (Leute, Kater-Dialog, Unterseiten), unabhängig vom Prototyp
const C = { text: '#F0F0F0', muted: '#A0A0A0', purple: '#7E94FF', pink: '#FFB2E5', green: '#93F4A7', dark: '#1F2123' };
const icon = (name, c) => ({ w: iconSvgs[name].width, h: iconSvgs[name].height, svg: iconSvgs[name].svg(c) });
// Der Prototyp zeigt den Look Mono, Richtung C „Zarte Tönung“ (Daria, 2026-11-26): weißer Grund, Schwarz als
// Bedienfarbe, Linien-Icons aus Phosphor wie in der App (packages/ui/components/icons/lineSvgs.ts). Farbe trägt nur das Herz.
// Werte wie `mono` in packages/ui/theme/tokens.ts.
const M = { ink: '#0D0E19', soft: '#5C5F70', herz: '#E5484D', white: '#F8F7F3' };
const { phosphorRegular, phosphorFill } = await loadTs('packages/ui/components/icons/phosphorSvgs.ts');
const ph = (name, c, filled = false) => {
  const d = (filled && phosphorFill[name]) || phosphorRegular[name];
  return { w: 24, h: 24, svg: `<svg width="24" height="24" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" fill="${c}">${d.map((x) => `<path d="${x}"/>`).join('')}</svg>` };
};
// Doppelherz als Linie für den Feed, wie doubleHeartLine in lineSvgs.ts
const doubleHeart = (c, id) => {
  const [line] = phosphorRegular.heart;
  const [fill] = phosphorFill.heart;
  return {
    w: 24,
    h: 24,
    svg:
      `<svg width="24" height="24" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">` +
      `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">` +
      `<rect width="256" height="256" fill="white"/><rect x="112" width="144" height="256" fill="black"/>` +
      `<path d="${fill}" transform="translate(31 16) scale(0.88)" fill="black" stroke="black" stroke-width="22" stroke-linejoin="round"/></mask></defs>` +
      `<g mask="url(#${id})"><path d="${line}" transform="translate(0 16) scale(0.88)" fill="${c}"/></g>` +
      `<path d="${line}" transform="translate(31 16) scale(0.88)" fill="${c}"/></svg>`,
  };
};
// Darias Icons als Linie wie im Look Kiez (packages/ui/components/icons/klartextSvgs.ts, Daria, 2026-11-30: „alte Icons gern
// ersetzen“). Strich 1,5 px in jeder Größe über vector-effect, rundum etwas Luft, damit keine Linie abgeschnitten wird.
const { klartextSvgs } = await loadTs('packages/ui/components/icons/klartextSvgs.ts');
const kt = (name, c) => {
  const d = klartextSvgs[name];
  const pad = d.height * 0.06;
  const svg = d.svg(c, 1.5, pad).replace('<svg ', `<svg width="${d.width + 2 * pad}" height="${d.height + 2 * pad}" `).replace(/<path /g, '<path vector-effect="non-scaling-stroke" ');
  return { w: d.width + 2 * pad, h: d.height + 2 * pad, svg };
};
const kcSvg = {
  heart: kt('heart', M.ink),
  heartOn: ph('heart', M.herz, true),
  gear: kt('settings', M.ink),
  // Uhr auf Fotos (Frist, Dauer): hell
  clock: ph('clock', M.white),
  comment: kt('comment', M.ink),
  send: kt('send', M.ink),
  camera: kt('camera', M.ink),
  pin: kt('map-pin', M.ink),
  // Doppelherz = Feed (Daria, 26.10.2026), in Rot für die Herz-Animation nach dem Posten
  feed: kt('feed', M.ink),
  feedOn: doubleHeart(M.herz, 'kc-feed-on'),
  burger: kt('burger', M.ink),
  close: ph('x', M.ink),
  // Haken und Hände auf dem schwarzen Hauptknopf
  check: ph('check', M.white),
  hands: ph('hands-clapping', M.white),
  checkGreen: ph('check', M.ink),
  // Deine Challenges in der Leiste: Raster wie `ship` in lineSvgs.ts
  challenges: kt('ship', M.ink),
  wordmark: { w: 132, h: 25, svg: brand.wordmarkSvg(M.ink) },
  // Kater und Logo von Daria (assets/brand/, übernommen mit scripts/brand-import.mjs)
  cat: art('kater-normal'),
  catHigh: art('kater-high'),
  catMoney: art('kater-money'),
  logo: art('wortbildmarke'),
  coins: { w: 30, h: 35, svg: brand.coinsSvg },
  crown: kt('crown', M.ink),
  diamond: { w: diamondSvgs[1].width, h: diamondSvgs[1].height, svg: diamondSvgs[1].svg(M.ink) },
  diamond2: { w: diamondSvgs[2].width, h: diamondSvgs[2].height, svg: diamondSvgs[2].svg(M.ink) },
  diamond3: { w: diamondSvgs[3].width, h: diamondSvgs[3].height, svg: diamondSvgs[3].svg(M.ink) },
  cameraDark: kt('camera', M.white),
  // Kater in der Blase: die aktuelle Bildmarke mit dunklem Ring (katerRingSvg), gebaut für hellen Grund. Der gelbgrüne
  // Kreis der Bildmarke verschwände auf dem Gelb der Blase, der Ring hebt sich deutlich ab (Daria, 2026-11-26).
  katerRing: { w: 2204, h: 2204, svg: katerRingSvg().replace('<svg ', '<svg width="2204" height="2204" ') },
};
// Im Telefon steht der Schriftzug der Wortbildmarke in Schwarz wie in Mono (brand.wordmark), der Kater bleibt bunt
const nurSchriftIn = (svg, farbe) => {
  const i = svg.toUpperCase().lastIndexOf('#7E94FF');
  return i < 0 ? svg : svg.slice(0, i) + farbe + svg.slice(i + 7);
};
kcSvg.logoMono = { ...kcSvg.logo, svg: nurSchriftIn(kcSvg.logo.svg, M.ink) };
// Logo für den Seitenkopf: die Wortbildmarke wie in der App (assets/marke/wortbildmarke.svg, Daria 2026-11-15), 48 hoch.
// Nur der Schriftzug kommt ins dunklere Lila der Website (--purple in seite.css), damit er auf Flieder lesbar ist.
// Der Kater bleibt hell mit dunkler Brille im gelbgrünen Kreis (Daria, 2026-11-15: sonst zu wenig Kontrast).
const SEITEN_LILA = '#0D0E19';
const nurSchrift = (svg) => {
  const i = svg.toUpperCase().lastIndexOf('#7E94FF');
  return i < 0 ? svg : svg.slice(0, i) + SEITEN_LILA + svg.slice(i + 7);
};
const logoSeite = { ...kcSvg.logo, svg: nurSchrift(kcSvg.logo.svg) };
const sized = (d, h) => d.svg.replace(/width="[^"]*" height="[^"]*"/, `width="${Math.round((d.w / d.h) * h)}" height="${h}" aria-hidden="true"`);
// Dateien mit Prüfsumme im Namen-Parameter, damit Browser nach einem Update die neue Fassung laden
const version = (text) => createHash('sha1').update(text).digest('hex').slice(0, 8);
const siteDir = join(root, 'scripts/site');
// Fotos für die Karten (Quellen und Lizenz: scripts/site/fotos/QUELLEN.md). Fehlt ein Foto, zeigt der Prototyp die Zeichnung.
const fotoDir = join(siteDir, 'fotos');
const fotos = existsSync(fotoDir) ? readdirSync(fotoDir).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4)) : [];
const datenJs = `window.KC = ${JSON.stringify({ svg: kcSvg, art: kartenbilder, fotos })};\n`;
const appJs = readFileSync(join(siteDir, 'prototyp.js'), 'utf8');
// Maße und Farben der Bauteile, die Webseite und App teilen, kommen aus packages/ui/theme/tokens.ts, Look Kiez (Klartext) hell
// (Daria, 07.12.2026: eine Quelle, nichts, das auseinanderlaufen kann). tokens.ts hängt an React Native und am Look der
// App; beides ersetzt esbuild hier durch feste Werte. Die Bauteile in seite.css lesen nur diese Variablen.
const tokens = await (async () => {
  const r = await (await import('esbuild')).build({
    entryPoints: [join(root, 'packages/ui/theme/tokens.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    logLevel: 'warning',
    plugins: [
      {
        name: 'tokens-ohne-app',
        setup(b) {
          b.onResolve({ filter: /^react-native$|\/look$/ }, (a) => ({ path: a.path, namespace: 'tokens-ohne-app' }));
          b.onLoad({ filter: /.*/, namespace: 'tokens-ohne-app' }, (a) => ({
            loader: 'js',
            contents:
              a.path === 'react-native'
                ? "export const Platform = { OS: 'web', select: (o) => ('web' in o ? o.web : o.default) };"
                : 'export const appLook = { isKlartext: true, isLight: true, isMono: false, isDark: false }; export const lookVersion = () => 0; export function onLookChange() { return () => {}; }',
          }));
        },
      },
    ],
  });
  return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
})();
// Suchfeld wie SearchField (src/components/SearchField.tsx): Ecke radius.sm, Rand stroke.primary in
// accent.focus nur im aktiven Feld, Fläche bg.surface, Lupe text.secondary, Platzhalter text.placeholder
const tokenCss = `
/* Aus packages/ui/theme/tokens.ts beim Bauen (scripts/build-download-site.mjs), nicht von Hand ändern */
:root { --suchfeld-ecke: ${tokens.radius.sm}px; --suchfeld-rand: ${tokens.stroke.primary}px; --suchfeld-fokus: ${tokens.color.accent.focus};
  --suchfeld-flaeche: ${tokens.color.bg.surface}; --suchfeld-platzhalter: ${tokens.color.text.placeholder};
  --anhang-groesse: 96px; --anhang-ecke: ${tokens.radius.md}px; --anhang-kreuz-flaeche: rgba(0, 0, 0, .5); }
`;
const seiteCss = readFileSync(join(siteDir, 'seite.css'), 'utf8') + tokenCss;

// ---------- Sprachen der Startseite (Daria, 26.10.2026) ----------
// Deutsch unter /, alle anderen unter /<code>/. Im Code steht je Text Deutsch und Englisch: t('Deutsch', 'English').
// Die übrigen Sprachen liegen in scripts/site/sprachen/<code>.json, Schlüssel ist der deutsche Text.
// Fehlt dort ein Text (etwa weil er gerade neu ist), zeigt die Seite die englische Fassung.
// Reihenfolge im Menü nach Alter der Sprache, die älteste zuerst (Daria, 26.10.2026)
const sprachen = [
  { code: 'he', name: 'עברית', rtl: true },
  { code: 'ar', name: 'العربية', rtl: true },
  { code: 'en', name: 'English' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'uk', name: 'Українська' },
  { code: 'ru', name: 'Русский' },
];
const sprachDir = join(root, 'scripts/site/sprachen');
const normText = (s) => s.replace(/\s+/g, ' ').trim();
const woerter = Object.fromEntries(
  sprachen
    .filter((l) => existsSync(join(sprachDir, `${l.code}.json`)))
    .map((l) => {
      const dict = JSON.parse(readFileSync(join(sprachDir, `${l.code}.json`), 'utf8'));
      // Gerades Apostroph würde die JS-Strings auf der Seite beenden, daher typografisch
      return [l.code, Object.fromEntries(Object.entries(dict).map(([k, v]) => [normText(k), v.replace(/'/g, '’')]))];
    }),
);
const fehlend = new Map();
const uebersetzer = (L) => (de, en) => {
  if (L === 'de') return de;
  if (L === 'en') return en;
  const v = woerter[L]?.[normText(de)];
  if (v == null) {
    if (!fehlend.has(L)) fehlend.set(L, new Set());
    fehlend.get(L).add(de);
  }
  return v ?? en;
};
const pfad = (L) => (L === 'de' ? '/' : `/${L}/`);
// Links zur Web-App tragen die Sprache der Seite, Deutsch nicht: Die deutsche Seite ist die Vorgabe, keine Wahl (Daria, 08.11.2026)
const spracheParam = (L) => (L === 'de' ? '' : `?sprache=${L}`);
// Die Web-App liegt auf einer eigenen Subdomain (Daria, 15.11.2026). So kommt eine Lücke auf der Website nicht an die Anmeldung.
const APP_URL = 'https://app.kiezcoins.de';
// Vorführmodus der Web-App im Telefon auf /betriebe; lokal zum Testen mit KC_VORFUEHRUNG=http://localhost:<port>
const VORFUEHRUNG_URL = process.env.KC_VORFUEHRUNG || APP_URL;

// App Store (Daria, 09.12.2026): Hinweis nur, wenn die Anfrage aus einem Land kommt, in dem KiezCoins im App Store steht.
// Die Länder stehen in config.appStoreLaender (ISO-Kürzel wie in App Store Connect › Verfügbarkeit). Alles mit
// data-appstore ist erst versteckt; appStoreSkript fragt /api/land nach dem Land und tauscht dann data-ohne-appstore aus.
// Ohne JavaScript oder in anderen Ländern bleibt alles wie bisher. config.appStoreUrl braucht den Ländercode (/de/),
// sonst landet man im US-Store, in dem KiezCoins nicht steht (Fehlerseite, Daria 09.12.2026).
const appStoreAn = () => Boolean(config.appStoreUrl && config.appStoreLaender?.length);
const appStoreSkript = () =>
  appStoreAn()
    ? `<script>
  (function () {
    var laender = ${JSON.stringify(config.appStoreLaender.map((l) => String(l).toUpperCase()))};
    var land = fetch('/api/land', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; });
    var bereit = new Promise(function (ok) {
      if (document.readyState !== 'loading') ok(); else document.addEventListener('DOMContentLoaded', ok);
    });
    Promise.all([land, bereit]).then(function (x) {
      var d = x[0];
      if (!d || laender.indexOf(String(d.land || '').toUpperCase()) < 0) return;
      document.querySelectorAll('[data-appstore]').forEach(function (el) { el.hidden = false; });
      document.querySelectorAll('[data-ohne-appstore]').forEach(function (el) { el.remove(); });
      // Apple zeigt ohne Ländercode nur den US-Store, dort gibt es KiezCoins nicht: Link auf den Store des Landes stellen.
      var cc = String(d.land).toLowerCase();
      document.querySelectorAll('a[href^="https://apps.apple.com/de/"]').forEach(function (a) {
        a.href = a.href.split('apps.apple.com/de/').join('apps.apple.com/' + cc + '/');
      });
      document.querySelectorAll('[data-appstore-drei]').forEach(function (el) { el.classList.remove('zwei'); });
    }).catch(function () {});
  })();
</script>`
    : '';
const ios = (L) => {
  const t = uebersetzer(L);
  // Die Sticker braucht auch die Meldung „Im Browser ausprobieren“, die es in jedem Land gibt
  const store = stickerSkript(t) + (appStoreAn() ? appStoreKarte(t, esc(config.appStoreUrl)) : '');
  return store + (config.testflightUrl
  ? `<div class="card" id="iphone">
  <h3>iPhone</h3>
  <p>${t('Auf dem iPhone läuft KiezCoins über TestFlight, Apples App für Testversionen.', 'On the iPhone, KiezCoins runs via TestFlight, Apple’s app for beta versions.')}</p>
  <a class="button" href="${esc(config.testflightUrl)}">${t('KiezCoins in TestFlight öffnen', 'Open KiezCoins in TestFlight')}</a>
</div>`
  : `<div class="card" id="iphone">
  <h3>iPhone</h3>
  <p>${t('Auf dem iPhone läuft KiezCoins als Web-App in Safari. Auf dem Home-Bildschirm startet sie wie eine App.', 'On the iPhone, KiezCoins runs as a web app in Safari. From the home screen it starts like an app.')}</p>
  <a class="button" href="${APP_URL}/${spracheParam(L)}">${t('KiezCoins öffnen', 'Open KiezCoins')}</a>
  <ol class="steps">
    <li>${t('Diese Seite in <strong>Safari</strong> öffnen und „KiezCoins öffnen“ tippen.', 'Open this page in <strong>Safari</strong> and tap “Open KiezCoins”.')}</li>
    <li>${t('Unten in der Leiste auf das Teilen-Symbol tippen (Quadrat mit Pfeil nach oben).', 'Tap the share icon in the bottom bar (square with an arrow pointing up).')}</li>
    <li>${t('„Zum Home-Bildschirm“ wählen und „Hinzufügen“ tippen.', 'Choose “Add to Home Screen” and tap “Add”.')}</li>
    <li>${t('KiezCoins ab jetzt über das neue Symbol starten und einmal anmelden.', 'From now on, start KiezCoins from the new icon and sign in once.')}</li>
  </ol>
  <p class="klein">${t('Kamera, Fotos und Standort fragt Safari beim ersten Mal ab. Push-Benachrichtigungen gibt es in der Web-App nicht. Updates kommen automatisch beim nächsten Start.', 'Safari asks for camera, photos and location the first time. The web app has no push notifications. Updates arrive automatically on the next start.')}</p>
</div>`).replace('<div class="card" id="iphone">', appStoreAn() ? '<div class="card" id="iphone" data-ohne-appstore>' : '<div class="card" id="iphone">');
};
// Sprachauswahl oben rechts: kleines Menü mit Kürzel, darin die Sprachen in ihrer eigenen Schrift.
// <details> klappt auch ohne JavaScript auf.
// `seite`: Unterseite ohne Sprache, z. B. 'betriebe'; leer für die Startseite
const sprachwahl = (L, seite = '') => {
  const t = uebersetzer(L);
  return `<details class="sprachwahl"><summary aria-label="${t('Sprache', 'Language')}: ${sprachen.find((l) => l.code === L).name}">${L.toUpperCase()}</summary><ul>${sprachen
    .map((l) => `<li><a href="${pfad(l.code)}${seite}" hreflang="${l.code}" lang="${l.code}"${l.rtl ? ' dir="rtl"' : ''}${l.code === L ? ' aria-current="true"' : ''}>${l.name}</a></li>`)
    .join('')}</ul></details>`;
};

// ---------- Spendenaktion der Testphase (Daria, 2026-10-23) ----------
// Als Testperson zählt, wer die Umfrage in der App abgeschickt hat (Funktion `tester_count`, Migration 20261023000200).
// Ziel und Betrag stehen in scripts/download-site.config.json (`testerGoal`, `donationEuro`). Blumen: scripts/site/blumen/,
// zerlegt aus scripts/site/blumen.webp mit scripts/blumen-zerlegen.py.
// Jede Pflanze ist ein eigenes Bild. Sie gleitet beim ersten Sichtkontakt von unten aufs Blatt, als schöbe eine Hand
// sie hin; die Reihenfolge läuft locker von links nach rechts.
const blumenDir = join(siteDir, 'blumen');
const blumen = JSON.parse(readFileSync(join(blumenDir, 'teile.json'), 'utf8'));
const blumenTeile = blumen.teile
  .map((t, i) => {
    const mitte = t.x + t.b / 2;
    const dx = Math.round((50 - mitte) / -6); // links von links, rechts von rechts
    const dreh = ((i % 2 ? 1 : -1) * (2 + (i % 3))).toFixed(1);
    const verzug = i * 85 + (i % 3) * 45;
    return `    <img src="/blumen/${t.datei}?v=${version(readFileSync(join(blumenDir, t.datei)))}" alt="" loading="lazy" decoding="async" style="left:${t.x}%;top:${t.y}%;width:${t.b}%;--dx:${dx}%;--dreh:${dreh}deg;--verzug:${verzug}ms">`;
  })
  .join('\n');
const goal = config.testerGoal ?? 15;
const donation = config.donationEuro ?? 100;
const spenden = `<section class="spenden" id="spenden" aria-labelledby="spenden-titel">
  <div class="spenden-blumen" id="spenden-blumen" role="img" aria-label="Wildblumen: Akelei, Kornblume, Mohn, Nachtkerze, Wiesenknopf und andere">
${blumenTeile}
  </div>
  <div class="spenden-text">
    <h2 id="spenden-titel">Magst Du Blumen? Ich auch!</h2>
    <p>Damit Leipzig blüht, spende ich ${donation}&nbsp;€ an den Ökolöwen, wenn ${goal} Menschen meine App testen und bewerten.</p>
    <p class="spenden-claim"><b>KiezCoins:</b> Von hier. Für den Kiez. Modern.</p>
    <p>Teste die App und hilf uns, das Spendenziel zu erreichen.</p>
    <div class="zaehler" aria-live="polite"><b id="tester-zahl">0</b><span>von ${goal} haben getestet und bewertet</span></div>
    <div class="balken" id="tester-balken" role="progressbar" aria-label="Testpersonen" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="0"><span></span></div>
    <a class="button" href="/#download">Jetzt testen</a>
  </div>
</section>`;

const leute = [
  // Foto statt Zeichnung, freigestellt mit schmalem Rand (Daria, 28.10.2026)
  { foto: 'frau3.webp', w: 446, h: 584, alt: 'Lachende Frau mit Brille', altEn: 'Laughing woman with glasses', text: 'Viel besser als Doomscrolling', en: 'Way better than doomscrolling' },
  { foto: 'mann.webp', w: 558, h: 501, alt: 'Lachender Mann mit Brille', altEn: 'Laughing man with glasses', text: 'Wie GitHub für den Alltag', en: 'Like GitHub for everyday life' },
  { foto: 'frau.webp', w: 484, h: 602, alt: 'Junge Frau in Jacke', altEn: 'Young woman in a jacket', text: 'Schon praktisch', en: 'Pretty handy' },
  { foto: 'mann2.webp', w: 600, h: 442, alt: 'Lachender Mann mit Brille und Anzug', altEn: 'Laughing man with glasses and a suit', text: 'I like the idea', en: 'I like the idea' },
  { foto: 'mann3.webp', w: 652, h: 498, alt: 'Lachender älterer Mann im Jeanshemd', altEn: 'Laughing older man in a denim shirt', text: 'Gemeinsam statt einsam', en: 'Together, not alone' },
  { foto: 'frau4.webp', w: 551, h: 508, alt: 'Lachende Frau mit grauen Locken', altEn: 'Laughing woman with grey curls', text: 'Gut investierte Zeit', en: 'Time well spent' },
  { foto: 'frau5.webp', w: 584, h: 504, alt: 'Junge Frau mit Baskenmütze und Kaffeebecher', altEn: 'Young woman with a beret and a coffee cup', text: 'Ganz fresh auf dem Markt und fast schon Avantgarde', en: 'Fresh on the market and almost avant-garde' },
  { foto: 'frau6.webp', w: 575, h: 495, alt: 'Lachende junge Frau im gelben Pullover', altEn: 'Laughing young woman in a yellow sweater', text: 'Weniger Bullshit, mehr Leben', en: 'Less bullshit, more life' },
];

const startseite = (L) => {
  const t = uebersetzer(L);
  const P = L === 'de' ? '' : '/';
  const rtl = sprachen.find((l) => l.code === L).rtl;
  return `<!doctype html>
<html lang="${L}"${rtl ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#EDEBE2">
<title>KiezCoins – ${t('Kleine Challenges für mehr echte Gemeinschaft', 'Small challenges for more real community')}</title>
<meta name="description" content="${t('Kennst Du das? Irgendwas muss erledigt werden, doch wer in Gottes Namen soll das machen? KiezCoins bietet ein Interface, um Arbeit besser zu verteilen - zu Hause oder im Kiez. Zusammen sind wir stärker, gesünder, glücklicher, wohlhabender und bekommen sogar mehr gebacken!', 'Sound familiar? Something needs doing, but who on earth is going to do it? KiezCoins gives you an interface to share work better – at home or in your neighborhood. Together we’re stronger, healthier, happier, wealthier and we even get more done!')}">
<link rel="icon" href="${P}favicon.png">
<link rel="canonical" href="https://kiezcoins.de${pfad(L)}">
${sprachen.map((l) => `<link rel="alternate" hreflang="${l.code}" href="https://kiezcoins.de${pfad(l.code)}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="https://kiezcoins.de/">
<link rel="preload" href="${P}fonts/SpaceGrotesk_400Regular.ttf" as="font" type="font/ttf" crossorigin>
<link rel="stylesheet" href="${P}seite.css?v=${version(seiteCss)}">
<script>document.documentElement.classList.add('js')</script>
</head>
<body>
${filterDefs}
<div class="fx-spur" aria-hidden="true"></div>
<div class="wrap">
<header class="top">
  <a class="brand" href="${L === 'de' ? './' : pfad(L)}" aria-label="${t('KiezCoins, Startseite', 'KiezCoins, home')}">${sized(logoSeite, 48)}<span class="marke" lang="en">The Truly Prosocial App</span></a>
  <nav class="top-links"><a class="top-link is-haupt" href="#download"><span class="lang">${t('Testversion laden', 'Get the beta')}</span><span class="kurz">${t('Testen', 'Try it')}</span></a>${sprachwahl(L)}</nav>
</header>

<main>
<section class="hero" id="prototyp-bereich">
  <div class="hero-text">
    <h1>${t('Kleine Challenges für mehr echte Gemeinschaft', 'Small challenges for more real community')}</h1>
    <p class="lede">${t('Kennst Du den Spruch „Tue Gutes und rede darüber“? Und hier ist Space dafür, weil wir alle so ein bisschen voneinander lernen. Angeben und freundschaftlicher Wettbewerb sind Teil des Games!', 'Know the saying “Do good and talk about it”? This is the space for it, because we all learn a little from each other. Showing off and friendly competition are part of the game!')}</p>
  </div>
  <div class="steuerung">
  <div class="rolle" id="rolle" role="radiogroup" aria-label="${t('Ort im Prototyp', 'Place in the prototype')}">
    <span class="szenario-mark" aria-hidden="true"></span>
    <button type="button" role="radio" aria-checked="false" data-rolle="ich" aria-controls="prototyp">${t('Nur ich', 'Just me')}</button>
    <button type="button" role="radio" aria-checked="false" data-rolle="gruppe" aria-controls="prototyp">${t('Meine Gruppen', 'My groups')}</button>
    <button type="button" role="radio" aria-checked="true" data-rolle="kiez" aria-controls="prototyp">${t('Mein Kiez', 'My neighborhood')}</button>
    <button type="button" role="radio" aria-checked="false" data-rolle="ueberall" aria-controls="prototyp">${t('Überall', 'Everywhere')}</button>
  </div>
  <div class="szenarien" id="szenarien" aria-label="${t('Prototyp steuern', 'Control the prototype')}">
    <span class="szenario-mark" aria-hidden="true"></span>
    <button type="button" data-szenario="bild" aria-pressed="false" aria-controls="prototyp"><b>${t('Nur ein Bild', 'Just a photo')}</b><i>${t('Bild', 'Photo')}</i><span>${t('Teile mit Deinen Nachbar:innen besondere Momente, Orte oder Buchempfehlungen.', 'Share special moments, places or book tips with your neighbors.')}</span></button>
    <button type="button" data-szenario="me" aria-pressed="false" aria-controls="prototyp"><b>Me-Challenge</b><i>Me-Challenge</i><span>${t('How do you feel today? Teile einen Life-Hack oder ein besonders kinder- und budgetfreundliches Rezept. Oder fordere Dich selbst heraus und tue etwas richtig Nettes für Mensch oder Tier. Angeben und freundschaftlicher Wettbewerb sind gewollt!', 'How do you feel today? Share a life hack or an especially kid- and budget-friendly recipe. Or challenge yourself and do something really nice for people or animals. Showing off and friendly competition are welcome!')}</span></button>
    <button type="button" data-szenario="we" aria-pressed="false" aria-controls="prototyp"><b>We-Challenge</b><i>We-Challenge</i><span>${t('Dir ist etwas aufgefallen, was getan werden müsste, was Du aber nicht selbst tun kannst? Poste eine We-Challenge in Deinem Kiez, setze eine Belohnung aus und lehn Dich erst mal zurück. Wir sind gespannt, was sich so alles bewegen lässt!', 'Noticed something that needs doing, but you can’t do it yourself? Post a We-Challenge in your neighborhood, set a reward and sit back for a while. We’re curious how much we can get moving!')}</span></button>
    <button type="button" data-szenario="feed" aria-pressed="false" aria-controls="prototyp"><b>Feed</b><i>Feed</i><span>${t('Wie in jedem sozialen Netzwerk: sehen, was andere Menschen so posten. Hol Dir Inspiration, Tipps, Life Hacks & Satisfaction über erledigte Challenges.', 'Like any social network: see what other people post. Get inspiration, tips, life hacks & satisfaction from completed challenges.')}</span></button>
  </div>
  <div class="szenario-info" id="szenario-info" aria-hidden="true">
  <h2 class="szenario-titel" id="szenario-titel">${t('Das ist der Feed Deines Kiezes', 'This is your neighborhood’s feed')}</h2>
  <p class="szenario-text" id="szenario-text">${t('How do you feel today? Teile einen Life-Hack oder ein besonders kinder- und budgetfreundliches Rezept. Oder fordere Dich selbst heraus und tue etwas richtig Nettes für Mensch oder Tier. Angeben und freundschaftlicher Wettbewerb sind gewollt!', 'How do you feel today? Share a life hack or an especially kid- and budget-friendly recipe. Or challenge yourself and do something really nice for people or animals. Showing off and friendly competition are welcome!')}</p>
  </div>
  </div>
  <div class="phone-spalte">
  <div class="phone" id="prototyp" role="region" aria-label="${t('Klickbarer Prototyp der App KiezCoins', 'Clickable prototype of the KiezCoins app')}">
    <div class="p-screen"></div>
  </div>
  <p class="hinweis">${t('Das Telefon ist klickbar. Alle Daten darin sind Beispiele.', 'The phone is clickable. All data in it are examples.')}</p>
  </div>
</section>
</main>
</div>

<section class="mehr" aria-labelledby="mehr-titel">
  <div class="wrap">
    <h2 id="mehr-titel">${t('Kann die App noch mehr?', 'Can the app do more?')}</h2>
    <p>${t('Klar. Tipp auf eine Karte und probier es aus.', 'Sure. Tap a card and try it out.')}</p>
    <div class="mehr-karten">
      <div class="mehr-karte mehr-karte-fest" data-mehr="rangliste" style="--c:var(--lila)">
        <span class="mehr-icon">${sized(kt('crown', M.ink), 26)}</span>
        <b>${t('Rangliste in der Gruppe', 'Leaderboard in your group')}</b>
        <ol class="mehr-buehne mehr-rang" aria-hidden="true">
          <li data-rang="peter" style="--a:#FFAD7E"><span class="mehr-avatar">P</span><span>Peter</span><b>18</b></li>
          <li data-rang="lena" style="--a:#FFB2E5"><span class="mehr-avatar">L</span><span>Lena</span><b>14</b></li>
          <li data-rang="du" class="is-ich" style="--a:#7E94FF"><span class="mehr-avatar">${t('D', 'Y')}</span><span>${t('Du', 'You')}</span><b>12</b></li>
        </ol>
        <button type="button" class="mehr-aktion">${t('Aufgabe erledigt?', 'Task done?')}</button>
        <span class="mehr-status" aria-live="polite">${t('Du magst es kompetitiv? Jede erledigte Aufgabe bringt Dich nach oben.', 'Like it competitive? Every task you get done moves you up.')}</span>
      </div>
      <button type="button" class="mehr-karte" data-mehr="freunde" style="--c:var(--lila)">
        <span class="mehr-icon">${sized(kt('friends', M.ink), 28)}</span>
        <b>${t('Freunde hinzufügen', 'Add friends')}</b>
        <span class="mehr-buehne mehr-freunde" aria-hidden="true">
          <span class="mehr-avatar" style="--a:#FFB2E5">L</span><span class="mehr-avatar" style="--a:#FFAD7E">P</span><span class="mehr-avatar" style="--a:#93F4A7">M</span>
        </span>
        <span class="mehr-status" aria-live="polite">${t('Tipp und füg Lena hinzu.', 'Tap to add Lena.')}</span>
      </button>
      <button type="button" class="mehr-karte" data-mehr="nachrichten" style="--c:var(--lila)">
        <span class="mehr-icon">${sized(kt('message', M.ink), 26)}</span>
        <b>${t('Nachrichten an Freunde senden', 'Send messages to friends')}</b>
        <span class="mehr-buehne mehr-chat" aria-hidden="true"></span>
        <span class="mehr-status" aria-live="polite">${t('Tipp und schreib Lena.', 'Tap to text Lena.')}</span>
      </button>
      <!-- Zweite Reihe (Daria, 2026-11-30: „Dann sollten wir das auf der Seite eintragen“): Stapel in der Routine (#666) mit
           Abhaken nach 8 Sekunden (#669), Konten wechseln (#663), Kiez bei Nacht (#650). Senf wie Routine in der Leiste. -->
      <button type="button" class="mehr-karte" data-mehr="stapel" style="--c:var(--senf)">
        <span class="mehr-icon">${sized(kt('calendar', M.ink), 26)}</span>
        <b>${t('To-dos im Stapel', 'To-dos in batches')}</b>
        <span class="mehr-buehne mehr-stapel" aria-hidden="true">
          <span class="mehr-stapel-kopf"><i></i>${t('Umzug', 'Moving')}<small>3</small></span>
          <span class="mehr-zettel" data-z="0"><small>${t('Morgen bis 18:00', 'Tomorrow by 6 pm')}</small>${t('Strom ummelden', 'Transfer electricity')}<span class="mehr-zettel-spur"></span></span>
          <span class="mehr-zettel" data-z="1"><small>${t('Irgendwann', 'Someday')}</small>${t('Kartons besorgen', 'Get boxes')}<span class="mehr-zettel-spur"></span></span>
          <span class="mehr-zettel" data-z="2"><small>${t('Do. um 10:00', 'Thu at 10 am')}</small>${t('Schlüssel übergeben', 'Hand over keys')}<span class="mehr-zettel-spur"></span></span>
        </span>
        <span class="mehr-status" aria-live="polite">${t('Einmalige Aufgaben, mit Frist oder für irgendwann. Tipp, wenn eine erledigt ist.', 'One-off tasks, with a deadline or for someday. Tap when one is done.')}</span>
      </button>
      <button type="button" class="mehr-karte" data-mehr="konten" style="--c:var(--senf)">
        <span class="mehr-icon mehr-icon-konten"><span style="--a:#BBBCFF">D</span><span style="--a:#C0DE71">H</span></span>
        <b>${t('Zwischen Konten wechseln', 'Switch between accounts')}</b>
        <span class="mehr-buehne mehr-konten" aria-hidden="true">
          <span class="mehr-push"><b>${t('Du, privat', 'You, personal')}:</b> ${t('Lena hat geantwortet.', 'Lena replied.')}</span>
          <ol class="mehr-rang">
            <li data-konto="du" class="is-ich"><span class="mehr-avatar" style="--a:#BBBCFF">${t('D', 'Y')}</span><span>${t('Du, privat', 'You, personal')}</span></li>
            <li data-konto="hof"><span class="mehr-avatar" style="--a:#C0DE71">H</span><span>${t('Hofgarten e. V.', 'Courtyard Garden Club')}</span></li>
          </ol>
        </span>
        <span class="mehr-status" aria-live="polite">${t('Privat und Verein auf einem Gerät. Tipp zum Wechseln.', 'Personal and club on one device. Tap to switch.')}</span>
      </button>
      <button type="button" class="mehr-karte" data-mehr="nacht" style="--c:var(--senf)">
        <span class="mehr-icon">${sized(kt('look', M.ink), 26)}</span>
        <b>${t('Hell oder dunkel', 'Light or dark')}</b>
        <span class="mehr-buehne mehr-nacht" aria-hidden="true">
          <span class="mehr-schalter"><i class="is-an">${t('Hell', 'Light')}</i><i>${t('Dunkel', 'Dark')}</i><i>${t('Wie das Gerät', 'Like the device')}</i></span>
          <span class="mehr-zettel"><small>${t('Sa., 12.12.', 'Sat, Dec 12')}</small>${t('Plätzchen backen', 'Bake cookies')}</span>
        </span>
        <span class="mehr-status" aria-live="polite">${t('Kiez gibt es jetzt auch bei Nacht. Tipp und mach das Licht aus.', 'Kiez now comes in a night version too. Tap to turn off the lights.')}</span>
      </button>
    </div>
  </div>
</section>

<section class="leute" aria-labelledby="leute-titel">
  <div class="wrap">
    <h2 id="leute-titel">${t('KiezCoins passt zwischen Briefkasten und Fahrradkeller.', 'KiezCoins fits between the mailbox and the bike cellar.')}</h2>
    <p>${t('Aufgaben, die sonst liegen bleiben, erledigt jemand safe - als wäre es ein Spiel', 'Tasks that would otherwise pile up get done for sure – as if it were a game')}</p>
    <div class="szene">
${leute.map((l) => `      <div class="person" tabindex="0"><svg class="ruf" viewBox="0 0 40 40" aria-hidden="true"><path d="M14 14a10 10 0 0 1 12 0"/><path d="M9 8a17 17 0 0 1 22 0"/><path d="M22 22l8 -3"/><path d="M20 26l9 2"/></svg><p class="blase">${esc(t(l.text, l.en))}</p>${l.foto ? `<img class="figur figur-foto" src="${P}leute/${l.foto}?v=${version(readFileSync(join(siteDir, 'leute', l.foto)))}" alt="${esc(t(l.alt, l.altEn))}" width="${l.w}" height="${l.h}" loading="lazy" decoding="async">` : l.figur}</div>`).join('\n')}
    </div>
  </div>
</section>

<!-- Texte von Daria (29.10.2026) -->
<section class="wechsel" aria-labelledby="wechsel-titel">
  <div class="wrap">
    <h2 id="wechsel-titel">${t('Wieso Du einen Wechsel erwägen solltest:', 'Why you should consider switching:')}</h2>
    <ul class="wechsel-liste">
      <li>${t('Drin ist, was drauf steht - ein pro-soziales Netzwerk', 'What it says on the tin – a pro-social network')}</li>
      <li>${t('Dich suchtartig an die App zu ketten - sowas machen wir nicht.', 'Chaining you to the app like an addiction – we don’t do that.')}</li>
      <li>${t('Wir tolerieren keine Hassrede oder Inhalte, die Erkrankungen wie Bulimie fördern oder aus solchen Kapital schlagen.', 'We don’t tolerate hate speech or content that promotes illnesses like bulimia or profits from them.')}</li>
      <li>${t('Deine Konto- und Inhaltsdaten liegen auf Servern in der EU: und hier bleiben sie auch.', 'Your account and content data are stored on servers in the EU – and that’s where they stay.')}</li>
      <li>${t('Wir verkaufen Deine Daten nicht und nutzen sie nicht zu Trainingszwecken für die KI.', 'We don’t sell your data and don’t use it to train AI.')}</li>
      <li>${t('KiezCoins zeigt (noch) keine Werbung - wir können nicht ganz so weit in die Zukunft schauen, doch fürs Erste bleibt es so.', 'KiezCoins shows no ads (yet) – we can’t see that far into the future, but for now it stays that way.')}</li>
      <li>${t('Dein Feed sortiert nach Nähe und Zeit.', 'Your feed is sorted by proximity and time.')}</li>
      <li>${t('Die Idee hinter der App: Selbstorganisation, Vernetzung und Synergieeffekte - wir fördern keine Parallelrealität.', 'The idea behind the app: self-organization, connection and synergies – we don’t foster a parallel reality.')}</li>
      <li>${t('Du entscheidest: nutze die App für Dich, in Gruppen, im Kiez, landesweit - oder alles davon.', 'You decide: use the app for yourself, in groups, in your neighborhood, nationwide – or all of it.')}</li>
    </ul>
  </div>
</section>

<section class="download" id="download" aria-labelledby="download-titel">
  <div class="wrap">
    <h2 id="download-titel">${t('Überzeugt? Oder zumindest neugierig?', 'Convinced? Or at least curious?')}</h2>
    <p>${t('KiezCoins ist in der Testphase. Android lädt die App direkt, das iPhone nutzt die Web-App.', 'KiezCoins is in beta. Android downloads the app directly, the iPhone uses the web app.')}</p>
    <div class="karten">
      <div class="card" id="android">
        <h3>Android</h3>
        <p>${t('Auf Android lädst Du KiezCoins als App direkt hier herunter, ohne Google Play.', 'On Android, you download KiezCoins as an app right here, without Google Play.')}</p>
        <form method="post" action="${esc(config.functionUrl)}">
          <p class="error" id="fehler" hidden></p>
          <button type="submit">${t('App herunterladen', 'Download the app')}</button>
        </form>
        <ol class="steps">
          <li>${t('„App herunterladen“ tippen.', 'Tap “Download the app”.')}</li>
          <li>${t('Die Datei <em>kiez-coins.apk</em> öffnen, wenn der Download fertig ist.', 'Open the file <em>kiez-coins.apk</em> when the download is finished.')}</li>
          <li>${t('Android fragt, ob Dein Browser Apps installieren darf. Erlauben und „Installieren“ tippen.', 'Android asks whether your browser may install apps. Allow it and tap “Install”.')}</li>${L === 'de' ? '' : `
          <li>${t('Nach der Installation {link}. So startet die App in der Sprache dieser Seite.', 'After installing, {link}. This way the app starts in the language of this page.').replace('{link}', `<a href="kiezcoins:///?sprache=${L}">${t('KiezCoins hier öffnen', 'open KiezCoins here')}</a>`)}</li>`}
          <li>${t('Für ein Update lädst Du die neue Datei hier herunter und installierst sie genauso. Deine Daten bleiben erhalten.', 'To update, download the new file here and install it the same way. Your data stays.')}</li>
        </ol>
        <p class="klein">${t('Ohne Google-Dienste, etwa mit LineageOS, läuft KiezCoins genauso. Nur Push-Benachrichtigungen kommen über Google und brauchen dort microG. Sobald die App im Play Store ist, gibt es sie auch im Aurora Store.', 'Without Google services, for example on LineageOS, KiezCoins works just the same. Only push notifications go through Google and need microG there. Once the app is in the Play Store, you can also get it from the Aurora Store.')}</p>
      </div>
      ${ios(L)}${appStoreSkript()}
      <div class="card" id="browser">
        <h3>${t('Im Browser', 'In the browser')}</h3>
        <p>${t('Ohne Installation und direkt im Browser. Teste die App ohne ein Konto oder lege ein Konto an - wie es Dir besser gefällt.', 'No installation, right in the browser. Try the app without an account or create one – whichever you prefer.')}</p>
        <a class="button" href="${APP_URL}/${spracheParam(L)}">${t('Direkt im Browser ausprobieren', 'Try it right in the browser')}</a>
      </div>
    </div>
    <!-- Schaufenster für Läden, Vereine und Clubs: Knopf zu kiezcoins.de/schaufenster mit kleiner Vorschau (Daria, 11.11.2026) -->
    <div class="laden-werben">
      <div class="lw-text">
        <h3>${t('Du hast einen Laden, ein Café oder einen Verein?', 'Do you run a shop, a café or a club?')}</h3>
        <p>${t('Mit einem Schaufenster zeigst Du Deinem Kiez, was bei Dir los ist: neue Posts, Termine und Öffnungszeiten. Nachbar:innen speichern Deine Termine mit einem Tipp.', 'With a shop window you show your neighborhood what’s going on at your place: new posts, events and opening hours. Neighbors save your events with one tap.')}</p>
        <!-- Zur Seite für Cafés und Läden (Maria Arkadieff, 26.12.2026: „Die Startseite muss zur Café Splashseite an einer
             entsprechenden Stelle weiterleiten“); dort steht „Jetzt einrichten“ mit den Voreinstellungen für Geschäfte -->
        <a class="button" href="/${L === 'de' ? 'de/cafes-und-laeden' : 'en/cafes-and-shops'}">${t('Mehr für Cafés und Läden', 'More for cafés and shops')}</a>
        <!-- Seite mit allen Funktionen für Betriebe (Daria, 18.11.2026) -->
        <p class="lw-mehr"><a href="${pfad(L)}betriebe">${t('Alle Funktionen für Betriebe ansehen', 'See all features for businesses')}</a></p>
      </div>
      <figure class="lw-vorschau" aria-label="${t('Vorschau: So sieht ein Schaufenster aus', 'Preview: this is what a shop window looks like')}">
        <div class="lw-fenster" aria-hidden="true">
          <div class="lw-cover"><span class="lw-markise"></span></div>
          <div class="lw-wer"><span class="lw-logo">K</span><b>${t('Café Kiezliebe', 'Café Kiezliebe')}</b></div>
          <p class="lw-klein">${t('Neukölln · Mo–Sa 8–18 Uhr', 'Neukölln · Mon–Sat 8 am–6 pm')}</p>
          <div class="lw-eintrag">
            <span class="lw-art lw-termin">${t('Termin', 'Event')}</span>
            <b>${t('Flohmarkt im Hof', 'Flea market in the courtyard')}</b>
            <span class="lw-klein">${t('Sa, 14 Uhr', 'Sat, 2 pm')}</span>
            <span class="lw-speichern">${t('Speichern', 'Save')}</span>
          </div>
          <div class="lw-eintrag">
            <span class="lw-art">${t('Post', 'Post')}</span>
            <b>${t('Frischer Zimtkuchen ist da!', 'Fresh cinnamon cake is here!')}</b>
          </div>
        </div>
        <figcaption>${t('Beispiel', 'Example')}</figcaption>
      </figure>
    </div>
    <!-- Finanzierung kurz, mit Link auf die ganze Seite (Daria, 08.11.2026) -->
    <div class="finanzierung-kurz">
      <h3>${t('So finanziert sich KiezCoins', 'How KiezCoins is funded')}</h3>
      <p>${t('Im Moment erzielt KiezCoins keine Gewinne. In Zukunft decken die Einnahmen zuerst die Fixkosten. Der Gewinn verteilt sich dann auf das Team (30 %) und die Community (70 %).', 'KiezCoins doesn’t make a profit at the moment. In future, the income will first cover the fixed costs. The profit is then shared between the team (30 %) and the community (70 %).')}</p>
      <div class="fk-balken" aria-hidden="true"><span></span><span></span></div>
      <a href="${finanzPfad(L === 'de' ? 'de' : 'en')}">${t('Zur ganzen Rechnung', 'See the full calculation')}</a>
    </div>
    <footer>
      <a href="${P}impressum.html">${t('Impressum', 'Legal notice')}</a>
      <a href="${P}datenschutz.html">${t('Datenschutz', 'Privacy')}</a>
      <a href="${P}nutzungsbedingungen.html">${t('Nutzungsbedingungen', 'Terms of use')}</a>
      <a href="${P}community-regeln.html">${t('Community-Regeln', 'Community rules')}</a>
      <a href="/${L === 'de' ? 'de' : 'en'}/faq">${t('Fragen und Antworten', 'Questions and answers')}</a>
      <a href="/${L === 'de' ? 'de' : 'en'}/crossposting">${t('Kostenlos weiterposten', 'Free cross-posting')}</a>
      <a href="/${L === 'de' ? 'de/cafes-und-laeden' : 'en/cafes-and-shops'}">${t('Für Cafés und Läden', 'For cafés and shops')}</a>
      <a href="/co-founder">${t('Co-Founder:in gesucht', 'Co-founder wanted')}</a>
      <a href="https://waldentdeckenberlin.org/voll-der-mist/" rel="noopener">${t('Bildquellen', 'Photo credits')}</a>
    </footer>
  </div>
</section>

<button type="button" class="kater-kopf" id="kater-kopf" aria-haspopup="dialog" aria-controls="kater" aria-label="Cat The Käptn">
  <img src="${P}kater/kopf.png?v=${version(readFileSync(join(siteDir, 'kater', 'kopf.png')))}" alt="" width="240" height="162">
</button>
<div class="kater" id="kater" role="dialog" aria-modal="true" aria-label="Cat The Käptn" hidden>
  <div class="kater-buehne">
    <p class="blase kater-blase">Love to get stuff done.</p>
    <img class="kater-bild" src="${P}kater/kater.png" alt="${t('Cat The Käptn mit Sonnenbrille, Schürze und Besen', 'Cat The Käptn with sunglasses, apron and broom')}" width="560" height="698">
    <div class="kater-wege">
      <button type="button" data-kater="oben">${t('Nach oben', 'Back to top')}</button>
      <button type="button" data-kater="download">${t('Zum Download', 'To the download')}</button>
      <a class="kater-hallo-link" href="/kater">${t('Hallo sagen', 'Say hi')}</a>
    </div>
  </div>
</div>

${appStoreMeldung(t, `${APP_URL}/${spracheParam(L)}`, appStoreAn() ? esc(config.appStoreUrl) : '', { frei: '.hero' })}
${L === 'de' || L === 'en' ? `<!-- Pille für den geschlossenen Test bei Google Play (Daria, 03.12.2026): schwebt unten links, lässt sich mit Finger oder Maus
     verschieben. Ein Tipp ohne Verschieben öffnet /de/support-by-testing. Außen die Knopfform als Linie auf hellem Grund, darin die Frage
     und der Hauptknopf (gefüllt in Tinte). Die ganze Pille ist ein Link, der Knopf darin ist nur Optik. -->
<a class="play-pille" id="play-pille" href="/${L}/support-by-testing"><span class="frage">${t('Hast Du ein Android-Handy?', 'Got an Android phone?')}</span><span class="primaer">${t('Hilf uns in den Play Store!', 'Help us into the Play Store!')}</span></a>
<script>
  (function () {
    var p = document.getElementById('play-pille');
    if (!p || !window.PointerEvent) return;
    var start = null, verschoben = false;
    function klemmen(x, y) {
      var r = p.getBoundingClientRect();
      return [Math.max(8, Math.min(innerWidth - r.width - 8, x)), Math.max(8, Math.min(innerHeight - r.height - 8, y))];
    }
    p.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      var r = p.getBoundingClientRect();
      start = { x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top };
      verschoben = false;
    });
    addEventListener('pointermove', function (e) {
      if (!start) return;
      if (!verschoben && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
      if (!verschoben) { verschoben = true; p.classList.add('is-gezogen'); try { p.setPointerCapture(e.pointerId); } catch (f) {} }
      var xy = klemmen(e.clientX - start.dx, e.clientY - start.dy);
      p.style.left = xy[0] + 'px'; p.style.top = xy[1] + 'px'; p.style.bottom = 'auto'; p.style.right = 'auto'; p.style.margin = '0';
      e.preventDefault();
    }, { passive: false });
    function ende() { if (!start) return; start = null; p.classList.remove('is-gezogen'); }
    addEventListener('pointerup', ende);
    addEventListener('pointercancel', ende);
    // Nach dem Verschieben öffnet sich die Seite nicht
    p.addEventListener('click', function (e) { if (verschoben) { e.preventDefault(); verschoben = false; } });
    p.addEventListener('dragstart', function (e) { e.preventDefault(); });
    addEventListener('resize', function () {
      if (!p.style.top) return;
      var xy = klemmen(parseFloat(p.style.left), parseFloat(p.style.top));
      p.style.left = xy[0] + 'px'; p.style.top = xy[1] + 'px';
    });
  })();
</script>
` : ''}
<!-- Ab „Kann die App noch mehr?“ schwebt „Testen“ unten rechts und wackelt ab und zu (Daria, 29.10.2026). Am Download verschwindet es. -->
<!-- Seit 03.12.2026 ein Fan (Daria: „Hier APK, Web oder Apple Link“): Der Knopf öffnet die Wege, offen zieht sich die Form des
     zweitrangigen Knopfs nach oben wie Fan.tsx in der App, unten „Auswahl zumachen ×“. Ohne JavaScript springt er zum Download.
     iPhone über TestFlight steht da, wenn testflightUrl gesetzt ist, sonst ausgegraut „App Store (bald verfügbar)“.
     In Ländern mit KiezCoins im App Store ersetzt „iPhone im App Store“ diesen Eintrag (appStoreSkript). -->
<a class="testen-schwebend" href="#download" tabindex="-1" aria-hidden="true" aria-haspopup="menu" aria-expanded="false" aria-controls="testen-fan"><span class="lang">${t('Testversion laden', 'Get the beta')}</span><span class="kurz">${t('Testen', 'Try it')}</span></a>
<div class="testen-fan" id="testen-fan" role="menu" hidden>
  <form method="post" action="${esc(config.functionUrl)}"><button type="submit" role="menuitem">${t('Android-App (APK)', 'Android app (APK)')}</button></form>
  <a role="menuitem" href="${APP_URL}/${spracheParam(L)}">${t('Web-App im Browser', 'Web app in the browser')}</a>${appStoreAn() ? `
  <a role="menuitem" href="${esc(config.appStoreUrl)}" data-appstore hidden>${t('iPhone im App Store', 'iPhone on the App Store')}</a>` : ''}${config.testflightUrl ? `
  <a role="menuitem" href="${esc(config.testflightUrl)}"${appStoreAn() ? ' data-ohne-appstore' : ''}>${t('iPhone über TestFlight', 'iPhone via TestFlight')}</a>` : `
  <span role="menuitem" aria-disabled="true" class="ist-bald"${appStoreAn() ? ' data-ohne-appstore' : ''}>${t('App Store (bald verfügbar)', 'App Store (coming soon)')}</span>`}
  <button type="button" class="testen-fan-zu" aria-expanded="true">${t('Auswahl zumachen', 'Close selection')}<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
</div>
<script>
  (function () {
    var knopf = document.querySelector('.testen-schwebend');
    var mehr = document.querySelector('.mehr');
    var ziel = document.getElementById('download');
    if (!knopf || !mehr || !ziel) return;
    function pruefen() {
      var h = window.innerHeight;
      var ab = mehr.getBoundingClientRect().top < h * 0.8;
      var dl = ziel.getBoundingClientRect();
      var amZiel = dl.top < h * 0.9 && dl.bottom > 0;
      var zeigen = ab && !amZiel;
      knopf.classList.toggle('is-da', zeigen);
      knopf.setAttribute('aria-hidden', String(!zeigen));
      knopf.tabIndex = zeigen ? 0 : -1;
      if (!zeigen) zu();
    }
    var fan = document.getElementById('testen-fan');
    function zu() {
      if (fan.hidden) return;
      fan.hidden = true; knopf.hidden = false; knopf.setAttribute('aria-expanded', 'false');
    }
    knopf.addEventListener('click', function (e) {
      e.preventDefault();
      fan.hidden = false; knopf.hidden = true; knopf.setAttribute('aria-expanded', 'true');
      fan.querySelector('[role="menuitem"]').focus();
    });
    fan.querySelector('.testen-fan-zu').addEventListener('click', function () { zu(); knopf.focus(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !fan.hidden) { zu(); knopf.focus(); } });
    document.addEventListener('pointerdown', function (e) { if (!fan.hidden && !fan.contains(e.target)) zu(); });
    addEventListener('scroll', pruefen, { passive: true });
    addEventListener('resize', pruefen);
    pruefen();
  })();
</script>

<script src="${P}prototyp/daten.js?v=${version(datenJs)}"></script>
${woerter[L] ? `<script>window.KC_T = ${JSON.stringify(woerter[L]).replace(/</g, '\\u003c')};</script>` : ''}
<script src="${P}prototyp/app.js?v=${version(appJs)}"></script>
<script>
  // Die App übernimmt die Sprache der Website (Daria, 08.11.2026): Fremdsprachige Seiten merken sich ihre Sprache,
  // Deutsch nur bei ausdrücklicher Wahl im Sprachmenü. Die Web-App liest kc_website_sprache beim ersten Start.
  function merkeSprache(l) { try { localStorage.setItem('kc_website_sprache', l); } catch (e) {} }
  if ('${L}' !== 'de') merkeSprache('${L}');
  document.querySelectorAll('.sprachwahl a[hreflang]').forEach(function (a) { a.addEventListener('click', function () { merkeSprache(a.getAttribute('hreflang')); }); });
  // Sprachmenü schließt beim Tipp daneben und mit Escape
  var sprache = document.querySelector('.sprachwahl');
  document.addEventListener('click', function (e) { if (sprache.open && !sprache.contains(e.target)) sprache.open = false; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sprache.open) { sprache.open = false; sprache.querySelector('summary').focus(); } });
  // Fehler vom Download zeigen
  var f = new URLSearchParams(location.search).get('fehler');
  var t = { passwort: '${t('Der Einladungscode stimmt nicht.', 'The invitation code is not correct.')}', datei: '${t('Die App-Datei fehlt gerade. Versuche es später noch mal.', 'The app file is missing right now. Please try again later.')}', technik: '${t('Der Download ist gerade nicht eingerichtet.', 'The download is not set up right now.')}', grenze: '${t('Gerade kamen zu viele Downloads auf einmal. Du kannst die App in {n} Minuten wieder herunterladen.', 'Too many downloads arrived at once just now. You can download the app again in {n} minutes.')}' }[f];
  // Aufrufgrenze der Edge Function download (2026-12-28): Wartezeit in Minuten, nur Ziffern
  if (t && f === 'grenze') {
    var n = Math.max(1, parseInt(new URLSearchParams(location.search).get('minuten') || '10', 10) || 10);
    t = n === 1 ? '${t('Gerade kamen zu viele Downloads auf einmal. Du kannst die App in einer Minute wieder herunterladen.', 'Too many downloads arrived at once just now. You can download the app again in a minute.')}' : t.replace('{n}', String(n));
  }
  if (t) { var e = document.getElementById('fehler'); e.textContent = t; e.hidden = false; document.getElementById('download').scrollIntoView(); }
  // Sprechblasen erscheinen, sobald die Leute im Bild sind. Tipp auf eine Figur lässt sie wackeln.
  var leute = document.querySelector('.leute');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { leute.classList.add('is-seen'); io.disconnect(); } }, { threshold: 0.2 });
    io.observe(leute);
  } else leute.classList.add('is-seen');
  // Kater: Kopf schaut links herein, Klick zeigt den ganzen Kater mit zwei Wegen
  var kopf = document.getElementById('kater-kopf');
  var kater = document.getElementById('kater');
  function katerZu(weiter) {
    kater.classList.remove('is-open');
    kopf.classList.remove('is-weg');
    setTimeout(function () { kater.hidden = true; if (weiter) weiter(); else kopf.focus(); }, 380);
  }
  kopf.addEventListener('click', function () {
    kater.hidden = false;
    kopf.classList.add('is-weg');
    void kater.offsetWidth;
    kater.classList.add('is-open');
    kater.querySelector('[data-kater]').focus({ preventScroll: true });
  });
  kater.addEventListener('click', function (e) {
    var b = e.target.closest('[data-kater]');
    if (b) {
      var ziel = b.dataset.kater === 'oben' ? document.body : document.getElementById('download');
      return katerZu(function () { ziel.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
    }
    if (!e.target.closest('.kater-bild, .kater-blase')) katerZu();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !kater.hidden) katerZu(); });
  // Die Leute sagen nur etwas bei Hover, Fokus oder Tipp. Ab und zu ruft eine Person, damit man mit der Maus hingeht (Daria, 28.10.2026).
  var personen = [].slice.call(leute.querySelectorAll('.person'));
  leute.addEventListener('click', function (e) {
    var p = e.target.closest('.person');
    if (!p) return;
    var an = !p.classList.contains('is-on');
    personen.forEach(function (x) { x.classList.remove('is-on'); });
    if (an) p.classList.add('is-on');
    var fig = p.querySelector('.figur');
    fig.classList.remove('is-wave'); void fig.getBoundingClientRect(); fig.classList.add('is-wave');
  });
  leute.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('person')) { e.preventDefault(); e.target.click(); }
  });
  // Telefon: Die Person in der Bildschirmmitte ist größer und sagt ihren Satz (Daria, 29.10.2026)
  var schmal = matchMedia('(max-width: 640px)');
  var mitteTick = false, mitteP = null;
  function mitte() {
    mitteTick = false;
    var best = null;
    if (schmal.matches) {
      var m = innerHeight * 0.5, abstand = Infinity;
      var lagen = personen.map(function (x) { return x.getBoundingClientRect(); });
      lagen.forEach(function (r, i) {
        if (r.bottom < 0 || r.top > innerHeight) return;
        var d = Math.abs(r.top + r.height / 2 - m);
        if (d < abstand) { abstand = d; best = personen[i]; }
      });
    }
    if (best === mitteP) return;
    if (mitteP) mitteP.classList.remove('is-mitte');
    if (best) best.classList.add('is-mitte');
    mitteP = best;
  }
  addEventListener('scroll', function () { if (!mitteTick) { mitteTick = true; requestAnimationFrame(mitte); } }, { passive: true });
  addEventListener('resize', mitte);
  mitte();
  var rufTimer = null, letzte = -1;
  function rufen() {
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var frei = personen.filter(function (x, i) { return i !== letzte && !x.matches(':hover') && !x.classList.contains('is-on') && !x.classList.contains('is-mitte'); });
    if (frei.length && !document.hidden && leute.classList.contains('is-seen') && !still) {
      var p = frei[Math.floor(Math.random() * frei.length)];
      letzte = personen.indexOf(p);
      p.classList.remove('is-ruft'); void p.offsetWidth; p.classList.add('is-ruft');
      setTimeout(function () { p.classList.remove('is-ruft'); }, 1600);
    }
    rufTimer = setTimeout(rufen, 2600 + Math.random() * 2600);
  }
  rufTimer = setTimeout(rufen, 1200);
  // Kann die App noch mehr? Jede Karte spielt bei jedem Tipp einen kleinen Schritt vor.
  var mehr = { rangliste: 0, freunde: 0, nachrichten: 0, stapel: 0, konten: 0, nacht: 0 };
  var stapelLaeuft = false;
  var freunde = ['Lena', 'Peter', 'Mo'];
  var chat = [
    ['${t('Kommst Du Samstag mit in den Garten?', 'Coming to the garden on Saturday?')}', '${t('Klar! Ich bring Kaffee mit.', 'Sure! I’ll bring coffee.')}'],
    ['${t('Hast Du den Igel gesehen?', 'Have you seen the hedgehog?')}', '${t('OMG, ja, wie süß!', 'OMG, yes, so cute!')}'],
    ['${t('Danke fürs Gießen!', 'Thanks for watering!')}', '${t('Gern, die Kanne steht wieder unter der Treppe.', 'Sure, the can is back under the stairs.')}'],
  ];
  function blase(buehne, text, mein) {
    var b = document.createElement('span');
    b.className = 'mehr-blase' + (mein ? ' is-mein' : '');
    b.textContent = text;
    buehne.appendChild(b);
    while (buehne.children.length > 3) buehne.removeChild(buehne.firstChild);
  }
  document.querySelector('.mehr-karten').addEventListener('click', function (e) {
    var k = e.target.closest('[data-mehr]');
    if (!k) return;
    if (k.dataset.mehr === 'rangliste' && !e.target.closest('.mehr-aktion')) return;
    if (k.dataset.mehr === 'stapel' && stapelLaeuft) return;
    var art = k.dataset.mehr, n = ++mehr[art], buehne = k.querySelector('.mehr-buehne'), status = k.querySelector('.mehr-status');
    if (art === 'stapel') {
      // Wie in der App: Ohne Foto läuft „Nur abhaken“ voll und hakt von selbst ab (dort 8 s, hier kürzer), dann rückt
      // der nächste Zettel nach. Nach dem letzten liegt der Stapel wieder da.
      var zettel = buehne.querySelectorAll('.mehr-zettel'), zahl = buehne.querySelector('.mehr-stapel-kopf small');
      if (n > zettel.length) {
        mehr.stapel = 0;
        zettel.forEach(function (z) { z.classList.remove('is-weg', 'is-laeuft'); });
        buehne.style.setProperty('--weg', 0); zahl.textContent = zettel.length;
        status.textContent = '${t('Einmalige Aufgaben, mit Frist oder für irgendwann. Tipp, wenn eine erledigt ist.', 'One-off tasks, with a deadline or for someday. Tap when one is done.')}';
        return;
      }
      var oben = zettel[n - 1];
      stapelLaeuft = true;
      oben.classList.add('is-laeuft');
      status.textContent = '${t('Kein Foto dazu? Dann hakt die App nach 8 Sekunden von selbst ab.', 'No photo? Then the app checks it off by itself after 8 seconds.')}';
      setTimeout(function () {
        oben.classList.add('is-weg');
        buehne.style.setProperty('--weg', n); zahl.textContent = zettel.length - n;
        status.textContent = n < zettel.length ? '${t('Abgehakt. Tipp für die nächste.', 'Checked off. Tap for the next one.')}' : '${t('Stapel leer. Feierabend!', 'Stack empty. Time to call it a day!')}';
        stapelLaeuft = false;
      }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1800);
    } else if (art === 'konten') {
      // Wechsel ohne Passwort, danach ein Push für das andere Konto: Ein Tipp darauf wechselt zurück (FLIP wie die Rangliste)
      var reihe = buehne.querySelector('.mehr-rang'), push = buehne.querySelector('.mehr-push');
      var wechseln = function () {
        var zeilen = Array.prototype.slice.call(reihe.children), oben = {};
        zeilen.forEach(function (li) { oben[li.dataset.konto] = li.getBoundingClientRect().top; });
        zeilen.forEach(function (li) { li.classList.toggle('is-ich'); });
        reihe.appendChild(zeilen[0]);
        zeilen.forEach(function (li) {
          var dy = oben[li.dataset.konto] - li.getBoundingClientRect().top;
          li.style.transition = 'none'; li.style.transform = 'translateY(' + dy + 'px)';
          li.offsetWidth; li.style.transition = ''; li.style.transform = '';
        });
      };
      if (n === 1) {
        wechseln();
        status.textContent = '${t('Gewechselt, ganz ohne Passwort.', 'Switched, no password needed.')}';
      } else if (n === 2) {
        push.classList.add('is-da');
        status.textContent = '${t('Push gibt es für jedes Konto. Tipp drauf …', 'Push notifications for every account. Tap one …')}';
      } else {
        mehr.konten = 0;
        push.classList.remove('is-da');
        wechseln();
        status.textContent = '${t('… und Du bist im richtigen Konto.', '… and you’re in the right account.')}';
      }
    } else if (art === 'nacht') {
      // Kiez bei Nacht: Grund, Fläche und Zettel in den Farben der App (packages/ui/theme/tokens.ts, nacht)
      var dunkel = n % 2 === 1, wahl = buehne.querySelectorAll('.mehr-schalter i');
      buehne.classList.toggle('is-dunkel', dunkel);
      wahl[0].classList.toggle('is-an', !dunkel); wahl[1].classList.toggle('is-an', dunkel);
      status.textContent = dunkel ? '${t('Dunkel, mit etwas Korn. Oder wie das Gerät, dann wechselt es von selbst.', 'Dark, with a little grain. Or like the device, then it switches by itself.')}' : '${t('Und wieder hell.', 'And light again.')}';
    } else if (art === 'rangliste') {
      // Jeder Tipp bringt Dir Edensteine; die Liste ordnet sich neu (FLIP). Nach Platz 1 startet sie neu.
      var liste = buehne, du = liste.querySelector('[data-rang="du"]'), punkte = du.querySelector('b');
      var reihen = Array.prototype.slice.call(liste.children);
      var vorher = {};
      reihen.forEach(function (li) { vorher[li.dataset.rang] = li.getBoundingClientRect().top; });
      if (n > 3) { mehr.rangliste = 0; punkte.textContent = '12'; } else punkte.textContent = String(+punkte.textContent + [1, 3, 3][n - 1]);
      reihen.sort(function (a, b) { return +b.querySelector('b').textContent - +a.querySelector('b').textContent; }).forEach(function (li) { liste.appendChild(li); });
      reihen.forEach(function (li) {
        var dy = vorher[li.dataset.rang] - li.getBoundingClientRect().top;
        if (!dy) return;
        li.style.transition = 'none'; li.style.transform = 'translateY(' + dy + 'px)';
        li.offsetWidth; li.style.transition = ''; li.style.transform = '';
      });
      var platz = Array.prototype.indexOf.call(liste.children, du);
      status.textContent = n > 3 ? '${t('Neue Woche, neues Glück.', 'New week, new luck.')}'
        : platz === 0 ? '${t('Du führst! May the best one win.', 'You’re in the lead! May the best one win.')}'
        : n === 1 ? '${t('1 Edenstein. Noch 2 bis Lena.', '1 Eden stone. 2 more to Lena.')}'
        : '${t('Du überholst Lena.', 'You overtake Lena.')}';
    } else if (art === 'freunde') {
      var av = buehne.querySelectorAll('.mehr-avatar');
      if (n > av.length) { mehr.freunde = 0; av.forEach(function (a) { a.classList.remove('is-freund'); }); status.textContent = '${t('Tipp und füg Lena hinzu.', 'Tap to add Lena.')}'; return; }
      av[n - 1].classList.add('is-freund');
      status.textContent = n < av.length ? '${t('{a} ist jetzt dabei. Tipp für {b}.', '{a} is in. Tap for {b}.')}'.replace('{a}', freunde[n - 1]).replace('{b}', freunde[n]) : '${t('Einfach vernetzen per Instant-Verbindung oder Link.', 'Connect easily by instant connection or link.')}';
    } else {
      var paar = chat[(n - 1) % chat.length];
      blase(buehne, paar[0], true);
      status.textContent = '${t('Lena schreibt …', 'Lena is typing …')}';
      setTimeout(function () { blase(buehne, paar[1], false); status.textContent = '${t('Tipp für die nächste Nachricht.', 'Tap for the next message.')}'; }, 900);
    }
  });
</script>
<script>
  // Scrolleffekte: A Abschnitte blenden ein, B Kater und Telefon bewegen sich leicht mit, C Fortschrittsbalken oben,
  // D Abschnitte stapeln sich wie Karten (Daria, 26.10.2026). Bei „Bewegung reduzieren“ bleibt alles still.
  (function () {
    var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var root = document.documentElement;
    if (!still) root.classList.add('fx-a', 'fx-b', 'fx-c', 'fx-d');
    if (still) return;
    // A: Abschnitte gleiten beim Erreichen von unten herein, Karten nacheinander
    if (root.classList.contains('fx-a') && 'IntersectionObserver' in window) {
      // H2 steigen Wort für Wort auf, etwas ruhiger als die Seitenüberschrift (Daria, 28.10.2026)
      document.querySelectorAll('.mehr h2, .leute h2, .wechsel h2, .download h2').forEach(function (h) {
        var text = h.textContent;
        h.setAttribute('aria-label', text);
        h.innerHTML = text.split(' ').map(function (w, i) { return '<span class="h2-wort" aria-hidden="true" style="--i:' + i + '">' + w.replace(/</g, '&lt;') + '</span>'; }).join(' ');
      });
      var els = document.querySelectorAll('.mehr h2, .mehr > .wrap > p, .mehr-karte, .leute h2, .leute > .wrap > p, .download h2, .download > .wrap > p, .download .card');
      var seh = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-da'); seh.unobserve(e.target); } });
      }, { rootMargin: '0px 0px -12% 0px' });
      els.forEach(function (el) {
        var i = [].indexOf.call(el.parentNode.children, el);
        if (el.matches('.mehr-karte, .card')) el.style.setProperty('--i', i);
        el.classList.add('fx-zeigen');
        seh.observe(el);
      });
    }
    // D: Jeder Abschnitt bleibt stehen, sobald sein Ende im Bild ist, der nächste schiebt sich darüber.
    // Dafür braucht jeder Abschnitt seine Höhe als --h (top: min(0, 100vh - Höhe) in seite.css).
    if (root.classList.contains('fx-d')) {
      var stapel = document.querySelectorAll('body > .wrap, .mehr, .leute, .wechsel');
      var messen = function () { stapel.forEach(function (el) { el.style.setProperty('--h', el.offsetHeight + 'px'); }); };
      if ('ResizeObserver' in window) { var ro = new ResizeObserver(messen); stapel.forEach(function (el) { ro.observe(el); }); }
      addEventListener('resize', messen);
      messen();
      // Das verzögerte Aufsteigen der Karten (28.10.2026) ist entfernt: Es wurde bei jedem Bild in JavaScript
      // berechnet und lief dem Scrollen ein Bild hinterher, dadurch ruckelte und sprang die Seite (Daria, 29.10.2026).
      // Das Stapeln selbst macht der Browser mit position: sticky, das bleibt flüssig.
    }
    // Wieso wechseln (Daria, 29.10.2026): Die Karte, die der Mitte des Bildschirms am nächsten ist, steht vorn,
    // seit 31.10.2026 auch auf dem Desktop. Mit Maus steht die Karte unter dem Zeiger vorn, solange er auf der Liste ist.
    // Die anderen blassen je nach Abstand aus.
    var liste = document.querySelector('.wechsel-liste');
    var gruende = liste ? liste.querySelectorAll('li') : [];
    if (gruende.length) {
      var aktuell = null, zeiger = null, fein = matchMedia('(hover: hover) and (pointer: fine)').matches;
      var setzen = function (best) {
        if (best === aktuell) return;
        aktuell = best;
        var k = [].indexOf.call(gruende, best);
        gruende.forEach(function (li, i) {
          li.classList.toggle('is-vorn', li === best);
          li.style.setProperty('--d', best ? Math.abs(i - k) : 0);
        });
        liste.classList.toggle('hat-vorn', !!best);
      };
      var vornTick = false;
      var vorn = function () {
        vornTick = false;
        if (zeiger) return setzen(zeiger);
        // Desktop: Der Abschnitt bleibt per sticky stehen, die unteren Karten erreichen die Bildschirmmitte nie.
        // Deshalb wandert die Auswahl mit dem Scrollfortschritt durch die Liste: Karte 1, sobald die Liste
        // bei 80 % der Bildschirmhöhe steht, die letzte Karte, wenn der Abschnitt stehen bleibt.
        if (fein) {
          var box = liste.getBoundingClientRect(), wechsel = liste.closest('.wechsel');
          var unten = wechsel ? parseFloat(getComputedStyle(wechsel).paddingBottom) || 0 : 0;
          var start = innerHeight * 0.8, ende = innerHeight - unten - box.height - 24;
          if (box.bottom < 0 || box.top > innerHeight) return setzen(null);
          if (ende < start) {
            var p = Math.max(0, Math.min(1, (start - box.top) / (start - ende)));
            return setzen(gruende[Math.min(gruende.length - 1, Math.floor(p * gruende.length))]);
          }
        }
        var mitte = innerHeight * 0.5, best = null, abstand = Infinity;
        var lagen = [].map.call(gruende, function (li) { return li.getBoundingClientRect(); });
        lagen.forEach(function (r, i) {
          if (r.bottom < 0 || r.top > innerHeight) return;
          var d = Math.abs(r.top + r.height / 2 - mitte);
          if (d < abstand) { abstand = d; best = gruende[i]; }
        });
        setzen(best);
      };
      var auto = false, autoUhr = 0;
      var autoAus = function () { auto = false; clearTimeout(autoUhr); };
      if (fein) {
        liste.addEventListener('pointerover', function (e) { var li = e.target.closest('li'); if (li) { zeiger = li; setzen(li); } });
        liste.addEventListener('pointerleave', function () { zeiger = null; vorn(); });
      } else {
        // Ein Tipp auf eine Karte scrollt sie in die Mitte und holt sie sofort nach vorn (Daria, 31.10.2026).
        // Solange die Seite dorthin scrollt, bleibt die Karte vorn; erst eigenes Scrollen gibt sie wieder frei.
        liste.addEventListener('click', function (e) {
          var li = e.target.closest('li');
          if (!li) return;
          auto = true; setzen(li);
          clearTimeout(autoUhr); autoUhr = setTimeout(autoAus, 900);
          var r = li.getBoundingClientRect();
          var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
          scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight / 2, behavior: still ? 'auto' : 'smooth' });
        });
        addEventListener('scrollend', function () { if (auto) autoAus(); });
      }
      addEventListener('scroll', function () {
        if (auto) return;
        if (!vornTick) { vornTick = true; requestAnimationFrame(vorn); }
      }, { passive: true });
      vorn();
    }
    // B und C hängen an der Scrollposition, ein Frame pro Bild
    var kopf = document.getElementById('kater-kopf'), tel = document.querySelector('.phone-spalte'), spur = document.querySelector('.fx-spur');
    var letzt = scrollY, kipp = 0, wartet = false;
    function frame() {
      wartet = false;
      var y = scrollY, max = Math.max(1, document.documentElement.scrollHeight - innerHeight), p = Math.min(1, y / max);
      if (root.classList.contains('fx-b')) {
        // Kater wandert gemächlich mit und neigt den Kopf in Scrollrichtung
        kipp += (Math.max(-14, Math.min(14, (y - letzt) * .6)) - kipp) * .25;
        kopf.style.setProperty('--ky', ((.5 - p) * 140).toFixed(1) + 'px');
        kopf.style.setProperty('--kr', kipp.toFixed(2) + 'deg');
        if (y < innerHeight * 1.2) tel.style.setProperty('--ty', (y * -.12).toFixed(1) + 'px');
        if (Math.abs(kipp) > .05) planen();
      }
      if (root.classList.contains('fx-c')) spur.style.setProperty('--p', p.toFixed(4));
      letzt = y;
    }
    function planen() { if (!wartet) { wartet = true; requestAnimationFrame(frame); } }
    addEventListener('scroll', planen, { passive: true });
    addEventListener('resize', planen);
    frame();
  })();
</script>
</body>
</html>
`
};

// ---------- Geteilter Post: Vorlage für /c/<id> (Daria, 03.11.2026) ----------
// Die Vercel-Funktion api/c.mjs lädt diese Vorlage, holt den Post aus Supabase und ersetzt die Platzhalter
// <!--KOPF--> (Titel und Vorschau-Tags) und <!--POST--> (Foto, Titel, Text). Pfade sind absolut.
const teilenVorlage = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#EDEBE2">
<!--KOPF-->
<link rel="icon" href="/favicon.png">
<link rel="stylesheet" href="/seite.css?v=${version(seiteCss)}">
<style>
.geteilt { max-width: 560px; margin: 0 auto; }
.geteilt .fotos { display: grid; gap: 8px; margin: 0 0 18px; }
.geteilt .fotos.zwei { grid-template-columns: 1fr 1fr; }
.geteilt figure { margin: 0; }
.geteilt img { display: block; width: 100%; border-radius: 20px; aspect-ratio: 4 / 5; object-fit: cover; }
.geteilt figcaption { font-size: 13px; color: var(--muted); margin-top: 4px; }
.geteilt .wer { font-size: 14px; color: var(--muted); margin: 0 0 6px; }
.geteilt h1 { font: 600 28px/1.15 var(--display); margin: 0 0 10px; }
.geteilt .text { white-space: pre-line; margin: 0 0 24px; }
</style>
</head>
<body>
<div class="wrap">
<header class="top">
  <a class="brand" href="/?von=teilen" aria-label="KiezCoins, Startseite">${sized(logoSeite, 48)}<span class="marke" lang="en">The Truly Prosocial App</span></a>
</header>
<main>
<section class="geteilt">
<!--POST-->
  <div class="card">
    <h3>Mach mit in Deinem Kiez.</h3>
    <p>In KiezCoins stellen Menschen aus der Nachbarschaft kleine Aufgaben, und andere erledigen sie.</p>
    <a class="button" href="/?von=teilen">KiezCoins kennenlernen</a>
    <a class="button button-zweit" href="${APP_URL}/?von=teilen">Direkt im Browser ausprobieren</a>
  </div>
  <footer>
    <a href="/impressum">Impressum</a>
    <a href="/datenschutz">Datenschutz</a>
  </footer>
</section>
</main>
</div>
</body>
</html>
`;

// ---------- Einladung: /einladung/<code> trägt den Einladungscode schon ein ----------
// Vercel leitet /einladung/:code auf diese Seite (vercel.json unten). Das Skript liest den Code aus der Adresse
// und setzt ihn ins versteckte Feld. Der Download startet erst nach dem Tipp (Daria, 22.10.2026).
// Pfade sind absolut, weil die Seite unter /einladung/<code> liegt.
const einladung = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#EDEBE2">
<title>Einladung – KiezCoins</title>
<link rel="icon" href="/favicon.png">
<link rel="stylesheet" href="/seite.css?v=${version(seiteCss)}">
</head>
<body>
<div class="wrap">
<header class="top">
  <a class="brand" href="/" aria-label="KiezCoins, Startseite">${sized(logoSeite, 48)}<span class="marke" lang="en">The Truly Prosocial App</span></a>
</header>
<main>
<section class="download einladung" id="download" aria-labelledby="einladung-titel">
  <h2 id="einladung-titel">Du bist eingeladen.</h2>
  <p>KiezCoins ist in der Testphase. Dein Einladungscode steckt schon im Link, Du musst nichts eintippen.</p>
  <p class="error" id="ohne-code" hidden>In diesem Link fehlt der Einladungscode. Frage bei der Person nach, die ihn Dir gesendet hat.</p>
  <div class="karten zwei">
    <div class="card" id="android">
      <h3>Android</h3>
      <form method="post" action="${esc(config.functionUrl)}">
        <input type="hidden" name="passwort" id="code">
        <p class="error" id="fehler" hidden></p>
        <button type="submit">App herunterladen</button>
      </form>
      <a class="button button-zweit" href="${APP_URL}/">Direkt im Browser anmelden und ausprobieren</a>
      <ol class="steps">
        <li>„App herunterladen“ tippen.</li>
        <li>Die Datei <em>kiez-coins.apk</em> öffnen, wenn der Download fertig ist.</li>
        <li>Android fragt, ob Dein Browser Apps installieren darf. Erlauben und „Installieren“ tippen.</li>
      </ol>
      <p class="klein">Ohne Google-Dienste, etwa mit LineageOS, läuft KiezCoins genauso. Nur Push-Benachrichtigungen kommen über Google und brauchen dort microG. Sobald die App im Play Store ist, gibt es sie auch im Aurora Store.</p>
    </div>
    ${ios('de')}${appStoreSkript()}
  </div>
  <footer>
    <a href="/impressum">Impressum</a>
    <a href="/datenschutz">Datenschutz</a>
    <a href="/nutzungsbedingungen">Nutzungsbedingungen</a>
    <a href="/community-regeln">Community-Regeln</a>
  </footer>
</section>
</main>
</div>
<script>
  // Code aus /einladung/<code>, ersatzweise ?code=… oder #…
  var teile = location.pathname.split('/').filter(Boolean);
  var code = teile[0] === 'einladung' && teile[1] ? decodeURIComponent(teile[1]) : '';
  code = code || new URLSearchParams(location.search).get('code') || decodeURIComponent(location.hash.slice(1));
  document.getElementById('code').value = code;
  if (!code) {
    document.getElementById('ohne-code').hidden = false;
    document.querySelector('#android button').disabled = true;
  }
</script>
</body>
</html>
`;

// ---------- /laden: ein Link für alle Geräte (Daria, 29.10.2026) ----------
// Erkennt das Gerät: Android startet den Download der APK sofort, das iPhone zeigt die Web-App und wie man sie auf
// den Home-Bildschirm legt. In Instagram, Facebook & Co. erst der Hinweis, die Seite in Safari zu öffnen.
// Am Computer: Instant-Download (QR-Code) zum Scannen mit dem Telefon. Ohne JavaScript stehen alle Wege untereinander.
const ladenUrl = 'https://kiezcoins.de/laden';
const ladenQr = await QRCode.toString(ladenUrl, { type: 'svg', margin: 1, color: { dark: '#1F2123', light: '#FFFFFF' } });
const teilenSymbol = '<svg class="teilen-symbol" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const ladenSeite = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#EDEBE2">
<title>KiezCoins laden</title>
<meta name="description" content="KiezCoins auf Dein Telefon holen: Android lädt die App, das iPhone legt die Web-App auf den Home-Bildschirm.">
<link rel="icon" href="/favicon.png">
<link rel="stylesheet" href="/seite.css?v=${version(seiteCss)}">
<style>
  .laden .card { margin-bottom: 16px; }
  .laden [data-geraet] { display: none; }
  .laden.ist-android [data-geraet~="android"], .laden.ist-iphone [data-geraet~="iphone"],
  .laden.ist-app-browser [data-geraet~="app-browser"], .laden.ist-computer [data-geraet~="computer"],
  .laden.ohne-js [data-geraet] { display: block; }
  .laden .steps li strong { white-space: nowrap; }
  .teilen-symbol { vertical-align: -3px; margin: 0 2px; }
  .laden .qr { width: 200px; max-width: 60vw; margin: 8px 0 4px; background: var(--surface); border-radius: 6px; padding: 8px; }
  .laden .qr svg { display: block; width: 100%; height: auto; }
  /* Kleines Fenster unten: Download startet in 30 Sekunden, abbrechbar (Daria, 29.10.2026) */
  .countdown { position: fixed; z-index: 900; left: 16px; right: 16px; bottom: calc(16px + env(safe-area-inset-bottom)); max-width: 420px; margin: 0 auto;
    display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-radius: 10px; background: var(--text); color: var(--on-accent);
    box-shadow: 0 14px 36px -12px var(--schatten); transition: opacity 250ms, translate 350ms cubic-bezier(.2, .7, .2, 1); }
  .countdown[hidden] { display: flex; opacity: 0; translate: 0 24px; pointer-events: none; }
  .countdown .ring { position: relative; flex: none; width: 44px; height: 44px; }
  .countdown .ring svg { width: 44px; height: 44px; rotate: -90deg; }
  .countdown .ring circle { fill: none; stroke-width: 4; }
  .countdown .ring .spur { stroke: rgba(255, 255, 255, .18); }
  .countdown .ring .lauf { stroke: var(--senf); stroke-linecap: round; transition: stroke-dashoffset 1s linear; }
  .countdown .ring b { position: absolute; inset: 0; display: grid; place-items: center; font: 400 14px/1 var(--mono); }
  .countdown p { flex: 1; margin: 0; font-size: 15px; line-height: 1.3; color: inherit; }
  .countdown button { flex: none; font: 500 14px/1 var(--sans); color: inherit; background: none; border: 1.5px solid var(--on-accent);
    border-radius: 999px; padding: 10px 14px; cursor: pointer; }
  @media (prefers-reduced-motion: reduce) { .countdown, .countdown .ring .lauf { transition: none; } }
</style>
</head>
<body>
<div class="wrap">
<header class="top">
  <a class="brand" href="/" aria-label="KiezCoins, Startseite">${sized(logoSeite, 48)}<span class="marke" lang="en">The Truly Prosocial App</span></a>
</header>
<main>
<section class="download einladung laden ohne-js" id="laden" aria-labelledby="laden-titel">
  <h2 id="laden-titel">KiezCoins auf Dein Telefon</h2>

  <div class="card" data-geraet="android">
    <h3>Android</h3>
    <p id="android-text">Der Download startet gleich von selbst. Falls nicht, tippe auf „App herunterladen“.</p>
    <a class="button" id="android-laden" href="${esc(config.functionUrl)}">App herunterladen</a>
    <ol class="steps">
      <li>Die Datei <em>kiez-coins.apk</em> öffnen, wenn der Download fertig ist.</li>
      <li>Android fragt, ob Dein Browser Apps installieren darf. Erlauben und „Installieren“ tippen.</li>
      <li>KiezCoins über das neue Symbol starten. Updates kommen von selbst.</li>
    </ol>
    <p class="klein">Ohne Google-Dienste, etwa mit LineageOS, läuft KiezCoins genauso. Nur Push-Benachrichtigungen kommen über Google und brauchen dort microG. Sobald die App im Play Store ist, gibt es sie auch im Aurora Store.</p>
    <a class="button button-zweit" href="${APP_URL}/">Lieber direkt im Browser ausprobieren</a>
  </div>

  <div class="card" data-geraet="app-browser">
    <h3>Erst in Safari öffnen</h3>
    <p>Du hast den Link in einer anderen App geöffnet. Damit KiezCoins auf Deinen Home-Bildschirm kommt, brauchst Du Safari:</p>
    <ol class="steps">
      <li>Oben oder unten auf <strong>···</strong> oder das Teilen-Symbol ${teilenSymbol} tippen.</li>
      <li><strong>„In Safari öffnen“</strong> wählen (manchmal „Im Browser öffnen“).</li>
    </ol>
  </div>

  <div class="card" data-geraet="iphone">
    <h3>iPhone</h3>
    <p>Auf dem iPhone läuft KiezCoins als Web-App. Auf dem Home-Bildschirm startet sie wie jede andere App.</p>
    <a class="button" href="${APP_URL}/">KiezCoins öffnen</a>
    <ol class="steps">
      <li><strong>„KiezCoins öffnen“</strong> tippen.</li>
      <li>Unten in der Leiste auf das Teilen-Symbol ${teilenSymbol} tippen. Siehst Du die Leiste nicht, tippe einmal unten auf den Bildschirm.</li>
      <li>Nach unten scrollen, <strong>„Zum Home-Bildschirm“</strong> wählen und <strong>„Hinzufügen“</strong> tippen.</li>
      <li>KiezCoins ab jetzt über das neue Symbol starten und einmal anmelden.</li>
    </ol>
    <p class="klein">Kamera, Fotos und Standort fragt Safari beim ersten Mal ab. Updates kommen automatisch beim nächsten Start.</p>
  </div>

  <div class="card" data-geraet="computer">
    <h3>Instant-Download</h3>
    <p>Öffne die Kamera Deines Telefons und richte sie auf den Code. Das Telefon zeigt dann den passenden Weg.</p>
    <div class="qr" role="img" aria-label="Instant-Download: ${ladenUrl}">${ladenQr}</div>
    <p class="klein">Oder sende Dir diesen Link: <a href="/laden">${ladenUrl.replace('https://', '')}</a></p>
    <a class="button button-zweit" href="${APP_URL}/">Hier am Computer im Browser ausprobieren</a>
  </div>

  <footer>
    <a href="/impressum">Impressum</a>
    <a href="/datenschutz">Datenschutz</a>
    <a href="/nutzungsbedingungen">Nutzungsbedingungen</a>
    <a href="/community-regeln">Community-Regeln</a>
  </footer>
</section>
</main>
</div>
<div class="countdown" id="countdown" role="status" aria-live="polite" hidden>
  <div class="ring" aria-hidden="true"><svg viewBox="0 0 44 44"><circle class="spur" cx="22" cy="22" r="19"/><circle class="lauf" cx="22" cy="22" r="19" stroke-dasharray="119.4" stroke-dashoffset="0"/></svg><b id="countdown-zahl">30</b></div>
  <p id="countdown-text">Download startet in 30 Sek.</p>
  <button type="button" id="countdown-stopp">Download abbrechen</button>
</div>
<script>
  (function () {
    var ua = navigator.userAgent || '';
    var seite = document.getElementById('laden');
    var iphone = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var android = /Android/i.test(ua);
    // Eingebaute Browser in Apps: Dort fehlt „Zum Home-Bildschirm“
    var appBrowser = /Instagram|FBAN|FBAV|FB_IAB|Line\\/|musical_ly|TikTok|LinkedInApp|Snapchat|Pinterest/i.test(ua);
    seite.classList.remove('ohne-js');
    // Schon als Web-App vom Home-Bildschirm gestartet: gleich in die App
    if (iphone && (navigator.standalone || matchMedia('(display-mode: standalone)').matches)) { location.replace('${APP_URL}/'); return; }
    if (android) {
      seite.classList.add('ist-android');
      // Download nur einmal von selbst, nicht bei jedem Zurück
      var schon = false;
      try { schon = sessionStorage.getItem('kc-laden') === '1'; sessionStorage.setItem('kc-laden', '1'); } catch (e) {}
      var knopf = document.getElementById('android-laden');
      var hinweis = document.getElementById('android-text');
      if (schon) { hinweis.textContent = 'Tippe auf „App herunterladen“, um die App noch einmal zu laden.'; return; }
      // Fenster mit Countdown: nach 30 Sekunden startet der Download, „Download abbrechen“ hält ihn an
      var fenster = document.getElementById('countdown');
      var zahl = document.getElementById('countdown-zahl');
      var satz = document.getElementById('countdown-text');
      var lauf = fenster.querySelector('.lauf');
      var GESAMT = 30, rest = GESAMT, uhr = null;
      hinweis.textContent = 'Der Download startet in 30 Sekunden von selbst. Du kannst ihn auch gleich mit „App herunterladen“ starten.';
      var zeigen = function () {
        zahl.textContent = String(rest);
        satz.textContent = rest === 1 ? 'Download startet in 1 Sek.' : 'Download startet in ' + rest + ' Sek.';
        lauf.style.strokeDashoffset = String(119.4 * (1 - rest / GESAMT));
      };
      var stoppen = function () { clearInterval(uhr); uhr = null; fenster.hidden = true; };
      fenster.hidden = false;
      zeigen();
      uhr = setInterval(function () {
        rest -= 1;
        if (rest <= 0) { stoppen(); location.href = knopf.href; return; }
        zeigen();
      }, 1000);
      document.getElementById('countdown-stopp').addEventListener('click', function () {
        stoppen();
        hinweis.textContent = 'Download abgebrochen. Tippe auf „App herunterladen“, wenn Du es Dir anders überlegst.';
      });
      // Selbst getippt: Countdown aus, der Link lädt sofort
      knopf.addEventListener('click', stoppen);
    } else if (iphone) {
      seite.classList.add(appBrowser ? 'ist-app-browser' : 'ist-iphone');
      if (appBrowser) seite.classList.add('ist-iphone');
    } else {
      seite.classList.add('ist-computer');
    }
  })();
</script>
</body>
</html>
`;

// ---------- /qr: QR-Codes zum Vorzeigen auf dem eigenen Telefon (Daria, 29.10.2026) ----------
// Zwei Codes, hochkant übereinander und quer nebeneinander: Webseite und /laden. „Vollbild“ zeigt sie bildschirmfüllend, der Bildschirm bleibt an.
// iPhone: Element-Vollbild gibt es dort nicht. Deshalb spielt die Seite den Code als kurzes Video in Schleife
// (scripts/site/qr/*.mp4, online unter /qr-filme/) im Vollbild-Player ab; solange ein Video läuft, sperrt sich das iPhone nicht.
// Android: echtes Vollbild der Seite. Dazu überall Screen Wake Lock, wo vorhanden, sonst ein stilles Video im Hintergrund.
const qrCodes = [
  { key: 'webseite', title: 'KiezCoins auschecken (zur Webseite)', url: 'https://kiezcoins.de' },
  { key: 'laden', title: 'KiezCoins direkt herunterladen', url: 'https://kiezcoins.de/laden' },
];
for (const c of qrCodes) c.svg = await QRCode.toString(c.url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#1F2123', light: '#FFFFFF' } });
const qrSeite = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#FFFFFF">
<title>KiezCoins Instant-Verbindung</title>
<link rel="icon" href="/favicon.png">
<link rel="preload" href="/fonts/SpaceGrotesk_500Medium.ttf" as="font" type="font/ttf" crossorigin>
<style>
  @font-face { font-family: 'Space Grotesk'; src: url(/fonts/SpaceGrotesk_400Regular.ttf) format('truetype'); font-weight: 400; }
  @font-face { font-family: 'Space Grotesk'; src: url(/fonts/SpaceGrotesk_500Medium.ttf) format('truetype'); font-weight: 500; }
  @font-face { font-family: 'Space Mono'; src: url(/fonts/SpaceMono_400Regular.ttf) format('truetype'); font-weight: 400; }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: #fff; color: #0D0E19; font-family: 'Space Grotesk', system-ui, sans-serif; -webkit-tap-highlight-color: transparent; }
  body { display: flex; flex-direction: column; align-items: center; padding: max(16px, env(safe-area-inset-top)) 12px max(16px, env(safe-area-inset-bottom)); gap: 16px; }
  /* Beide Codes mit flex-wrap (Daria, 29.10.2026): hochkant übereinander, quer und auf breiten Bildschirmen nebeneinander.
     Abstand mindestens vier Kästchen breit, sonst liest die Kamera beide auf einmal. */
  /* --q: Kantenlänge eines Codes. Hochkant passen zwei übereinander in die Höhe, quer zwei nebeneinander. */
  .codes { --q: min(80vw, calc((100svh - 330px) / 2), 520px); flex: 1; display: flex; flex-wrap: wrap; align-items: center; align-content: space-evenly; justify-content: space-evenly; gap: 28px 40px; width: 100%; background: #fff; }
  @media (orientation: landscape) { .codes { --q: min(40vw, calc(100svh - 190px), 520px); } }
  /* Die Überschrift bricht innerhalb der Code-Breite um, damit quer beide nebeneinander bleiben */
  .code { width: max(var(--q), 160px); align-self: stretch; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 10px; text-align: center; }
  .code h1 { margin: 0; font: 500 clamp(16px, 1.6vw + 1.2vh, 36px)/1.15 'Space Grotesk', sans-serif; letter-spacing: -.02em; text-wrap: balance; }
  .code .q { width: var(--q); aspect-ratio: 1; }
  .code .q svg { width: 100%; height: 100%; display: block; }
  .code p { margin: 0; color: #5C5F70; font-family: 'Space Mono', monospace; font-size: clamp(11px, 1.2vw + 0.8vh, 16px); white-space: nowrap; }
  .codes:fullscreen { padding: 24px; }
  .knopf { width: 100%; max-width: 420px; border: 0; border-radius: 999px; padding: 16px; font: 500 17px/1 'Space Grotesk', sans-serif; background: #0D0E19; color: #F8F7F3; }
  .an { font-size: 13px; color: #2E9E4F; min-height: 1em; margin: 0; }
  .tipp { font-size: 13px; color: #5C5F70; margin: 0; text-align: center; max-width: 420px; }
  video.film { position: fixed; width: 1px; height: 1px; opacity: 0; pointer-events: none; left: 0; top: 0; }
</style>
</head>
<body>
<div class="codes" id="codes">
${qrCodes.map((c) => `  <div class="code"><h1>${c.title}</h1><div class="q" role="img" aria-label="Instant-Verbindung: ${c.url}">${c.svg}</div><p>${c.url.replace('https://', '')}</p></div>`).join('\n')}
</div>
<button type="button" class="knopf" id="vollbild">Vollbild</button>
<p class="an" id="an" aria-live="polite"></p>
<video class="film" data-film="hoch" src="/qr-filme/qr-hoch.mp4" muted loop playsinline preload="auto"></video>
<video class="film" data-film="quer" src="/qr-filme/qr-quer.mp4" muted loop playsinline preload="auto"></video>
<script>
  (function () {
    var an = document.getElementById('an');
    var codes = document.getElementById('codes');
    // Film passend zur Haltung des Telefons: hochkant übereinander, quer nebeneinander
    var filmFuer = function () { return document.querySelector('[data-film="' + (matchMedia('(orientation: landscape)').matches ? 'quer' : 'hoch') + '"]'); };
    // Bildschirm anlassen: Wake Lock, sonst ein stilles Video in Schleife
    var sperre = null;
    function wachHalten() {
      if ('wakeLock' in navigator) {
        navigator.wakeLock.request('screen').then(function (s) {
          sperre = s; an.textContent = 'Bildschirm bleibt an.';
          s.addEventListener('release', function () { sperre = null; });
        }).catch(function () { filmFuer().play().catch(function () {}); an.textContent = 'Bildschirm bleibt an.'; });
      } else {
        filmFuer().play().catch(function () {});
        an.textContent = 'Bildschirm bleibt an.';
      }
    }
    // Nach dem Zurückkehren zur Seite fällt die Sperre weg: neu anfordern
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && an.textContent && !sperre) wachHalten(); });
    document.getElementById('vollbild').addEventListener('click', function () {
      wachHalten();
      if (codes.requestFullscreen) {
        codes.requestFullscreen().then(function () {
        }).catch(filmVollbild);
      } else filmVollbild();
    });
    // iPhone: beide Codes als Film im Vollbild-Player zeigen
    function filmVollbild() {
      var film = filmFuer();
      film.play().catch(function () {});
      if (film.webkitEnterFullscreen) film.webkitEnterFullscreen();
    }
  })();
</script>
</body>
</html>
`;

// ---------- Kater: /kater, dem Kater Hallo sagen ----------
// Darias Kater als SVG (assets/illustrations/kater.svg). Die Gruppen Besen, Brille und Stiefel (IDs aus Affinity) bewegen sich per CSS
// (einzelne Eigenschaften rotate/translate, damit die Matrizen aus Affinity erhalten bleiben). Die Sprüche stehen in
// packages/sprache/kater-sprueche.json (gemeinsam mit der App): einer oder beliebig viele, jeweils mit Aktion fegen, brille, stampfen oder winken.
// ---------- Unterseite /spenden: Spendenaktion der Testphase ----------
const spendenSeite = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#EDEBE2">
<title>Spendenaktion – KiezCoins</title>
<meta name="description" content="Damit Leipzig blüht, spende ich ${donation} € an den Ökolöwen, wenn ${goal} Menschen KiezCoins testen und bewerten.">
<link rel="icon" href="/favicon.png">
<link rel="preload" href="/fonts/SpaceGrotesk_400Regular.ttf" as="font" type="font/ttf" crossorigin>
<link rel="stylesheet" href="/seite.css?v=${version(seiteCss)}">
</head>
<body>
<div class="wrap">
<header class="top">
  <a class="brand" href="/" aria-label="KiezCoins, Startseite">${sized(logoSeite, 48)}<span class="marke" lang="en">The Truly Prosocial App</span></a>
  <nav class="top-links"><a class="top-link is-haupt" href="/#download"><span class="lang">Testversion laden</span><span class="kurz">Testen</span></a></nav>
</header>
<main>
${spenden}
</main>
${footer}
</div>
<script>
  // Zähler der Spendenaktion
  (function () {
    var ziel = ${goal};
    fetch(${JSON.stringify(config.supabaseUrl + '/rest/v1/rpc/tester_count')}, {
      method: 'POST',
      headers: { apikey: ${JSON.stringify(config.publishableKey)}, 'Content-Type': 'application/json' },
      body: '{}',
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (n) {
        if (typeof n !== 'number') return;
        document.getElementById('tester-zahl').textContent = n;
        var b = document.getElementById('tester-balken');
        b.setAttribute('aria-valuenow', String(Math.min(n, ziel)));
        b.firstElementChild.style.width = Math.min(100, (n / ziel) * 100) + '%';
        if (n >= ziel) document.getElementById('spenden').classList.add('is-geschafft');
      })
      .catch(function () {});
  })();
  // Blumen schieben sich ins Bild, sobald die Karte zu sehen ist (ohne JS stehen sie einfach da)
  (function () {
    var b = document.getElementById('spenden-blumen');
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    b.classList.add('is-bereit');
    var bio = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { b.classList.add('is-da'); bio.disconnect(); } }, { threshold: 0.3 });
    bio.observe(b);
  })();
</script>
</body>
</html>
`;

// ---------- Unterseite /de/support-by-testing und /en/support-by-testing (Daria, 03.12.2026) ----------
// Sammelt Google-Mailadressen für den geschlossenen Test bei Google Play: Google lässt Apps von Privatpersonen erst
// in den Store, wenn mindestens 12 Menschen sie 14 Tage lang getestet haben. Aufbau wie /einladung, Zähler wie /spenden.
// Speichern: Funktion `play_tester_eintragen`, Zahl: `play_tester_zahl` (Migration 20261203000100_play_tester.sql).
const testenZiel = 12;
const testenSprachen = ['de', 'en'];
const testenSeite = (L) => {
  const t = uebersetzer(L);
  const titel = t('Hilf KiezCoins in den Play Store', 'Help KiezCoins into the Play Store');
  const texte = {
    neu: t('Danke, Du bist dabei! Den Link zum Test schicken wir Dir in den nächsten Tagen an {mail}.', 'Thank you, you’re in! We’ll send the link to the test to {mail} in the next few days.'),
    schonDa: t('Diese Adresse steht schon auf der Liste. Danke, dass Du mittestest!', 'This address is already on the list. Thanks for testing with us!'),
    ungueltig: t('Das sieht nicht nach einer Mailadresse aus. Prüf bitte, ob sie vollständig ist.', 'That doesn’t look like an email address. Please check that it’s complete.'),
    zuViele: t('Gerade kommen sehr viele Einträge auf einmal. Bitte versuch es in einer Stunde noch mal.', 'Lots of sign-ups are arriving at once right now. Please try again in an hour.'),
    netz: t('Unser Server ist gerade nicht erreichbar. Prüf Deine Verbindung und tipp dann noch mal auf „Ich teste mit“.', 'We can’t reach our server right now. Check your connection, then tap “I’ll test” again.'),
    server: t('Unser Server hat die Adresse nicht angenommen (Fehler {code}). Das liegt an uns. Schreib uns gern an kontakt@kiezcoins.de.', 'Our server didn’t accept the address (error {code}). That’s on us. Feel free to email kontakt@kiezcoins.de.'),
    senden: t('Wird eingetragen …', 'Signing you up …'),
  };
  const andere = L === 'de' ? 'en' : 'de';
  return `<!doctype html>
<html lang="${L}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#EDEBE2">
<title>${esc(titel)} – KiezCoins</title>
<meta name="description" content="${esc(t('Google lässt KiezCoins erst in den Play Store, wenn 12 Menschen die App 14 Tage lang getestet haben. Trag Dich mit Deiner Google-Mailadresse ein.', 'Google only lets KiezCoins into the Play Store once 12 people have tested the app for 14 days. Sign up with your Google email address.'))}">
<link rel="icon" href="/favicon.png">
${testenSprachen.map((c) => `<link rel="alternate" hreflang="${c}" href="/${c}/support-by-testing">`).join('\n')}
<link rel="preload" href="/fonts/SpaceGrotesk_400Regular.ttf" as="font" type="font/ttf" crossorigin>
<link rel="stylesheet" href="/seite.css?v=${version(seiteCss)}">
</head>
<body>
<div class="wrap">
<header class="top">
  <a class="brand" href="${pfad(L)}" aria-label="${t('KiezCoins, Startseite', 'KiezCoins, home')}">${sized(logoSeite, 48)}<span class="marke" lang="en">The Truly Prosocial App</span></a>
  <details class="sprachwahl"><summary aria-label="${t('Sprache', 'Language')}: ${sprachen.find((l) => l.code === L).name}">${L.toUpperCase()}</summary><ul>${testenSprachen
    .map((c) => `<li><a href="/${c}/support-by-testing" hreflang="${c}" lang="${c}"${c === L ? ' aria-current="true"' : ''}>${sprachen.find((l) => l.code === c).name}</a></li>`)
    .join('')}</ul></details>
</header>
<main>
<section class="testen" aria-labelledby="testen-titel">
  <h2 id="testen-titel">${titel}.</h2>
  <p>${t(`Google nimmt Apps von Privatpersonen erst auf, wenn mindestens ${testenZiel} Menschen sie 14 Tage lang getestet haben. Ohne diese ${testenZiel} kommt KiezCoins nicht in den Play Store. Bist Du dabei?`, `Google only accepts apps from private developers once at least ${testenZiel} people have tested them for 14 days. Without these ${testenZiel}, KiezCoins can’t get into the Play Store. Are you in?`)}</p>
  <div class="testen-stand" id="testen-stand">
    <div class="zaehler" aria-live="polite"><b id="tester-zahl">0</b><span>${t(`von ${testenZiel} sind dabei`, `of ${testenZiel} have signed up`)}</span></div>
    <div class="balken" id="tester-balken" role="progressbar" aria-label="${t('Tester:innen', 'Testers')}" aria-valuemin="0" aria-valuemax="${testenZiel}" aria-valuenow="0"><span></span></div>
  </div>
  <div class="karten${config.testflightUrl ? '' : ' zwei'}"${appStoreAn() && !config.testflightUrl ? ' data-appstore-drei' : ''}>
    <div class="card" id="eintragen">
      <h3>${t('Eintragen', 'Sign up')}</h3>
      <p>${t('Trag die Mailadresse ein, mit der Du bei Google Play angemeldet bist. Google lässt nur Adressen zum Test, die wir vorher eingetragen haben.', 'Enter the email address you use for Google Play. Google only lets addresses into the test that we’ve added beforehand.')}</p>
      <form id="testen-form" novalidate>
        <label for="testen-mail">${t('Deine Google-Mailadresse', 'Your Google email address')}</label>
        <input id="testen-mail" name="email" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" placeholder="name@gmail.com" required>
        <p class="error" id="testen-fehler" role="alert" hidden></p>
        <button type="submit">${t('Ich teste mit', 'I’ll test')}</button>
      </form>
      <p class="testen-danke" id="testen-danke" role="status" hidden></p>
      <noscript><p class="error">${t('Ohne JavaScript schick uns Deine Adresse bitte an <a href="mailto:kontakt@kiezcoins.de">kontakt@kiezcoins.de</a>.', 'Without JavaScript, please send your address to <a href="mailto:kontakt@kiezcoins.de">kontakt@kiezcoins.de</a>.')}</p></noscript>
      <p class="klein">${t('Wir nutzen die Adresse nur für diesen Test. Mehr dazu im <a href="/datenschutz">Datenschutz</a>.', 'We only use the address for this test. More in our <a href="/datenschutz">privacy policy</a>.')}</p>
    </div>
    <div class="card" id="ablauf">
      <h3>${t('So läuft es', 'How it works')}</h3>
      <ol class="steps">
        <li>${t('Adresse eintragen.', 'Enter your address.')}</li>
        <li>${t('Wir tragen Dich bei Google ein und schicken Dir den Link zum Test per Mail.', 'We add you at Google and email you the link to the test.')}</li>
        <li>${t('Über den Link dem Test beitreten und KiezCoins aus dem Play Store installieren.', 'Join the test via the link and install KiezCoins from the Play Store.')}</li>
        <li>${t('Die App 14 Tage installiert lassen und ab und zu öffnen. Was Dir auffällt, hören wir gern.', 'Keep the app installed for 14 days and open it now and then. We’d love to hear what you notice.')}</li>
        <li>${t('Nach den 14 Tagen bekommst Du als Dank eine Packung Griechischen Bergtee von <a href="https://www.auentee.de/tee">Auentee</a>.', 'Once the 14 days are up, you’ll get a pack of Greek mountain tea from <a href="https://www.auentee.de/tee">Auentee</a> as a thank-you.')}</li>
      </ol>
${appStoreAn() ? `
      <p class="klein" data-appstore hidden>${t('Dafür brauchst Du ein Android-Telefon. Fürs iPhone gibt es KiezCoins schon im App Store.', 'You’ll need an Android phone. For the iPhone, KiezCoins is already on the App Store.')}</p>` : ''}
      <p class="klein"${appStoreAn() ? ' data-ohne-appstore' : ''}>${config.testflightUrl
        ? t('Dafür brauchst Du ein Android-Telefon. Fürs iPhone gibt es TestFlight, ganz ohne Eintragen.', 'You’ll need an Android phone. For the iPhone there’s TestFlight, no sign-up needed.')
        : t('Dafür brauchst Du ein Android-Telefon. Mit dem iPhone probierst Du KiezCoins <a href="/#iphone">als Web-App</a> aus.', 'You’ll need an Android phone. On the iPhone, try KiezCoins <a href="/en/#iphone">as a web app</a>.')}</p>
    </div>${appStoreAn() ? `
    <div class="card" data-appstore hidden>
      <h3>iPhone</h3>
      <p>${t('Apple verlangt keinen Test vor dem Store. KiezCoins für das iPhone lädst Du direkt aus dem App Store.', 'Apple doesn’t require a test before the store. Get KiezCoins for the iPhone straight from the App Store.')}</p>
      <a class="button" href="${esc(config.appStoreUrl)}">${t('Im App Store laden', 'Get it on the App Store')}</a>
    </div>${appStoreSkript()}` : ''}${config.testflightUrl ? `
    <div class="card" id="iphone"${appStoreAn() ? ' data-ohne-appstore' : ''}>
      <h3>iPhone</h3>
      <p>${t('Apple verlangt keinen Test vor dem Store. Mittesten hilft trotzdem: Über TestFlight, Apples App für Testversionen, bekommst Du KiezCoins schon jetzt.', 'Apple doesn’t require a test before the store. Testing still helps: via TestFlight, Apple’s app for beta versions, you get KiezCoins right now.')}</p>
      <a class="button" href="${esc(config.testflightUrl)}">${t('In TestFlight mittesten', 'Test in TestFlight')}</a>
      <ol class="steps">
        <li>${t('Link öffnen und TestFlight aus dem App Store laden, falls Du es noch nicht hast.', 'Open the link and get TestFlight from the App Store if you don’t have it yet.')}</li>
        <li>${t('„Akzeptieren“ und „Installieren“ tippen.', 'Tap “Accept” and “Install”.')}</li>
      </ol>
    </div>` : ''}
  </div>
  <footer>
    <a href="${pfad(L)}">${t('Start', 'Home')}</a>
    <a href="/impressum">${t('Impressum', 'Legal notice')}</a>
    <a href="/datenschutz">${t('Datenschutz', 'Privacy')}</a>
    <a href="/${L}/faq">${t('Fragen und Antworten', 'Questions and answers')}</a>
  </footer>
</section>
</main>
</div>
<script>
  (function () {
    var api = ${JSON.stringify(config.supabaseUrl + '/rest/v1/rpc/')};
    var kopf = { apikey: ${JSON.stringify(config.publishableKey)}, 'Content-Type': 'application/json' };
    var texte = ${JSON.stringify(texte)};
    var ziel = ${testenZiel};
    // Zähler: erst zeigen, wenn die Zahl da ist, damit nie eine falsche 0 dasteht
    var stand = document.getElementById('testen-stand');
    function zeigeZahl(n) {
      document.getElementById('tester-zahl').textContent = n;
      var b = document.getElementById('tester-balken');
      b.setAttribute('aria-valuenow', String(Math.min(n, ziel)));
      b.firstElementChild.style.width = Math.min(100, (n / ziel) * 100) + '%';
      stand.classList.add('is-da');
    }
    function zahlHolen() {
      fetch(api + 'play_tester_zahl', { method: 'POST', headers: kopf, body: '{}' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (n) { if (typeof n === 'number') zeigeZahl(n); })
        .catch(function () {});
    }
    zahlHolen();

    var form = document.getElementById('testen-form');
    var feld = document.getElementById('testen-mail');
    var fehler = document.getElementById('testen-fehler');
    var knopf = form.querySelector('button');
    var knopfText = knopf.textContent;
    function zeigeFehler(text) { fehler.textContent = text; fehler.hidden = false; feld.setAttribute('aria-invalid', 'true'); }
    feld.addEventListener('input', function () { fehler.hidden = true; feld.removeAttribute('aria-invalid'); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var mail = feld.value.trim();
      if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]{2,}$/.test(mail)) { zeigeFehler(texte.ungueltig); feld.focus(); return; }
      knopf.disabled = true; knopf.textContent = texte.senden;
      fetch(api + 'play_tester_eintragen', { method: 'POST', headers: kopf, body: JSON.stringify({ p_email: mail, p_sprache: ${JSON.stringify(L)} }) })
        .then(function (r) {
          return r.json().catch(function () { return null; }).then(function (d) {
            if (r.ok) return d;
            var m = d && d.message;
            throw new Error(m === 'ungueltig' ? texte.ungueltig : m === 'zu_viele' ? texte.zuViele : texte.server.replace('{code}', r.status));
          });
        }, function () { throw new Error(texte.netz); })
        .then(function (antwort) {
          var danke = document.getElementById('testen-danke');
          danke.textContent = antwort === 'schon_da' ? texte.schonDa : texte.neu.replace('{mail}', mail);
          form.hidden = true; danke.hidden = false;
          if (antwort !== 'schon_da') zahlHolen();
        })
        .catch(function (err) { zeigeFehler(err.message); knopf.disabled = false; knopf.textContent = knopfText; });
    });
  })();
</script>
</body>
</html>
`;
};

const katerSvg = existsSync(join(root, 'assets/illustrations/kater.svg'))
  ? readFileSync(join(root, 'assets/illustrations/kater.svg'), 'utf8')
      .replace(/<\?xml[^>]*>\s*/, '')
      .replace(/<!DOCTYPE[^>]*>\s*/, '')
      .replace('width="100%" height="100%"', 'class="kater-svg" role="img" aria-label="Cat The Käptn mit Sonnenbrille, Schürze und Besen"')
  : '';
const sprueche = JSON.parse(readFileSync(join(root, 'packages/sprache/kater-sprueche.json'), 'utf8'));
const katerSeite = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#EDEBE2">
<title>Hallo, Cat The Käptn – KiezCoins</title>
<link rel="icon" href="/favicon.png">
<link rel="stylesheet" href="/seite.css?v=${version(seiteCss)}">
</head>
<body class="kater-seite">
<div class="wrap">
<header class="top">
  <a class="brand" href="/" aria-label="KiezCoins, Startseite">${sized(logoSeite, 48)}<span class="marke" lang="en">The Truly Prosocial App</span></a>
  <nav class="top-links"><a class="top-link is-haupt" href="/#download"><span class="lang">Testversion laden</span><span class="kurz">Testen</span></a></nav>
</header>
<main class="kater-buehne-seite">
  <p class="blase kater-spruch" id="spruch" aria-live="polite">Psst. Sage mal Hallo.</p>
  <button type="button" class="kater-figur" id="figur" aria-label="Cat The Käptn antippen: noch ein Spruch">${katerSvg}<span class="staub" id="staub" aria-hidden="true"></span></button>
  <div class="kater-knoepfe">
    <button type="button" class="kater-hallo" id="hallo">Hallo sagen</button>
    <button type="button" class="kater-noch" id="noch">Noch ein Spruch</button>
  </div>
</main>
</div>
<script>
(function () {
  var S = ${JSON.stringify({ hallo: sprueche.hallo, sprueche: sprueche.sprueche })};
  var figur = document.getElementById('figur');
  var blase = document.getElementById('spruch');
  var staub = document.getElementById('staub');
  var ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var zuletzt = {};
  var timer, idle;
  // Aus einer Liste ziehen, möglichst nicht zweimal hintereinander dasselbe
  function ziehe(name) {
    var liste = (S[name] || []).map(function (e) { return typeof e === 'string' ? { text: e } : e; });
    if (!liste.length) return null;
    var i = Math.floor(Math.random() * liste.length);
    if (liste.length > 1 && i === zuletzt[name]) i = (i + 1) % liste.length;
    zuletzt[name] = i;
    return liste[i];
  }
  function sag(e) {
    if (!e) return;
    blase.classList.remove('is-neu');
    void blase.offsetWidth;
    blase.textContent = e.text;
    blase.classList.add('is-neu');
    var a = e.aktion || 'fegen';
    figur.classList.remove('fegen', 'brille', 'stampfen', 'winken');
    void figur.offsetWidth;
    if (!ruhig) figur.classList.add(a);
    if (a === 'fegen' && !ruhig) puste();
    clearTimeout(timer);
    timer = setTimeout(function () { figur.classList.remove(a); }, 2600);
    warte();
  }
  // Staubwölkchen am Besen
  function puste() {
    for (var i = 0; i < 7; i++) {
      var w = document.createElement('i');
      w.style.setProperty('--x', (Math.random() * 120 - 30) + 'px');
      w.style.setProperty('--y', (-20 - Math.random() * 50) + 'px');
      w.style.setProperty('--s', (0.6 + Math.random()) + '');
      w.style.animationDelay = (300 + i * 220) + 'ms';
      staub.appendChild(w);
      setTimeout(w.remove.bind(w), 2600);
    }
  }
  // Von selbst etwas sagen, wenn eine Weile nichts passiert
  function warte() {
    clearTimeout(idle);
    idle = setTimeout(function () { sag(ziehe('sprueche')); }, 9000 + Math.random() * 6000);
  }
  document.getElementById('hallo').addEventListener('click', function () { sag(ziehe('hallo') || ziehe('sprueche')); });
  document.getElementById('noch').addEventListener('click', function () { sag(ziehe('sprueche')); });
  figur.addEventListener('click', function () { sag(ziehe('sprueche')); });
  warte();
})();
</script>
</body>
</html>
`;

// data-t: Originaltext als Schlüssel für das Texte-CMS. Das Skript am Seitenende holt Darias Fassungen aus `app_texts`.
const tag = (name, s, attrs = '') => `<${name}${attrs} data-t="${esc(s)}">${esc(s).replace(/\n/g, '<br>')}</${name}>`;
const paragraphs = (ps) => ps.map((p) => tag('p', p)).join('\n');
const cmsScript = `<script>
(function () {
  var norm = function (s) { return s.replace(/\\s+/g, ' ').trim(); };
  var esc = function (s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  fetch(${JSON.stringify(config.supabaseUrl + '/rest/v1/app_texts?select=original,text&text=neq.')}, {
    headers: { apikey: ${JSON.stringify(config.publishableKey)} },
  })
    .then(function (r) { return r.ok ? r.json() : []; })
    .then(function (rows) {
      var map = {};
      rows.forEach(function (row) { if (row.text && norm(row.text) !== norm(row.original)) map[norm(row.original)] = row.text.trim(); });
      document.querySelectorAll('[data-t]').forEach(function (el) {
        var t = map[norm(el.getAttribute('data-t'))];
        if (t) el.innerHTML = esc(t).replace(/\\n/g, '<br>');
      });
      var h = document.querySelector('h1[data-t]');
      if (h) document.title = h.textContent + ' – KiezCoins';
    })
    .catch(function () {});
})();
</script>`;
const legal = (id) => {
  const doc = legalDocs[id];
  const intro = doc.intro ? paragraphs([doc.intro]) : '';
  const sections = doc.sections
    .map((s) => `${s.heading ? `${tag('h2', s.heading)}\n` : ''}${paragraphs(s.paragraphs)}`)
    .join('\n');
  return page(`${doc.title} – KiezCoins`, `${tag('h1', doc.title)}\n${tag('p', `Stand ${LEGAL_STAND}`, ' class="updated"')}\n${intro}\n${sections}\n${cmsScript}`);
};

// ---------- Unterseite /finanzierung und /en/finanzierung (Daria, 08.11.2026; Englisch seit 09.12.2026) ----------
// Vorlage scripts/site/finanzierung.html (deutsch, mit Rechner und Punktewolke), englische Ausschnitte in
// scripts/site/finanzierung-en.mjs. Deutsch bleibt unter /finanzierung, weil die App und alte Links dorthin zeigen.
// Sprachwahl nur Deutsch und Englisch, wie bei der FAQ; jede andere Sprache der Webseite verlinkt die englische Fassung.
const finanzVorlage = readFileSync(join(siteDir, 'finanzierung.html'), 'utf8');
const finanzEn = (await import('./site/finanzierung-en.mjs')).default.slice().sort((a, b) => b[0].length - a[0].length);
const finanzSprachen = ['de', 'en'];
const finanzPfad = (L) => (L === 'de' ? '/finanzierung' : '/en/finanzierung');
const finanzFehlend = [];
const finanzSeite = (L) => {
  const t = uebersetzer(L);
  let html = finanzVorlage
    .replace('<!--HREFLANG-->', finanzSprachen.map((c) => `<link rel="alternate" hreflang="${c}" href="${finanzPfad(c)}">`).join('\n'))
    .replace(
      '<!--SPRACHWAHL-->',
      `<details class="sprachwahl"><summary aria-label="${t('Sprache', 'Language')}: ${sprachen.find((l) => l.code === L).name}">${L.toUpperCase()}</summary><ul>${finanzSprachen
        .map((c) => `<li><a href="${finanzPfad(c)}" hreflang="${c}" lang="${c}"${c === L ? ' aria-current="true"' : ''}>${sprachen.find((l) => l.code === c).name}</a></li>`)
        .join('')}</ul></details>`,
    )
    // Sprache merken wie auf der Startseite: Englisch beim Besuch, Deutsch nur bei ausdrücklicher Wahl im Sprachmenü
    .replace(
      '<!--SPRACHSKRIPT-->',
      `<script>
(function () {
  function merkeSprache(l) { try { localStorage.setItem('kc_website_sprache', l); } catch (e) {} }
  if ('${L}' !== 'de') merkeSprache('${L}');
  var sprache = document.querySelector('.sprachwahl');
  sprache.querySelectorAll('a[hreflang]').forEach(function (a) { a.addEventListener('click', function () { merkeSprache(a.getAttribute('hreflang')); }); });
  document.addEventListener('click', function (e) { if (sprache.open && !sprache.contains(e.target)) sprache.open = false; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sprache.open) { sprache.open = false; sprache.querySelector('summary').focus(); } });
})();
</script>`,
    );
  if (L === 'en')
    for (const [de, en] of finanzEn) {
      if (!html.includes(de)) finanzFehlend.push(de);
      html = html.split(de).join(en);
    }
  return html;
};

// ---------- Unterseite /de/faq und /en/faq: Fragen und Antworten (Daria, 07.12.2026) ----------
// Texte in scripts/site/faq.mjs; die Abschnitte zur Sichtbarkeit kommen aus src/data/privacy.ts (PRIVACY_FAQ), dem
// einzigen Wortlaut dazu. Kopf, Überschrift und Fuß wie /support-by-testing. Jede Frage klappt einzeln auf (<details>),
// wie QuestionHint in der App; was aufklappt, scrollt sich ganz ins Bild. Jede Frage hat eine eigene Adresse (#id).
const { PRIVACY_FAQ } = await loadTs('src/data/privacy.ts');
const faqTexte = await import('./site/faq.mjs');
const faqSprachen = ['de', 'en'];
const faqFehlend = new Set();
const faqEn = (de) => {
  const en = faqTexte.privatheitEn[de];
  if (en == null) faqFehlend.add(de);
  return en ?? de;
};
// Abschnitte als [Deutsch, Englisch]; die aus privacy.ts bekommen ihr Englisch aus privatheitEn
const faqAbschnitte = [
  ...faqTexte.vorher,
  ...PRIVACY_FAQ.map((s) => ({
    heading: [s.heading, faqEn(s.heading)],
    items: s.items
      .filter((i) => !faqTexte.nurInDerApp.includes(i.question))
      .map((i) => ({ q: [i.question, faqEn(i.question)], a: [esc(i.answer), esc(faqEn(i.answer))] })),
  })),
  ...faqTexte.nachher,
];
const faqId = (s) =>
  s
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' })[c])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .replace(/^(.{0,60})-.{2,}$/, (m, kurz) => (m.length > 60 ? kurz : m));
// Antworten als Stichpunkte (Daria, 07.12.2026: „Antworten in Stichpunkten“): ein Satz je Punkt. Was vor dem
// Doppelpunkt steht („Schaufenster:“, „Von Digitalen Visitenkarten nie:“) und eine Antwort aus einem Wort („Nichts.“)
// stehen in Fett. Die Sätze selbst bleiben, wie sie in privacy.ts und faq.mjs stehen.
// Ein Wort vor dem Doppelpunkt („Schaufenster:“, „Gruppe:“) gilt für die folgenden Sätze: Es wird zur Zeile in Fett,
// die Sätze darunter zu eigenen Punkten.
const faqPunkte = (html) => {
  const gruppen = [{ titel: null, punkte: [] }];
  for (const satz of html.split(/(?<=[.?!])\s+(?=[A-ZÄÖÜ„“"])/)) {
    const kurz = satz.match(/^([^:<]{1,60}):\s(.+)$/);
    if (kurz && !kurz[1].includes(' ')) gruppen.push({ titel: kurz[1], punkte: [kurz[2]] });
    else if (kurz && kurz[1].split(' ').length <= 5) gruppen.at(-1).punkte.push(`<strong>${kurz[1]}:</strong> ${kurz[2]}`);
    else gruppen.at(-1).punkte.push(satz.split(' ').length <= 2 ? `<strong>${satz}</strong>` : satz);
  }
  const liste = (punkte) => punkte.map((p) => `<li>${p}</li>`).join('');
  return gruppen
    .filter((g) => g.punkte.length)
    .map((g) => (g.titel ? `<p class="faq-titel"><strong>${g.titel}</strong></p><ul>${liste(g.punkte)}</ul>` : `<ul>${liste(g.punkte)}</ul>`))
    .join('');
};
// Suchfeld wie SearchField in der App (src/components/SearchField.tsx): Fläche ohne Rand, Rand in Tinte nur
// im aktiven Feld, Lupe vorn (Phosphor, 18), Kreuz zum Leeren (close, 16), Zahl der Treffer klein darunter.
// Icons über dieselben Helfer wie der Prototyp: ph() aus phosphorSvgs.ts, icon() aus svgs.ts.
const faqLupe = sized(ph('magnifying-glass', tokens.color.text.secondary), 18);
const faqKreuz = sized(icon('close', M.ink), 16);
const faqSeite = (L) => {
  const t = uebersetzer(L);
  const n = L === 'de' ? 0 : 1;
  const titel = t('Fragen und Antworten', 'Questions and answers');
  const benutzt = new Set();
  const eindeutig = (s) => {
    let id = faqId(s);
    while (benutzt.has(id)) id += '-2';
    benutzt.add(id);
    return id;
  };
  return `<!doctype html>
<html lang="${L}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#EDEBE2">
<title>${esc(titel)} – KiezCoins</title>
<meta name="description" content="${esc(t('Was KiezCoins ist, was es kostet, wer was sieht und wie Du Deine Angaben schützt.', 'What KiezCoins is, what it costs, who sees what and how you protect your details.'))}">
<link rel="icon" href="/favicon.png">
<link rel="canonical" href="https://kiezcoins.de/${L}/faq">
${faqSprachen.map((c) => `<link rel="alternate" hreflang="${c}" href="https://kiezcoins.de/${c}/faq">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="https://kiezcoins.de/de/faq">
<link rel="preload" href="/fonts/SpaceGrotesk_400Regular.ttf" as="font" type="font/ttf" crossorigin>
<link rel="stylesheet" href="/seite.css?v=${version(seiteCss)}">
</head>
<body>
<div class="wrap">
<header class="top">
  <a class="brand" href="${pfad(L)}" aria-label="${t('KiezCoins, Startseite', 'KiezCoins, home')}">${sized(logoSeite, 48)}<span class="marke" lang="en">The Truly Prosocial App</span></a>
  <details class="sprachwahl"><summary aria-label="${t('Sprache', 'Language')}: ${sprachen.find((l) => l.code === L).name}">${L.toUpperCase()}</summary><ul>${faqSprachen
    .map((c) => `<li><a href="/${c}/faq" hreflang="${c}" lang="${c}"${c === L ? ' aria-current="true"' : ''}>${sprachen.find((l) => l.code === c).name}</a></li>`)
    .join('')}</ul></details>
</header>
<main>
<section class="faq" aria-labelledby="faq-titel">
  <h2 id="faq-titel">${titel}.</h2>
  <p>${t('Fehlt Dir eine Frage? <a href="#eigene-frage">Stell sie unten.</a>', 'Is a question missing? <a href="#eigene-frage">Ask it below.</a>')}</p>
  <div class="faq-suche" role="search">
    <div class="suchfeld">${faqLupe}<input id="faq-suche" type="search" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="${t('Fragen suchen', 'Search questions')}" aria-label="${t('Fragen suchen', 'Search questions')}"><button type="button" class="suchfeld-leeren" id="faq-leeren" aria-label="${t('Suche leeren', 'Clear search')}" hidden>${faqKreuz}</button></div>
    <p class="faq-treffer" id="faq-treffer" aria-live="polite"></p>
  </div>
${faqAbschnitte
  .map(
    (s) => `  <section class="faq-abschnitt" aria-labelledby="faq-${faqId(s.heading[0])}">
    <h3 id="faq-${faqId(s.heading[0])}">${esc(s.heading[n])}</h3>
    <div class="faq-liste">
${s.items
  .map((i) => `      <details class="faq-frage" id="${eindeutig(i.q[0])}"><summary>${esc(i.q[n])}</summary>${faqPunkte(i.a[n])}</details>`)
  .join('\n')}
    </div>
  </section>`,
  )
  .join('\n')}
  <section class="faq-abschnitt" id="eigene-frage" aria-labelledby="eigene-frage-titel">
    <h3 id="eigene-frage-titel">${t('Eigene Frage stellen', 'Ask your own question')}</h3>
    <div class="card">
      <form id="frage-form" novalidate>
        <label for="frage-text">${t('Deine Frage', 'Your question')}</label>
        <textarea id="frage-text" name="frage" rows="3" maxlength="1000" required></textarea>
        <label for="frage-mail">${t('Deine E-Mail-Adresse, wenn Du eine Antwort möchtest', 'Your email address, if you’d like an answer')}</label>
        <input id="frage-mail" name="email" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false">
        <p class="error" id="frage-fehler" role="alert" hidden></p>
        <button type="submit">${t('Frage stellen', 'Ask question')}</button>
      </form>
      <p class="faq-danke" id="frage-danke" role="status" hidden></p>
      <noscript><p class="error">${t('Ohne JavaScript schick uns Deine Frage bitte an <a href="mailto:kontakt@kiezcoins.de">kontakt@kiezcoins.de</a>.', 'Without JavaScript, please send your question to <a href="mailto:kontakt@kiezcoins.de">kontakt@kiezcoins.de</a>.')}</p></noscript>
      <p class="klein">${t('Häufige Fragen nehmen wir in diese Liste auf. Die Adresse nutzen wir nur für die Antwort. Mehr dazu im <a href="/datenschutz">Datenschutz</a>.', 'We add frequent questions to this list. We only use the address to answer you. More in our <a href="/datenschutz">privacy policy</a>.')}</p>
    </div>
  </section>
  <footer>
    <a href="${pfad(L)}">${t('Start', 'Home')}</a>
    <a href="/impressum">${t('Impressum', 'Legal notice')}</a>
    <a href="/datenschutz">${t('Datenschutz', 'Privacy')}</a>
    <a href="/nutzungsbedingungen">${t('Nutzungsbedingungen', 'Terms of use')}</a>
  </footer>
</section>
</main>
</div>
<script>
  (function () {
    var ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var fragen = [].slice.call(document.querySelectorAll('.faq-frage'));
    // Was aufklappt, scrollt sich ganz ins Bild (Projektregel); passt die Antwort nicht, steht die Frage oben
    fragen.forEach(function (d) {
      d.addEventListener('toggle', function () {
        if (!d.open || d.dataset.still) { delete d.dataset.still; return; }
        var r = d.getBoundingClientRect();
        if (r.bottom > innerHeight - 16 || r.top < 0) d.scrollIntoView({ block: r.height > innerHeight - 32 ? 'start' : 'nearest', behavior: ruhig ? 'auto' : 'smooth' });
      });
    });
    // Volltextsuche über Frage und Antwort: Jedes Wort muss vorkommen, Groß- und Kleinschreibung und ä/ae egal.
    // Treffer klappen auf, damit man sieht, wo das Wort steht; leeres Feld stellt den Stand davor wieder her.
    var texte = ${JSON.stringify({
      eins: t('1 Frage', '1 question'),
      viele: t('{n} Fragen', '{n} questions'),
      kurz: t('Bitte schreib Deine Frage in ein paar Worten.', 'Please write your question in a few words.'),
      mail: t('Das sieht nicht nach einer E-Mail-Adresse aus. Prüf sie bitte oder lass das Feld leer.', 'That doesn’t look like an email address. Please check it or leave the field empty.'),
      zuViele: t('Gerade kommen sehr viele Fragen auf einmal. Bitte versuch es in einer Stunde noch mal.', 'Lots of questions are arriving at once right now. Please try again in an hour.'),
      netz: t('Unser Server ist gerade nicht erreichbar. Prüf Deine Verbindung und tipp dann noch mal auf „Frage stellen“.', 'We can’t reach our server right now. Check your connection, then tap “Ask question” again.'),
      server: t('Unser Server hat die Frage nicht angenommen (Fehler {code}). Das liegt an uns. Schreib sie uns gern an kontakt@kiezcoins.de.', 'Our server didn’t accept the question (error {code}). That’s on us. Feel free to email it to kontakt@kiezcoins.de.'),
      danke: t('Danke für Deine Frage! Wir lesen sie bald.', 'Thanks for your question! We’ll read it soon.'),
      dankeMail: t('Danke für Deine Frage! Die Antwort schicken wir Dir an {mail}.', 'Thanks for your question! We’ll send the answer to {mail}.'),
      senden: t('Wird gesendet …', 'Sending …'),
    })};
    var feld = document.getElementById('faq-suche');
    var treffer = document.getElementById('faq-treffer');
    var abschnitte = [].slice.call(document.querySelectorAll('.faq-abschnitt:not(#eigene-frage)'));
    function norm(s) { return s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[„“”"‘’]/g, ''); }
    var inhalt = fragen.map(function (d) { return norm(d.textContent); });
    function suchen() {
      var woerter = norm(feld.value).split(/\s+/).filter(Boolean);
      var n = 0;
      fragen.forEach(function (d, i) {
        var passt = woerter.every(function (w) { return inhalt[i].indexOf(w) !== -1; });
        d.hidden = !passt;
        if (passt) n++;
        if (woerter.length && passt && !d.open) { d.dataset.still = '1'; d.dataset.gesucht = '1'; d.open = true; }
        if ((!woerter.length || !passt) && d.dataset.gesucht) { delete d.dataset.gesucht; d.open = false; }
      });
      abschnitte.forEach(function (a) { a.hidden = !a.querySelector('.faq-frage:not([hidden])'); });
      // Zahl nur bei Treffern, wie in der App; ohne Treffer keine Zeile (Daria, 07.12.2026)
      treffer.textContent = !woerter.length || !n ? '' : n === 1 ? texte.eins : texte.viele.replace('{n}', n);
    }
    var leeren = document.getElementById('faq-leeren');
    feld.addEventListener('input', function () { leeren.hidden = !feld.value; suchen(); });
    leeren.addEventListener('click', function () { feld.value = ''; leeren.hidden = true; suchen(); feld.focus(); });

    // Eigene Frage: speichert über faq_frage_einreichen (Migration 20261207000900_faq_fragen.sql)
    var api = ${JSON.stringify(config.supabaseUrl + '/rest/v1/rpc/faq_frage_einreichen')};
    var kopf = { apikey: ${JSON.stringify(config.publishableKey)}, 'Content-Type': 'application/json' };
    var form = document.getElementById('frage-form');
    var text = document.getElementById('frage-text');
    var mail = document.getElementById('frage-mail');
    var fehler = document.getElementById('frage-fehler');
    var knopf = form.querySelector('button');
    var knopfText = knopf.textContent;
    function zeigeFehler(t, f) { fehler.textContent = t; fehler.hidden = false; if (f) { f.setAttribute('aria-invalid', 'true'); f.focus(); } }
    [text, mail].forEach(function (f) { f.addEventListener('input', function () { fehler.hidden = true; f.removeAttribute('aria-invalid'); }); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var frage = text.value.trim();
      var adresse = mail.value.trim();
      if (frage.length < 5) return zeigeFehler(texte.kurz, text);
      if (adresse && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(adresse)) return zeigeFehler(texte.mail, mail);
      knopf.disabled = true; knopf.textContent = texte.senden;
      fetch(api, { method: 'POST', headers: kopf, body: JSON.stringify({ p_frage: frage, p_email: adresse || null, p_sprache: ${JSON.stringify(L)} }) })
        .then(function (r) {
          if (r.ok) {
            form.hidden = true;
            var danke = document.getElementById('frage-danke');
            danke.textContent = adresse ? texte.dankeMail.replace('{mail}', adresse) : texte.danke;
            danke.hidden = false;
            return;
          }
          return r.json().catch(function () { return {}; }).then(function (j) {
            var m = (j && j.message) || '';
            if (m === 'zu_kurz') zeigeFehler(texte.kurz, text);
            else if (m === 'ungueltig') zeigeFehler(texte.mail, mail);
            else if (m === 'zu_viele') zeigeFehler(texte.zuViele);
            else zeigeFehler(texte.server.replace('{code}', r.status));
          });
        })
        .catch(function () { zeigeFehler(texte.netz); })
        .then(function () { knopf.disabled = false; knopf.textContent = knopfText; });
    });

    // Link auf eine Frage (#id) öffnet sie
    function ausAdresse() {
      var d = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (d && d.classList.contains('faq-frage')) { d.dataset.still = '1'; d.open = true; d.scrollIntoView({ block: 'start' }); }
    }
    ausAdresse();
    addEventListener('hashchange', ausAdresse);
    // Sprachwahl schließt bei Klick daneben und mit Escape, wie auf der Startseite
    var sprache = document.querySelector('.sprachwahl');
    document.addEventListener('click', function (e) { if (sprache.open && !sprache.contains(e.target)) sprache.open = false; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sprache.open) { sprache.open = false; sprache.querySelector('summary').focus(); } });
  })();
</script>
</body>
</html>
`;
};

// ---------- Wunsch-Seite: /de/wunsch und /en/feature-request (Maria Arkadieff, 2026-12-30) ----------
// „einfache Seite hierfür. Sehr simpel“ für „Feature missing? We will very probably implement it for you on request.“
// auf der Kalender-Seite (scripts/site/themen/kalender.mjs), dazu „mit der Möglichkeit von Screenshot“. Aufbau wie
// „Eigene Frage stellen“ auf /faq: Karte mit Feldern, Knöpfe der Seite. Anhängen wie im Chat der App
// (src/components/ChatThreadView.tsx): Büroklammer „attach“, Vorschau 96 × 96 mit rundem Kreuz oben rechts wie
// ComposerPhoto (packages/posts/components/Composer.tsx). Speichern über die Edge Function `wunsch`
// (Migration 20261230004000_wuensche.sql). Nur zum Absenden da, darum noindex und nicht in der Sitemap.
const wunschSprachen = ['de', 'en'];
const wunschPfad = (L) => (L === 'de' ? '/de/wunsch' : '/en/feature-request');
const wunschKlammer = sized(icon('attach', M.ink), 20);
const wunschKreuz = sized(icon('close', '#FFFFFF'), 14);
const wunschSeite = (L) => {
  const t = uebersetzer(L);
  const titel = t('Fehlt Dir eine Funktion, die Du nützlich fändest?', 'Missing a feature you’d find useful?');
  return `<!doctype html>
<html lang="${L}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#EDEBE2">
<meta name="robots" content="noindex">
<title>${esc(titel)} – KiezCoins</title>
<link rel="icon" href="/favicon.png">
<link rel="canonical" href="https://kiezcoins.de${wunschPfad(L)}">
<link rel="preload" href="/fonts/SpaceGrotesk_400Regular.ttf" as="font" type="font/ttf" crossorigin>
<link rel="stylesheet" href="/seite.css?v=${version(seiteCss)}">
</head>
<body>
<div class="wrap schmal">
<header class="top">
  <a class="brand" href="${pfad(L)}" aria-label="${t('KiezCoins, Startseite', 'KiezCoins, home')}">${sized(logoSeite, 48)}<span class="marke" lang="en">The Truly Prosocial App</span></a>
  <details class="sprachwahl"><summary aria-label="${t('Sprache', 'Language')}: ${sprachen.find((l) => l.code === L).name}">${L.toUpperCase()}</summary><ul>${wunschSprachen
    .map((c) => `<li><a href="${wunschPfad(c)}" hreflang="${c}" lang="${c}"${c === L ? ' aria-current="true"' : ''}>${sprachen.find((l) => l.code === c).name}</a></li>`)
    .join('')}</ul></details>
</header>
<main>
<section class="faq wunsch" aria-labelledby="wunsch-titel">
  <h2 id="wunsch-titel">${esc(titel)}</h2>
  <p>${t('Beschreib uns die Funktion, die Dir fehlt. Ein Screenshot hilft uns, Deinen Wunsch zu verstehen.', 'Describe the feature you’re missing. A screenshot helps us understand your request.')}</p>
  <div class="card">
    <form id="wunsch-form" novalidate>
      <label for="wunsch-text">${t('Welche Funktion fehlt Dir?', 'Which feature is missing?')}</label>
      <textarea id="wunsch-text" name="wunsch" rows="4" maxlength="2000" required></textarea>
      <div class="anhaenge" id="wunsch-bilder" hidden></div>
      <input id="wunsch-datei" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden>
      <button type="button" class="button-zweit anhaengen" id="wunsch-anhaengen">${wunschKlammer}<span>${t('Screenshot anhängen', 'Attach screenshot')}</span></button>
      <p class="klein">${t('Bis zu 3 Bilder. Du kannst einen Screenshot auch in das Textfeld einfügen.', 'Up to 3 images. You can also paste a screenshot into the text field.')}</p>
      <label for="wunsch-mail">${t('Deine E-Mail-Adresse, wenn Du eine Antwort möchtest', 'Your email address, if you’d like an answer')}</label>
      <input id="wunsch-mail" name="email" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false">
      <p class="error" id="wunsch-fehler" role="alert" hidden></p>
      <button type="submit">${t('Wunsch senden', 'Send request')}</button>
    </form>
    <p class="faq-danke" id="wunsch-danke" role="status" hidden></p>
    <noscript><p class="error">${t('Ohne JavaScript schick uns Deinen Wunsch bitte an <a href="mailto:kontakt@kiezcoins.de">kontakt@kiezcoins.de</a>.', 'Without JavaScript, please send your request to <a href="mailto:kontakt@kiezcoins.de">kontakt@kiezcoins.de</a>.')}</p></noscript>
    <p class="klein">${t('Deinen Wunsch und die Screenshots sehen nur wir. Das System löscht beides nach 180 Tagen. Die Adresse nutzen wir nur für die Antwort. Mehr dazu im <a href="/datenschutz">Datenschutz</a>.', 'Only we see your request and the screenshots. The system deletes both after 180 days. We only use the address to answer you. More in our <a href="/datenschutz">privacy policy</a>.')}</p>
  </div>
  <footer>
    <a href="${pfad(L)}">${t('Start', 'Home')}</a>
    <a href="/impressum">${t('Impressum', 'Legal notice')}</a>
    <a href="/datenschutz">${t('Datenschutz', 'Privacy')}</a>
    <a href="/nutzungsbedingungen">${t('Nutzungsbedingungen', 'Terms of use')}</a>
  </footer>
</section>
</main>
</div>
<script>
  (function () {
    var texte = ${JSON.stringify({
      kurz: t('Bitte beschreib die Funktion in ein paar Worten.', 'Please describe the feature in a few words.'),
      mail: t('Das sieht nicht nach einer E-Mail-Adresse aus. Prüf sie bitte oder lass das Feld leer.', 'That doesn’t look like an email address. Please check it or leave the field empty.'),
      viele: t('Du kannst bis zu 3 Bilder anhängen.', 'You can attach up to 3 images.'),
      art: t('Das System nimmt Bilder als PNG, JPEG oder WebP an.', 'The system accepts images as PNG, JPEG or WebP.'),
      gross: t('Dieses Bild ist zu groß. Bitte hänge einen kleineren Ausschnitt an.', 'This image is too large. Please attach a smaller section.'),
      zuViele: t('Von Deinem Internetanschluss kamen gerade viele Wünsche. Bitte versuch es in 10 Minuten noch mal.', 'Lots of requests came from your connection just now. Please try again in 10 minutes.'),
      aus: t('Wünsche nehmen wir gerade nur per Mail an: kontakt@kiezcoins.de.', 'Right now we only take requests by email: kontakt@kiezcoins.de.'),
      netz: t('Unser Server ist gerade nicht erreichbar. Prüf Deine Verbindung und tipp dann noch mal auf „Wunsch senden“.', 'We can’t reach our server right now. Check your connection, then tap “Send request” again.'),
      server: t('Unser Server hat den Wunsch nicht angenommen (Fehler {code}). Das liegt an uns. Schreib ihn uns gern an kontakt@kiezcoins.de.', 'Our server didn’t accept the request (error {code}). That’s on us. Feel free to email it to kontakt@kiezcoins.de.'),
      danke: t('Danke für Deinen Wunsch! Wir lesen ihn bald.', 'Thanks for your request! We’ll read it soon.'),
      dankeMail: t('Danke für Deinen Wunsch! Die Antwort schicken wir Dir an {mail}.', 'Thanks for your request! We’ll send the answer to {mail}.'),
      senden: t('Wird gesendet …', 'Sending …'),
      entfernen: t('Screenshot entfernen', 'Remove screenshot'),
    })};
    var api = ${JSON.stringify(config.supabaseUrl + '/functions/v1/wunsch')};
    var kreuz = ${JSON.stringify(wunschKreuz)};
    var MAX = 3, MAX_BYTES = 5 * 1024 * 1024, ARTEN = ['image/png', 'image/jpeg', 'image/webp'];
    var form = document.getElementById('wunsch-form');
    var text = document.getElementById('wunsch-text');
    var mail = document.getElementById('wunsch-mail');
    var datei = document.getElementById('wunsch-datei');
    var anhaengen = document.getElementById('wunsch-anhaengen');
    var liste = document.getElementById('wunsch-bilder');
    var fehler = document.getElementById('wunsch-fehler');
    var knopf = form.querySelector('button[type="submit"]');
    var knopfText = knopf.textContent;
    // Von welcher Seite der Wunsch kommt (?von=kalender-app), nur Kleinbuchstaben, Ziffern und Bindestrich
    var von = (new URLSearchParams(location.search).get('von') || '').toLowerCase();
    if (!/^[a-z0-9-]{1,40}$/.test(von)) von = '';
    var bilder = [];
    function zeigeFehler(t, f) { fehler.textContent = t; fehler.hidden = false; if (f) { f.setAttribute('aria-invalid', 'true'); f.focus(); } }
    [text, mail].forEach(function (f) { f.addEventListener('input', function () { fehler.hidden = true; f.removeAttribute('aria-invalid'); }); });

    function zeichnen() {
      liste.innerHTML = '';
      bilder.forEach(function (b, i) {
        var el = document.createElement('div');
        el.className = 'anhang';
        var img = document.createElement('img');
        img.src = b.url; img.alt = '';
        var weg = document.createElement('button');
        weg.type = 'button'; weg.className = 'anhang-weg'; weg.setAttribute('aria-label', texte.entfernen); weg.innerHTML = kreuz;
        weg.addEventListener('click', function () { URL.revokeObjectURL(b.url); bilder.splice(i, 1); zeichnen(); anhaengen.focus(); });
        el.appendChild(img); el.appendChild(weg); liste.appendChild(el);
      });
      liste.hidden = !bilder.length;
      anhaengen.hidden = bilder.length >= MAX;
    }
    // Große Bildschirmfotos (Retina, 5K) werden verkleinert statt abgelehnt: längste Seite 2560, JPEG
    function verkleinern(f) {
      return new Promise(function (ok) {
        var img = new Image();
        img.onload = function () {
          var s = Math.min(1, 2560 / Math.max(img.naturalWidth, img.naturalHeight));
          var c = document.createElement('canvas');
          c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(img.src);
          c.toBlob(function (b) { ok(b && b.size <= MAX_BYTES ? b : null); }, 'image/jpeg', 0.9);
        };
        img.onerror = function () { ok(null); };
        img.src = URL.createObjectURL(f);
      });
    }
    function hinzu(dateien) {
      fehler.hidden = true;
      var neu = [].slice.call(dateien || []);
      if (!neu.length) return;
      if (bilder.length + neu.length > MAX) { zeigeFehler(texte.viele); neu = neu.slice(0, MAX - bilder.length); }
      neu.reduce(function (p, f) {
        return p.then(function () {
          if (ARTEN.indexOf(f.type) === -1) return zeigeFehler(texte.art);
          return (f.size > MAX_BYTES ? verkleinern(f) : Promise.resolve(f)).then(function (b) {
            if (!b) return zeigeFehler(texte.gross);
            if (bilder.length < MAX) bilder.push({ blob: b, url: URL.createObjectURL(b) });
          });
        });
      }, Promise.resolve()).then(zeichnen);
    }
    anhaengen.addEventListener('click', function () { datei.click(); });
    datei.addEventListener('change', function () { hinzu(datei.files); datei.value = ''; });
    // Einfügen (Cmd/Strg+V) und Hineinziehen: Bilder werden angehängt, Text bleibt Text
    text.addEventListener('paste', function (e) {
      var f = [].slice.call((e.clipboardData && e.clipboardData.files) || []).filter(function (x) { return /^image\\//.test(x.type); });
      if (f.length) { e.preventDefault(); hinzu(f); }
    });
    form.addEventListener('dragover', function (e) { if ([].indexOf.call(e.dataTransfer.types, 'Files') !== -1) e.preventDefault(); });
    form.addEventListener('drop', function (e) { if (e.dataTransfer.files.length) { e.preventDefault(); hinzu(e.dataTransfer.files); } });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var wunsch = text.value.trim();
      var adresse = mail.value.trim();
      if (wunsch.length < 5) return zeigeFehler(texte.kurz, text);
      if (adresse && !/^[^@\\s]+@[^@\\s]+\\.[^@\\s]{2,}$/.test(adresse)) return zeigeFehler(texte.mail, mail);
      var daten = new FormData();
      daten.append('wunsch', wunsch);
      if (adresse) daten.append('email', adresse);
      daten.append('sprache', ${JSON.stringify(L)});
      if (von) daten.append('von', von);
      bilder.forEach(function (b, i) { daten.append('bild', b.blob, 'bild-' + (i + 1)); });
      knopf.disabled = true; knopf.textContent = texte.senden;
      fetch(api, { method: 'POST', body: daten })
        .then(function (r) {
          if (r.ok) {
            form.hidden = true;
            var danke = document.getElementById('wunsch-danke');
            danke.textContent = adresse ? texte.dankeMail.replace('{mail}', adresse) : texte.danke;
            danke.hidden = false;
            return;
          }
          return r.json().catch(function () { return {}; }).then(function (j) {
            var m = (j && j.error) || '';
            if (m === 'zu_kurz') zeigeFehler(texte.kurz, text);
            else if (m === 'ungueltig') zeigeFehler(texte.mail, mail);
            else if (m === 'bild_viele') zeigeFehler(texte.viele);
            else if (m === 'bild_art') zeigeFehler(texte.art);
            else if (m === 'bild_gross') zeigeFehler(texte.gross);
            else if (r.status === 429) zeigeFehler(texte.zuViele);
            else if (m === 'notaus') zeigeFehler(texte.aus);
            else zeigeFehler(texte.server.replace('{code}', r.status));
          });
        })
        .catch(function () { zeigeFehler(texte.netz); })
        .then(function () { knopf.disabled = false; knopf.textContent = knopfText; });
    });
    // Sprachwahl schließt bei Klick daneben und mit Escape, wie auf der Startseite
    var sprache = document.querySelector('.sprachwahl');
    document.addEventListener('click', function (e) { if (sprache.open && !sprache.contains(e.target)) sprache.open = false; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sprache.open) { sprache.open = false; sprache.querySelector('summary').focus(); } });
  })();
</script>
</body>
</html>
`;
};

// ---------- Themenseiten: /de/crossposting, /de/to-do-liste-app, /de/habit-tracker, /de/kalender-app,
// /de/digitale-visitenkarte, /de/nachbarschafts-app, /de/cafes-und-laeden (26.12.2026) und ihre englischen Gegenstücke
// (Maria Arkadieff, 22.12.2026) ----------
// Je Thema eine Seite zu einem viel gesuchten Begriff (Recherche /mnt/project-files/suchbegriffe/). Texte in
// scripts/site/crossposting.mjs und scripts/site/themen/*.mjs. Aufbau und Optik wie /faq: Abschnitte mit Überschrift
// links, Inhalt rechts. Dazu strukturierte Daten (schema.org SoftwareApplication mit Preis 0 und FAQPage), damit
// Suchmaschinen und KI-Suchen Preis, Funktionen und Antworten wörtlich übernehmen können. `{name}` in Links zeigt auf
// die Themenseite mit diesem Dateinamen in der Sprache der Seite. In der Überschrift bricht „To-do“ nicht am Bindestrich
// (Wortverbinder), sonst steht am Handy „To-“ allein am Zeilenende.
const themen = {
  crossposting: await import('./site/crossposting.mjs'),
  ...Object.fromEntries(
    await Promise.all(['to-do-liste', 'habit-tracker', 'kalender', 'gemeinsamer-kalender', 'visitenkarte', 'nachbarschaft', 'cafe', 'buffer-alternative', 'ki-posten'].map(async (k) => [k, await import(`./site/themen/${k}.mjs`)])),
  ),
};
// Entwürfe (scripts/site/themen/entwuerfe/, Plan „Suchseiten“ vom 28.12.2026) baut nur KC_ENTWURF=1 zum Ansehen, immer
// mit noindex. Vercel setzt die Variable nicht, auf kiezcoins.de erscheinen sie also nie. `ersetzt` nimmt den Platz
// einer bestehenden Seite ein.
if (process.env.KC_ENTWURF === '1') {
  for (const datei of readdirSync(join(siteDir, 'themen', 'entwuerfe')).filter((d) => d.endsWith('.mjs'))) {
    const m = await import(`./site/themen/entwuerfe/${datei}`);
    themen[m.ersetzt ?? datei.replace(/\.mjs$/, '')] = { ...m, noindex: true };
  }
}
const themenSprachen = ['de', 'en'];
const themaDatum = (stand, L) =>
  new Date(`${stand}T12:00:00Z`).toLocaleDateString(L === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' });
const ohneHtml = (s) => s.replace(/<[^>]+>/g, '');
// Name eines Abschnitts für die Zählung: deutsche Überschrift ohne Umlaute und Satzzeichen („So geht es“ → so-geht-es)
const zaehlName = (h) =>
  h.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
// Einrichtungszeit statt Download-Knöpfen (Themenseite mit `einrichtung`, Maria 26.12.2026): senkrechte Leiste, ein Stück je Schritt,
// Höhe nach Minuten, am Ende ein Link zum Einstieg für Betriebe
function einrichtungLeiste(e, n) {
  return `<div class="cp-dauer">
      <p class="cp-dauer-gesamt">${esc(e.gesamt[n])}</p>
      <ol class="cp-dauer-leiste">${[...e.schritte.filter((s) => !s.optional), ...e.schritte.filter((s) => s.optional)]
        .map(
          (s, i, alle) =>
            `${s.optional && !alle[i - 1]?.optional ? `<li class="cp-dauer-zwischen">Optional</li>` : ''}<li style="--min: ${s.min}"${s.optional ? ' class="is-optional"' : ''}><span class="cp-dauer-min">${s.min}\u00a0${n === 0 ? 'Min.' : 'min'}</span><span class="cp-dauer-text">${esc(s.text[n])}${s.was ? ` <span class="cp-dauer-was">(${esc(s.was[n])})</span>` : ''}</span></li>`,
        )
        .join('')}</ol>
      <div class="top-links cp-wege"><a class="top-link is-haupt cp-einrichten" href="${esc(e.link.href[n])}" data-klick="einrichten">${esc(e.link.text[n])}</a></div>${
        e.mehr ? `\n      <p class="cp-dauer-mehr"><a href="${esc(e.mehr.href[n])}">${esc(e.mehr.text[n])}</a></p>` : ''
      }
    </div>`;
}

// Echte App im Telefon der Themenseite (Maria Arkadieff, 29.12.2026, Kalender-Seite: „aktuelle App mit einer begrenzten
// lokalen DB“): Die App läuft dort als Vorführung mit Beispieldaten (packages/daten/lib/presentationKalender.ts), nichts
// geht an die Datenbank. Bis sie „bereit“ meldet, steht der Bildschirm aus scripts/site/bildschirme da; ohne JavaScript
// bleibt es bei ihm. Meldet sie sich nicht, zeigt das Telefon sie trotzdem 6 s nach dem Laden. Die Adresse kommt aus
// scripts/site/kalender-adresse.mjs (über `vorfuehrung.src` der Themenseite).
// Themen-Blasen: Drüberfahren (Maus), Fokus oder Tippen öffnet die Punkte eines Themas; Schleier, Escape oder Weggehen schließt.
// Ohne export eingebettet, damit es im Seitenskript läuft (eine Quelle für die Hand der Blasen)
const HAND_JS = readFileSync(new URL('./site/blase-hand.mjs', import.meta.url), 'utf8').replace(/^export /gm, '');
const CLUSTER_SKRIPT = `<script>
  (function () {
    var NS = 'http://www.w3.org/2000/svg';
    var ruhig = matchMedia('(prefers-reduced-motion: reduce)');
    // Umrisse: scripts/site/blase-hand.mjs (Icons-Thread, Linie der Klartext-Icons), hier eingebettet
${HAND_JS}
    function zeichnen(el, saat, oval) {
      el._saat = saat; el._oval = oval;
      if (!el.offsetWidth) return;
      var svg = el.querySelector(':scope > .cl-hand');
      var w = el.offsetWidth, h = el.offsetHeight;
      if (!svg) {
        svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'cl-hand'); svg.setAttribute('aria-hidden', 'true');
        ['f', 'l'].forEach(function (c) { var p = document.createElementNS(NS, 'path'); p.setAttribute('class', c); svg.appendChild(p); });
        el.insertBefore(svg, el.firstChild);
      }
      if (svg._w === w && svg._h === h) return;
      svg._w = w; svg._h = h;
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      // Themen oval (Maria, 22:37: „runder“), Punkte als Pillen
      var b = blase(w, h, saat, oval ? { oval: true } : {});
      svg.lastChild.setAttribute('d', b.d);
      svg.firstChild.setAttribute('d', b.dFlaeche);
    }
    // Breite und Höhe der Textzeilen (Range, ohne Innenabstand und ohne Drehung)
    function zeilen(el) {
      if (el.getAnimations) el.getAnimations().forEach(function (a) { if (!(window.CSSAnimation && a instanceof CSSAnimation)) a.finish(); });
      var rg = document.createRange(); rg.selectNodeContents(el);
      var l = Infinity, r = -Infinity, o = Infinity, u = -Infinity;
      [].slice.call(rg.getClientRects()).forEach(function (q) { if (q.width && q.height < 40) { l = Math.min(l, q.left); r = Math.max(r, q.right); o = Math.min(o, q.top); u = Math.max(u, q.bottom); } });
      return r > l ? [r - l, u - o] : [el.offsetWidth, el.offsetHeight];
    }
    // Punkt-Blase eng um den Text: Breite = längste Zeile plus Innenabstand
    function enge(li) {
      li.style.width = ''; li.style.rotate = '0deg';
      var z = zeilen(li), cs = getComputedStyle(li);
      li.style.width = Math.ceil(z[0] + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 1) + 'px';
      li.style.rotate = '';
    }
    // Thema als Oval um Bild und Wort. Ein Rechteck passt bei √2 seiner Maße genau in eine Ellipse; darüber hinaus
    // bleibt Luft zur Linie (Maria, 30.12.2026: „etwas mehr Padding nach innen“)
    function oval(k) {
      k.style.width = ''; k.style.height = ''; k.style.rotate = '0deg'; k.style.scale = '1';
      var z = zeilen(k.querySelector('.cl-wort')), bild = k.querySelector('.cl-bild');
      var bw = bild ? bild.offsetWidth : 0, bh = bild ? bild.offsetHeight + parseFloat(getComputedStyle(bild).marginBottom) : 0;
      var iw = Math.max(z[0], bw), ih = z[1] + bh;
      var w = Math.ceil(iw * 1.36 + 44), h = Math.ceil(ih * 1.4 + 34);
      // Flacher als etwa 2,4 : 1 wird jedes Oval eine Spindel (Icons-Thread, 29.12.): dann mehr Höhe
      h = Math.max(h, Math.ceil(w / 2.3));
      k.style.width = w + 'px'; k.style.height = h + 'px';
      k.style.rotate = ''; k.style.scale = '';
    }
    // Kästen auseinanderschieben (Abstand g), feste bleiben stehen
    function entzerren(B, W, g, yMin) {
      for (var it = 0; it < 80; it++) {
        var bewegt = false;
        for (var a = 0; a < B.length; a++) for (var c = a + 1; c < B.length; c++) {
          var p = B[a], q = B[c]; if (p.fest && q.fest) continue;
          var dx = (q.x + q.w / 2) - (p.x + p.w / 2), dy = (q.y + q.h / 2) - (p.y + p.h / 2);
          var ox = (p.w + q.w) / 2 + g - Math.abs(dx), oy = (p.h + q.h) / 2 + g - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          bewegt = true;
          var fp = p.fest ? 0 : q.fest ? 1 : 0.5, fq = 1 - fp;
          if (oy < ox) { var sy = dy >= 0 ? 1 : -1; p.y -= sy * oy * fp; q.y += sy * oy * fq; }
          else { var sx = dx >= 0 ? 1 : -1; p.x -= sx * ox * fp; q.x += sx * ox * fq; }
        }
        B.forEach(function (b) { if (!b.fest) { b.x = Math.max(0, Math.min(W - b.w, b.x)); b.y = Math.max(yMin, b.y); } });
        if (!bewegt) break;
      }
    }
    function ueberlapp(B, g) {
      var s = 0;
      for (var a = 0; a < B.length; a++) for (var c = a + 1; c < B.length; c++) {
        var p = B[a], q = B[c];
        var ox = (p.w + q.w) / 2 + g - Math.abs((q.x + q.w / 2) - (p.x + p.w / 2)), oy = (p.h + q.h) / 2 + g - Math.abs((q.y + q.h / 2) - (p.y + p.h / 2));
        if (ox > 0 && oy > 0) s += Math.min(ox, oy);
      }
      return s;
    }
    // Radius einer Ellipse (Halbachsen a, b) in Richtung (ux, uy)
    function radius(a, b, ux, uy) { return 1 / Math.sqrt(ux * ux / (a * a) + uy * uy / (b * b)); }
    // Zwei Körper weich auseinander, wenn sie sich näher als g kommen; feste geben nicht nach. Gibt die Überlappung zurück.
    function stossen(p, q, g, weich) {
      var dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 0.01, ux = dx / d, uy = dy / d;
      var ueber = radius(p.a, p.b, ux, uy) + radius(q.a, q.b, ux, uy) + g - d;
      if (ueber <= 0) return 0;
      var fp = p.fest ? 0 : q.fest ? 1 : q.m / (p.m + q.m), fq = 1 - fp, k = ueber * weich;
      p.x -= ux * k * fp; p.y -= uy * k * fp; q.x += ux * k * fq; q.y += uy * k * fq;
      // Geschwindigkeit entlang der Stoßrichtung angleichen (weicher Stoß, kein Abprallen)
      var rv = (q.vx - p.vx) * ux + (q.vy - p.vy) * uy;
      if (rv < 0) { p.vx += ux * rv * fp; p.vy += uy * rv * fp; q.vx -= ux * rv * fq; q.vy -= uy * rv * fq; }
      return ueber;
    }

    function start(cl, ci) {
      cl.classList.add('is-js');
      var kerne = [].slice.call(cl.querySelectorAll('.cl-kern'));
      var feld = function (k) { return document.getElementById(k.getAttribute('aria-controls')); };
      var punkte = function (k) { return [].slice.call(feld(k).querySelectorAll('li')); };
      var schleier = document.createElement('div'); schleier.className = 'cl-schleier'; schleier.setAttribute('aria-hidden', 'true');
      cl.insertBefore(schleier, cl.querySelector('.cl-felder'));
      var offen = null, breit = false, W = 0, H = 0, G = 8;
      // Körper: Themen und Sticker; x, y ist die Mitte, hx, hy der Platz in der Traube
      var koerper = kerne.map(function (k, i) { return { el: k, kern: true, m: 1, i: i, x: 0, y: 0, vx: 0, vy: 0, sx: 0, sy: 0 }; });
      var hindernisse = [];

      // Traube (Maria, 30.12.2026: „am Anfang enge beieinander“, „als mehr als ein Ding wirken, weniger als isolierte Inseln“):
      // alle Blasen zur Mitte gezogen, bis sie sich fast berühren. Breit zieht es senkrecht stärker, damit die Traube in die
      // Breite geht; schmal begrenzt die Bühne die Breite.
      function packen() {
        var cx = W / 2, cy = 0, n = koerper.length;
        koerper.forEach(function (b, i) {
          var w = (i / n) * Math.PI * 2 + 0.6;
          b.x = cx + Math.cos(w) * (breit ? 90 : 40); b.y = cy + Math.sin(w) * 40;
        });
        for (var it = 0; it < 500; it++) {
          koerper.forEach(function (b) {
            var zug = b.kern ? 0.03 : 0.012;
            b.x += (cx - b.x) * zug * (breit ? 0.45 : 1); b.y += (cy - b.y) * zug * (breit ? 1.3 : 0.5);
          });
          for (var a = 0; a < n; a++) for (var c = a + 1; c < n; c++) stossen(koerper[a], koerper[c], G, 0.5);
          koerper.forEach(function (b) { b.x = Math.max(b.a, Math.min(W - b.a, b.x)); });
        }
        var oben = Infinity, unten = -Infinity;
        koerper.forEach(function (b) { oben = Math.min(oben, b.y - b.b); unten = Math.max(unten, b.y + b.b); });
        koerper.forEach(function (b) { b.y += 10 - oben; b.hx = b.x; b.hy = b.y; b.vx = b.vy = 0; });
        H = Math.ceil(unten - oben + 20);
        cl.style.setProperty('--hoehe', H + 'px');
      }

      function legen() {
        W = cl.clientWidth;
        breit = W >= 760;
        G = breit ? 8 : 6;
        cl.classList.toggle('is-breit', breit);
        kerne.forEach(oval);
        koerper.forEach(function (b) {
          b.w = b.el.offsetWidth; b.h = b.el.offsetHeight;
          // Sticker sind rund; Themen als Ellipse etwas innerhalb des Rahmens (die Linie läuft am Rand)
          b.a = b.kern ? b.w / 2 - 1 : b.w * 0.42; b.b = b.kern ? b.h / 2 - 1 : b.h * 0.42;
        });
        packen();
        // Punkte: Breite und Umriss hängen nicht von der Lage ab
        kerne.forEach(function (k, i) {
          var f = feld(k), war = f.classList.contains('is-offen'); f.classList.add('is-offen');
          var PW = breit ? 330 : Math.min(340, W - 4);
          punkte(k).forEach(function (li, j) { li.style.setProperty('--w', PW + 'px'); enge(li); li._w = li.offsetWidth; li._h = li.offsetHeight; zeichnen(li, 503 + i * 41 + j * 13, false); });
          if (!war) f.classList.remove('is-offen');
        });
        koerper.forEach(setzen);
        kerne.forEach(function (k, i) { zeichnen(k, 101 + ci * 31 + i * 17, true); });
        if (offen) kranz(offen);
      }
      function setzen(b) {
        // left/top statt transform: rotate, scale und das Schweben (translate) wirken sonst auch auf die Verschiebung
        b.el.style.left = (b.x - b.w / 2).toFixed(1) + 'px'; b.el.style.top = (b.y - b.h / 2).toFixed(1) + 'px';
      }

      // Punkte rund um ihr Thema (breit) oder darüber und darunter (schmal), dicht daran; das Thema bleibt stehen.
      // Sie dürfen über die Bühne hinausragen, der Schleier liegt dann über der ganzen Seite.
      // Decke: Weder Themen noch Punkte rücken in die Überschrift des Abschnitts (Koordinator, 30.12.2026, nach Marias
      // neuem Thema „Fehlt eine Funktion?“ lief die Linie durch „What you can do with it“). Wert relativ zur Bühne.
      function decke() { var h2 = cl.closest('section').querySelector('h2'); return h2 ? h2.getBoundingClientRect().bottom + 24 - cl.getBoundingClientRect().top : 0; }
      function kranz(k) {
        var dk = decke();
        // Gerechnet wird am Platz des Themas in der Traube; dorthin gleitet es beim Öffnen zurück
        var t = koerper[kerne.indexOf(k)], lis = punkte(k), cx = t.hx, cy = t.hy, n = lis.length, g = 12;
        var P = lis.map(function (li) { return { w: li._w, h: li._h }; });
        var tb = { x: cx - t.w / 2, y: cy - t.h / 2, w: t.w, h: t.h }, best = null;
        if (breit) {
          // Kranz: Richtungen gleichmäßig verteilt, in 15°-Schritten gedreht; genommen wird die Lage, in der die Punkte am
          // wenigsten verschoben werden müssen und möglichst auf der Bühne bleiben
          var a = t.w / 2 - 2, bb = t.h / 2 - 2;
          for (var rot = 0; rot < 360; rot += 15) {
            var K = [{ x: tb.x, y: tb.y, w: tb.w, h: tb.h, fest: true }], ideal = [];
            P.forEach(function (p, j) {
              var wi = (rot + j * 360 / n - 90) * Math.PI / 180, dx = Math.cos(wi), dy = Math.sin(wi);
              var re = radius(a, bb, dx, dy);
              var rb = Math.min(Math.abs(dx) > 1e-6 ? p.w / 2 / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-6 ? p.h / 2 / Math.abs(dy) : Infinity);
              var d = re + rb + g, px = cx + dx * d - p.w / 2, py = cy + dy * d - p.h / 2;
              ideal.push([px, py]); K.push({ x: px, y: py, w: p.w, h: p.h });
            });
            entzerren(K, W, g, dk);
            var kosten = ueberlapp(K, 0) * 1000;
            K.slice(1).forEach(function (q, j) {
              kosten += Math.hypot(q.x - ideal[j][0], q.y - ideal[j][1]) * 2 + Math.hypot(q.x + q.w / 2 - cx, q.y + q.h / 2 - cy);
              if (q.y < 0) kosten -= q.y * 3;
            });
            if (!best || kosten < best.k) best = { k: kosten, L: K.slice(1) };
          }
        } else {
          // Schmal: die kürzesten Punkte darüber (höchstens die Hälfte), der Rest darunter, gestapelt und dicht am Thema
          var nachH = P.map(function (p, j) { return j; }).sort(function (a, c) { return P[a].h - P[c].h; });
          var o = Math.min(Math.ceil(n / 2), Math.max(0, Math.floor(n * tb.y / Math.max(1, H)) + 1));
          // Nur so viele darüber, wie unter die Decke passen
          while (o > 0 && tb.y - nachH.slice(0, o).reduce(function (s, j) { return s + P[j].h + g; }, 0) < dk) o--;
          var oben = nachH.slice(0, o).sort(function (a, c) { return a - c; }), unten = [], L = [], y = tb.y - g;
          for (var j = 0; j < n; j++) if (oben.indexOf(j) < 0) unten.push(j);
          for (j = oben.length - 1; j >= 0; j--) { y -= P[oben[j]].h; L[oben[j]] = { y: y }; y -= g; }
          y = tb.y + tb.h + g;
          unten.forEach(function (j) { L[j] = { y: y }; y += P[j].h + g; });
          L.forEach(function (q, j) { q.w = P[j].w; q.h = P[j].h; q.x = Math.max(0, Math.min(W - q.w, cx - q.w / 2 + (j % 2 ? 10 : -10))); });
          best = { L: L };
        }
        hindernisse = [];
        best.L.forEach(function (q, j) {
          var li = lis[j];
          li.style.setProperty('--x', q.x + 'px'); li.style.setProperty('--y', q.y + 'px');
          li._dx = cx - (q.x + q.w / 2); li._dy = cy - (q.y + q.h / 2);
          // Breit weichen die anderen Themen den Punkten aus (Ellipse um die Pille); schmal ist kein Platz dafür, dort
          // liegen die Punkte nur über dem Schleier
          if (breit) hindernisse.push({ x: q.x + q.w / 2, y: q.y + q.h / 2, a: q.w * 0.56, b: q.h * 0.62, fest: true, vx: 0, vy: 0, m: 9 });
        });
      }

      // ---------- Bewegung: Feder zur Traube mit Dämpfung wie bei der Meldung „Im App Store“ ----------
      var laeuft = false, letzte = 0, gezogen = null;
      function wecken() { if (!laeuft && !ruhig.matches) { laeuft = true; letzte = performance.now(); requestAnimationFrame(schritt); } }
      function schritt(jetzt) {
        var dt = Math.min(0.033, (jetzt - letzte) / 1000); letzte = jetzt;
        var dDecke = decke();
        var ruhe = true;
        koerper.forEach(function (b) {
          if (b === gezogen) {
            // Gegriffen: folgt dem Finger oder der Maus mit etwas Federn
            b.vx += ((b.zx - b.x) * 420 - b.vx * 34) * dt; b.vy += ((b.zy - b.y) * 420 - b.vy * 34) * dt;
          } else if (b.fest) {
            // Offenes Thema: gibt beim Stoßen nicht nach, gleitet aber zügig an seinen Platz
            b.vx += ((b.hx - b.x) * 160 - b.vx * 24) * dt; b.vy += ((b.hy - b.y) * 160 - b.vy * 24) * dt;
          } else {
            // Zurück in die Traube: weich, etwas träge (Federhärte je Blase verschieden, damit sie nicht im Gleichschritt gehen)
            var k = 26 + (b.i % 3) * 5;
            b.vx += ((b.hx - b.x) * k - b.vx * 7) * dt; b.vy += ((b.hy - b.y) * k - b.vy * 7) * dt;
          }
          b.x += b.vx * dt; b.y += b.vy * dt;
        });
        var alle = koerper.concat(hindernisse);
        for (var r = 0; r < 3; r++) {
          for (var a = 0; a < alle.length; a++) for (var c = a + 1; c < alle.length; c++) {
            if (alle[a].fest && alle[c].fest) continue;
            stossen(alle[a], alle[c], G, 0.6);
          }
        }
        koerper.forEach(function (b) {
          b.x = Math.max(b.a, Math.min(W - b.a, b.x));
          if (b.y - b.b < dDecke) { b.y = dDecke + b.b; if (b.vy < 0) b.vy = 0; }
          setzen(b);
          if (b === gezogen || Math.abs(b.vx) + Math.abs(b.vy) > 3 || Math.abs(b.hx - b.x) + Math.abs(b.hy - b.y) > 0.6) ruhe = false;
        });
        if (ruhe) { koerper.forEach(function (b) { b.x = b.hx; b.y = b.hy; b.vx = b.vy = 0; setzen(b); }); laeuft = false; return; }
        requestAnimationFrame(schritt);
      }
      // Anstoßen: alle Körper bekommen einen Schub weg vom Punkt (x, y), nach Nähe abgestuft
      function stupsen(x, y, kraft, ausser) {
        koerper.forEach(function (b) {
          if (b.fest || b === ausser) return;
          var dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1, s = kraft * Math.max(0, 1 - d / 420);
          b.vx += dx / d * s; b.vy += dy / d * s;
        });
        wecken();
      }

      var zu = null, warte = null;
      function schliessen() {
        clearTimeout(zu); clearTimeout(warte);
        if (schliesst) { var lauf = schliesst; schliesst = null; lauf.forEach(function (a) { a.cancel(); }); }
        if (!offen) return;
        offen.setAttribute('aria-expanded', 'false'); feld(offen).classList.remove('is-offen');
        koerper[kerne.indexOf(offen)].fest = false;
        offen = null; hindernisse = []; cl.classList.remove('is-auf');
        wecken();
      }
      // Maus weg: Die Punkte schweben langsam anlaufend in ihr Thema zurück (Maria, 30.12.2026: „Delay bitte etwas länger
      // machen und die Animation langsam starten“). Kommt die Maus zurück, kehrt die Bewegung um und alles bleibt offen.
      var schliesst = null;
      function sanftZu() {
        if (!offen || ruhig.matches || !Element.prototype.animate) { schliessen(); return; }
        var lis = punkte(offen), n = lis.length;
        var lauf = lis.map(function (li, j) {
          return li.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + li._dx + 'px,' + li._dy + 'px) scale(.2)', opacity: 0 }],
            { duration: 620, delay: (n - 1 - j) * 60, easing: 'cubic-bezier(.55,0,.45,1)', fill: 'forwards' });
        });
        schliesst = lauf; cl.classList.remove('is-auf');
        Promise.all(lauf.map(function (a) { return a.finished; })).then(function () { if (schliesst === lauf) { schliesst = null; lauf.forEach(function (a) { a.cancel(); }); schliessen(); } }, function () {});
      }
      function zurueck() {
        if (!schliesst) return;
        var lauf = schliesst; schliesst = null; cl.classList.add('is-auf');
        lauf.forEach(function (a) { a.reverse(); a.finished.then(function () { a.cancel(); }, function () {}); });
      }
      function oeffne(k) {
        clearTimeout(zu); clearTimeout(warte);
        if (k === offen) return;
        schliessen();
        offen = k; k.setAttribute('aria-expanded', 'true');
        var b = koerper[kerne.indexOf(k)]; b.fest = true;
        kranz(k);
        var f = feld(k); f.classList.add('is-offen'); cl.classList.add('is-auf');
        wecken();
        if (ruhig.matches || !f.animate) return;
        // Die Punkte schweben aus ihrem Thema heraus an ihren Platz, nacheinander, mit etwas Federn
        punkte(k).forEach(function (li, j) {
          li.animate([{ transform: 'translate(' + li._dx + 'px,' + li._dy + 'px) scale(.2)', opacity: 0 }, { transform: 'none', opacity: 1 }],
            { duration: 560, delay: j * 70, easing: 'cubic-bezier(.34,1.4,.64,1)', fill: 'backwards' });
        });
      }

      // ---------- Zeiger ----------
      // Maus: kurz drüber verweilen öffnet; schnell hindurchfahren stupst die Blasen nur an. Wer Thema und Punkte
      // verlässt, schließt nach kurzer Zeit (Weg zwischen den Blasen).
      var maus = null, mausV = 0, nichtKlicken = false;
      function lage(e) { var r = cl.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
      cl.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse' || gezogen) return;
        var p = lage(e), t = performance.now();
        if (maus && t - maus[2] < 80) {
          var vx = (p[0] - maus[0]) / Math.max(8, t - maus[2]) * 1000, vy = (p[1] - maus[1]) / Math.max(8, t - maus[2]) * 1000, v = Math.hypot(vx, vy);
          mausV = v;
          // Anstupsen: nur ein kleiner Schubs, höchstens etwa 420 px/s (Maria: „ein bisschen interaktiv“)
          if (v > 500) koerper.forEach(function (b) {
            if (b.fest) return;
            var dx = p[0] - b.x, dy = p[1] - b.y, d = Math.hypot(dx, dy) || 1;
            if (d < radius(b.a, b.b, dx / d, dy / d) + 6) { var s = Math.min(420, v * 0.16) / v; b.vx += vx * s; b.vy += vy * s; wecken(); }
          });
        } else mausV = 0;
        maus = [p[0], p[1], t];
      });
      cl.addEventListener('pointerleave', function () { maus = null; });
      var spaeter = function (e) { if (e.pointerType === 'mouse') { clearTimeout(warte); clearTimeout(zu); zu = setTimeout(sanftZu, 700); } };
      var bleib = function (e) { if (e.pointerType === 'mouse') { clearTimeout(zu); zurueck(); } };

      function greifbar(b) {
        var el = b.el, druck = null;
        el.addEventListener('pointerdown', function (e) {
          if (e.button || ruhig.matches) return;
          var p = lage(e);
          druck = { id: e.pointerId, x: p[0], y: p[1], ox: p[0] - b.x, oy: p[1] - b.y, typ: e.pointerType };
          // Ein Tippen stupst die Nachbarn an
          if (e.pointerType !== 'mouse') stupsen(p[0], p[1], 90, b);
        });
        el.addEventListener('pointermove', function (e) {
          if (!druck || druck.id !== e.pointerId) return;
          var p = lage(e);
          if (!gezogen && Math.hypot(p[0] - druck.x, p[1] - druck.y) > 6) {
            gezogen = b; b.fest = false; schliessen(); cl.classList.add('is-ziehen'); el.classList.add('is-gezogen');
            try { el.setPointerCapture(e.pointerId); } catch (x) {}
          }
          if (gezogen === b) { b.zx = p[0] - druck.ox; b.zy = p[1] - druck.oy; wecken(); }
        });
        function los(e) {
          if (!druck || druck.id !== e.pointerId) return;
          druck = null;
          if (gezogen === b) {
            gezogen = null; nichtKlicken = true; setTimeout(function () { nichtKlicken = false; }, 0);
            cl.classList.remove('is-ziehen'); el.classList.remove('is-gezogen'); wecken();
          }
        }
        el.addEventListener('pointerup', los);
        el.addEventListener('pointercancel', los);
      }
      koerper.forEach(greifbar);
      kerne.forEach(function (k) {
        k.addEventListener('pointerenter', function (e) {
          if (e.pointerType !== 'mouse' || gezogen) return;
          clearTimeout(warte); clearTimeout(zu);
          // Geöffnet wird erst, wenn die Maus auf dem Thema langsam wird; wer schnell hindurchfährt, stupst nur an
          var pruefen = function () {
            if (gezogen) return;
            var steht = !maus || performance.now() - maus[2] > 90;
            if (steht || mausV < 350 || offen) oeffne(k); else warte = setTimeout(pruefen, 60);
          };
          warte = setTimeout(pruefen, offen ? 0 : 140);
        });
        k.addEventListener('pointerleave', spaeter);
        k.addEventListener('focus', function () { if (k.matches(':focus-visible')) oeffne(k); });
        // Tippen öffnet, noch einmal Tippen schließt; nach dem Ziehen nichts
        k.addEventListener('click', function (e) {
          if (nichtKlicken) return;
          if (offen === k && e.pointerType && e.pointerType !== 'mouse') schliessen(); else oeffne(k);
        });
        punkte(k).forEach(function (li) { li.addEventListener('pointerenter', bleib); li.addEventListener('pointerleave', spaeter); });
      });
      schleier.addEventListener('click', schliessen);
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && offen) { var k = offen; schliessen(); k.focus({ preventScroll: true }); } });
      cl.addEventListener('focusout', function (e) { if (!cl.contains(e.relatedTarget)) schliessen(); });

      // ---------- Scrollen: Die Blasen bleiben einen Moment zurück und schwingen dann nach, jede etwas anders ----------
      var altY = scrollY, sichtbar = false;
      if (window.IntersectionObserver) new IntersectionObserver(function (e) { sichtbar = e[0].isIntersecting; }).observe(cl);
      addEventListener('scroll', function () {
        var y = scrollY, dy = y - altY; altY = y;
        if (!sichtbar || ruhig.matches || !dy) return;
        dy = Math.max(-60, Math.min(60, dy));
        koerper.forEach(function (b) {
          if (b.fest || b === gezogen) return;
          b.vy += dy * (2.2 + (b.i % 5) * 0.55); b.vx += dy * ((b.i % 2 ? 1 : -1) * 0.35);
        });
        wecken();
      }, { passive: true });

      // ---------- Sticker (Maria, 30.12.2026: „hier und da Sticker“): zwei aus der Sticker-Werkstatt der Seite, als Teil
      // der Traube; man kann sie greifen und anstupsen wie die Blasen ----------
      function sticker() {
        if (!window.KcSticker || cl._sticker) return;
        cl._sticker = true;
        var farben = [['#F7B5D6', '#BBBCFF'], ['#C0DE71', '#F9A782']];
        farben.forEach(function (fa, j) {
          var el = document.createElement('span');
          el.className = 'kc-sticker cl-sticker'; el.setAttribute('aria-hidden', 'true');
          el.innerHTML = KcSticker.zeichnen(fa);
          el.style.rotate = (j ? 14 : -12) + 'deg';
          cl.insertBefore(el, schleier);
          var b = { el: el, kern: false, m: 0.6, i: 5 + j, x: 0, y: 0, vx: 0, vy: 0 };
          koerper.push(b); greifbar(b);
          el.addEventListener('click', function () {
            if (nichtKlicken || ruhig.matches || !el.animate) return;
            el.animate([{ scale: 1 }, { scale: 1.18 }, { scale: 0.94 }, { scale: 1 }], { duration: 420, easing: 'ease-out' });
            stupsen(b.x, b.y, 160, b);
          });
        });
        legen();
      }

      legen();
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sticker); else sticker();
      // Ändert sich eine Blase später noch (Schrift geladen, Umbruch), wird ihr Umriss neu auf die Größe gezeichnet
      if (window.ResizeObserver) {
        var ro = new ResizeObserver(function (eintraege) {
          eintraege.forEach(function (e) { var el = e.target; if (el._saat) zeichnen(el, el._saat, el._oval); });
        });
        kerne.forEach(function (k) { ro.observe(k); punkte(k).forEach(function (li) { ro.observe(li); }); });
      }
      if (document.fonts) document.fonts.ready.then(legen);
      var t; addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { if (cl.clientWidth !== W) { schliessen(); legen(); } }, 120); });
    }
    document.querySelectorAll('[data-cluster]').forEach(start);
  })();
</script>`;

const VORFUEHRUNG_SKRIPT = `<script>
(function () {
  var box = document.getElementById('cp-app');
  if (!box) return;
  var frame = document.createElement('iframe');
  frame.src = box.dataset.src;
  frame.title = box.dataset.titel;
  frame.setAttribute('loading', 'lazy');
  var ursprung = new URL(box.dataset.src).origin;
  // Die App zeigt die echte Uhrzeit (Jetzt-Linie), die Statusleiste des Telefons dann auch
  var uhr = box.parentNode.querySelector('.p-status span');
  function zeigen() {
    var d = new Date();
    if (uhr) uhr.textContent = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
    box.closest('.cp-live').classList.add('is-bereit');
  }
  window.addEventListener('message', function (e) {
    if (e.source === frame.contentWindow && e.origin === ursprung && e.data && e.data.kc === 'bereit') zeigen();
  });
  frame.addEventListener('load', function () { setTimeout(zeigen, 6000); });
  box.appendChild(frame);
})();
</script>`;

const themaSeite = (key, L) => {
  const th = themen[key];
  const t = uebersetzer(L);
  const n = L === 'de' ? 0 : 1;
  const verlinkt = (s) =>
    s.replace(/\{([a-z-]+)\}/g, (m, k) => {
      if (!themen[k]) throw new Error(`Themenseite ${key}: unbekannter Link {${k}}`);
      return themen[k].pfad[n];
    });
  const url = `https://kiezcoins.de${th.pfad[n]}`;
  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'KiezCoins',
      url,
      applicationCategory: th.kategorie,
      operatingSystem: 'iOS, Web',
      description: th.beschreibung[n],
      featureList: (th.abschnitte[0].cluster ? th.abschnitte[0].cluster.flatMap((c) => c.punkte) : th.abschnitte[0].punkte).map((p) => ohneHtml(verlinkt(p[n]))),
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
      dateModified: th.stand,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: th.fragen.map((f) => ({ '@type': 'Question', name: f.q[n], acceptedAnswer: { '@type': 'Answer', text: ohneHtml(verlinkt(f.a[n])) } })),
    },
  ];
  const vorn = th.mehrReihenfolge ?? [];
  // Schwebende Themen (Maria, 29.12.2026): je Thema eine gezeichnete Blase; drüberfahren, fokussieren oder tippen zeigt
  // die einzelnen Punkte als eigene Blasen. Ohne JavaScript stehen alle Punkte unter ihrem Thema.
  const BLASEN_FREIGEGEBEN = true;
  const clusterHtml = (s, i) => `  <section class="faq-abschnitt" aria-labelledby="cp-${i}" data-zaehlen="${zaehlName(s.h[0])}">
    <h2 id="cp-${i}">${esc(s.h[n])}</h2>
    <div class="cl" data-cluster>
      <div class="cl-kerne" role="group" aria-label="${esc(s.h[n])}">
${s.cluster.map((c, k) => `        <button type="button" class="cl-kern" id="cl-${i}-${k}" data-n="${c.punkte.length}" aria-controls="cl-${i}-${k}-punkte" aria-expanded="false">${c.bild ? `<span class="cl-bild" aria-hidden="true">${kt(c.bild, 'currentColor').svg}</span>` : ''}<span class="cl-wort">${esc(c.name[n])}</span></button>`).join('\n')}
      </div>
      <div class="cl-felder">
${s.cluster.map((c, k) => `        <div class="cl-feld" id="cl-${i}-${k}-punkte" aria-labelledby="cl-${i}-${k}">
          <p class="cl-name">${esc(c.name[n])}</p>
          <ul class="cl-punkte">
${c.punkte.map((p) => `            <li>${verlinkt(p[n])}</li>`).join('\n')}
          </ul>
        </div>`).join('\n')}
      </div>
    </div>
  </section>
${CLUSTER_SKRIPT}`;
  // Ein Abschnitt aus th.abschnitte; nachKarte: steht nach dem Aufruf, direkt über dem Fuß
  const abschnittHtml = (s) => {
    const i = th.abschnitte.indexOf(s);
    // Blasen freigegeben (Maria, 30.12.2026, 01:50: „Okay“ zu den runden Blasen); false zeigt je Thema eine Zeile.
    if (s.cluster && BLASEN_FREIGEGEBEN) return clusterHtml(s, i);
    if (s.cluster) return `  <section class="faq-abschnitt" aria-labelledby="cp-${i}" data-zaehlen="${zaehlName(s.h[0])}">
    <h2 id="cp-${i}">${esc(s.h[n])}</h2>
    <ul class="cp-punkte">
${s.cluster.map((c) => `      <li><strong>${esc(c.name[n])}.</strong> ${c.punkte.map((p) => verlinkt(p[n])).join(' ')}</li>`).join('\n')}
    </ul>
  </section>`;
    const liste = s.nummeriert ? 'ol' : 'ul';
    // `haken`: kurze Punkte ohne Beschreibung, je mit dem Haken aus den App-Icons (Maria, 30.12.2026: „Ohne
    // Beschreibungen, eher mit nem Hacken-Icon“)
    const haken = s.haken ? `<span class="cp-haken" aria-hidden="true">${icon('check', 'currentColor').svg}</span>` : '';
    return `  <section class="faq-abschnitt" aria-labelledby="cp-${i}" data-zaehlen="${zaehlName(s.h[0])}">
    <h2 id="cp-${i}">${esc(s.h[n])}</h2>
${s.antwort ? `    <div>\n    <p class="cp-antwort">${verlinkt(s.antwort[n])}</p>\n` : ''}    <${liste} class="cp-punkte${s.haken ? ' cp-mit-haken' : ''}">
${s.punkte.map((p) => `      <li>${haken}${verlinkt(p[n])}</li>`).join('\n')}
    </${liste}>${s.antwort ? '\n    </div>' : ''}
  </section>`;
  };
  // Seiten mit `nichtInListe` (Buffer-Alternative, Posten mit KI, 27.12.2026) stehen nur auf ihren eigenen Seiten
  // unter „Auch in KiezCoins“, nicht in den Listen der übrigen Themenseiten, die Maria geordnet hat.
  const andere = Object.entries(themen)
    .filter(([k, o]) => k !== key && (!o.nichtInListe || th.nichtInListe))
    .sort(([a], [b]) => (vorn.includes(a) ? vorn.indexOf(a) : vorn.length) - (vorn.includes(b) ? vorn.indexOf(b) : vorn.length));
  return `<!doctype html>
<html lang="${L}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${th.noindex ? '<meta name="robots" content="noindex">\n' : ''}<meta name="theme-color" content="#EDEBE2">
<title>${esc(th.titel[n])} – KiezCoins</title>
<meta name="description" content="${esc(th.beschreibung[n])}">
<link rel="icon" href="/favicon.png">
<link rel="canonical" href="${url}">
${themenSprachen.map((c, i) => `<link rel="alternate" hreflang="${c}" href="https://kiezcoins.de${th.pfad[i]}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="https://kiezcoins.de${th.pfad[0]}">
<meta property="og:title" content="${esc(th.titel[n])}">
<meta property="og:description" content="${esc(th.beschreibung[n])}">
<meta property="og:url" content="${url}">
<meta property="og:type" content="website">
<link rel="preload" href="/fonts/SpaceGrotesk_400Regular.ttf" as="font" type="font/ttf" crossorigin>
<link rel="stylesheet" href="/seite.css?v=${version(seiteCss)}">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<div class="wrap">
<header class="top">
  <a class="brand" href="${pfad(L)}" aria-label="${t('KiezCoins, Startseite', 'KiezCoins, home')}">${sized(logoSeite, 48)}<span class="marke" lang="en">The Truly Prosocial App</span></a>
  <details class="sprachwahl"><summary aria-label="${t('Sprache', 'Language')}: ${sprachen.find((l) => l.code === L).name}">${L.toUpperCase()}</summary><ul>${themenSprachen
    .map((c, i) => `<li><a href="${th.pfad[i]}" hreflang="${c}" lang="${c}"${c === L ? ' aria-current="true"' : ''}>${sprachen.find((l) => l.code === c).name}</a></li>`)
    .join('')}</ul></details>
</header>
<main>
<section class="faq" aria-labelledby="cp-titel">
  <div class="cp-kopf">
  <div class="cp-kopf-text">
    <h1 id="cp-titel">${esc((th.ueberschrift ?? th.titel)[n]).replace(/To-do/g, 'To-\u2060do')}.</h1>
    <p class="cp-vorspann">${verlinkt(th.vorspann[n])}</p>
    ${th.einrichtung ? einrichtungLeiste(th.einrichtung, n) : th.app ? `<div class="top-links cp-wege"><a class="top-link is-haupt" href="${esc(th.app.href[n])}" data-klick="browser">${t('Im Browser öffnen', 'Open in your browser')}</a></div>` : `<div class="top-links cp-wege">${
    appStoreAn() ? `<a class="top-link is-haupt" href="${esc(config.appStoreUrl)}" data-klick="app-store">${t('Im App Store laden', 'Get it on the App Store')}</a>` : ''
  }<a class="top-link" href="${pfad(L)}#android" data-klick="android">${t('Für Android (APK)', 'For Android (APK)')}</a><a class="top-link${appStoreAn() ? '' : ' is-haupt'}" href="https://app.kiezcoins.de${L === 'de' ? '' : '?sprache=en'}" data-klick="browser">${t('Im Browser öffnen', 'Open in your browser')}</a></div>`}
    <p class="cp-stand">${t('Stand', 'As of')}: <time datetime="${th.stand}">${themaDatum(th.stand, L)}</time></p>
  </div>
  <figure class="cp-bild"><div class="phone cp-phone${th.vorfuehrung ? ' cp-live' : ''}"><div class="p-screen cp-screen"><div class="p-status" aria-hidden="true"><span>17:30</span><span class="p-island"></span><span class="p-battery"></span></div><img src="/bildschirme/${th.bild.datei}?v=${version(readFileSync(join(siteDir, 'bildschirme', th.bild.datei)))}" alt="${esc(th.bild.alt[n])}" width="390" height="844" fetchpriority="high">${
    th.vorfuehrung ? `<div class="cp-app" id="cp-app" data-src="${esc(th.vorfuehrung.src[n])}" data-titel="${esc(th.vorfuehrung.titel[n])}"></div>` : ''
  }</div></div>${th.vorfuehrung ? `<figcaption class="cp-hinweis">${esc(th.vorfuehrung.hinweis[n])}</figcaption>` : ''}</figure>${th.vorfuehrung ? `\n${VORFUEHRUNG_SKRIPT}` : ''}
  </div>
${th.abschnitte
  .filter((s) => !s.nachKarte)
  .map(abschnittHtml)
  .join('\n')}
  <section class="faq-abschnitt" aria-labelledby="cp-fragen" data-zaehlen="fragen">
    <h2 id="cp-fragen">${t('Fragen', 'Questions')}</h2>
    <div class="faq-liste">
${th.fragen.map((f) => `      <details class="faq-frage"><summary>${esc(f.q[n])}</summary><ul><li>${verlinkt(f.a[n])}</li></ul></details>`).join('\n')}
    </div>
  </section>
${(() => {
  // Listen nach App (Maria, 30.12.2026): Seiten, deren Knöpfe in den Kalender führen (`app`), gehören zu KiezCoins
  // Calendar, Schaufenster und Visitenkarte zu KiezCoins Network, alle übrigen zu KiezCoins Social. Die Liste der
  // eigenen App steht zuerst und heißt „Auch in …“, die übrigen behalten ihre Reihenfolge.
  const link = ([k, o]) => `<a href="${o.pfad[n]}" data-klick="mehr-${k}">${esc(o.kurz[n])}</a>`;
  const zeile = th.mehrZeile;
  const punkte = (liste) => {
    const inZeile = liste.filter(([k]) => zeile?.seiten.includes(k));
    const einzeln = liste.filter(([k]) => !zeile?.seiten.includes(k)).map((e) => `      <li>${link(e)}</li>`);
    // Mehrere Themenseiten als eine Zeile: „A, B & C (Beta)“
    if (inZeile.length) {
      const l = inZeile.map(link);
      einzeln.push(`      <li>${l.length > 1 ? `${l.slice(0, -1).join(', ')} &amp; ${l[l.length - 1]}` : l[0]} ${esc(zeile.zusatz[n])}</li>`);
    }
    return einzeln.join('\n');
  };
  // KiezCoins Network: Schaufenster und Digitale Visitenkarte (Maria, 30.12.2026: „Ergänze um KiezCoins Network“)
  const NETWORK = ['visitenkarte', 'cafe'];
  const appVon = (k, o) => (o.app ? 'calendar' : NETWORK.includes(k) ? 'network' : 'social');
  const eigene = appVon(key, th);
  const gruppen = [
    { id: 'calendar', name: 'KiezCoins Calendar' },
    { id: 'social', name: 'KiezCoins Social' },
    { id: 'network', name: 'KiezCoins Network' },
  ]
    .map((g) => ({ ...g, seiten: andere.filter(([k, o]) => appVon(k, o) === g.id), eigen: g.id === eigene }))
    .filter((g) => g.seiten.length)
    .sort((a, b) => Number(b.eigen) - Number(a.eigen));
  return gruppen
    .map(
      (g) => `  <nav class="faq-abschnitt cp-mehr" aria-labelledby="cp-mehr-${g.id}" data-zaehlen="${g.eigen ? 'auch-in-kiezcoins' : `in-${g.id}`}">
    <h2 id="cp-mehr-${g.id}">${g.eigen ? t(`Auch in ${g.name}`, `Also in ${g.name}`) : t(`In ${g.name}`, `In ${g.name}`)}</h2>
    <ul class="cp-punkte">
${punkte(g.seiten)}
    </ul>
  </nav>`,
    )
    .join('\n');
})()}
${
  th.karte
    ? `  <div class="faq-abschnitt cp-karte" data-zaehlen="karte">
    <div class="as-platz">
${stickerSkript(t)}
${appStoreMeldung(t, th.app ? th.app.href[n] : `https://app.kiezcoins.de${L === 'de' ? '' : '?sprache=en'}`, appStoreAn() && !th.app ? esc(config.appStoreUrl) : '', { titel: esc(th.karte.titel[n]), text: esc(th.karte.text[n]), andocken: true, erscheinen: '.faq-liste .faq-frage:nth-child(2)', frei: '.cp-kopf' })}
    </div>
  </div>
`
    : ''
}${th.abschnitte
  .filter((s) => s.nachKarte)
  .map((s) => `${abschnittHtml(s)}\n`)
  .join('')}  <footer data-zaehlen="ende">
    <a href="${pfad(L)}">${t('Start', 'Home')}</a>
    <a href="/impressum">${t('Impressum', 'Legal notice')}</a>
    <a href="/datenschutz">${t('Datenschutz', 'Privacy')}</a>
    <a href="/${L}/faq">${t('Fragen und Antworten', 'Questions and answers')}</a>
  </footer>
</section>
</main>
</div>${
    th.einrichtung
      ? `
<a class="testen-schwebend cp-schwebend" href="${esc(th.einrichtung.link.href[n])}" data-klick="einrichten-schwebend" tabindex="-1" aria-hidden="true">${esc(th.einrichtung.link.text[n])}</a>
<script>
  (function () {
    // Schwebender Knopf „Jetzt einrichten“ wie „Testen“ auf der Startseite (Maria 26.12.2026: „Call to Action deutlich
    // dominanter“; der Link kommt per Instagram und wird am Handy geöffnet). Weg, solange der große Knopf im Bild ist.
    var knopf = document.querySelector('.cp-schwebend');
    var gross = document.querySelector('.cp-einrichten');
    if (!knopf || !gross) return;
    function pruefen() {
      var r = gross.getBoundingClientRect();
      var zeigen = !(r.top < window.innerHeight && r.bottom > 0);
      knopf.classList.toggle('is-da', zeigen);
      knopf.setAttribute('aria-hidden', String(!zeigen));
      knopf.tabIndex = zeigen ? 0 : -1;
    }
    addEventListener('scroll', pruefen, { passive: true });
    addEventListener('resize', pruefen);
    setTimeout(pruefen, 600);
  })();
</script>`
      : ''
  }
<script>
  (function () {
    // Sprachwahl schließt bei Klick daneben und mit Escape, wie auf /faq
    var sprache = document.querySelector('.sprachwahl');
    document.addEventListener('click', function (e) { if (sprache.open && !sprache.contains(e.target)) sprache.open = false; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sprache.open) { sprache.open = false; sprache.querySelector('summary').focus(); } });
  })();
  (function () {
    // Anonyme Zählung (Maria Arkadieff, 22.12.2026, Migration 20261222000700_seiten_zaehlung.sql): Aufruf, Abschnitte,
    // die ins Bild kommen, und angetippte Knöpfe und Fragen. Nur Summen je Tag, kein Cookie, keine Kennung. Zählt nur
    // auf kiezcoins.de, nicht in Vorschauen und Tests.
    if (!/(^|\.)kiezcoins\.de$/.test(location.hostname)) return;
    // Eigene Geräte zählen getrennt (Maria Arkadieff, 26.12.2026, Migration 20261227000200_seiten_zaehlung_eigene.sql):
    // ein Besuch mit ?eigenes-geraet in der Adresse zählt als eigen. Das Skript speichert und liest dafür nichts auf
    // dem Gerät, weder localStorage noch Browsereigenschaften (§ 25 TDDDG, Plan „Suchseiten“ vom 28.12.2026).
    var eigen = /[?&]eigenes-geraet(=|&|$)/.test(location.search);
    var api = ${JSON.stringify(config.supabaseUrl + '/rest/v1/rpc/seite_zaehlen')};
    var kopf = { apikey: ${JSON.stringify(config.publishableKey)}, 'Content-Type': 'application/json' };
    var seite = ${JSON.stringify(th.pfad[n])};
    function zaehle(ziel) {
      try { fetch(api, { method: 'POST', headers: kopf, body: JSON.stringify({ p_seite: seite, p_ziel: ziel, p_eigen: eigen }), keepalive: true }).catch(function () {}); } catch (e) {}
    }
    zaehle('aufruf');
    if ('IntersectionObserver' in window) {
      // Ein Abschnitt zählt, wenn sein Anfang im oberen Teil des Fensters steht; das Ende der Seite, sobald es sichtbar ist
      var beobachter = function (rand) {
        var io = new IntersectionObserver(function (eintraege) {
          eintraege.forEach(function (e) {
            if (!e.isIntersecting) return;
            io.unobserve(e.target);
            zaehle('abschnitt:' + e.target.getAttribute('data-zaehlen'));
          });
        }, { rootMargin: rand });
        return io;
      };
      var oben = beobachter('0px 0px -35% 0px'), unten = beobachter('0px');
      document.querySelectorAll('[data-zaehlen]').forEach(function (el) { (el.tagName === 'FOOTER' ? unten : oben).observe(el); });
    }
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('[data-klick]');
      if (a) zaehle('klick:' + a.getAttribute('data-klick'));
    });
    document.querySelectorAll('.faq-frage').forEach(function (d, i) {
      d.addEventListener('toggle', function () {
        if (d.open && !d.getAttribute('data-gezaehlt')) { d.setAttribute('data-gezaehlt', '1'); zaehle('klick:frage-' + (i + 1)); }
      });
    });
  })();
</script>
</body>
</html>
`;
};

// ---------- Unterseite /co-founder: Stellenanzeige Co-Founder:in (Daria, 03.11.2026) ----------
const { coFounder } = await import('./site/co-founder.mjs');
const coFounderTeil = (L) => {
  const d = coFounder[L];
  const h = (n, s) => `<${n}>${esc(s)}</${n}>`;
  const teile = d.sections.map((s) => [
    h('h2', s.heading),
    ...(s.p ?? []).map((p) => h('p', p)),
    ...(s.dl ? [`<dl class="stelle-dl">${s.dl.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`] : []),
    ...(s.lists ?? []).map(([t, items]) => `${h('h3', t)}\n<ul class="stelle-ul">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`),
  ].join('\n'));
  return `<section lang="${L}" id="${L}">
${h(L === 'de' ? 'h1' : 'h2', d.title)}
${teile.join('\n')}
<div class="card">
<p><b>${esc(d.cta)}</b></p>
<p>${esc(d.product)}: <a href="/">${esc(coFounder.productUrl.replace(/^https:\/\/|\/$/g, ''))}</a></p>
<p>${esc(d.mail)} <a href="mailto:${coFounder.email}">${coFounder.email}</a></p>
<a class="button" href="mailto:${coFounder.email}?subject=${encodeURIComponent(L === 'de' ? 'Bewerbung Co-Founder:in' : 'Application co-founder')}">${L === 'de' ? 'Jetzt bewerben' : 'Apply now'}</a>
<p style="margin-top:16px">${esc(d.thanks)}</p>
</div>
</section>`;
};
const coFounderSeite = page(
  'Co-Founder:in gesucht – KiezCoins',
  `<p class="updated"><a href="#en" lang="en">English version below</a></p>
${coFounderTeil('de')}
<hr style="border:0;border-top:1px solid var(--line);margin:48px 0 0">
${coFounderTeil('en')}`,
);

// ---------- Unterseite /betriebe: Funktionen für kleine Betriebe (Daria, 18.11.2026) ----------
// Liste der Funktionen mit Zeit zum Einrichten, daneben das Telefon mit dem Ablauf der gewählten Funktion.
// Daten und Abläufe: scripts/site/betriebe.mjs, Verhalten: scripts/site/betriebe.js, Optik: scripts/site/betriebe.css.
const { betriebeFunktionen, betriebeThemen } = await import('./site/betriebe.mjs');
const betriebeCss = readFileSync(join(siteDir, 'betriebe.css'), 'utf8');
const betriebeJs = readFileSync(join(siteDir, 'betriebe.js'), 'utf8');
const betriebeIcons = {
  // Linien-Icons aus Phosphor wie im Look Mono (Daria, 2026-11-27)
  zurueck: ph('caret-left', M.ink).svg,
  zahnrad: ph('gear', M.ink).svg,
  kalender: ph('calendar-blank', M.ink).svg,
  pin: iconSvgs['map-pin'].svg('#D6334A'),
  haken: ph('check', M.ink).svg,
  weiter: ph('caret-right', M.soft).svg,
};
const betriebeSeite = (L) => {
  const t = uebersetzer(L);
  const rtl = sprachen.find((l) => l.code === L).rtl;
  const funktionen = betriebeFunktionen(t, esc, betriebeIcons);
  const titel = t('KiezCoins für kleine Betriebe', 'KiezCoins for small businesses');
  const texte = {
    schritt: t('Schritt {n} von {m}', 'Step {n} of {m}'),
    interaktiv: t('Das ist ein interaktives Mockup.', 'This is an interactive mockup.'),
    weiter: t('Weiter', 'Next'),
    appTitel: t('Die KiezCoins-App mit Beispieldaten', 'The KiezCoins app with sample data'),
    bald: esc(t('Den Ablauf dieser Funktion zeigen wir hier, sobald sie in der App ist.', 'We’ll show how this feature works here once it’s in the app.')),
    baldHinweis: t('Diese Funktion ist in Vorbereitung.', 'This feature is in preparation.'),
  };
  return `<!doctype html>
<html lang="${L}"${rtl ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#EDEBE2">
<title>${esc(titel)}</title>
<meta name="description" content="${esc(t('Funktionen für Läden, Cafés und Vereine: was sie tun, wie lange das Einrichten dauert und wo Du dafür tippst.', 'Features for shops, cafés and clubs: what they do, how long setup takes and where you tap.'))}">
<link rel="icon" href="/favicon.png">
${sprachen.map((l) => `<link rel="alternate" hreflang="${l.code}" href="${pfad(l.code)}betriebe">`).join('\n')}
<link rel="preload" href="/fonts/SpaceGrotesk_400Regular.ttf" as="font" type="font/ttf" crossorigin>
<link rel="stylesheet" href="/seite.css?v=${version(seiteCss)}">
<link rel="stylesheet" href="/betriebe.css?v=${version(betriebeCss)}">
</head>
<body>
<div class="wrap">
<header class="top b-zurueck-kopf" style="max-width:924px;margin-inline:auto">
  <a class="brand" href="${pfad(L)}" aria-label="${t('KiezCoins, Startseite', 'KiezCoins, home')}">${sized(logoSeite, 48)}<span class="marke" lang="en">The Truly Prosocial App</span></a>
  <nav class="top-links"><a class="top-link is-haupt" href="${APP_URL}/schaufenster${spracheParam(L)}"><span class="lang">${t('Schaufenster anlegen', 'Create a shop window')}</span><span class="kurz">${t('Anlegen', 'Create')}</span></a>${sprachwahl(L, 'betriebe')}</nav>
</header>
<nav class="b-zurueck"><a href="${pfad(L)}">← ${t('Zurück zur Startseite', 'Back to the home page')}</a></nav>
<main>
<section class="b-hero">
  <h1>${esc(titel)}</h1>
  <p class="lede">${t('Dein Laden, Dein Café oder Dein Verein bekommt in KiezCoins ein Schaufenster. Diese Funktionen kommen dazu, nach Themen sortiert. Wähle eine Funktion aus, und das Telefon zeigt Dir, wo Du tippst.', 'Your shop, café or club gets a shop window in KiezCoins. These features come with it, sorted by topic. Choose a feature, and the phone shows you where to tap.')}</p>
</section>
<div class="b-themen-rahmen"><div class="b-themen" id="b-themen" role="tablist" aria-label="${t('Themen', 'Topics')}">
${betriebeThemen(t)
  .map((th, i) => `  <button type="button" role="tab" id="b-thema-${th.id}" data-thema="${th.id}" aria-selected="${i === 0}" aria-controls="b-liste">${esc(th.titel)} <span class="b-anzahl">${funktionen.filter((f) => f.thema === th.id).length}</span></button>`)
  .join('\n')}
</div></div>
<section class="b-bereich" aria-label="${t('Funktionen', 'Features')}">
  <ul class="b-liste" id="b-liste" role="tabpanel">
${betriebeThemen(t)
  .flatMap((th) => funktionen.filter((f) => f.thema === th.id))
  .map(
    (f) => `    <li data-thema="${f.thema}"><button type="button" class="b-funktion" data-funktion="${f.id}" aria-pressed="false" aria-controls="b-telefon">
      <b>${esc(f.titel)}</b>
      <span>${esc(f.text)}</span>
      <dl class="b-angaben">
        <dt>${t('Einrichten', 'Setup')}</dt><dd class="b-zeit">${esc(t('Einrichten', 'Setup'))}: ${esc(f.zeit)}</dd>
        <dt>${t('Kosten', 'Cost')}</dt><dd class="b-kosten">${esc(f.kosten)}</dd>
        <dt>${t('Stand', 'Status')}</dt><dd class="b-stand${f.stand === 'app' ? ' is-app' : ''}">${f.stand === 'app' ? t('In der App', 'In the app') : t('In Vorbereitung', 'In preparation')}</dd>
      </dl>
    </button></li>`,
  )
  .join('\n')}
  </ul>
  <div class="b-spalte" id="b-telefon">
    <div class="b-anleitung" aria-live="polite">
      <div class="b-zeile-oben"><span class="b-zaehler" id="b-zaehler"></span><button type="button" class="b-nochmal" id="b-nochmal" hidden>${t('Noch einmal ansehen', 'Watch again')}</button><button type="button" class="b-nochmal" id="b-weiter" hidden>${t('Weiter', 'Next')}</button></div>
      <p class="b-hinweis" id="b-hinweis"></p>
    </div>
    <div class="phone" role="region" aria-label="${t('Klickbares Beispiel', 'Clickable example')}">
      <div class="p-screen"><div class="p-status" aria-hidden="true"><span>9:41</span><span class="p-island"></span><span class="p-battery"></span></div><div class="b-app" id="b-app" data-src="${VORFUEHRUNG_URL}/vorfuehrung?look=mono&amp;sprache=${L}"></div><div class="b-bild" id="b-bild"></div></div>
    </div>
    <p class="hinweis">${t('Alle Daten auf diesem Mockup sind Beispieldaten.', 'All data in this mockup are sample data.')}</p>
  </div>
</section>
<section class="b-weiter">
  <h2>${t('Lust bekommen?', 'Feeling inspired?')}</h2>
  <p>${t('Das Schaufenster ist kostenlos. Du legst es in der App an, in wenigen Minuten.', 'The shop window is free. You create it in the app in a few minutes.')}</p>
  <a class="button" href="${APP_URL}/schaufenster${spracheParam(L)}">${t('Registriere Deinen Laden', 'Register your shop')}</a>
</section>
</main>
<div class="b-fuss"><footer>
  <a href="${pfad(L)}">${t('Startseite', 'Home')}</a>
  <a href="/impressum">${t('Impressum', 'Legal notice')}</a>
  <a href="/datenschutz">${t('Datenschutz', 'Privacy')}</a>
  <a href="/nutzungsbedingungen">${t('Nutzungsbedingungen', 'Terms of use')}</a>
</footer></div>
</div>
${funktionen
  .filter((f) => f.schritte)
  .map(
    (f) =>
      `<template id="ablauf-${f.id}">${f.schritte
        .map((s) => `<div data-hinweis="${esc(s.hinweis)}"${s.ziel ? ` data-ziel="${s.ziel}"` : ''}${s.app ? ` data-app="${esc(JSON.stringify(s.app))}"` : ''}>${s.bild}</div>`)
        .join('')}</template>`,
  )
  .join('\n')}
<script type="application/json" id="b-texte">${JSON.stringify(texte).replace(/</g, '\\u003c')}</script>
<script src="/betriebe.js?v=${version(betriebeJs)}"></script>
</body>
</html>
`;
};

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'index.html'), startseite('de'));
for (const { code } of sprachen.filter((l) => l.code !== 'de')) {
  mkdirSync(join(out, code), { recursive: true });
  writeFileSync(join(out, code, 'index.html'), startseite(code));
}
for (const [L, texte] of fehlend) console.warn(`Startseite ${L}: ${texte.size} Texte ohne Übersetzung, dort steht Englisch (scripts/site/sprachen/${L}.json)`);
writeFileSync(join(out, 'einladung.html'), einladung);
writeFileSync(join(out, 'teilen-vorlage.html'), teilenVorlage);
writeFileSync(join(out, 'laden.html'), ladenSeite);
writeFileSync(join(out, 'qr.html'), qrSeite);
mkdirSync(join(out, 'qr-filme'), { recursive: true });
for (const f of readdirSync(join(siteDir, 'qr'))) copyFileSync(join(siteDir, 'qr', f), join(out, 'qr-filme', f));
writeFileSync(join(out, 'spenden.html'), spendenSeite);
for (const L of testenSprachen) {
  mkdirSync(join(out, L), { recursive: true });
  writeFileSync(join(out, L, 'support-by-testing.html'), testenSeite(L));
}
for (const L of faqSprachen) {
  mkdirSync(join(out, L), { recursive: true });
  writeFileSync(join(out, L, 'faq.html'), faqSeite(L));
}
for (const L of wunschSprachen) writeFileSync(join(out, `${wunschPfad(L).slice(1)}.html`), wunschSeite(L));
for (const key of Object.keys(themen))
  themenSprachen.forEach((L, n) => writeFileSync(join(out, `${themen[key].pfad[n].slice(1)}.html`), themaSeite(key, L)));
// llms.txt: Kurzfassung für KI-Suchen (Vorschlag llmstxt.org), verweist auf /crossposting und /faq
copyFileSync(join(siteDir, 'llms.txt'), join(out, 'llms.txt'));
// Nachweis für das offizielle MCP-Verzeichnis (registry.modelcontextprotocol.io), dass kiezcoins.de den Eintrag
// de.kiezcoins/kiezcoins verantwortet: öffentlicher Schlüssel, den privaten hat nur, wer veröffentlicht (Maria Arkadieff,
// 22.12.2026). Eintrag selbst: supabase/functions/ki/server.json
mkdirSync(join(out, '.well-known'), { recursive: true });
copyFileSync(join(siteDir, 'well-known', 'mcp-registry-auth'), join(out, '.well-known', 'mcp-registry-auth'));
for (const L of finanzSprachen) {
  mkdirSync(join(out, L === 'de' ? '' : L), { recursive: true });
  writeFileSync(join(out, `${finanzPfad(L).slice(1)}.html`), finanzSeite(L));
}
if (finanzFehlend.length) console.warn(`Finanzierung: ${finanzFehlend.length} Ausschnitte aus scripts/site/finanzierung-en.mjs stehen nicht mehr in scripts/site/finanzierung.html:\n${finanzFehlend.join('\n')}`);
if (faqFehlend.size) console.warn(`FAQ: ${faqFehlend.size} Texte aus src/data/privacy.ts ohne englische Fassung (scripts/site/faq.mjs, privatheitEn):\n${[...faqFehlend].join('\n')}`);
if (katerSvg) writeFileSync(join(out, 'kater.html'), katerSeite);
// Eigene 404-Seite für unbekannte Adressen.
writeFileSync(
  join(out, '404.html'),
  page('Nicht gefunden – KiezCoins', `<h1>Seite nicht gefunden</h1>\n<p><a href="/">Zur Startseite</a></p>`),
);
for (const id of legalDocIds) writeFileSync(join(out, `${fileOf[id]}.html`), legal(id));
writeFileSync(join(out, 'co-founder.html'), coFounderSeite);
fehlend.clear();
for (const { code } of sprachen) writeFileSync(join(out, code === 'de' ? '' : code, 'betriebe.html'), betriebeSeite(code));
for (const [L, texte] of fehlend) console.warn(`Betriebe ${L}: ${texte.size} Texte ohne Übersetzung, dort steht Englisch (scripts/site/sprachen/${L}.json)`);
if (process.env.FEHLEND_JSON) writeFileSync(process.env.FEHLEND_JSON, JSON.stringify(Object.fromEntries([...fehlend].map(([L, v]) => [L, [...v]])), null, 1));
writeFileSync(join(out, 'betriebe.css'), betriebeCss);
writeFileSync(join(out, 'betriebe.js'), betriebeJs);
copyFileSync(join(root, 'assets/favicon.png'), join(out, 'favicon.png'));
// Startseite: Stil, Prototyp, Beispielfoto und Schriften (lokal, ohne Google-Server)
writeFileSync(join(out, 'seite.css'), seiteCss);
mkdirSync(join(out, 'prototyp'), { recursive: true });
writeFileSync(join(out, 'prototyp/daten.js'), datenJs);
writeFileSync(join(out, 'prototyp/app.js'), appJs);
mkdirSync(join(out, 'prototyp/fotos'), { recursive: true });
for (const f of fotos) copyFileSync(join(fotoDir, `${f}.jpg`), join(out, `prototyp/fotos/${f}.jpg`));
// Kater (freigestellt aus Darias Illustration, scripts/site/kater/)
mkdirSync(join(out, 'kater'), { recursive: true });
rmSync(join(out, 'blumen.webp'), { force: true });
rmSync(join(out, 'blumen'), { recursive: true, force: true });
mkdirSync(join(out, 'blumen'), { recursive: true });
for (const t of blumen.teile) copyFileSync(join(blumenDir, t.datei), join(out, 'blumen', t.datei));
for (const f of ['kater.png', 'kopf.png']) copyFileSync(join(siteDir, 'kater', f), join(out, 'kater', f));
// Bildschirme aus der App für die Themenseiten
mkdirSync(join(out, 'bildschirme'), { recursive: true });
for (const th of Object.values(themen)) copyFileSync(join(siteDir, 'bildschirme', th.bild.datei), join(out, 'bildschirme', th.bild.datei));
mkdirSync(join(out, 'leute'), { recursive: true });
for (const f of readdirSync(join(siteDir, 'leute'))) copyFileSync(join(siteDir, 'leute', f), join(out, 'leute', f));
mkdirSync(join(out, 'fonts'), { recursive: true });
for (const [pkg, file] of [
  // Schriften des Looks Kiez (Klartext), wie in der App
  ['space-grotesk/400Regular', 'SpaceGrotesk_400Regular'],
  ['space-grotesk/500Medium', 'SpaceGrotesk_500Medium'],
  ['space-mono/400Regular', 'SpaceMono_400Regular'],
  // Inter: öffentliche Schaufenster-Seite (api/s.mjs) und Umzugsseite der alten App (app-umzug.html)
  ['inter/300Light', 'Inter_300Light'],
  ['inter/400Regular', 'Inter_400Regular'],
  ['inter/500Medium', 'Inter_500Medium'],
  ['inter-tight/600SemiBold', 'InterTight_600SemiBold'],
  // Öffentliche Schaufenster-Seite (api/s.mjs): Name und Abschnitte wie in der App
  ['unbounded/500Medium', 'Unbounded_500Medium'],
  // Visitenkarte auf der öffentlichen Schaufenster-Seite (Daria, 2026-11-12)
  ['karla/400Regular', 'Karla_400Regular'],
  ['karla/500Medium', 'Karla_500Medium'],
])
  copyFileSync(join(root, `node_modules/@expo-google-fonts/${pkg}/${file}.ttf`), join(out, `fonts/${file}.ttf`));
// Visitenkarte für die öffentliche Schaufenster-Seite (api/s.mjs): dieselbe Zeichnung wie in der App
// (src/lib/businessCardCanvas.ts), als ein Skript ohne weitere Abhängigkeiten (Daria, 2026-11-12)
await (await import('esbuild')).build({
  entryPoints: [join(root, 'src/lib/businessCardWeb.ts')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  outfile: join(out, 'visitenkarte.js'),
  logLevel: 'warning',
  // Der Kater (katerAvatarSvg.ts) fragt nach dem Look der App; der hängt an React Native und fehlt im Browser-Skript.
  // Ersatz wie bei loadTs oben: Kater im Lila der Bildmarke.
  plugins: [
    {
      name: 'ohne-app-look',
      setup(b) {
        b.onResolve({ filter: /\/theme\/(look|tokens)$/ }, (a) => ({ path: a.path, namespace: 'ohne-app-look' }));
        b.onLoad({ filter: /.*/, namespace: 'ohne-app-look' }, (a) => ({
          contents: a.path.endsWith('look') ? 'export const appLook = { isLight: true };' : 'export const palette = {};',
          loader: 'js',
        }));
      },
    },
  ],
});
// Hosting bei Vercel: Rechtstexte auch ohne .html, alte Adressen der Web-App leiten auf app.kiezcoins.de.
// Mit cleanUrls bekommt Vercel keine Ziele mit .html, sonst endet jede Umleitung auf der 404-Seite.
writeFileSync(
  join(out, 'vercel.json'),
  JSON.stringify(
    {
      cleanUrls: true,
      // Alte deutsche Pfade der Web-App auf die englischen (Daria, 30.10.2026). Geteilte Einladungslinks bleiben gültig.
      // /faq ohne Sprache führt zur deutschen Fassung
      redirects: [...(JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).redirects ?? []), { source: '/faq', destination: '/de/faq', permanent: false }],
      rewrites: [
        { source: '/einladung/:code', destination: '/einladung' },
        { source: '/c/:id', destination: '/api/c?id=:id' },
        { source: '/s/:slug', destination: '/api/s?slug=:slug' },
      ],
    },
    null,
    2,
  ) + '\n',
);
// Logo: die bunten Coins aus der App (packages/ui/components/icons/brandSvgs.ts)
const coins = readFileSync(join(root, 'packages/ui/components/icons/brandSvgs.ts'), 'utf8').match(/coinsSvg = `([^`]+)`/);
writeFileSync(join(out, 'logo.svg'), coins[1]);
// Sitemap-Abgleich (23.12.2026): Jede gebaute Seite ohne „noindex“, die eine kanonische Adresse trägt, gehört in die
// Sitemap (api/sitemap.mjs, SEITEN), und keine Adresse der Sitemap darf auf noindex stehen. Sonst bricht der Build ab.
{
  const { SEITEN } = await import('../api/sitemap.mjs');
  const fehler = [];
  const html = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? html(join(d, e.name)) : e.name.endsWith('.html') ? [join(d, e.name)] : []));
  const kanonisch = new Map();
  for (const f of html(out)) {
    const h = readFileSync(f, 'utf8');
    const can = h.match(/<link rel="canonical" href="https:\/\/kiezcoins\.de([^"]*)"/)?.[1];
    if (can) kanonisch.set(can, /<meta name="robots" content="[^"]*noindex/.test(h));
  }
  for (const [p, noindex] of kanonisch) if (!noindex && !SEITEN.includes(p)) fehler.push(`${p} fehlt in der Sitemap`);
  for (const p of SEITEN) if (!kanonisch.has(p)) fehler.push(`${p} steht in der Sitemap, aber keine gebaute Seite trägt diese kanonische Adresse`);
  else if (kanonisch.get(p)) fehler.push(`${p} steht in der Sitemap, trägt aber noindex`);
  // Entwürfe tragen noindex auf Adressen, die live in der Sitemap stehen; nur zum Ansehen gebaut, darum ohne Abbruch
  if (fehler.length && process.env.KC_ENTWURF === '1') console.warn(`Entwurfsbau, Sitemap nicht geprüft:\n  ${fehler.join('\n  ')}`);
  else if (fehler.length) {
    console.error(`Sitemap passt nicht zu den Seiten:\n  ${fehler.join('\n  ')}`);
    process.exit(1);
  }
}
console.log(`Fertig: ${out}`);
