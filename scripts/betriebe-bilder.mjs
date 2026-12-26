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
const fotoWaehlen = async (datei) => {
  const feld = seite.getByLabel(/Foto (oder Video hinzufügen|aufnehmen oder auswählen)/).first();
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
const nachOben = async (el) => {
  await el.evaluate((n) => {
    const y = n.getBoundingClientRect().top + window.scrollY - 80;
    window.scrollTo(0, y);
    let p = n.parentElement;
    while (p) {
      if (p.scrollHeight > p.clientHeight + 20 && getComputedStyle(p).overflowY !== 'visible') {
        p.scrollTop += n.getBoundingClientRect().top - 80;
        break;
      }
      p = p.parentElement;
    }
  });
  await seite.waitForTimeout(800);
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
};

for (const [name, lauf] of Object.entries(ablaeufe)) {
  if (NUR && NUR !== name) continue;
  await lauf();
}
writeFileSync(jsonPfad, JSON.stringify(bilder, null, 1) + '\n');
await browser.close();
