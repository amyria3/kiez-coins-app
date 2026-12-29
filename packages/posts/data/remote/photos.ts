import { supabase } from '@kiezcoins/daten/lib/supabase';
import { PRESENTATION, presentationPhotoUrl } from '@kiezcoins/daten/lib/presentation';
import { localPhotoUri } from '@kiezcoins/daten/lib/offline';

import type { ImageSource } from '../types';
import { bucketOf, isPrivatePath, isPrivateShowcasePhoto, newPhotoPath, otherPhotoName, PHOTO_BUCKET, PRIVATE_BUCKET } from '../photoPaths';
import type { ChallengeRow } from './rows';

export { bucketOf, isPrivateAudience, isPrivatePath, isPrivateShowcasePhoto, newPhotoPath, PRIVATE_BUCKET } from '../photoPaths';

// ---------------------------------------------------------------------------
// Zwei Speicher für Fotos (Migration 20261116000100_private_fotos)
// ---------------------------------------------------------------------------
//
// Öffentliche Fotos (Kiez, Überall, Schaufenster, Profilbilder) liegen in `photos` und laden über ihre feste URL.
// Fotos in privaten Posts und in Gruppen liegen in `photos-private`. Die App holt dafür kurzlebige Links, die nur
// bekommt, wer den Post lesen darf. Den Speicher erkennt die App am Dateinamen: `<user-id>/p_<datei>` ist privat.

/** Gültigkeit eines Links. Die App lädt ihre Daten beim Start und beim Zurückkehren neu und holt dabei neue Links. */
const SIGN_SECONDS = 24 * 60 * 60;
/** Links mit weniger Restzeit holt die App beim nächsten Laden neu */
const RENEW_MS = 6 * 60 * 60 * 1000;

const signed = new Map<string, { url: string; until: number }>();

/**
 * Bildquelle zu einem Pfad. Öffentliche Fotos haben eine feste URL. Private Fotos brauchen vorher `signPhotos`,
 * sonst gibt es (noch) kein Bild.
 */
export function photoUrl(path: string | null | undefined): ImageSource | undefined {
  if (!path) return undefined;
  // Noch ohne Netz auf dem Gerät (packages/daten/lib/offline): von dort zeigen, bis es hochgeladen ist
  const local = localPhotoUri(path);
  if (local) return { uri: local };
  if (!isPrivatePath(path)) return { uri: supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl };
  const hit = signed.get(path);
  return hit && hit.until > Date.now() ? { uri: hit.url } : undefined;
}

/** Holt Links für private Fotos, die noch keinen oder einen bald ablaufenden haben. Fehler lassen nur das Bild weg. */
export const signPhotos = (paths: Iterable<string | null | undefined>) =>
  signInto(PRIVATE_BUCKET, signed, [...paths].filter((p): p is string => !!p && isPrivatePath(p)));

/** Links für einen privaten Speicher holen und in `cache` ablegen, je 100 Pfade eine Anfrage */
async function signInto(bucket: string, cache: Map<string, { url: string; until: number }>, paths: string[]): Promise<void> {
  const now = Date.now();
  if (PRESENTATION) {
    // Vorführmodus: die Fotos des Beispielcafés liegen als Dateien neben den Beispieldaten
    for (const p of paths) cache.set(p, { url: presentationPhotoUrl(p), until: now + SIGN_SECONDS * 1000 });
    return;
  }
  const todo = [...new Set(paths)].filter((p) => {
    const hit = cache.get(p);
    return !hit || hit.until - now < RENEW_MS;
  });
  for (let i = 0; i < todo.length; i += 100) {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrls(todo.slice(i, i + 100), SIGN_SECONDS);
    if (error) {
      console.warn(`Links für ${bucket} fehlen`, error.message);
      continue;
    }
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) cache.set(item.path, { url: item.signedUrl, until: now + SIGN_SECONDS * 1000 });
    }
  }
}

// ---------------------------------------------------------------------------
// Eigene Sticker (Migration 20261210000200_sticker): privater Speicher `stickers`, Links wie bei privaten Fotos.
// Lesen darf die Person selbst und wer einen Post sehen darf, auf dem der Sticker klebt.
// ---------------------------------------------------------------------------

export const STICKER_BUCKET = 'stickers';
const signedStickers = new Map<string, { url: string; until: number }>();

/** Bildquelle eines Stickers, sobald `signStickers` einen Link geholt hat */
export function stickerUrl(path: string): ImageSource | undefined {
  const hit = signedStickers.get(path);
  return hit && hit.until > Date.now() ? { uri: hit.url } : undefined;
}

export const signStickers = (paths: Iterable<string | null | undefined>) =>
  signInto(STICKER_BUCKET, signedStickers, [...paths].filter((p): p is string => !!p));

/** Alle Fotos eines Posts samt Kommentarbildern */
export const challengePhotoPaths = (row: Partial<ChallengeRow>) => [
  row.image_path,
  row.image_before_path,
  row.image_after_path,
  row.report_photo_path,
  ...(row.extra_image_paths ?? []),
  row.riddle_question_image_path,
  ...(row.comments ?? []).map((c) => c.image_path),
  // Logo eines konspirativen Schaufensters liegt privat (isPrivateShowcasePhoto)
  row.showcase?.logo_path,
];

export const signChallengePhotos = (rows: Partial<ChallengeRow>[]) =>
  Promise.all([
    signPhotos(rows.flatMap(challengePhotoPaths)),
    // Sticker auf dem Foto (Migration 20261210000200) und auf dem Rätselblatt (Migration 20261212000100)
    signStickers(
      rows.flatMap((r) => [r.stickers, r.riddle_question_stickers].flatMap((list) => (Array.isArray(list) ? list.map((s: { path?: string } | null) => s?.path) : []))),
    ),
  ]).then(() => undefined);

/** Fotos löschen, jedes im richtigen Speicher */
export async function removePhotos(paths: string[]): Promise<void> {
  const groups = new Map<string, string[]>();
  for (const p of paths) groups.set(bucketOf(p), [...(groups.get(bucketOf(p)) ?? []), p]);
  for (const [bucket, list] of groups) {
    const { error } = await supabase.storage.from(bucket).remove(list);
    if (error) throw error;
  }
}

/**
 * Fotos eines Posts samt Kommentarbildern und Meldefoto in den Speicher, den er verlangt; nach dem Löschen und
 * Wiederherstellen. Kommentarbilder liegen in den Ordnern anderer, darum macht das die Edge Function `fotos-aufraeumen`.
 */
export async function placePostPhotos(id: string): Promise<void> {
  const { error } = await supabase.functions.invoke('fotos-aufraeumen', { body: { post: id } });
  if (error) throw error;
}

/**
 * Gehören die Fotos dieses Posts in den privaten Speicher? Privat, Gruppe, sehr privat oder gelöscht (Maria Arkadieff,
 * 23.12.2026: Fotos eines gelöschten Posts sind nicht mehr über ihre Adresse abrufbar). Wie challenge_photos_private.
 */
const wantsPrivate = (row: { visibility?: string | null; group_id?: string | null; very_private?: boolean | null; status?: string | null }) =>
  row.visibility === 'private' || !!row.group_id || !!row.very_private || row.status === 'deleted';

/** Ist der Post privat, sehr privat oder in einer Gruppe? Für Uploads zu einem Post, der schon existiert. */
export async function isPrivateChallenge(id: string): Promise<boolean> {
  // Ohne Antwort (z. B. ohne Netz) nicht raten: Sonst käme ein Foto eines privaten Posts in den öffentlichen Speicher
  const { data, error } = await supabase.from('challenges').select('visibility, group_id, very_private').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? wantsPrivate(data as ChallengeRow) : false;
}

const uriOf = (source: ImageSource | undefined) =>
  source && typeof source === 'object' && 'uri' in source ? source.uri : undefined;

/** Kopiert ein eigenes Foto an eine neue Stelle (anderer Speicher oder neuer Name). Eine vorhandene Kopie zählt als erledigt. */
async function copyPhoto(path: string, target: string): Promise<void> {
  let url = uriOf(photoUrl(path));
  if (!url) {
    await signPhotos([path]);
    url = uriOf(photoUrl(path));
  }
  if (!url) throw new Error(`Foto nicht lesbar: ${path}`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Foto nicht lesbar: ${response.status}`);
  const body = await response.arrayBuffer();
  const { error } = await supabase.storage
    .from(bucketOf(target))
    .upload(target, body, { contentType: response.headers.get('content-type') ?? 'image/jpeg', upsert: false });
  if (error && !/exists|duplicate/i.test(error.message)) throw error;
}

/**
 * Eigene Fotos eines Posts in den passenden Speicher bringen, nach einem Wechsel zwischen Privat und Kiez/Überall
 * oder nach „Sehr privat“. Erst kopieren, dann die Pfade in der Datenbank umstellen, zuletzt die alten Dateien löschen.
 * Bricht etwas ab, zeigen die Pfade weiter auf die alten Dateien, und die Fotos bleiben sichtbar.
 * `fresh` (beim Einschalten von „Sehr privat“): Alle eigenen Fotos bekommen neue Namen. So funktionieren schon
 * verschickte Links sofort nicht mehr, auch die Links mit 24 Stunden Gültigkeit.
 */
export async function syncChallengePhotos(id: string, userId: string, fresh = false): Promise<void> {
  const { data, error } = await supabase.from('challenges').select('*').eq('id', id).maybeSingle();
  if (error || !data) return;
  const row = data as ChallengeRow;
  const wantPrivate = wantsPrivate(row);
  const own = [row.image_path, row.image_before_path, row.image_after_path, ...(row.extra_image_paths ?? [])].filter(
    (p): p is string => !!p && p.startsWith(`${userId}/`) && (fresh || isPrivatePath(p) !== wantPrivate),
  );
  const moving = [...new Set(own)];
  if (!moving.length) return;
  if (fresh) {
    const targets = moving.map(() => newPhotoPath(userId, wantPrivate));
    for (let i = 0; i < moving.length; i++) await copyPhoto(moving[i], targets[i]);
    const { error: rpcError } = await supabase.rpc('rename_challenge_photos', { p_challenge_id: id, p_old: moving, p_new: targets });
    if (rpcError) throw rpcError;
  } else {
    for (const path of moving) await copyPhoto(path, otherPhotoName(path));
    const { error: rpcError } = await supabase.rpc('sync_challenge_photo_names', { p_challenge_id: id });
    if (rpcError) throw rpcError;
  }
  await removePhotos(moving).catch((e) => console.warn('Alte Fotos nicht gelöscht', e));
}

/** Stufe eines Schaufensters, für den richtigen Speicher beim Hochladen. Ohne Antwort gilt die strengste. */
export async function showcaseVisibilityOf(id: string): Promise<string> {
  const { data } = await supabase.from('showcases').select('visibility').eq('id', id).maybeSingle();
  return (data as { visibility?: string } | null)?.visibility ?? 'hidden';
}

/**
 * Bilder eines Schaufensters in den Speicher bringen, den seine Stufe verlangt (`isPrivateShowcasePhoto`, Daria,
 * 09.12.2026). Nach jedem Wechsel der Stufe und beim Öffnen durch die Gründer:in, so ziehen auch ältere Bilder um.
 * Jedes Bild bekommt dabei einen neuen Namen, damit eine schon verschickte Adresse nicht wieder gültig wird, wenn das
 * Schaufenster später zurück auf „Demokratisch“ geht. Ablauf wie bei Posts: kopieren, Pfade umstellen, alte Dateien
 * löschen. Bilder aus dem Ordner einer anderen Person kann nur sie löschen; die Kopie liegt im eigenen Ordner, das
 * Original entfernt die tägliche Funktion `fotos-aufraeumen`, sobald nichts mehr darauf zeigt. Die eigene Digitale
 * Visitenkarte, die das Logo als Foto nutzt, zieht mit.
 */
export async function syncShowcasePhotos(showcaseId: string, userId: string): Promise<void> {
  const [{ data: s }, { data: events }] = await Promise.all([
    supabase.from('showcases').select('visibility, logo_path, cover_path').eq('id', showcaseId).maybeSingle(),
    supabase.from('showcase_events').select('id, image_path').eq('showcase_id', showcaseId).not('image_path', 'is', null),
  ]);
  if (!s) return;
  const row = s as { visibility: string; logo_path: string | null; cover_path: string | null };
  const wrong = (path: string | null, kind: 'logo' | 'cover' | 'event'): path is string =>
    !!path && isPrivatePath(path) !== isPrivateShowcasePhoto(row.visibility, kind);
  const moves = new Map<string, string>();
  const target = (path: string, kind: 'logo' | 'cover' | 'event') => {
    if (!moves.has(path)) moves.set(path, newPhotoPath(userId, isPrivateShowcasePhoto(row.visibility, kind)));
    return moves.get(path)!;
  };
  const patch: Record<string, string> = {};
  if (wrong(row.logo_path, 'logo')) patch.logo_path = target(row.logo_path, 'logo');
  if (wrong(row.cover_path, 'cover')) patch.cover_path = target(row.cover_path, 'cover');
  const eventMoves = ((events ?? []) as { id: string; image_path: string | null }[])
    .filter((e) => wrong(e.image_path, 'event'))
    .map((e) => ({ id: e.id, path: target(e.image_path!, 'event') }));
  if (!moves.size) return;
  for (const [from, to] of moves) await copyPhoto(from, to);
  if (Object.keys(patch).length) {
    const { error } = await supabase.from('showcases').update(patch).eq('id', showcaseId);
    if (error) throw error;
  }
  for (const e of eventMoves) {
    const { error } = await supabase.from('showcase_events').update({ image_path: e.path }).eq('id', e.id);
    if (error) throw error;
  }
  if (patch.logo_path && row.logo_path) {
    await supabase.from('team_cards').update({ photo_path: patch.logo_path }).eq('user_id', userId).eq('photo_path', row.logo_path);
  }
  const own = [...moves.keys()].filter((p) => p.startsWith(`${userId}/`));
  if (own.length) await removePhotos(own).catch((e) => console.warn('Alte Bilder des Schaufensters nicht gelöscht', e));
}
