/**
 * Vergebener Deckname für neue Konten (Maria Arkadieff, 2026-12-20): Das Onboarding fragt den Decknamen nicht mehr ab.
 * Jedes neue Konto heißt zuerst „Stranger-“ mit vier Buchstaben und drei Ziffern, zum Beispiel „Stranger-ksjg875“.
 * Schritt 3 des Onboardings (`onboarding/start`) bietet danach „Deckname & Profilbild anpassen“ an.
 */
const PREFIX = 'Stranger-';
const LETTERS = 'abcdefghijkmnpqrstuvwxyz';

/** Neuer Vorschlag; ob er frei ist, entscheidet erst die Datenbank (eindeutiger Index auf `profiles.handle`) */
export function strangerHandle(): string {
  const pick = (chars: string) => chars[Math.floor(Math.random() * chars.length)];
  let tail = '';
  for (let i = 0; i < 4; i++) tail += pick(LETTERS);
  for (let i = 0; i < 3; i++) tail += pick('0123456789');
  return PREFIX + tail;
}

