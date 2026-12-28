// Neufüllen der Tokens beim Wechsel des Looks (tokens.ts, `live`). Ohne React Native, damit es sich testen lässt
// (tests/refill.test.ts).

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Tiefe Kopie, damit das Neufüllen nie die Grundwerte (z. B. `kiezColor`) verändert, aus denen ein Look besteht */
export function copy<T>(v: T): T {
  if (Array.isArray(v)) return v.map(copy) as T;
  if (!isPlain(v)) return v;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) out[k] = copy(x);
  return out as T;
}
/** Füllt `target` mit `source`, verschachtelte Objekte an Ort und Stelle, damit auch gehaltene Teile neu sind */
export function refillInPlace(target: Record<string, unknown>, source: Record<string, unknown>) {
  for (const k of Object.keys(target)) if (!(k in source)) delete target[k];
  for (const [k, v] of Object.entries(source)) {
    const current = target[k];
    if (isPlain(v) && isPlain(current)) refillInPlace(current, v);
    else target[k] = v;
  }
}

/**
 * Füllt eine Sammlung von Stilen (`text`, `photoTag`) neu: Das Objekt selbst bleibt dasselbe, jeder Eintrag wird ein
 * neues Objekt (2026-12-22). React Native überspringt beim Vergleich der Props einen Stil, der dasselbe Objekt ist wie
 * beim letzten Zeichnen. Ein an Ort und Stelle neu gefülltes `text.body` in `style={[text.body, …]}` kam deshalb nie
 * auf dem iPhone an: Nach dem Wechsel des Looks blieb die alte Schrift stehen, bis die App neu startete (iPhone-Prüfung
 * 22.12.2026, Auswahlzeilen auf „Look“). Einträge darum nie über einen Wechsel hinweg festhalten, sondern beim Zeichnen
 * lesen.
 */
export function refillEntries(target: Record<string, unknown>, source: Record<string, unknown>) {
  for (const k of Object.keys(target)) if (!(k in source)) delete target[k];
  Object.assign(target, source);
}
