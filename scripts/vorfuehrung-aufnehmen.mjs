// Beispieldaten für den Vorführmodus der Web-App (Maria Arkadieff, 26.12.2026: Mockups auf kiezcoins.de/betriebe
// zeigen die echte App im Telefon, keine Fotos). Das Skript öffnet die Seiten des Beispielcafés „Café Kiezliebe“ mit
// dessen Sitzung und schreibt jede Antwort von Supabase nach public/vorfuehrung/cafe.json. Im Vorführmodus
// (packages/daten/lib/presentation.ts) antwortet die App aus dieser Datei und schickt nichts an die Datenbank.
//
// Aufruf (nicht in CI, braucht eine angemeldete Sitzung des Beispielkontos):
//   CI=1 npx expo export -p web --output-dir /tmp/webdist   und die Dateien auf einem Port ausliefern
//   node scripts/vorfuehrung-aufnehmen.mjs --app http://localhost:8820 --sitzung /tmp/cafe-state.json
// Danach die Ergänzungen unten (BEISPIELE) prüfen: Sie stehen nur in der Datei, nicht in der Datenbank. Die Fotos in
// public/vorfuehrung/bilder auf höchstens 1080 px Breite verkleinern (JPEG, Qualität 80).
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const APP = arg('app', 'http://localhost:8820');
const SITZUNG = arg('sitzung');
if (!SITZUNG) throw new Error('--sitzung fehlt (Playwright-storageState des Beispielkontos)');
const { chromium } = createRequire(import.meta.url)('playwright');

const hier = dirname(fileURLToPath(import.meta.url));
const ziel = join(hier, '..', 'public', 'vorfuehrung');
mkdirSync(join(ziel, 'bilder'), { recursive: true });

const SCHAUFENSTER = '55c0f060-fbe3-42d0-9b0d-cb1034e49d4b';
const KONTO = 'ded0524c-df2f-4947-a9df-e7cc8cc93abd';
// Öffentliche Angaben des Projekts wie in packages/daten/lib/supabase.ts
const APP_SUPABASE = 'https://aqxzxpxrshizlaqyjplw.supabase.co';
const APIKEY = 'sb_publishable_WqrL7Y7Wm0l9cq4tHQpjAQ_iooAaNe0';
const KONTO_MAIL = /maria\.arkadieff\+beispielcafe@gmail\.com/g;
const SEITEN = [
  '/schaufenster',
  `/schaufenster/${SCHAUFENSTER}`,
  `/schaufenster/${SCHAUFENSTER}/bearbeiten`,
  `/schaufenster/${SCHAUFENSTER}/einstellungen?bereich=posten`,
  `/schaufenster/${SCHAUFENSTER}/einstellungen?bereich=aussehen`,
  `/schaufenster/${SCHAUFENSTER}/einstellungen?bereich=adresse`,
  `/schaufenster/${SCHAUFENSTER}/termin`,
  `/schaufenster/${SCHAUFENSTER}/post`,
  `/schaufenster/${SCHAUFENSTER}/druck`,
  `/schaufenster/${SCHAUFENSTER}/visitenkarte`,
];

const browser = await chromium.launch();
const kontext = await browser.newContext({
  storageState: SITZUNG,
  viewport: { width: 390, height: 780 },
  isMobile: true,
  hasTouch: true,
  locale: 'de-DE',
});
await kontext.addInitScript(() => localStorage.setItem('kiez-look', 'mono'));

/** Schlüssel einer Anfrage: Methode, Pfad, Suchteil, Inhalt */
const eintraege = new Map();
kontext.on('requestfinished', async (anfrage) => {
  const url = new URL(anfrage.url());
  if (!url.hostname.endsWith('.supabase.co')) return;
  if (url.pathname.startsWith('/storage/v1/object/public/')) return;
  const antwort = await anfrage.response();
  if (!antwort) return;
  // Fotos des privaten Speichers (Posts eines konspirativen Schaufensters): als Datei neben die Antworten, die App
  // zeigt sie im Vorführmodus von dort (src/data/remote/photos.ts)
  if (url.pathname.startsWith('/storage/v1/object/sign/')) {
    if (anfrage.method() === 'GET' && antwort.ok()) writeFileSync(join(ziel, 'bilder', basename(url.pathname)), await antwort.body());
    return;
  }
  let text = '';
  try {
    text = await antwort.text();
  } catch {
    return;
  }
  const h = antwort.headers();
  const eintrag = {
    m: anfrage.method(),
    p: url.pathname,
    q: url.search,
    b: anfrage.postData() ?? null,
    s: antwort.status(),
    t: h['content-type'] ?? null,
    r: h['content-range'] ?? null,
    x: text,
  };
  // Schreibende Anfragen nimmt das Skript nicht auf (die Seiten schreiben beim Öffnen nichts Wesentliches)
  if (['PATCH', 'DELETE', 'PUT'].includes(eintrag.m)) return;
  if (eintrag.m === 'POST' && !eintrag.p.includes('/rpc/') && !eintrag.p.startsWith('/functions/')) return;
  eintraege.set(`${eintrag.m} ${eintrag.p}${eintrag.q} ${eintrag.b ?? ''}`, eintrag);
});

const seite = await kontext.newPage();
for (const pfad of SEITEN) {
  await seite.goto(APP + pfad, { waitUntil: 'networkidle' });
  await seite.waitForTimeout(4000);
  // Bis unten scrollen, damit nachgeladene Teile (Posts, Termine) mit drin sind
  for (let i = 0; i < 8; i++) {
    await seite.mouse.wheel(0, 900);
    await seite.waitForTimeout(500);
  }
  console.log(pfad);
}

// Fotos, die der Browser aus dem Zwischenspeicher nahm, fehlen noch: mit der Sitzung der Seite Links holen und laden
const sitzung = await seite.evaluate(() => {
  const k = Object.keys(localStorage).find((n) => n.startsWith('sb-') && n.endsWith('-auth-token'));
  return k ? JSON.parse(localStorage.getItem(k)) : null;
});
const privat = new Set();
for (const e of eintraege.values()) for (const m of e.x.matchAll(/[0-9a-f-]{36}\/p_[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp)/g)) privat.add(m[0]);
const fehlend = [...privat].filter((p) => !existsSync(join(ziel, 'bilder', basename(p))));
if (fehlend.length && sitzung) {
  const basis = new URL(APP_SUPABASE).origin;
  const antwort = await kontext.request.post(`${basis}/storage/v1/object/sign/photos-private`, {
    headers: { Authorization: `Bearer ${sitzung.access_token}`, apikey: APIKEY, 'Content-Type': 'application/json' },
    data: { expiresIn: 600, paths: fehlend },
  });
  for (const r of await antwort.json()) {
    if (!r.signedURL) continue;
    const bild = await kontext.request.get(`${basis}/storage/v1${r.signedURL}`);
    if (bild.ok()) writeFileSync(join(ziel, 'bilder', basename(r.path)), await bild.body());
  }
}
console.log(`${privat.size} private Fotos, ${fehlend.length} nachgeladen`);
await browser.close();

// Nur das Beispielcafé: Der Feed des Kontos enthält auch Posts und Profile anderer Menschen, die fallen hier weg.
// Geheimnisse des Beispiels (Einladungscode der Gruppe, Schlüssel der Digitalen Visitenkarte) ersetzt das Skript.
const eigenePosts = new Set();
const json = (e) => {
  try {
    return JSON.parse(e.x);
  } catch {
    return undefined;
  }
};
for (const e of eintraege.values()) {
  const x = json(e);
  if (e.p === '/rest/v1/challenges' && Array.isArray(x)) {
    for (const r of x) if (r.showcase_id === SCHAUFENSTER || (!('showcase_id' in r) && r.id)) eigenePosts.add(r.id);
  }
}
for (const e of eintraege.values()) {
  const x = json(e);
  if (e.p === '/rest/v1/challenges' && Array.isArray(x) && x.some((r) => 'showcase_id' in r)) {
    for (const r of x) if (r.showcase_id !== SCHAUFENSTER) eigenePosts.delete(r.id);
  }
}
const nurEigene = {
  '/rest/v1/challenges': (r) => eigenePosts.has(r.id),
  '/rest/v1/profiles': (r) => !r.id || r.id === KONTO,
  '/rest/v1/challenge_participants': (r) => r.user_id === KONTO && eigenePosts.has(r.challenge_id),
  '/rest/v1/mentions': (r) => r.user_id === KONTO,
  '/rest/v1/comment_likes': (r) => r.user_id === KONTO,
  '/rest/v1/likes': (r) => eigenePosts.has(r.challenge_id),
  '/rest/v1/rpc/like_counts': (r) => eigenePosts.has(r.challenge_id),
};

/**
 * Beispiele, die es im Beispielkonto nicht gibt (Maria Arkadieff, 26.12.2026: „Sollte Links und auch Beispiele für
 * Zahlbarkeit zeigen“). Sie stehen nur in dieser Datei; in der Datenbank bleibt das Beispiel konspirativ und ohne Links.
 */
const BEISPIELE = {
  '/rest/v1/rpc/showcase_details': (x) => ({
    ...x,
    links: ['https://instagram.com/cafe.kiezliebe', 'https://kiezliebe.de', 'https://kiezliebe.de/speisekarte.pdf'],
    website: 'https://kiezliebe.de',
    booking_url: 'https://cal.com/cafe-kiezliebe',
    payment_links: [
      { title: 'Gutschein: Frühstück für zwei', amount: '24 €', url: 'https://buy.stripe.com/beispiel-fruehstueck' },
      { title: 'Latte-Art-Kurs am 10. Januar', amount: '25 €', url: 'https://buy.stripe.com/beispiel-latte-art' },
      { title: 'Kaffee für jemanden, der es braucht', amount: '3 €', url: 'https://buy.stripe.com/beispiel-kaffee' },
    ],
  }),
  '/rest/v1/rpc/showcase_private': (x) => ({ ...x, phone: '0341 123 45 67', card_key: 'beispiel00000000', invite_code: 'BEISPIEL' }),
  '/rest/v1/rpc/showcase_schalter': (x) => ({ ...x, karte: true }),
  '/rest/v1/rpc/showcase_summary': (x) => ({ ...x, followers: 86, new_followers: 12, page_views: 214, card_views: 31, contact_saves: 9, contacts_received: 4 }),
  '/rest/v1/rpc/create_card_share_link': () => 'beispiel0000000000000000000000000000000000000000000000000000000',
  // Ein Café zeigt Adresse, Mail und Telefon klar (Schalter vom 26.12.2026, für Geschäfte aus)
  '/rest/v1/showcases': (x) =>
    Array.isArray(x) ? x.map((r) => ({ ...r, ...('card_enabled' in r ? { card_enabled: true } : {}), ...('contact_veiled' in r ? { contact_veiled: false } : {}) })) : x,
};

const liste = [...eintraege.values()]
  .filter((e) => !e.p.startsWith('/auth/v1/token'))
  .map((e) => {
    let x = e.x.replace(KONTO_MAIL, 'hallo@kiezliebe.de');
    if (e.p === '/auth/v1/user') {
      const u = JSON.parse(x);
      x = JSON.stringify({ id: u.id, aud: u.aud, role: u.role, email: 'hallo@kiezliebe.de', app_metadata: {}, user_metadata: {}, created_at: u.created_at });
    }
    // Das Beispiel steht in der Datenbank auf „Konspirativ“; vorgeführt wird es, wie ein Café es hätte
    x = x.replace(/"visibility":\s*"hidden"/g, '"visibility":"public"');
    let v = json({ x });
    if (v !== undefined) {
      if (Array.isArray(v) && nurEigene[e.p]) v = v.filter(nurEigene[e.p]);
      if (BEISPIELE[e.p]) v = BEISPIELE[e.p](v);
      x = JSON.stringify(v);
    }
    return { ...e, x };
  });

// Gegenprobe: keine Kennung eines fremden Profils darf übrig sein
const fremde = new Set();
for (const e of eintraege.values()) {
  if (e.p !== '/rest/v1/profiles') continue;
  for (const r of json(e) ?? []) if (r.id && r.id !== KONTO) fremde.add(r.id);
}
// Kennungen fremder Profile auch aus Suchteil und Inhalt der Anfragen nehmen (z. B. profiles?id=in.(…))
for (const e of liste) {
  for (const id of fremde) {
    e.q = e.q.replaceAll(id, '');
    if (e.b) e.b = e.b.replaceAll(id, '');
  }
}
const uebrig = [...fremde].filter((id) => JSON.stringify(liste).includes(id));
if (uebrig.length) {
  for (const id of uebrig) for (const e of liste) if (e.x.includes(id)) console.error(id, e.m, e.p, e.q.slice(0, 120));
  throw new Error(`Fremde Kennungen in den Antworten: ${uebrig.length}`);
}

writeFileSync(join(ziel, 'cafe.json'), JSON.stringify({ aufgenommen: new Date().toISOString(), antworten: liste }) + '\n');
console.log(`${liste.length} Antworten → public/vorfuehrung/cafe.json`);
