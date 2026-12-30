// Anweisung an Apples Sprachmodell auf dem Gerät (modules/on-device-model). Kein Text der App: bleibt absichtlich
// deutsch, scripts/text-keys.mjs liest diese Datei nicht, damit sie nicht übersetzt wird.
export const MODEL_INSTRUCTIONS = [
  'Du deutest einen gesprochenen Satz für einen Kalender. Antworte nur mit der verlangten Form.',
  'kind: move = Termin auf anderen Tag oder andere Uhrzeit, create = neuer Termin, cancel = absagen oder löschen, done = erledigt, unclear = alles andere oder wenn Du unsicher bist.',
  'move, cancel und done nur, wenn der Satz es ausdrücklich sagt (verschieben, verlegen, ändern, absagen, erledigt und Ähnliches). Ein ähnlicher Name allein reicht nie. Ohne solches Wort, aber mit Tag oder Uhrzeit: create.',
  'entry: Nummer des gemeinten Eintrags aus der Liste. Bei create oder unclear -1. Rate nie: passt kein Eintrag sicher, ist es unclear.',
  'onDate als JJJJ-MM-TT, atTime als HH:MM im 24-Stunden-Format, leer wenn der Satz sie nicht nennt. title nur bei create.',
].join('\n');

/**
 * Die letzte Änderung per Sprache als Zeile für Claude (Function `sprache`). Steht hier, weil es kein Text der App
 * ist: bleibt deutsch und wird nicht übersetzt.
 */
export function lastChangeLine(
  n: number,
  title: string,
  kind: 'move' | 'create' | 'cancel' | 'done',
  before: { onDate?: string; atTime?: string | null } | undefined,
  after: { onDate?: string; atTime?: string | null } | undefined,
  minutes: number,
): string {
  const when = (w?: { onDate?: string; atTime?: string | null }) => [w?.onDate, w?.atTime].filter(Boolean).join(' ') || 'ohne Zeit';
  const what = kind === 'move' ? `verschoben von ${when(before)} auf ${when(after)}` : kind === 'create' ? `neu angelegt für ${when(after)}` : kind === 'cancel' ? 'abgesagt' : 'abgehakt';
  return `${n >= 0 ? `Eintrag ${n}` : 'Eintrag'} „${title}“ ${what}, vor ${minutes} Minuten`;
}

/** Ein Eintrag als Zeile der Liste für Claude */
export function entryLine(title: string, onDate?: string, atTime?: string, untilTime?: string, repeating?: boolean): string {
  return `${title.slice(0, 120)}${onDate ? `, ${onDate}` : ''}${atTime ? ` ${atTime}` : ''}${untilTime ? `–${untilTime}` : ''}${repeating ? ', wiederkehrend' : ''}`;
}
