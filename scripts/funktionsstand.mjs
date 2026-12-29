#!/usr/bin/env node
// Funktionsstand aus dem Code (Daria, 08.12.2026): Eine Übersicht „Was die App heute kann“, die nicht aus Erinnerung
// oder Bildschirmfotos entsteht, sondern aus dem Repo. Anlass: Eine Angabe aus einem alten Bildschirmfoto
// (Weiterposten nur zu BlueSky und Mastodon) war falsch, obwohl der Code längst mehr konnte.
//
//   node scripts/funktionsstand.mjs           schreibt design/funktionsstand/FUNKTIONSSTAND.md
//   node scripts/funktionsstand.mjs --check   prüft nur, ob die Datei zum Code passt (CI, .github/workflows/funktionsstand.yml)
//
// Jede Angabe trägt Datei und Zeile. Findet das Skript eine Stelle nicht mehr (umbenannt, verschoben, gelöscht), bricht
// es ab und nennt sie: Dann diese Datei anpassen, nicht die Übersicht von Hand. Bewusst kein npm-Skript, weil die
// Skripte in package.json zum Fingerabdruck der App gehören (AGENTS.md).

import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 'design/funktionsstand/FUNKTIONSSTAND.md';
const OUT_DIR = dirname(OUT);

// ---------- Werkzeuge ----------

const cache = new Map();
const lines = (file) => {
  if (!cache.has(file)) cache.set(file, readFileSync(join(ROOT, file), 'utf8').split('\n'));
  return cache.get(file);
};

const problems = [];

/** Erste Zeile, auf die `re` passt: { line, m } oder null (und ein Eintrag in `problems`) */
function find(file, re) {
  if (!existsSync(join(ROOT, file))) {
    problems.push(`${file}: Datei fehlt`);
    return null;
  }
  const all = lines(file);
  for (let i = 0; i < all.length; i++) {
    const m = all[i].match(re);
    if (m) return { line: i + 1, m };
  }
  problems.push(`${file}: nicht gefunden ${re}`);
  return null;
}

/** Link auf Datei und Zeile, relativ zur Übersicht */
const ref = (file, line) => `[${file.replace(/^src\//, '')}:${line}](${relative(OUT_DIR, file)}#L${line})`;

/** Eine belegte Angabe: Text mit `$1` … aus dem Treffer, dahinter der Beleg */
function fact(text, file, re) {
  const hit = find(file, re);
  if (!hit) return `- ${text.replace(/\$\d/g, '?')} — **Beleg fehlt**`;
  const filled = text.replace(/\$(\d)/g, (_, n) => hit.m[Number(n)] ?? '');
  return `- ${filled} (${ref(file, hit.line)})`;
}

/** Zeilen von `start` bis zur ersten Zeile, die `end` trifft (ohne sie) */
function block(file, start, end) {
  const hit = find(file, start);
  if (!hit) return { line: 0, body: [] };
  const all = lines(file);
  const body = [];
  for (let i = hit.line; i < all.length && !end.test(all[i]); i++) body.push({ line: i + 1, text: all[i] });
  return { line: hit.line, body };
}

const walk = (dir) =>
  readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(ROOT, path)).isDirectory() ? walk(path) : [path];
  });

/** Wort einer Stufe aus LEVEL_WORD in src/data/privacy.ts */
function levelWord(key) {
  const hit = find('src/data/privacy.ts', new RegExp(`^\\s+${key}: '([^']+)'`));
  return hit ? hit.m[1] : key;
}

// ---------- Weiterposten ----------

function crosspost() {
  const file = 'src/data/crosspost.ts';
  const list = block(file, /^export const CROSSPOST_PLATFORMS/, /^\];/);
  const platforms = list.body
    .map(({ line, text }) => ({ line, m: text.match(/key: '(\w+)', label: '([^']+)', free: (true|false)/) }))
    .filter((p) => p.m)
    .map(({ line, m }) => ({ line, key: m[1], label: m[2], free: m[3] === 'true' }));
  const liveHit = find(file, /^export const LIVE_PLATFORMS[^=]*= \[([^\]]*)\]/);
  const live = liveHit ? [...liveHit.m[1].matchAll(/'(\w+)'/g)].map((m) => m[1]) : [];
  const exclusive = find(file, /^export const EXCLUSIVE_PLATFORMS[^=]*= \[([^\]]*)\]/);

  // Die Edge Function muss jede Plattform selbst können: Senden und Löschen
  const fn = 'supabase/functions/weiterposten/index.ts';
  const fnText = lines(fn).join('\n');
  const postFn = (label) => new RegExp(`function post${label}\\b`).test(fnText);
  const fnName = (key) => key.charAt(0).toUpperCase() + key.slice(1);

  const out = ['## Weiterposten zu anderen Diensten', ''];
  out.push('**Live** (in der App wählbar und in der Edge Function `weiterposten` gebaut):', '');
  for (const p of platforms.filter((p) => live.includes(p.key))) {
    const inFn = postFn(fnName(p.key)) || (p.key === 'telegram' && /postTelegram/.test(fnText));
    out.push(`- **${p.label}** (${ref(file, p.line)})${inFn ? '' : ' — **Senden fehlt in der Edge Function**'}`);
  }
  if (liveHit) out.push('', `Liste der Live-Dienste: ${ref(file, liveHit.line)}`);
  out.push('', '**Noch nicht** (steht in der Liste, ist aber nicht live):', '');
  const notLive = platforms.filter((p) => !live.includes(p.key));
  if (!notLive.length) out.push('- keiner');
  for (const p of notLive) out.push(`- **${p.label}**: nur ein Knopf, der Interesse zählt (${ref(file, p.line)})`);
  out.push('', '**Regeln:**', '');
  if (exclusive) {
    const ex = [...exclusive.m[1].matchAll(/'(\w+)'/g)].map((m) => platforms.find((p) => p.key === m[1])?.label ?? m[1]);
    out.push(`- Aus Schaufenstern, die nicht „Demokratisch“ sind, geht es nur zu **${ex.join(', ')}** (${ref(file, exclusive.line)})`);
  }
  out.push(fact('Instagram und Facebook verbinden nur mit einem **Zugangs-Token**', file, /^export const tokenOnly/));
  out.push(fact('LinkedIn und Telegram verbinden per **Anmeldung beim Dienst** bzw. Start im Bot-Chat', file, /^export const viaLogin/));
  out.push(fact('Nur mit **echten Daten**, nicht im Beispieldaten-Modus, und nur mit Freischaltung `weiterposten`', file, /mode === 'live' && on/));
  out.push(fact('Weitergepostete Beiträge lassen sich dort auch **wieder löschen**', fn, /else await deleteFacebook/));
  out.push(fact('Verbundene Konten liegen in der Tabelle **`crosspost_accounts`**, welche davon eine Person verbunden hat, ist ihre Einstellung, keine Grenze der App', file, /from\('crosspost_accounts'\)\.select/));
  return out;
}

// ---------- Coins und Zahlungen ----------

function coins() {
  const out = ['## Coins und Zahlungen', ''];
  out.push('**Coins in We-Challenges:**', '');
  out.push(fact('Währung **Euro**, Anzeige „15 €“ bzw. „15,00 €“', 'packages/posts/data/format.ts', /\$\{amount\.toLocaleString\(localeTag\(\)\)\} €/));
  out.push(fact('**Keine echte Zahlung in der App**: Coins sind ein Betrag in Euro', 'packages/posts/data/types.ts', /Coins in Euro, ohne echte Zahlung in der App/));
  out.push(fact('Höchstens **$1 Personen** je Challenge mit Coins', 'packages/posts/data/coins.ts', /^export const COINS_MAX_PEOPLE = (\d+)/));
  out.push(fact('Pro Platz mindestens **$1 €**', 'packages/posts/data/coins.ts', /^export const COINS_MIN_PER_PERSON = (\d+)/));
  out.push(fact('Pro Platz höchstens **$1 €**', 'packages/posts/data/coins.ts', /^export const COINS_MAX_PER_PERSON = (\d+)/));
  out.push(fact('Mehrere Personen **teilen den Betrag**, übrige Cent an die Ersten', 'packages/posts/data/coins.ts', /^export function splitCents/));
  out.push(fact('Coins gibt es **nicht in Gruppen**, dort Edensteine', 'packages/posts/data/coins.ts', /in jeder We-Challenge im Kiez \(nicht in Gruppen\)/));
  out.push('', '**Auszahlung (Zahlungsdaten freigeben):**', '');
  const method = find('packages/posts/data/types.ts', /^export type PayoutMethod = (.+);/);
  if (method) out.push(`- Wege: **${[...method.m[1].matchAll(/'(\w+)'/g)].map((m) => (m[1] === 'iban' ? 'IBAN' : m[1] === 'paypal' ? 'PayPal' : m[1])).join(', ')}** (${ref('packages/posts/data/types.ts', method.line)})`);
  out.push(fact('Pflicht bei IBAN: **gültige IBAN** (Prüfziffer) und **Kontoinhaber:in**', 'src/app/challenge/[id]/complete/payout.tsx', /const ibanOk = isValidIban\(iban\) && accountHolder\.trim\(\)\.length > 0/));
  out.push(fact('Pflicht bei PayPal: **E-Mail-Adresse oder paypal.me-Link**', 'packages/posts/data/format.ts', /^export function isValidPaypal/));
  out.push('', '**Zahlungslinks im Schaufenster:**', '');
  out.push(fact('Der Betrieb trägt **eigene Links von Stripe, SumUp oder PayPal** ein, KiezCoins speichert nur den Link, das Geld geht direkt an den Betrieb', 'src/data/paymentLinks.mjs', /Zahlungslinks im Schaufenster/));
  out.push(fact('Höchstens **$1 Zahlungslinks** je Schaufenster', 'src/data/paymentLinks.mjs', /^export const PAYMENT_LINKS_MAX = (\d+)/));
  out.push(fact('Pflicht: **Titel** (höchstens 80 Zeichen) und **Link mit https://**; Betrag ist freier Text, kein Pflichtfeld', 'src/data/paymentLinks.mjs', /^export function paymentLinkProblem/));
  return out;
}

// ---------- Gruppen ----------

function groups() {
  const out = ['## Gruppen und ihre Grenzen', ''];
  out.push(fact('Höchstens **$1 Mitglieder** je Gruppe', 'src/data/groups.ts', /^export const MAX_MEMBERS = (\d+)/));
  // Jüngste Migration, die group_max_members() festlegt; so fällt auf, wenn App und Datenbank auseinanderlaufen
  const migration = readdirSync(join(ROOT, 'supabase/migrations'))
    .sort()
    .reverse()
    .map((f) => `supabase/migrations/${f}`)
    .find((f) => /function public\.group_max_members/.test(lines(f).join('\n')));
  if (migration) out.push(fact('Dieselbe Zahl in der Datenbank: `group_max_members()` gibt **$1** zurück', migration, /^\s+select (\d+);/));
  else problems.push('supabase/migrations: group_max_members() nicht gefunden');
  out.push(fact('Höchstens **$1 Gruppen** je Person', 'src/data/groups.ts', /^export const MAX_GROUPS = (\d+)/));
  out.push(fact('Ausnahme: Die Gruppe eines Schaufensters zählt nicht, solange die Gründer:in allein darin ist', 'src/data/groups.ts', /^export const countsTowardLimit/));
  const groupLevels = find('src/data/privacy.ts', /^export const GROUP_LEVEL_TEXT: Record<'(\w+)' \| '(\w+)'/);
  if (groupLevels) out.push(`- Stufen einer Gruppe: nur **„${levelWord(groupLevels.m[1])}“** und **„${levelWord(groupLevels.m[2])}“** (${ref('src/data/privacy.ts', groupLevels.line)})`);
  out.push(fact('Ausgeschaltetes Schaufenster bleibt **$1 Tage** gespeichert, dann gelöscht', 'src/data/groups.ts', /^export const SHOWCASE_KEEP_DAYS = (\d+)/));
  return out;
}

// ---------- Schaufenster und Visitenkarte ----------

function showcase() {
  const out = ['## Schaufenster, Digitale Visitenkarte und Sichtbarkeit', ''];
  const words = block('src/data/privacy.ts', /^export const LEVEL_WORD/, /^\};/);
  out.push('**Wörter für die Stufen** (eine Quelle für App, Webseite und FAQ):', '');
  for (const { line, text } of words.body) {
    const m = text.match(/(\w+): '([^']+)'/);
    if (m) out.push(`- \`${m[1]}\` = **${m[2]}** (${ref('src/data/privacy.ts', line)})`);
  }
  out.push('', '**Was die Stufen bedeuten:**', '');
  const levels = block('src/data/privacy.ts', /^export const SHOWCASE_LEVEL_TEXT/, /^\};/);
  for (const { line, text } of levels.body) {
    const m = text.match(/(\w+): '([^']+)'/);
    if (m) out.push(`- Schaufenster \`${m[1]}\`: ${m[2]} (${ref('src/data/privacy.ts', line)})`);
  }
  const card = find('src/data/privacy.ts', /^export const CARD_LEVEL_TEXT/);
  if (card) out.push(`- Digitale Visitenkarte: ${lines('src/data/privacy.ts')[card.line].trim().replace(/^'|';$/g, '')} (${ref('src/data/privacy.ts', card.line + 1)})`);
  out.push('', '**Angaben und Grenzen:**', '');
  const fields = find('src/data/cardOnly.mjs', /^export const CARD_ONLY_FIELDS = .*\(\[(.+)\]\)/);
  const fieldName = { address: 'Adresse', email: 'E-Mail', phone: 'Telefon' };
  if (fields) out.push(`- Eigener Schalter für Sichtbarkeit bei **${[...fields.m[1].matchAll(/'(\w+)'/g)].map((m) => fieldName[m[1]] ?? m[1]).join(', ')}**, dazu jeder Link (${ref('src/data/cardOnly.mjs', fields.line)})`);
  out.push(fact('Ausgeblendete Angaben zeigt nur der **Link zur Digitalen Visitenkarte**, in den **ersten 2 Stunden** nach dem Teilen', 'src/data/cardOnly.mjs', /ersten 2 Stunden zeigt er alles/));
  out.push(fact('Der Link selbst **bleibt gültig** und zeigt danach die Karte ohne ausgeblendete Angaben', 'src/data/cardOnly.mjs', /Der Link bleibt/));
  out.push(fact('Höchstens **$1 Links** im Schaufenster', 'src/data/showcase.ts', /^export const MAX_LINKS = (\d+)/));
  out.push(fact('Höchstens **$1 Links** auf der persönlichen Karte', 'src/data/teamCard.mjs', /^export const PERSON_LINKS_MAX = (\d+)/));
  out.push(fact('Mails von der Karte: höchstens **$1 je Adresse**', 'src/data/cardMailLog.ts', /^export const CARD_MAILS_PER_ADDRESS = (\d+)/));
  out.push(fact('Suche nach Schaufenstern ab **$1 Zeichen**', 'src/data/showcase.ts', /^export const SEARCH_MIN = (\d+)/));
  out.push('', '**Entschieden (Maria, 09.12.2026, Entscheidungszweig Z1 in der Doku):** Digitale Visitenkarten gibt es nur per Link, ohne Suche und ohne Sitemap.');
  return out;
}

// ---------- Freischaltungen ----------

function features() {
  const file = 'src/data/unlock.ts';
  const list = block(file, /^export const FEATURE_DEFAULTS/, /^\};/);
  const out = ['## Funktionen mit Freischaltung', ''];
  out.push(`Standard der App, wenn die Datenbank nichts liefert. Der echte Stand je Person steht in \`public.features\` (nicht im Repo prüfbar). Quelle: ${ref(file, list.line)}`, '');
  out.push('| Schlüssel | Name | Standard |', '|---|---|---|');
  for (const { line, text } of list.body) {
    const m = text.match(/^\s+(\w+): \{ name: '([^']+)', defaultOn: (true|false) \}/);
    if (m) out.push(`| \`${m[1]}\` | ${m[2]} | ${m[3] === 'true' ? 'an' : '**aus**'} (${ref(file, line)}) |`);
  }
  return out;
}

// ---------- Offline ----------

function offline() {
  const out = ['## Was ohne Verbindung geht', ''];
  out.push(fact('Beim Start zeigt die App den **letzten Stand von Profil und Feed** vom Gerät und lädt im Hintergrund neu', 'src/data/startCache.ts', /Letzter Stand von Profil und Feed auf dem Gerät/));
  out.push(fact('Ohne Netz zeigt der Feed **„Du bist offline“**', 'src/components/FeedStateMessage.tsx', /title: 'Du bist offline'/));
  out.push(fact('Ein Kommentar, der nicht ankommt, bleibt **im Feld stehen**, statt verloren zu gehen', 'src/components/Comments.tsx', /Nicht angekommen \(offline/));
  out.push(fact('**Routine und Erinnerungen liegen auf dem Server** (Tabelle `reminders`), nicht nur auf dem Gerät', 'packages/daten/data/reminders.ts', /supabase\.from\('reminders'\)/));
  out.push(fact('Check-in: Was ohne Netz nicht gespeichert wurde, **speichert die App beim nächsten Mal nach**', 'src/components/routine/checkIn.tsx', /etwa weil das Speichern ohne Netz fehlschlug/));
  out.push(fact('Feed-Zustand **offline** wird an „fetch/network“-Fehlern erkannt', 'src/data/store/provider.tsx', /const offline = \/fetch\|network\//));

  return out;
}

// ---------- Anhang: automatisch gesucht ----------

function appendix() {
  const out = ['## Anhang: automatisch gesucht', ''];
  // Automatisch: was auf dem Gerät liegt und welche Server-Teile die App anspricht
  const files = [...walk('src'), ...walk('packages')].filter((f) => /\.(ts|tsx|mjs)$/.test(f)).sort();
  const device = [];
  const tables = new Map();
  const rpcs = new Map();
  const fns = new Map();
  for (const f of files) {
    lines(f).forEach((text, i) => {
      const at = ref(f, i + 1);
      for (const m of text.matchAll(/AsyncStorage\.(?:getItem|setItem)\(\s*([A-Za-z_][\w.]*|'[^']+'|`[^`]+`)/g)) device.push({ key: m[1], at, f });
      for (const m of text.matchAll(/\.from\('([a-z_]+)'\)/g)) if (!tables.has(m[1])) tables.set(m[1], at);
      for (const m of text.matchAll(/\.rpc\(\s*'([a-z_]+)'/g)) if (!rpcs.has(m[1])) rpcs.set(m[1], at);
      for (const m of text.matchAll(/functions\.invoke(?:<[^>]*>)?\(\s*'([a-z-]+)'/g)) if (!fns.has(m[1])) fns.set(m[1], at);
    });
  }
  const seen = new Set();
  const deviceRows = device.filter(({ key, f }) => !seen.has(f + key) && seen.add(f + key));
  out.push(`**Auf dem Gerät gespeichert** (AsyncStorage, ${deviceRows.length} Stellen, automatisch gesucht): ${deviceRows.map((d) => `\`${d.key}\` ${d.at}`).join(', ')}`);
  out.push('', `**Braucht eine Verbindung:** alles, was diese ${tables.size} Tabellen, ${rpcs.size} Datenbankfunktionen und ${fns.size} Edge Functions anspricht (automatisch gesucht, erste Stelle je Name):`, '');
  out.push(`- Edge Functions: ${[...fns].map(([n, at]) => `\`${n}\` ${at}`).join(', ')}`);
  out.push(`- Tabellen: ${[...tables].sort().map(([n, at]) => `\`${n}\` ${at}`).join(', ')}`);
  out.push(`- Datenbankfunktionen: ${[...rpcs].sort().map(([n, at]) => `\`${n}\` ${at}`).join(', ')}`);
  return out;
}

// ---------- Veröffentlichung ----------

function release() {
  const out = ['## App, Builds und Stores', ''];
  out.push(fact('Version **$1**', 'app.json', /"version": "([^"]+)"/));
  out.push(fact('Paketname iPhone **$1**', 'app.json', /"bundleIdentifier": "([^"]+)"/));
  out.push(fact('Paketname Android **$1**', 'app.json', /"package": "([^"]+)"/));
  out.push(fact('App Store Connect, App-ID **$1**', 'eas.json', /"ascAppId": "(\d+)"/));
  out.push(fact('Store-Builds bekommen Updates über den Kanal **$1**', 'eas.json', /"channel": "(production)"/));
  out.push(fact('Die selbst geladene Android-APK nutzt den Kanal **$1**', 'eas.json', /"channel": "(preview)"/));
  out.push(fact('Web-App unter **$1**', 'packages/daten/data/groupInvite.ts', /^export const WEB_APP_URL = '([^']+)'/));
  out.push(fact('Store-Builds laufen **nur von Hand** über den Workflow „Store-Build“', '.github/workflows/store.yml', /Läuft nur von Hand/));
  out.push('', '**Nicht im Code:** ob eine Version bei Apple oder Google gerade geprüft wird oder live ist. Das steht nur in App Store Connect und in der Play Console.');
  const fnDirs = readdirSync(join(ROOT, 'supabase/functions')).filter((d) => existsSync(join(ROOT, 'supabase/functions', d, 'index.ts')));
  out.push('', `**Edge Functions im Repo** (${fnDirs.length}): ${fnDirs.map((d) => `\`${d}\``).join(', ')}. Ob jede davon auch in Supabase eingespielt ist, prüft das Skript nicht.`);
  return out;
}

// ---------- Zusammensetzen ----------

const sections = [crosspost(), coins(), groups(), showcase(), features(), offline(), release(), appendix()];
const text = [
  '# Funktionsstand: Was die App heute kann',
  '',
  '> **Erzeugt aus dem Code, nicht von Hand ändern.** Neu erzeugen mit `node scripts/funktionsstand.mjs`. Die Prüfung',
  '> „Funktionsstand“ in GitHub schlägt an, wenn diese Datei nicht mehr zum Code passt. Jede Angabe nennt Datei und',
  '> Zeile. Fehlt eine Angabe oder soll eine dazu, wird `scripts/funktionsstand.mjs` angepasst.',
  '',
  ...sections.flatMap((s) => [...s, '']),
].join('\n');

if (problems.length) {
  console.error('Funktionsstand: Diese Stellen gibt es im Code nicht mehr. Bitte scripts/funktionsstand.mjs anpassen:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

const target = join(ROOT, OUT);
if (process.argv.includes('--check')) {
  const current = existsSync(target) ? readFileSync(target, 'utf8') : '';
  if (current !== text) {
    console.error(`Funktionsstand: ${OUT} passt nicht mehr zum Code. Bitte „node scripts/funktionsstand.mjs“ laufen lassen und die Datei mit committen.`);
    process.exit(1);
  }
  console.log('Funktionsstand: passt zum Code.');
} else {
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
  console.log(`Funktionsstand: ${OUT} geschrieben.`);
}
