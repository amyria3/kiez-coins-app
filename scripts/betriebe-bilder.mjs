// Echte App-Bildschirme für die Abläufe auf kiezcoins.de/betriebe (Maria Arkadieff, 26.12.2026: „Bitte aktualisiere
// auch die Mockups … ein fiktives Unternehmen mit einer fiktiven Adresse“). Statt nachgebauter HTML-Telefone zeigt
// die Seite Bildschirme der echten App mit dem Beispielcafé „Café Kiezliebe“ (Konto maria.arkadieff+beispielcafe@…,
// Schaufenster auf „Konspirativ“, also nirgends öffentlich).
//
// Aufruf (nicht in CI, braucht eine angemeldete Sitzung des Beispielkontos):
//   CI=1 npx expo export -p web --output-dir /tmp/webdist   und die Dateien auf einem Port ausliefern
//   node scripts/betriebe-bilder.mjs --app http://localhost:8820 --sitzung /tmp/cafe-state.json [--fotos <ordner>] [--nur posten]
// Die Sitzung ist ein Playwright-storageState nach dem Anmelden; sie bleibt außerhalb des Repos.
//
// Ergebnis: scripts/site/betriebe-bilder/<name>.jpg und bilder.json mit der Stelle zum Antippen je Bild
// (in Prozent der Bildfläche). Der Build (scripts/site/betriebe.mjs) legt darauf den lila Ring.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const APP = arg('app', 'http://localhost:8820');
const SITZUNG = arg('sitzung');
const NUR = arg('nur');
if (!SITZUNG) throw new Error('--sitzung fehlt (Playwright-storageState des Beispielkontos)');

// Playwright ist keine Abhängigkeit der App; es kommt aus der Umgebung (NODE_PATH bzw. global installiert)
const { chromium } = createRequire(import.meta.url)('playwright');

const hier = dirname(fileURLToPath(import.meta.url));
const ziel = join(hier, 'site', 'betriebe-bilder');
mkdirSync(ziel, { recursive: true });
const jsonPfad = join(ziel, 'bilder.json');
const bilder = existsSync(jsonPfad) ? JSON.parse(readFileSync(jsonPfad, 'utf8')) : {};

// Bildfläche im Telefon der Webseite: 300 × 600 unter der Statusleiste, hier 390 × 780 bei doppelter Dichte
const BREITE = 390;
const HOEHE = 780;
// Fotos für neue Posts (Unsplash-Lizenz), außerhalb des Repos
const FOTOS = arg('fotos', '/tmp/fotos/gross');
const SCHAUFENSTER = 'cafe-kiezliebe';

const browser = await chromium.launch();
const kontext = await browser.newContext({
  storageState: SITZUNG,
  viewport: { width: BREITE, height: HOEHE },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'de-DE',
  colorScheme: 'light',
});
// Mono hell wie die Einrichtung von der Café-Seite aus (Maria, 26.12.2026)
await kontext.addInitScript(() => {
  localStorage.setItem('kiez-look', 'mono');
  localStorage.setItem('kiez-erscheinung', 'hell');
});
// Das Beispiel steht auf „Konspirativ“, damit es niemand findet. Für die Bilder zeigt die App es als „Demokratisch“,
// wie ein echtes Café es hätte: Antworten der Datenbank werden nur beim Lesen umgeschrieben, nichts davon gespeichert.
// Die Digitale Visitenkarte bleibt im Beispiel aus (ihr Link würde Angaben zeigen). Nur für das Bild vom Einstieg in die
// Druckbare Visitenkarte, die es nur mit Karte gibt, liest die App sie als an.
let karteAn = false;
await kontext.route('**/rest/v1/**', async (route) => {
  const r = await route.fetch();
  let body = await r.text();
  // Statistik eines neuen Schaufensters steht auf null; für das Beispiel Zahlen eines Cafés nach ein paar Wochen
  if (route.request().url().includes('/rpc/showcase_summary')) {
    const echt = JSON.parse(body);
    body = JSON.stringify({ ...echt, followers: 86, new_followers: 12, page_views: 214, card_views: 31, contact_saves: 9, contacts_received: 4 });
  }
  if (karteAn) body = body.replace(/"karte":\s*false/g, '"karte": true');
  if (body.includes('"hidden"')) body = body.replace(/"visibility":\s*"hidden"/g, '"visibility":"public"');
  await route.fulfill({ response: r, body });
});
const seite = await kontext.newPage();

const oeffnen = async (pfad) => {
  await seite.goto(APP + pfad, { waitUntil: 'networkidle' });
  await seite.waitForTimeout(3500);
};
const foto = async (name, tippen) => {
  let tap;
  if (tippen) {
    const el = typeof tippen === 'function' ? tippen(seite) : seite.getByText(tippen, { exact: true }).first();
    await el.scrollIntoViewIfNeeded();
    await seite.waitForTimeout(400);
    const b = await el.boundingBox();
    if (!b) throw new Error(`${name}: Stelle zum Antippen nicht gefunden`);
    const pct = (v, g) => Math.round((v / g) * 1000) / 10;
    tap = [pct(b.x, BREITE), pct(b.y, HOEHE), pct(b.width, BREITE), pct(b.height, HOEHE)];
  }
  await seite.screenshot({ path: join(ziel, `${name}.jpg`), type: 'jpeg', quality: 82 });
  bilder[name] = tap ? { tap } : {};
  console.log(name, tap ?? '');
};
const fotoWaehlen = async (datei, feld = seite.getByLabel(/Foto (oder Video hinzufügen|aufnehmen oder auswählen)/).first()) => {
  // Am Handy fragt die App erst „Foto aufnehmen“ oder „auswählen“
  await feld.click();
  const waehlen = seite.getByText(/^Foto (oder Video )?auswählen$/).first();
  await waehlen.waitFor({ timeout: 5000 });
  const [auswahl] = await Promise.all([seite.waitForEvent('filechooser'), waehlen.click()]);
  await auswahl.setFiles(join(FOTOS, datei));
  await seite.waitForTimeout(2500);
};

const POST_TITEL = 'Neue Bohne aus Äthiopien ☕️';
const POST_TEXT = 'Fruchtig, ein bisschen nach Beeren. Probiert sie als Filterkaffee, diese Woche für 3 €.';
// Kater-Hinweis „Hier pflegst Du Deine Seite …“ zumachen: Er nennt die Stufe des Beispiels („Konspirativ“)
const katerZu = async () => {
  const zu = seite.getByRole('button', { name: /Schließen|Ausblenden|Hinweis schließen/ }).first();
  if (await zu.count()) {
    await zu.click();
    await seite.waitForTimeout(800);
  }
};
// Element unter den Kopf der App schieben (Kopf etwa 80 px hoch)
const nachOben = async (el, abstand = 80) => {
  await el.evaluate((n, abstand) => {
    const y = n.getBoundingClientRect().top + window.scrollY - abstand;
    window.scrollTo(0, y);
    let p = n.parentElement;
    while (p) {
      if (p.scrollHeight > p.clientHeight + 20 && getComputedStyle(p).overflowY !== 'visible') {
        p.scrollTop += n.getBoundingClientRect().top - abstand;
        break;
      }
      p = p.parentElement;
    }
  }, abstand);
  await seite.waitForTimeout(800);
};

// Funktion mit Einrichtung (Schalter, darunter Anleitung und Feld): einschalten, ausfüllen, Bild, ausschalten
const einrichten = async (schalterName, frage, ausfuellen, name) => {
  await oeffnen('/schaufenster');
  await katerZu();
  const schalter = seite.getByRole('switch', { name: schalterName }).first();
  await schalter.click();
  await seite.waitForTimeout(2000);
  await seite.getByText(frage).first().click();
  await seite.waitForTimeout(1200);
  // Die Anleitung kommt als Gespräch mit dem Kater: weiter tippen, bis das Feld da ist
  for (let i = 0; i < 6; i++) {
    if ((await seite.locator('input').count()) > 0) break;
    const weiter = seite.getByText(/^(Ja, los!|Verstanden, weiter)$/).last();
    await weiter.click({ timeout: 3000, force: true }).catch(() => {});
    await seite.waitForTimeout(1200);
  }
  const knopf = await ausfuellen();
  await seite.waitForTimeout(600);
  // Speichern-Knopf unten im Bild, darüber so viel vom Gespräch wie passt
  await nachOben(knopf, 660);
  await foto(name, () => knopf);
  await schalter.click();
  await seite.waitForTimeout(2000);
};

// Abläufe: je Funktion die Bildschirme in der Reihenfolge der Schritte in betriebe.mjs
const ablaeufe = {
  async posten() {
    await oeffnen('/schaufenster');
    await katerZu();
    await foto('posten-1', (s) => s.getByRole('button', { name: /Post erstellen/ }).first());
    // Der Post entsteht wirklich (einmal), damit Schritt 3 ihn zeigt; steht er schon da, nur das Formular füllen
    await oeffnen(`/schaufenster/${SCHAUFENSTER}`);
    const schonDa = (await seite.getByText(POST_TITEL).count()) > 0;
    await oeffnen(`/schaufenster/${SCHAUFENSTER}/post`);
    await fotoWaehlen('filterkaffee.jpg');
    await seite.getByPlaceholder('Titel (optional)').fill(POST_TITEL);
    await seite.locator('textarea').last().fill(POST_TEXT);
    await seite.locator('textarea').last().blur();
    const posten = seite.getByRole('button', { name: 'Posten', exact: true });
    await foto('posten-2', () => posten);
    if (!schonDa) {
      await posten.click();
      await seite.waitForTimeout(8000);
    }
    await oeffnen(`/schaufenster/${SCHAUFENSTER}`);
    await nachOben(seite.getByText('Neu im Schaufenster').first());
    await foto('posten-3');
  },
  // Seite „Schaufenster“ (Verwaltung) mit dem Eintrag, den der Ablauf antippt
  async verwalten() {
    const knopf = (name) => (s) => s.getByRole('button', { name }).first();
    const eintraege = [
      ['inhalte', knopf('Inhalte bearbeiten')],
      ['termin', knopf(/Termin erstellen/)],
      ['statistik', knopf('Statistik')],
      ['posten-wer', knopf('Wer darf posten?')],
      ['suche', knopf(/^Adresse und Suchmaschinen/)],
      // Kalender-Abo und Freundschaften sind schon an: angetippt wird die Frage darunter, nicht der Schalter
      ['kalender', (s) => s.getByText('Wie funktioniert das Kalender-Abo?', { exact: true }).first().locator('xpath=ancestor::*[@tabindex="0"][1]')],
      ['visitenkarte', (s) => s.getByRole('switch', { name: /Digitale Visiten/ }).first()],
      ['freunde', (s) => s.getByText(/^Was passiert bei einer Freundschafts\u00ad?anfrage\?$/).first().locator('xpath=ancestor::*[@tabindex="0"][1]')],
      ['buchung', (s) => s.getByRole('switch', { name: /Online-Buchung/ }).first()],
      ['bezahlen', (s) => s.getByRole('switch', { name: /^Bezahlen/ }).first()],
      ['google', knopf('Bei Google Maps eintragen')],
      ['druck', (s) => s.getByText('Druckbare Visitenkarte (PDF)', { exact: true }).first().locator('xpath=ancestor::*[@tabindex="0"][1]')],
    ];
    for (const [name, finden] of eintraege) {
      karteAn = name === 'druck';
      await oeffnen('/schaufenster');
      await katerZu();
      const el = finden(seite);
      await nachOben(el, 300);
      await foto(`verwalten-${name}`, () => el);
    }
    karteAn = false;
  },
  async seite() {
    await oeffnen(`/schaufenster/${SCHAUFENSTER}/bearbeiten`);
    await foto('seite-2', (s) => s.locator('textarea').first());
    await oeffnen(`/schaufenster/${SCHAUFENSTER}`);
    await foto('seite-3');
  },
  async termin() {
    await oeffnen(`/schaufenster/${SCHAUFENSTER}/termin`);
    await fotoWaehlen('1476718406336-bb5a9690ee2a.jpg', seite.getByText('Bild hinzufügen (optional)'));
    if (await seite.getByText('Übernehmen', { exact: true }).count()) {
      await seite.getByText('Übernehmen', { exact: true }).click();
      await seite.waitForTimeout(1500);
    }
    await seite.getByLabel('Titel, Pflichtfeld').fill('Mittagstisch: Kürbissuppe');
    await seite.getByLabel('Datum', { exact: true }).last().fill('06.01.2027');
    await seite.getByLabel('Beginn, Pflichtfeld').fill('11:30');
    await seite.getByLabel('Ende').fill('14:00');
    await seite.getByLabel('Ort').fill('Café Kiezliebe');
    await seite.locator('textarea').last().fill('Mit Brot vom Bäcker nebenan 🥖 6,50 €, mit Kaffee 8 €.');
    await seite.locator('textarea').last().blur();
    const knopf = seite.getByRole('button', { name: 'Termin erstellen', exact: true }).last();
    await nachOben(seite.getByLabel('Titel, Pflichtfeld'), 160);
    await foto('termin-2', () => knopf);
    await oeffnen(`/schaufenster/${SCHAUFENSTER}`);
    await nachOben(seite.getByText('Termine', { exact: true }).first());
    await foto('termin-3');
  },
  async statistik() {
    await oeffnen('/schaufenster');
    await katerZu();
    const el = seite.getByRole('button', { name: 'Statistik' }).first();
    await el.click();
    await seite.waitForTimeout(2000);
    await nachOben(el, 120);
    await foto('statistik-2');
  },
  async team() {
    await oeffnen(`/schaufenster/${SCHAUFENSTER}/einstellungen?bereich=posten`);
    await foto('team-2', (s) => s.getByRole('tab', { name: 'Team' }).first());
  },
  async suche() {
    await oeffnen(`/schaufenster/${SCHAUFENSTER}/einstellungen?bereich=adresse`);
    await nachOben(seite.getByText('In Suchmaschinen', { exact: true }).first(), 90);
    await foto('suche-2', (s) => s.getByRole('button', { name: 'Speichern', exact: true }).first());
  },
  // Online-Buchung und Bezahlen: kurz einschalten, Anleitung öffnen, Link eintragen, fotografieren, wieder aus.
  // Gespeichert wird nur der Schalter (am Ende wieder aus), der Link nicht.
  async buchung() {
    await einrichten('Online-Buchung', /Wie richte ich die Online-Buchung ein/, async () => {
      await seite.getByPlaceholder('https://cal.com/kiezblick').fill('https://cal.com/cafe-kiezliebe');
      return seite.getByRole('button', { name: 'Buchungslink speichern' }).first();
    }, 'buchung-2');
  },
  async bezahlen() {
    await einrichten(/^Bezahlen/, /Wie bekomme ich einen Zahlungslink/, async () => {
      await seite.getByPlaceholder('Gutschein: Frühstück für zwei').fill('Gutschein: Frühstück für zwei');
      await seite.getByPlaceholder('24 €').fill('24 €');
      await seite.getByPlaceholder('https://buy.stripe.com/…').fill('https://buy.stripe.com/beispiel');
      return seite.getByRole('button', { name: 'Zahlungslinks speichern' }).first();
    }, 'bezahlen-2');
  },
  async druck() {
    await oeffnen(`/schaufenster/${SCHAUFENSTER}/druck`);
    await foto('druck-1');
    await nachOben(seite.getByText(/^Services, vorne/).first(), 90);
    await foto('druck-2', (s) => s.getByRole('button', { name: /Drucken oder als PDF/ }).first());
  },
};

for (const [name, lauf] of Object.entries(ablaeufe)) {
  if (NUR && NUR !== name) continue;
  await lauf();
}
writeFileSync(jsonPfad, JSON.stringify(bilder, null, 1) + '\n');
await browser.close();
