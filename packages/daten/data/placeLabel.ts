/** Felder eines Treffers von Photon (OpenStreetMap), siehe placeSearch.ts */
export type PlaceProps = {
  name?: string;
  street?: string;
  housenumber?: string;
  district?: string;
  locality?: string;
  city?: string;
  postcode?: string;
  state?: string;
};

/**
 * Text für den Ort: Name, Straße mit Hausnummer, Ortsteil (nur ohne Straße), Postleitzahl und Stadt.
 * „Richard-Wagner-Hain, Zentrum-West, Leipzig“ oder „Auentee, Engelsdorfer Straße 156, 04316 Leipzig“
 */
export function placeLabel(p: PlaceProps): string {
  const street = [p.street, p.housenumber].filter(Boolean).join(' ');
  const city = [p.postcode, p.city ?? p.locality].filter(Boolean).join(' ');
  const seen = new Set<string>();
  return [p.name, street, street ? undefined : p.district, city || p.state]
    .filter((x): x is string => !!x && !seen.has(x) && !!seen.add(x))
    .join(', ');
}

/**
 * Zusammengesetzte Namen: In OpenStreetMap heißt der „Wagnerhain“ „Richard-Wagner-Hain“, Photon findet ihn nur
 * mit „Wagner Hain“. Endet die Eingabe auf ein typisches Ortswort, sucht die App zusätzlich mit Leerzeichen davor.
 */
const PLACE_WORD = /^(.{3,}?)(hain|park|platz|straße|strasse|weg|garten|see|teich|brücke|markt|allee|ring|ufer|berg|wald|wiese|hof|kirche|halle|haus|bad|tor|turm|bahnhof|schule)$/i;
export function queryVariants(query: string): string[] {
  const q = query.trim();
  const m = /\s/.test(q) ? null : q.match(PLACE_WORD);
  const variants = m ? [q, `${m[1]} ${m[2]}`] : [q];
  // „Marktstr. 8“ wie „Marktstraße 8“: Die Ortssuche kennt die Abkürzung nicht immer (Maria Arkadieff, 2026-12-30)
  const long = q.replace(/(\p{L})str\.?(?=\s|\d|$)/giu, '$1straße');
  return long !== q ? [...variants, long] : variants;
}

/** Füllwörter, die in Ortsnamen nichts unterscheiden */
const FILLER = new Set(['der', 'die', 'das', 'dem', 'den', 'des', 'und', 'the', 'and', 'bei', 'beim', 'zum', 'zur', 'von', 'vom']);

/** Bedeutungstragende Wörter, klein und ohne Akzente: „Kanal-Café NOK“ → kanal, cafe, nok */
function words(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !FILLER.has(w));
}

/**
 * Passt der Name eines Treffers zum Ort aus der Nachricht? Mindestens die Hälfte der Wörter aus der Nachricht steht
 * im Namen, und der Name bringt höchstens ein eigenes Wort mit (Koordinator, 2026-12-30, Simulator: „Café am Kanal“
 * wurde zu „Wohnmobilhafen am Kanal-Café NOK“). Sonst bleibt der Ort, wie er in der Nachricht steht.
 */
export function nameMatches(query: string, name: string | undefined): boolean {
  if (!name) return false;
  const asked = words(query);
  const named = words(name);
  if (!asked.length || !named.length) return false;
  const found = asked.filter((w) => named.includes(w)).length;
  const extra = named.filter((w) => !asked.includes(w)).length;
  return found * 2 >= asked.length && extra <= 1;
}
