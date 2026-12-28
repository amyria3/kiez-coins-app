import * as Location from 'expo-location';
import { Platform } from 'react-native';

// Standort für Kiez, Ort-Vorschlag und Entfernungen.
// Gespeichert wird nur der Kiez (Text) und bei Challenges ein auf rund 100 m gerundeter Punkt.
// In der App verlässt die genaue Position das Handy nicht. Die Web-App fragt Kiez und Straße bei
// OpenStreetMap (Nominatim) ab und schickt dafür nur den auf rund 100 m gerundeten Punkt.

export type Coords = { latitude: number; longitude: number };

export type FoundPlace = {
  /** Kiez, wie er im Profil steht: „Prenzlauer Berg, 10437 Berlin“ (ohne Ortsteil: „10437 Berlin“) */
  kiez: string;
  /** Straße ohne Hausnummer mit Postleitzahl und Ort, Vorschlag für den Ort einer Challenge */
  street?: string;
  coords: Coords;
};

export class LocationDenied extends Error {
  constructor() {
    super('Standort nicht freigegeben');
  }
}

/** Auf 3 Nachkommastellen runden: rund 100 m Genauigkeit */
export const roundCoords = ({ latitude, longitude }: Coords): Coords => ({
  latitude: Math.round(latitude * 1000) / 1000,
  longitude: Math.round(longitude * 1000) / 1000,
});

/** Aktuelle Position mit grober Genauigkeit. Fragt einmal nach der Freigabe. */
export async function currentCoords(): Promise<Coords> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new LocationDenied();
  const last = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60 * 1000, requiredAccuracy: 1000 });
  const position = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  return { latitude: position.coords.latitude, longitude: position.coords.longitude };
}

/** Position, falls schon freigegeben; fragt nicht nach. Für Entfernungen im Feed. */
export async function coordsIfAllowed(): Promise<Coords | null> {
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const last = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 });
    if (last) return { latitude: last.coords.latitude, longitude: last.coords.longitude };
    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { latitude: position.coords.latitude, longitude: position.coords.longitude };
  } catch {
    return null;
  }
}

type Address = Pick<Location.LocationGeocodedAddress, 'street' | 'district' | 'city' | 'subregion' | 'region' | 'postalCode'>;

/** Im Browser hat expo-location keine Adresssuche. Ersatz: Nominatim von OpenStreetMap, ohne Schlüssel. */
async function reverseGeocodeWeb(coords: Coords): Promise<Address | undefined> {
  const { latitude, longitude } = roundCoords(coords);
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&addressdetails=1&accept-language=de&lat=${latitude}&lon=${longitude}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error('Kein Ort zu dieser Position gefunden.');
  const { address: a } = (await response.json()) as { address?: Record<string, string | undefined> };
  if (!a) return undefined;
  return {
    street: a.road ?? null,
    district: a.suburb ?? a.city_district ?? a.quarter ?? null,
    city: a.city ?? a.town ?? a.village ?? null,
    subregion: a.county ?? null,
    region: a.state ?? null,
    postalCode: a.postcode ?? null,
  };
}

/** Position in Kiez und Straße umwandeln (in der App auf dem Gerät, im Browser über OpenStreetMap). */
export async function findPlace(): Promise<FoundPlace> {
  const coords = await currentCoords();
  const address = Platform.OS === 'web' ? await reverseGeocodeWeb(coords) : (await Location.reverseGeocodeAsync(coords))[0];
  if (!address) throw new Error('Kein Ort zu dieser Position gefunden.');
  const city = address.city ?? address.subregion ?? address.region ?? '';
  const area = [address.postalCode, city].filter(Boolean).join(' ');
  // Ortsteil nur, wenn er sich von der Stadt unterscheidet
  const district = address.district && address.district !== city ? address.district : undefined;
  const kiez = district ? `${district}, ${area}` : area;
  const street = address.street ? `${address.street}, ${area}` : undefined;
  if (!kiez) throw new Error('Kein Ort zu dieser Position gefunden.');
  return { kiez, street, coords };
}

/**
 * Getippter Kiez oder Postleitzahl → Kiez in der Form des Profils, „Connewitz, 04277 Leipzig“, über Nominatim.
 * Für das Kiez-Feld beim Anlegen eines Schaufensters (Maria, 26.12.2026: „mit Stadtteilnamen und Postleitzahl“).
 * Nur Deutschland und Österreich. `null`, wenn nichts gefunden oder der Dienst nicht antwortet.
 */
export async function suggestKiez(typed: string): Promise<string | null> {
  const q = typed.trim();
  if (q.length < 3) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&countrycodes=de,at&accept-language=de&q=${encodeURIComponent(q)}`;
    const response = await fetch(url, Platform.OS === 'web' ? undefined : { headers: { 'User-Agent': 'KiezCoins-App (kiezcoins.de)' } });
    if (!response.ok) return null;
    const [hit] = (await response.json()) as { address?: Record<string, string | undefined> }[];
    const a = hit?.address;
    if (!a) return null;
    const city = a.city ?? a.town ?? a.village ?? a.municipality ?? '';
    const district = a.suburb ?? a.city_district ?? a.quarter ?? a.borough;
    const area = [a.postcode, city].filter(Boolean).join(' ');
    const kiez = district && district !== city ? `${district}, ${area}` : area;
    return kiez || null;
  } catch {
    return null;
  }
}

/**
 * Ergebnis der Adresssuche: gefunden (mit dem Ort, wie die Karte ihn kennt, zum Nachprüfen), nicht gefunden oder
 * Suchdienst nicht erreichbar. Die Unterscheidung braucht „Inhalte bearbeiten“ (2026-11-23: „Wagnerhein Leipzig“
 * fand nichts, die Seite zeigte trotzdem Karten-Links ins Leere; „Marktstr. 8“ landete in den Niederlanden).
 */
export type AddressLookup = { status: 'found'; coords: Coords; label: string } | { status: 'notFound' } | { status: 'error' };

/**
 * Adresse → Punkt über Nominatim von OpenStreetMap, ohne Schlüssel (Karte und Anfahrt im Schaufenster, 2026-11-18).
 * Eine Anfrage je Speichern, wie es die Nutzungsregeln von Nominatim erlauben.
 */
export async function lookupAddress(address: string): Promise<AddressLookup> {
  const q = address.replace(/\s*\n\s*/g, ', ').trim();
  if (!q) return { status: 'notFound' };
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=de&q=${encodeURIComponent(q)}`;
    // Im Browser setzt der Browser die Kennung selbst; in der App nennt sie KiezCoins, wie Nominatim es verlangt
    const response = await fetch(url, Platform.OS === 'web' ? undefined : { headers: { 'User-Agent': 'KiezCoins-App (kiezcoins.de)' } });
    if (!response.ok) return { status: 'error' };
    const [hit] = (await response.json()) as { lat?: string; lon?: string; display_name?: string }[];
    const latitude = Number(hit?.lat);
    const longitude = Number(hit?.lon);
    if (!hit?.lat || !hit?.lon || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return { status: 'notFound' };
    return { status: 'found', coords: { latitude, longitude }, label: hit.display_name?.trim() || q };
  } catch {
    return { status: 'error' };
  }
}

/** Entfernung in Metern (Haversine) */
/** Umkreis des Kiezes: Kiez zeigt Beiträge bis hier, weiter weg geht Mitmachen nur auf Anfrage (Daria, 29.10.2026) */
export const KIEZ_RADIUS_METERS = 5000;

export function distanceMeters(a: Coords, b: Coords): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** „300 m“, „1,2 km“ */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.max(100, Math.round(meters / 100) * 100)} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

/** Postleitzahl aus einem Kiez-Text („Prenzlauer Berg, 10437 Berlin“ → „10437“) */
export const postalCodeOf = (kiez?: string) => kiez?.match(/\b\d{5}\b/)?.[0];

/** Teile eines Kiez-Texts: „Prenzlauer Berg, 10437 Berlin“ → Ortsteil, PLZ, Stadt (klein, ohne „Bezirk“) */
function kiezParts(kiez: string) {
  const clean = (s?: string) => s?.toLowerCase().replace(/^(bezirk|ortsteil|stadtteil)\s+/, '').trim() || undefined;
  const [first, ...rest] = kiez.split(',');
  const area = rest.length ? rest.join(',') : first;
  return {
    district: rest.length ? clean(first) : undefined,
    postalCode: postalCodeOf(kiez),
    city: clean(area.replace(/\b\d{5}\b/, '')),
  };
}

/**
 * Liegen zwei Kieze beieinander? Für den Reiter „Kiez“ ohne Standortfreigabe (Daria, 07.11.2026).
 * Gleicher Ortsteil oder gleiche Postleitzahl reicht. Fehlt einer Seite der Ortsteil (die Adresssuche
 * liefert ihn nicht immer), zählt die gleiche Stadt.
 */
export function sameKiez(a: string, b: string): boolean {
  const x = kiezParts(a);
  const y = kiezParts(b);
  if (x.district && y.district && x.district === y.district) return true;
  if (x.postalCode && x.postalCode === y.postalCode) return true;
  if ((!x.district || !y.district) && x.city && x.city === y.city) return true;
  return false;
}
