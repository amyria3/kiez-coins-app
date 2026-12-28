// Texte der Seiten, die „Dein Konto“ öffnet, für die Suche dort (Maria Arkadieff, 28.12.2026: „Volltext-Suche“).
//   node scripts/konto-suche.mjs   schreibt src/data/kontoSuche.json
// Der Workflow „Übersetzungen (DeepL)“ erzeugt die Datei bei jedem PR neu. Je Zeile in „Dein Konto“ stehen hier die
// Dateien ihrer Seite. Bauteile, die eine Seite einbindet, zählen mit, solange sie nicht überall stehen (Rahmen,
// Zeilen, Knöpfe): Ein Bauteil, das mehr als SHARED Dateien einbinden, gehört zu keiner Seite. Rechtstexte und die
// Fragen zur Privatheit liest die App beim Suchen selbst aus src/data/legal.ts und src/data/privacy.ts.
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { readdirSync, statSync } from 'node:fs';

import { collectKeys } from './text-keys.mjs';

const root = new URL('..', import.meta.url).pathname;

/** Zeile in „Dein Konto“ (Kennung wie in src/app/account/index.tsx) → Dateien der Seite, die sie öffnet */
const PAGES = {
  'profil-bearbeiten': ['src/app/account/profile.tsx', 'src/app/account/gender.tsx'],
  'profil-ansehen': ['src/app/user/[id]/index.tsx'],
  'visitenkarte': ['src/app/visitenkarten/[id].tsx'],
  'gruppen': ['src/app/groups/index.tsx'],
  'schaufenster': ['src/app/schaufenster/alle.tsx'],
  'visitenkarten': ['src/app/visitenkarten/index.tsx'],
  'kontakte': ['src/app/account/friends.tsx', 'src/app/friends/invite.tsx'],
  'posts': ['src/app/manage.tsx'],
  'funktionen': ['src/app/account/features.tsx', 'src/app/account/kalender.tsx', 'src/app/account/weiterposten.tsx'],
  'benachrichtigungen': ['src/app/account/notifications.tsx'],
  // Die Tour zeigt Beispiel-Posts aus den Bauteilen des Feeds; gesucht wird nur in ihrem eigenen Text
  'tour': { files: ['src/app/tour.tsx', 'src/data/tour.ts'], follow: false },
  'sprache': ['src/app/account/language.tsx'],
  'look': ['src/app/account/look.tsx'],
  'zahlungsdaten': ['src/app/account/payout.tsx'],
  'umfrage': ['src/components/SurveyOverlay.tsx', 'src/data/survey.ts'],
  'privatheit': ['src/app/account/privatheit.tsx'],
  'support': ['src/app/account/support/index.tsx'],
  'version': ['src/app/account/version.tsx'],
  'blockiert': ['src/app/account/blocked.tsx'],
  'datenabrufe': ['src/app/account/data-access.tsx'],
  'zugangsdaten': ['src/app/account/credentials.tsx', 'src/app/account/email.tsx', 'src/app/account/password.tsx'],
  'pausieren': ['src/app/account/pause/index.tsx'],
  'loeschen': ['src/app/account/delete/index.tsx'],
};

/** Texte, die in mehr als so vielen Dateien stehen, sind allgemein („Speichern“, „Abbrechen“) und finden nichts Bestimmtes */
const COMMON = 4;

/** Ab so vielen einbindenden Dateien ist ein Bauteil allgemein (Rahmen, Zeilen, Knöpfe) und gehört zu keiner Seite */
const SHARED = 3;

const walk = (d) =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|mjs)$/.test(n) ? [p] : [];
  });
const IMPORT = /^\s*import\s+(?!type\b)[^'"]*?from\s+'((?:\.|@kiezcoins\/)[^']+)'/gm;
const resolveImport = (from, spec) => {
  // Gemeinsame Pakete: @kiezcoins/ui/components/Button liegt in packages/ui/components/Button
  const pkg = /^@kiezcoins\/([^/]+)\/(.+)$/.exec(spec);
  const base = pkg ? join(root, 'packages', pkg[1], pkg[2]) : resolve(dirname(from), spec);
  for (const c of [base, `${base}.tsx`, `${base}.ts`, `${base}.mjs`, join(base, 'index.tsx'), join(base, 'index.ts')]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
};
const importsOf = (file) => [...readFileSync(file, 'utf8').matchAll(IMPORT)].map((m) => resolveImport(file, m[1])).filter(Boolean);

// Wie oft jedes Bauteil eingebunden wird
const users = new Map();
for (const f of [...walk(join(root, 'src')), ...walk(join(root, 'packages'))]) for (const i of new Set(importsOf(f))) users.set(i, (users.get(i) ?? 0) + 1);
const own = (f) => /\/(src|packages\/ui)\/components\//.test(f) && !/\/icons\//.test(f) && (users.get(f) ?? 0) <= SHARED;

const keys = await collectKeys();
const byFile = new Map(); // Datei → Texte
for (const [text, wheres] of keys.all) {
  for (const w of wheres) {
    if (!byFile.has(w)) byFile.set(w, new Set());
    byFile.get(w).add(text);
  }
}

// Platzhalter und Mehrzahl-Formeln werden erst beim Anzeigen ausgefüllt, ganz kurze Wörter finden alles
// Fehlermeldungen („Nicht gespeichert“) beschreiben keine Einstellung der Seite
const FAILURE = /nicht (gespeichert|geklappt|gesendet|geladen|geändert|gelöscht|erzeugt|getrennt|verbunden)|liegt bei uns/i;
const searchable = (s) => !/[{}]/.test(s) && s.length >= 3 && keys.all.get(s).size <= COMMON && !FAILURE.test(s);

const out = {};
for (const [id, page] of Object.entries(PAGES)) {
  const { files, follow = true } = Array.isArray(page) ? { files: page } : page;
  const seen = new Set();
  const visit = (abs) => {
    if (seen.has(abs)) return;
    seen.add(abs);
    if (follow) for (const i of importsOf(abs)) if (own(i)) visit(i);
  };
  for (const f of files) {
    const abs = join(root, f);
    if (!existsSync(abs)) throw new Error(`${f} fehlt (Zeile „${id}“). Bitte PAGES in scripts/konto-suche.mjs anpassen.`);
    visit(abs);
  }
  const texts = new Set();
  for (const abs of seen) for (const s of byFile.get(relative(root, abs)) ?? []) if (searchable(s)) texts.add(s);
  out[id] = [...texts];
  if (process.argv.includes('--zeigen')) console.log(id, [...seen].map((f) => relative(root, f)).join(', '));
}
writeFileSync(join(root, 'src/data/kontoSuche.json'), JSON.stringify(out) + '\n');
console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])));
