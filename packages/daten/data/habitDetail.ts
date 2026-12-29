// Habit geöffnet (Blatt H, 2026-12-28): Ort, Beschreibung, Links, Erinnerung. Reine Rechnung, getestet in
// tests/habitDetail.test.ts.

/** Name der Plattform vor einem Link wie im Entwurf („Spotify“, „YouTube“), sonst die Adresse ohne „www.“ */
export function linkSource(link: string): string {
  const host = link
    .trim()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .split(/[/?#]/)[0]
    .replace(/^www\./i, '')
    .toLowerCase();
  const known: [RegExp, string][] = [
    [/(^|\.)spotify\.com$/, 'Spotify'],
    [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
    [/(^|\.)soundcloud\.com$/, 'SoundCloud'],
    [/(^|\.)music\.apple\.com$/, 'Apple Music'],
    [/(^|\.)instagram\.com$/, 'Instagram'],
    [/(^|\.)komoot\.(com|de)$/, 'Komoot'],
  ];
  return known.find(([re]) => re.test(host))?.[1] ?? host;
}

/**
 * Wann die Mitteilung kommt: Uhrzeit minus Vorlauf. `before` fehlt: Standard wie im Formular (60 vor „um“, 180 vor
 * „bis“). 0: keine Mitteilung. Ohne Uhrzeit gibt es keine.
 */
export function reminderAt(atTime: string | undefined, untilTime: string | undefined, before: number | undefined): { at: string; before: number } | null {
  const time = atTime ?? untilTime;
  if (!time) return null;
  const minutes = before ?? (atTime ? 60 : 180);
  if (minutes === 0) return null;
  const [h, m] = time.split(':').map(Number);
  const total = (((h * 60 + m - minutes) % 1440) + 1440) % 1440;
  return { at: `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`, before: minutes };
}
