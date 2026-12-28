// Prüft alle deutschen Oberflächentexte auf Fehler, die Maria wiederholt korrigiert hat: `node scripts/texte-pruefen.mjs`.
// Die Regeln stehen in der Doku, kiez-coins/design/Texte.md (Repo amyria3/Documentation). Hier steht nur, was sich
// sicher automatisch erkennen lässt. Ob ein Satz gut klingt, prüft dieses Skript nicht.
// Bewusst kein Eintrag unter `scripts` in package.json: Die Skripte dort zählen zum Fingerprint von expo-updates.
// Gewollte Fundstellen (Marias eigener Wortlaut, Kater-Texte) stehen mit Grund in scripts/texte-pruefen-ausnahmen.json.
import { readFileSync } from 'node:fs';
import { collectKeys } from './text-keys.mjs';

const REGELN = [
  {
    id: 'etwas',
    // Umgangssprachliches „was“ für „etwas“: „Wann Du was abhakst“, „noch was“, „was Neues“.
    // Das Fragewort und das Relativpronomen („alles, was“, „Wer sieht was?“) bleiben unberührt.
    test: (s) =>
      /\b(ich|Du|du|mich|mir|Dir|dir|uns|Euch|schön|noch|mal|so|irgend|wenn|gibt es|gibt's) was\b(?!\?)/.test(s) ||
      /\bwas (Neues|Anderes|anderes|Gutes|Schönes|klemmt)\b/.test(s),
    warum: '„etwas“ ausschreiben, nicht „was“ (Maria Arkadieff, 2026-12-28). Texte.md, „Darias Korrekturen lesen“.',
  },
  {
    id: 'tippen',
    // „mit einem Tipp“ (= Antippen) übersetzen DeepL und alle Sprachen als „Ratschlag“.
    test: (s) => /\b([Ee]in|[Ee]inem|[Mm]it einem|[Pp]er) Tipp\b/.test(s),
    warum: '„Tippen“ oder „Antippen“ schreiben, nicht „ein Tipp“: Übersetzungen machen daraus „Ratschlag“ (2026-12-23). Texte.md, „Wie Sätze geschrieben sind“.',
  },
  {
    id: 'fuellwort',
    test: (s) => /\bmomentan\b/i.test(s),
    warum: 'Kein Füllwort „momentan“ (Daria, 2026-11-11). Texte.md, Regel 13.',
  },
];

const ausnahmen = JSON.parse(readFileSync(new URL('./texte-pruefen-ausnahmen.json', import.meta.url), 'utf8'));
const erlaubt = new Set(ausnahmen.map((a) => `${a.regel}\u0000${a.text}`));

const keys = await collectKeys();
const funde = [];
const genutzt = new Set();
for (const [text, wo] of keys) {
  for (const r of REGELN) {
    if (!r.test(text)) continue;
    const k = `${r.id}\u0000${text}`;
    if (erlaubt.has(k)) genutzt.add(k);
    else funde.push({ r, text, wo });
  }
}
const veraltet = ausnahmen.filter((a) => !genutzt.has(`${a.regel}\u0000${a.text}`));

for (const f of funde) console.log(`✗ ${f.wo}: „${f.text}“\n  ${f.r.warum}`);
for (const a of veraltet) console.log(`✗ Ausnahme ohne Fundstelle, bitte aus scripts/texte-pruefen-ausnahmen.json löschen: „${a.text}“`);
if (funde.length || veraltet.length) {
  console.log(`\n${funde.length} Text(e) verstoßen gegen eine Regel, ${veraltet.length} Ausnahme(n) veraltet.`);
  console.log('Ist ein Fund Marias eigener Wortlaut, gehört er mit Grund in scripts/texte-pruefen-ausnahmen.json.');
  process.exit(1);
}
console.log(`Texte geprüft: ${keys.size} Texte, ${REGELN.length} Regeln, ${ausnahmen.length} begründete Ausnahmen.`);
