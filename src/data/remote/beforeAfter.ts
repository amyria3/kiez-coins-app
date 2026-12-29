import { supabase } from '@kiezcoins/daten/lib/supabase';

import { t } from '@kiezcoins/sprache/texts';
import type {
  Challenge,
  ImageSource,
} from '../types';
import { CHALLENGE_COLUMNS } from './load';
import { check, toChallenge } from './mapping';
import { isPrivateAudience, isPrivateChallenge, signChallengePhotos } from './photos';
import type { ChallengeRow } from './rows';
import { rpc, uploadPhoto } from './write';

// ---------------------------------------------------------------------------
// Vorher-Nachher (Migration 20261023000300)
// ---------------------------------------------------------------------------

/** Höchstdauer des Timers. Danach postet der Server den Entwurf, auch ohne Nachher-Foto. */
export const BEFORE_AFTER_MAX_MS = 48 * 60 * 60 * 1000;
/** Höchstlänge je Erklärung (ohne #vorher/#nachher), liegt beim Feld im Paket */
export { BEFORE_AFTER_TEXT_MAX } from '@kiezcoins/posts/components/compose/TagTextField';

export type NewBeforeAfter = {
  /** leer: öffentlich im Kiez */
  groupId?: string;
  /** Modus „Privat“, nur ohne Gruppe (Migration 20261028000100) */
  private?: boolean;
  /** Nur im Umkreis von 5 km, nicht in „Überall“ (Migration 20261029000100) */
  localOnly?: boolean;
  /** „Sehr privat“ (Migration 20261116000200) */
  veryPrivate?: boolean;
  title: string;
  beforeText: string;
  /** Freiwillig, wenn eine Überschrift da ist (Daria, 2026-11-16; Migration 20261116000500) */
  photo?: ImageSource;
};

export type BeforeAfterEdit = {
  title?: string;
  beforeText?: string;
  afterText?: string;
  /** Neue Fotos vom Gerät */
  beforePhoto?: ImageSource;
  afterPhoto?: ImageSource;
};

/** 1. Entwurf mit Vorher-Foto oder nur Überschrift anlegen. Gibt den Entwurf zurück. */
export async function startBeforeAfter(userId: string, input: NewBeforeAfter): Promise<Challenge> {
  const path = input.photo ? await uploadPhoto(userId, input.photo, isPrivateAudience(input)) : null;
  const { data } = check(
    await supabase.rpc('start_before_after', {
      p_group_id: input.groupId ?? null,
      p_title: input.title,
      p_before_text: input.beforeText,
      p_image_before_path: path,
    }),
  );
  // Privat: Der Entwurf bekommt die Sichtbarkeit gleich nach dem Anlegen (Policy „Eigenen Entwurf bearbeiten“).
  // Sichtbarkeit und „Sehr privat“ in einem Schritt statt in zweien (2026-11-30, „Posten hängt“).
  const audience = {
    ...(input.private && !input.groupId ? { visibility: 'private' } : input.localOnly && !input.groupId ? { local_only: true } : {}),
    ...(input.veryPrivate ? { very_private: true } : {}),
  };
  if (Object.keys(audience).length) {
    check(await supabase.from('challenges').update(audience).eq('id', data as string).eq('status', 'draft'));
  }
  // Gleich offen im Feed statt Entwurf (Daria, 2026-11-09)
  await supabase.rpc('open_before_after', { p_challenge_id: data as string });
  // Nur die eigene Zeile: Ein neuer Beitrag hat noch keine Likes, Kommentare oder Beteiligten (2026-11-30)
  const { data: row } = check(await supabase.from('challenges').select(CHALLENGE_COLUMNS).eq('id', data as string).maybeSingle());
  if (!row) throw new Error(t('Der Entwurf ist nicht angekommen. Das liegt bei uns, nicht an Dir.'));
  await signChallengePhotos([row as unknown as ChallengeRow]);
  return toChallenge(row as unknown as ChallengeRow, { liked: false });
}

/** 2. Timer starten. Gibt den Startzeitpunkt vom Server zurück. */
export async function startBeforeAfterTimer(id: string): Promise<string> {
  const { data } = check(await supabase.rpc('start_before_after_timer', { p_challenge_id: id }));
  return data as string;
}

/** Timer stoppen: wieder ein Entwurf ohne Timer (Migration 20261027000100). */
export const stopBeforeAfterTimer = (id: string) => rpc('stop_before_after_timer', { p_challenge_id: id });

/** 3. Entwurf ändern: neue Fotos hochladen, Texte setzen. Nicht übergebene Werte bleiben. */
export async function updateBeforeAfter(userId: string, id: string, edit: BeforeAfterEdit): Promise<void> {
  const isPrivate = edit.beforePhoto || edit.afterPhoto ? await isPrivateChallenge(id) : false;
  const [before, after] = await Promise.all([
    edit.beforePhoto ? uploadPhoto(userId, edit.beforePhoto, isPrivate) : null,
    edit.afterPhoto ? uploadPhoto(userId, edit.afterPhoto, isPrivate) : null,
  ]);
  await rpc('update_before_after', {
    p_challenge_id: id,
    p_title: edit.title ?? null,
    p_before_text: edit.beforeText ?? null,
    p_after_text: edit.afterText ?? null,
    p_image_before_path: before,
    p_image_after_path: after,
  });
}

/** 4. Posten. Die Datenbank setzt den Text aus #vorher und #nachher zusammen. */
export const finishBeforeAfter = (id: string) => rpc('finish_before_after', { p_challenge_id: id });

/** Entwurf veröffentlichen. Die Datenbank prüft Titel, Ort (nur Kiez), Foto (nicht bei Gruppenaufgaben), Frist und Bounty. */
export const publishDraft = (id: string, deadline: string) =>
  rpc('publish_challenge', { p_challenge_id: id, p_deadline: deadline });
