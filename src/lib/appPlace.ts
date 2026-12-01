/**
 * Sprechende Adressen (Daria, 01.12.2026): Die Adresse oben sagt, wo man ist, auch nach Reiter- oder Gruppenwechsel.
 * Neu laden und Teilen führen an denselben Ort.
 *
 * - Feed: `/feed/privat`, `/feed/gruppen/<gruppe>`, `/feed/kiez`, `/feed/ueberall`, `/feed/routine`
 * - Was Du so machst: `/me/privat`, `/me/gruppen/<gruppe>`, `/me/kiez`, `/me/ueberall`
 *
 * `<gruppe>` ist der Gruppenname in Kleinbuchstaben mit Bindestrichen („Party-Party“ → `party-party`). Die Datenbank
 * bleibt, wie sie ist: Die App sucht den Namen unter den eigenen Gruppen. Tragen zwei eigene Gruppen denselben Namen,
 * hängt der Anfang der Id an (`party-party-3f9a`). Die volle Id geht immer, auch für alte Links.
 *
 * Reine Logik ohne React Native, getestet in tests/appPlace.test.ts.
 */

export type PlaceMode = 'private' | 'groups' | 'kiez' | 'everywhere';

/** Wort in der Adresse je Modus. „gruppen“ wie der bisherige Parameter `?reiter=gruppen`. */
export const PLACE_OF_MODE: Record<PlaceMode, string> = { private: 'privat', groups: 'gruppen', kiez: 'kiez', everywhere: 'ueberall' };

type GroupLike = { id: string; name: string };

/** „Party-Party“ → „party-party“, „Hof Kastanienallee“ → „hof-kastanienallee“ */
export function nameSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

/** Wort für eine Gruppe in der Adresse, eindeutig unter den eigenen Gruppen */
export function groupSegment(group: GroupLike, groups: readonly GroupLike[]): string {
  const slug = nameSlug(group.name);
  if (!slug) return group.id;
  const twin = groups.some((g) => g.id !== group.id && nameSlug(g.name) === slug);
  return twin ? `${slug}-${group.id.slice(0, 4)}` : slug;
}

/** Gruppe zu einem Wort aus der Adresse: Name, Name mit Id-Anfang oder volle Id */
export function findGroup<G extends GroupLike>(segment: string | undefined, groups: readonly G[]): G | undefined {
  if (!segment) return undefined;
  const s = decodeURIComponent(segment).toLowerCase();
  return groups.find((g) => g.id === s) ?? groups.find((g) => groupSegment(g, groups) === s) ?? groups.find((g) => nameSlug(g.name) === s);
}

export type Place = { mode?: PlaceMode; routine?: boolean; group?: string };

/** Teile der Adresse nach `/feed/` oder `/me/` lesen. Unbekanntes ergibt einen leeren Ort. */
export function readPlace(parts: string | string[] | undefined): Place {
  const list = (Array.isArray(parts) ? parts : parts ? parts.split('/') : []).filter(Boolean);
  const [first, second] = list.map((p) => p.toLowerCase());
  if (first === 'routine') return { routine: true };
  // „gruppe“ (Einzahl) wie in den Zielgruppen-Links `?modus=gruppe` geht auch
  const mode = (Object.keys(PLACE_OF_MODE) as PlaceMode[]).find((m) => PLACE_OF_MODE[m] === first || (m === 'groups' && first === 'gruppe'));
  if (!mode) return {};
  return mode === 'groups' && second ? { mode, group: second } : { mode };
}

/** Teile der Adresse für einen Ort */
export function placeParts(place: Place): string[] {
  if (place.routine) return ['routine'];
  if (!place.mode) return [];
  return place.mode === 'groups' && place.group ? [PLACE_OF_MODE.groups, place.group] : [PLACE_OF_MODE[place.mode]];
}

export const sameParts = (a: string | string[] | undefined, b: readonly string[]) => {
  const list = (Array.isArray(a) ? a : a ? a.split('/') : []).filter(Boolean);
  return list.length === b.length && list.every((p, i) => p.toLowerCase() === b[i]);
};
