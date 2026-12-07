// Was Suchmaschinen sehen dürfen (Daria, 07.12.2026: „Google-Auffindbarkeit erst nach 30 Tagen mit denselben
// Einstellungen, pro Einstellung“). Jede Angabe hat in der Datenbank ihre eigene Uhr (Migration
// 20261207000300_suchmaschinen_je_angabe, Funktion public_index_angaben). Reine Logik für api/s.mjs, geprüft in
// tests/searchIndex.test.ts.

/** Angaben mit eigener Uhr; alle übrigen hängen an der Uhr der ganzen Seite */
const CLOCKED = ['address', 'email', 'phone'];

/**
 * Fassung für Suchmaschinen: Adresse, Mail, Telefon und Links fehlen, solange sie keine 30 Tage ohne Unterbrechung
 * öffentlich stehen. Ohne Adresse fehlt auch der Kartenpunkt, sonst verriete er sie.
 * @template {{ address?: string | null; email?: string | null; phone?: string | null; links?: string[] | null; lat?: number | null; lng?: number | null }} T
 * @param {T} s
 * @param {Set<string>} ripe Schlüssel aus public_index_angaben: 'address', 'phone', 'link:<adresse>' …
 * @returns {T}
 */
export function forSearchEngines(s, ripe) {
  const out = { ...s };
  for (const f of CLOCKED) if (out[f] && !ripe.has(f)) out[f] = null;
  if (!out.address) {
    out.lat = null;
    out.lng = null;
  }
  if (Array.isArray(out.links)) out.links = out.links.filter((l) => ripe.has(`link:${l}`));
  return out;
}

/**
 * Steht auf der Seite etwas, das Suchmaschinen noch nicht sehen dürfen? Dann darf die Seite nicht in einen
 * gemeinsamen Zwischenspeicher, sonst bekäme eine Suchmaschine die Fassung für Menschen.
 * @param {{ address?: string | null; email?: string | null; phone?: string | null; links?: string[] | null }} s
 * @param {Set<string>} ripe
 */
export function hasUnripe(s, ripe) {
  return CLOCKED.some((f) => s[f] && !ripe.has(f)) || (Array.isArray(s.links) && s.links.some((l) => !ripe.has(`link:${l}`)));
}
