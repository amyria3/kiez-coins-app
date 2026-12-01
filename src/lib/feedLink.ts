import { groupSegment, placeParts } from './appPlace';

/**
 * Wege in den Feed (Daria, 01.12.2026). Der Feed liegt unter `/feed/<ort>` (lib/places.ts). `dismissTo` findet den
 * offenen Feed nur über diese Route; mit dem zuletzt gezeigten Ort bleibt er, wo er war. Ohne offenen Feed führt
 * `/feed` hin und leitet auf den Standard-Reiter weiter (app/feed/index.tsx).
 */
let lastPlace: string[] | undefined;

/** Vom Feed gesetzt, sobald sich sein Ort ändert */
export function rememberFeedPlace(parts: string[]) {
  lastPlace = parts;
}

/** Ziel für `router.dismissTo` und Co. `parts` wählt einen Ort, sonst gilt der zuletzt gezeigte. */
export function feedHref(params?: Record<string, string>, parts?: string[]) {
  const place = parts ?? lastPlace;
  if (place?.length) return { pathname: '/feed/[...ort]' as const, params: { ...params, ort: place } };
  return params ? { pathname: '/feed' as const, params } : '/feed';
}

/**
 * Feed einer Gruppe als neuer Schritt (Daria, 01.12.2026): Von der Gruppenseite oder „Was Du so machst“ aus führt
 * Zurück wieder dorthin. `dismissTo` übersprang die Gruppenseite.
 */
export function groupFeedHref(group: { id: string; name: string }, groups: readonly { id: string; name: string }[]) {
  return { pathname: '/feed/[...ort]' as const, params: { ort: placeParts({ mode: 'groups', group: groupSegment(group, groups) }) } };
}
