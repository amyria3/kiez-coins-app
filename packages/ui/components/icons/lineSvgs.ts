// Linien-Icons für den Look Mono (Daria, 2026-11-25: „mit dem anderen Set an Icons“): Phosphor Icons, Gewicht Regular,
// gefüllt nur das Herz bei „gefällt mir“. Lizenz: MIT (phosphoricons.com). Grundlage ist das Set des alten Looks
// „Fashionable“ (Git-Tag `fashionable-archiv`), ergänzt um die Icons, die seitdem dazugekommen sind.
// Fehlt ein Name hier, zeigt Icon.tsx Darias Icon aus svgs.ts (z. B. der Kater als Marke).
import { type PhosphorName } from './phosphorSvgs';
import { phXml } from './phosphor';
import type { IconName } from './svgs';

type LineSvg = (c: string, filled?: boolean) => string;

const ph = (name: PhosphorName): LineSvg => (c, filled) => phXml(name, c, filled);

/**
 * Doppelherz als Linie für den Feed (Daria, 2026-11-27): zwei Herzen in der Strichstärke der Phosphor-Icons (16 von
 * 256). Das hintere ist eine offene Linie mit runden Enden und hält überall denselben Abstand zum vorderen, wie die
 * zwei Sprechblasen bei Chats. Die alte Fassung aus verkleinertem Herz und Maske lief in dünne Spitzen aus.
 */
const HEART_LINE =
  'M128,76 C117,58 98,48 78,48 C48.18,48 24,72.18 24,102 C24,162 112,212 128,222 C144,212 232,162 232,102 ' +
  'C232,72.18 207.82,48 178,48 C158,48 139,58 128,76 Z';
/** Dasselbe Herz von 84 % bis 40 % seines Umfangs: rechter Bogen, Kerbe, linker Bogen, linke Flanke */
const HEART_BACK_LINE =
  'M213.86,61.63 C204.32,53.15 191.76,48 178,48 C158,48 139,58 128,76 C117,58 98,48 78,48 C48.18,48 24,72.18 24,102 ' +
  'C24,134.94 50.52,164.87 77.09,186.81';
// Etwas größer gezeichnet statt in der Leiste vergrößert (Daria, 2026-11-28: „The different stroke indicates the
// setting is not completely working“). Die Herzen sind auf 78,4 % verkleinert und verschoben, und zwar schon in den
// Koordinaten, ohne `transform`: Android rechnete den Strich unter einer Verkleinerung nicht immer mit, das Herz wirkte
// feiner als Kamera und Chats (Daria, 2026-11-28: „Immer noch ungleiche Strichdicke“). So steht der Strich wie bei
// allen Phosphor-Icons direkt bei 16 von 256.
const HEART_BACK_DRAWN =
  'M156.79,52.64 C149.31,45.99 139.46,41.95 128.67,41.95 C112.99,41.95 98.1,49.79 89.47,63.9 C80.85,49.79 65.95,41.95 ' +
  '50.27,41.95 C26.89,41.95 7.94,60.91 7.94,84.29 C7.94,110.11 28.73,133.58 49.56,150.78';
const HEART_FRONT_DRAWN =
  'M165.63,108.7 C157.01,94.59 142.11,86.75 126.43,86.75 C103.05,86.75 84.1,105.71 84.1,129.09 C84.1,176.13 153.09,215.33 ' +
  '165.63,223.17 C178.18,215.33 247.17,176.13 247.17,129.09 C247.17,105.71 228.21,86.75 204.83,86.75 C189.15,86.75 ' +
  '174.26,94.59 165.63,108.7 Z';
const doubleHeartLine: LineSvg = (c) => {
  const line = `fill="none" stroke="${c}" stroke-width="16" stroke-linejoin="round" stroke-linecap="round"`;
  return (
    `<svg width="24" height="24" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">` +
    `<path d="${HEART_BACK_DRAWN}" ${line}/><path d="${HEART_FRONT_DRAWN}" ${line}/></svg>`
  );
};
// Grundform der Herzen in voller Größe, Quelle der Koordinaten oben (verkleinert mit 0,784, verschoben um
// (-10,88 | 4,32) hinten und (65,28 | 49,12) vorn)
void HEART_LINE;
void HEART_BACK_LINE;

/**
 * Schaufenster als Linie: Baum und zwei Häuser wie im Kiez-Icon (Daria, 02.12.2026: „Baum fehlt … wir müssen aber auf
 * konsistente Semantik achten“). Ein Laden (Phosphor `storefront`) hätte in Mono etwas anderes bedeutet. Gezeichnet in
 * der Strichstärke der Phosphor-Icons (16 von 256), auf einer gemeinsamen Grundlinie wie Phosphor `house`. Ohne Türen
 * und Äste: bei 24 px liefen sie zu.
 */
const VILLAGE_TREE = 'M56,44 C35,44 20,72 20,110 C20,144 35,168 56,168 C77,168 92,144 92,110 C92,72 77,44 56,44 Z';
const VILLAGE_TRUNK = 'M56,224 V132';
const VILLAGE_HOUSE = 'M112,224 V146 L144,114 L176,146 V224 M176,146 L206,116 L236,146 V224';
const VILLAGE_GROUND = 'M12,224 H244';
/**
 * Dein Profil (Maria, 2026-12-21): Ring aus Phosphor `user-circle`, darin die Person aus `identification-card`, um 32
 * nach rechts gerückt, damit sie mittig im Ring steht.
 */
const profileCircleLine: LineSvg = (c) =>
  `<svg width="24" height="24" viewBox="0 0 256 256" fill="${c}" xmlns="http://www.w3.org/2000/svg"><path d="M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Z"/><path transform="translate(32 0)" d="M135.74,166a8,8,0,1,1-15.5,4c-2.63-10.26-13.06-18-24.25-18s-21.61,7.74-24.25,18a8,8,0,1,1-15.5-4,39.84,39.84,0,0,1,17.19-23.34,32,32,0,1,1,45.12,0A39.76,39.76,0,0,1,135.74,166ZM96,136a16,16,0,1,0-16-16A16,16,0,0,0,96,136Z"/></svg>`;

const villageLine: LineSvg = (c) => {
  const line = `fill="none" stroke="${c}" stroke-width="16" stroke-linejoin="round" stroke-linecap="round"`;
  return (
    `<svg width="24" height="24" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">` +
    [VILLAGE_TREE, VILLAGE_TRUNK, VILLAGE_HOUSE, VILLAGE_GROUND].map((d) => `<path d="${d}" ${line}/>`).join('') +
    `</svg>`
  );
};

/** Jedes Icon eine Bedeutung, wie im Icon-Regelwerk. Kommentar = Sprechblase, Chats = zwei Sprechblasen. */
export const lineSvgs: Partial<Record<IconName, LineSvg>> = {
  heart: ph('heart'),
  feed: doubleHeartLine,
  comment: ph('chat-circle'),
  'comment-filled': ph('chat-circle'),
  'eye-filled': ph('eye'),
  send: ph('paper-plane-tilt'),
  submit: ph('paper-plane'),
  camera: ph('camera'),
  search: ph('magnifying-glass'),
  'map-pin': ph('map-pin'),
  burger: ph('list'),
  message: ph('chats'),
  link: ph('link'),
  external: ph('arrow-square-out'),
  settings: ph('gear'),
  'chevron-left': ph('caret-left'),
  'chevron-right': ph('caret-right'),
  close: ph('x'),
  check: ph('check'),
  plus: ph('plus'),
  minus: ph('minus'),
  more: ph('dots-three'),
  'more-vertical': ph('dots-three-vertical'),
  pencil: ph('pencil-simple'),
  sticker: ph('sticker'),
  // Abspielen: immer gefüllt, ein offenes Dreieck liest sich auf dem Foto zu schwach (2026-12-22)
  play: (c) => phXml('play', c, true),
  'clock-filled': ph('clock'),
  'info-filled': ph('info'),
  copy: ph('copy'),
  language: ph('translate'),
  calendar: ph('calendar-blank'),
  // Deine Challenges: Raster
  ship: ph('squares-four'),
  // Gruppe: Haus wie im Kiez-Look (Daria, 2026-12-02: „Haus fehlt“)
  behausung: ph('house'),
  // Schaufenster: Laden mit Markise, das Schaufenster selbst (vorher Baum)
  village: villageLine,
  // Digitale Visitenkarte: Ausweiskarte mit Person und Zeilen (2026-11-29)
  'business-card': ph('identification-card'),
  sidebar: ph('sidebar-simple'),
  bell: ph('bell'),
  attach: ph('paperclip'),
  'profile-circle': profileCircleLine,
  // We-Challenge: gemeinsam geschafft
  'wir-schaffen-das': ph('hands-clapping'),
  gift: ph('gift'),
  'thumbs-up': ph('thumbs-up'),
  hallo: ph('hand-waving'),
  'this-way': ph('arrow-right'),
  friends: ph('handshake'),
  look: ph('palette'),
  switch: ph('toggle-right'),
  questionmark: ph('question'),
};
