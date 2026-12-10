import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '../lib/supabase';
import { signStickers, STICKER_BUCKET, stickerUrl } from './remote/photos';
import { newStickerPath } from './stickerPlacement';
import type { ImageSource } from './types';

/**
 * Eigene Sticker-Kollektionen (Maria Arkadieff, 2026-12-10: „eigene Kollektionen hochladen und auf Posts pappen“).
 * Tabellen `sticker_collections` und `stickers`, Dateien im privaten Speicher `stickers` (Migration 20261210000200).
 * Kollektionen sieht nur die Person selbst. Auf einem Post sehen den Sticker alle, die den Post sehen.
 */
export type Sticker = { id: string; path: string; source?: ImageSource };
export type StickerCollection = { id: string; name: string; stickers: Sticker[] };

/** Wie in der Datenbank */
export const COLLECTION_NAME_MAX = 40;
export const MAX_COLLECTIONS = 20;
export const MAX_STICKERS_PER_COLLECTION = 60;
/** Längste Kante einer Sticker-Datei: scharf auch groß auf dem Desktop, klein genug für viele auf einem Foto */
const STICKER_EDGE = 512;

type Row = { id: string; name: string; stickers: { id: string; path: string; created_at: string }[] | null };

/**
 * Eigene Kollektionen mit ihren Stickern, älteste zuerst. `null`, wenn es die Tabellen nicht gibt (Migration fehlt),
 * die Funktion im Notaus steht oder etwas schiefgeht: Dann zeigt die App keinen Sticker-Knopf.
 */
export async function loadCollections(): Promise<StickerCollection[] | null> {
  const { data, error } = await supabase
    .from('sticker_collections')
    .select('id, name, stickers(id, path, created_at)')
    .order('created_at');
  if (error || !data) return null;
  const rows = data as Row[];
  await signStickers(rows.flatMap((r) => (r.stickers ?? []).map((s) => s.path)));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    stickers: [...(r.stickers ?? [])]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((s) => ({ id: s.id, path: s.path, source: stickerUrl(s.path) })),
  }));
}

export async function createCollection(name: string): Promise<StickerCollection> {
  const { data, error } = await supabase.from('sticker_collections').insert({ name: name.trim() }).select('id, name').single();
  if (error || !data) throw error ?? new Error('sticker_collections');
  const c = data as { id: string; name: string };
  return { id: c.id, name: c.name, stickers: [] };
}

export async function renameCollection(id: string, name: string): Promise<void> {
  const { error } = await supabase.from('sticker_collections').update({ name: name.trim() }).eq('id', id);
  if (error) throw error;
}

/**
 * Bilder aus der Mediathek wählen, höchstens `limit`. Nur Mediathek: Ein Sticker braucht einen durchsichtigen Grund,
 * ein Kamerafoto hat keinen. Leere Liste, wenn die Person abbricht oder keine Erlaubnis gibt.
 */
export async function pickStickerImages(limit: number): Promise<string[]> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return [];
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: limit > 1,
    selectionLimit: Math.max(1, limit),
    quality: 1,
  });
  return result.canceled ? [] : result.assets.slice(0, limit).map((a) => a.uri);
}

/**
 * Lädt Bilder als Sticker in eine Kollektion. Jedes Bild wird PNG (behält den durchsichtigen Grund) mit höchstens
 * 512 px an der längsten Kante. SVG nimmt der Speicher nicht an: Hochgeladene SVG-Dateien können Skripte enthalten.
 * Gibt die neuen Sticker zurück; schlägt eines fehl, bricht es ab und meldet den Grund.
 */
export async function addStickers(userId: string, collectionId: string, uris: string[]): Promise<Sticker[]> {
  const added: Sticker[] = [];
  for (const uri of uris) {
    const png = await manipulateAsync(uri, [], { format: SaveFormat.PNG });
    const longest = Math.max(png.width, png.height);
    const small =
      longest > STICKER_EDGE
        ? await manipulateAsync(png.uri, [{ resize: png.width >= png.height ? { width: STICKER_EDGE } : { height: STICKER_EDGE } }], {
            format: SaveFormat.PNG,
          })
        : png;
    const body = await (await fetch(small.uri)).arrayBuffer();
    const path = newStickerPath(userId);
    const upload = await supabase.storage.from(STICKER_BUCKET).upload(path, body, { contentType: 'image/png', upsert: false });
    if (upload.error) throw upload.error;
    const { data, error } = await supabase.from('stickers').insert({ collection_id: collectionId, path }).select('id, path').single();
    if (error || !data) {
      await supabase.storage.from(STICKER_BUCKET).remove([path]);
      throw error ?? new Error('stickers');
    }
    // Die eigene Datei zeigt die App sofort aus dem Gerät, ohne auf einen Link zu warten
    added.push({ id: (data as { id: string }).id, path, source: { uri: small.uri } });
  }
  await signStickers(added.map((s) => s.path));
  return added;
}

/** Eigene Posts, auf denen der Sticker klebt. Dort bleibt die Datei liegen, damit der Post sein Bild behält. */
async function stickerInUse(path: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('challenges')
    .select('id')
    .contains('stickers', JSON.stringify([{ path }]))
    .limit(1);
  // Im Zweifel behalten: Eine übrige Datei schadet weniger als ein Post mit fehlendem Bild
  return !!error || (data ?? []).length > 0;
}

/** Sticker aus der Kollektion nehmen. Auf Posts, die ihn schon tragen, bleibt er. */
export async function deleteSticker(sticker: Sticker): Promise<void> {
  const { error } = await supabase.from('stickers').delete().eq('id', sticker.id);
  if (error) throw error;
  if (!(await stickerInUse(sticker.path))) await supabase.storage.from(STICKER_BUCKET).remove([sticker.path]);
}

/** Kollektion mit ihren Stickern löschen. Auf Posts, die einen davon tragen, bleibt er. */
export async function deleteCollection(collection: StickerCollection): Promise<void> {
  const { error } = await supabase.from('sticker_collections').delete().eq('id', collection.id);
  if (error) throw error;
  const unused: string[] = [];
  for (const s of collection.stickers) if (!(await stickerInUse(s.path))) unused.push(s.path);
  if (unused.length) await supabase.storage.from(STICKER_BUCKET).remove(unused);
}
