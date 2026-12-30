// Erzeugt packages/ui/components/icons/phosphorSvgs.ts aus @phosphor-icons/core (MIT-Lizenz).
// Neues Icon: Namen unten eintragen, dann `node scripts/phosphor-icons.mjs` ausführen.
import { readFileSync, writeFileSync } from 'node:fs';

const regular = [
  'house', 'sidebar-simple', 'camera', 'chats', 'chat-circle', 'paper-plane-tilt', 'paper-plane', 'map-pin', 'list', 'link', 'gear',
  'caret-left', 'caret-right', 'x', 'check', 'plus', 'minus', 'dots-three', 'clock', 'info', 'flag',
  'copy', 'eye', 'squares-four', 'check-circle', 'users-three', 'handshake', 'translate', 'palette',
  'gift', 'thumbs-up', 'heart', 'coins', 'toggle-right', 'text-aa',
  'hand-waving', 'arrow-right', 'question', 'eye-slash', 'dots-three-vertical', 'magnifying-glass', 'list-bullets',
  // Linien-Icons im Look Mono (2026-11-25)
  'arrow-square-out', 'calendar-blank', 'tree', 'hands-clapping', 'crown-simple',
  // Digitale Visitenkarte in der Seitenleiste (2026-11-29)
  'identification-card',
  // Stift: Bearbeiten (2026-12-01)
  'pencil-simple',
  // Sticker: eigene Sticker aufs Foto pappen (2026-12-10)
  'sticker',
  // Glocke: Benachrichtigungen im Menü unter „App“ (Maria, 2026-12-21)
  'bell',
  // Abspielen: Video in einem Slide (Maria Arkadieff, 2026-12-22)
  'play',
  // Büroklammer: Anhang im Chat, Look Mono (Maria, 2026-12-23)
  'paperclip',
  // Mikrofon: Sprechen im Kalender, bis Maria ein eigenes zeichnet (Maria Arkadieff, 2026-12-29)
  'microphone',
];
const fill = ['heart', 'bell', 'play'];

const path = (weight, name) => {
  const file = `node_modules/@phosphor-icons/core/assets/${weight}/${name}${weight === 'regular' ? '' : '-' + weight}.svg`;
  const svg = readFileSync(file, 'utf8');
  return [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
};
const entries = (weight, names) => names.map((n) => `  '${n}': ${JSON.stringify(path(weight, n))},`).join('\n');

writeFileSync(
  'packages/ui/components/icons/phosphorSvgs.ts',
  `// Erzeugt mit scripts/phosphor-icons.mjs aus @phosphor-icons/core. Nicht von Hand ändern.
// Phosphor Icons, MIT-Lizenz (phosphoricons.com). Pfade im viewBox 0 0 256 256.
export const phosphorRegular = {
${entries('regular', regular)}
} as const;

export const phosphorFill = {
${entries('fill', fill)}
} as const;

export type PhosphorName = keyof typeof phosphorRegular;
`,
);
