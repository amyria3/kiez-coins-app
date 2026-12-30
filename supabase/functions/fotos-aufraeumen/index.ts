// Verwaiste Fotos löschen (Daria, 09.12.2026: „Fotos oder Posts oder Namen aus konspirativen Gruppen dürfen auf
// keinen Fall irgendwo abrufbar sein.“).
//
// Wird ein Post, ein Konto, ein Schaufenster oder ein Kommentar gelöscht oder ein Bild ersetzt, verschwindet nur der
// Eintrag in der Datenbank. Die Datei bleibt im Speicher liegen, im Eimer `photos` sogar für alle mit der Adresse
// abrufbar. Diese Funktion löscht in `photos`, `photos-private` und `chat-anhaenge` jede Datei, auf die keine Zeile mehr
// zeigt. Anhänge im Chat verschwinden so einen Tag, nachdem der Cron-Job ihre Nachricht nach einem Monat gelöscht hat.
//
//   POST {}                    → zählt nur, was gelöscht würde: { geprueft, verweise, verwaist: { photos, … } }
//   POST { "loeschen": true }  → löscht diese Dateien über die Storage-API
// Beide Läufe prüfen außerdem den Inhalt aller Fotos (siehe „Inhalt prüfen“ unten) und melden, was kein Bild ist.
//
// Ohne JWT-Prüfung, wie `push`, weil pg_cron über pg_net keinen Schlüssel schickt. Das ist unkritisch: Die Antwort
// nennt nur Zahlen, nie Pfade (die Pfade verwaister Fotos sind genau die Adressen, die niemand mehr kennen soll), und
// gelöscht wird nur, worauf keine Zeile mehr zeigt. Ruft jemand Fremdes sie auf, räumt sie nur früher auf.
// Dateien jünger als 24 Stunden bleiben, damit ein Upload, dessen Zeile gerade erst geschrieben wird, nie verloren geht.
//   npx supabase functions deploy fotos-aufraeumen --no-verify-jwt --project-ref aqxzxpxrshizlaqyjplw
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { bildArt, kopfHex } from '../_shared/bildart.ts';
import { anschluss, grenze, istIntern, regeln, zuViele } from '../_shared/grenze.ts';

const BUCKETS = ['photos', 'photos-private', 'chat-anhaenge'] as const;
const MIN_AGE_MS = 24 * 60 * 60 * 1000;
const PAGE = 1000;

// Die App ruft { post } aus dem Browser auf
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Spalten, die auf ein Foto zeigen. Kommt eine neue dazu, gehört sie hierher, sonst löscht die Funktion ihre Fotos. */
const REFERENCES: { table: string; columns: string[]; arrays?: string[] }[] = [
  // riddle_question_image_path: Bild an der Frage eines Rätsels (Migration 20261212000100). Vor der Migration scheitert
  // die Abfrage, dann löscht die Funktion nichts.
  { table: 'challenges', columns: ['image_path', 'image_before_path', 'image_after_path', 'report_photo_path', 'riddle_question_image_path'], arrays: ['extra_image_paths'] },
  { table: 'comments', columns: ['image_path'] },
  { table: 'profiles', columns: ['avatar_path'] },
  { table: 'showcases', columns: ['logo_path', 'cover_path'] },
  { table: 'showcase_events', columns: ['image_path'] },
  { table: 'team_cards', columns: ['photo_path'] },
  // Rätsel: Fotos liegen nach dem Veröffentlichen hier, nicht mehr in challenges (Migration 20261210000100)
  { table: 'riddles', columns: ['image_path'], arrays: ['extra_image_paths'] },
  // Bilder und Dateien im Chat (Migration 20261221000200). Vor der Migration scheitert die Abfrage, dann löscht die
  // Funktion nichts.
  { table: 'messages', columns: ['attachment_path'] },
];

async function referenced(admin: SupabaseClient): Promise<Set<string>> {
  const paths = new Set<string>();
  for (const ref of REFERENCES) {
    const select = [...ref.columns, ...(ref.arrays ?? [])].join(', ');
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await admin.from(ref.table).select(select).range(from, from + PAGE - 1);
      // Ohne vollständige Liste der Verweise wird nichts gelöscht
      if (error) throw new Error(`${ref.table}: ${error.message}`);
      for (const row of (data ?? []) as Record<string, unknown>[]) {
        for (const c of ref.columns) if (typeof row[c] === 'string' && row[c]) paths.add(row[c] as string);
        for (const a of ref.arrays ?? []) for (const p of (row[a] as string[] | null) ?? []) if (p) paths.add(p);
      }
      if ((data ?? []).length < PAGE) break;
    }
  }
  return paths;
}

type File = { bucket: string; path: string; created: string | null };

/** Alle Dateien eines Eimers, eine Ordnerebene tief (`<ordner>/<datei>`, dazu Dateien ganz oben) */
async function files(admin: SupabaseClient, bucket: string): Promise<File[]> {
  const out: File[] = [];
  const list = async (prefix: string) => {
    const found: { name: string; id: string | null; created_at: string | null }[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: PAGE, offset });
      if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
      found.push(...(data ?? []));
      if ((data ?? []).length < PAGE) return found;
    }
  };
  for (const entry of await list('')) {
    if (entry.id) {
      out.push({ bucket, path: entry.name, created: entry.created_at });
      continue;
    }
    for (const file of await list(entry.name)) {
      if (file.id) out.push({ bucket, path: `${entry.name}/${file.name}`, created: file.created_at });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Fotos eines Posts in den passenden Speicher (Maria Arkadieff, 23.12.2026): Ein gelöschter Post zeigt seine Fotos
// niemandem mehr, also gehören sie samt Kommentarbildern und Meldefoto in den privaten Speicher, unter neuen Namen,
// damit eine bekannte Adresse ins Leere geht. Wird er wiederhergestellt, kommen sie zurück, wenn der Post öffentlich
// ist. Gleiche Regel wie challenge_photos_private (Migration 20261223000700). Die App kann Kommentarbilder anderer
// nicht verschieben (nur im eigenen Ordner), darum macht das diese Funktion mit dem Dienstschlüssel. Aufrufen darf das
// die Ersteller:in des Posts mit ihrem Token (App und `ki`), so wie nur sie löschen und wiederherstellen kann. Bei einem
// gelöschten Post geht es auch ohne Token, denn dann kommen die Fotos nur in den privaten Speicher.
//   POST { "post": "<id>" }    → { verschoben }   401 ohne Anmeldung, 403 bei einem fremden Post
// Der nächtliche Lauf mit { "loeschen": true } holt das für alle gelöschten Posts nach (z. B. Löschen über die KI).
// ---------------------------------------------------------------------------

const PHOTO_BUCKET = 'photos';
const PRIVATE_BUCKET = 'photos-private';
const isPrivatePath = (path: string) => (path.split('/')[1] ?? '').startsWith('p_');
const bucketOf = (path: string) => (isPrivatePath(path) ? PRIVATE_BUCKET : PHOTO_BUCKET);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POST_COLUMNS = ['image_path', 'image_before_path', 'image_after_path', 'report_photo_path'] as const;

type PostRow = Record<(typeof POST_COLUMNS)[number], string | null> & {
  id: string;
  status: string;
  visibility: string | null;
  group_id: string | null;
  very_private: boolean | null;
  extra_image_paths: string[] | null;
};

/** Kopiert ein Foto in den gewünschten Speicher (neuer Name im selben Ordner) und gibt den neuen Pfad zurück */
async function placePhoto(admin: SupabaseClient, path: string, wantPrivate: boolean, moved: Map<string, string>): Promise<string> {
  if (isPrivatePath(path) === wantPrivate) return path;
  const known = moved.get(path);
  if (known) return known;
  const folder = path.split('/')[0];
  const target = `${folder}/${wantPrivate ? 'p_' : ''}${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { data, error } = await admin.storage.from(bucketOf(path)).download(path);
  // Datei fehlt schon: Pfad bleibt, das Aufräumen kümmert sich nicht darum
  if (error || !data) return path;
  const up = await admin.storage.from(bucketOf(target)).upload(target, data, { contentType: data.type || 'image/jpeg', upsert: false });
  if (up.error) throw new Error(`upload: ${up.error.message}`);
  moved.set(path, target);
  return target;
}

async function placePostPhotos(admin: SupabaseClient, id: string): Promise<number> {
  const { data } = await admin
    .from('challenges')
    .select(`id, status, visibility, group_id, very_private, extra_image_paths, ${POST_COLUMNS.join(', ')}`)
    .eq('id', id)
    .maybeSingle();
  const post = data as PostRow | null;
  if (!post) return 0;
  const wantPrivate = post.status === 'deleted' || post.visibility === 'private' || !!post.group_id || !!post.very_private;
  const moved = new Map<string, string>();
  const patch: Record<string, unknown> = {};
  for (const column of POST_COLUMNS) {
    const path = post[column];
    if (path && isPrivatePath(path) !== wantPrivate) patch[column] = await placePhoto(admin, path, wantPrivate, moved);
  }
  const extras = post.extra_image_paths ?? [];
  if (extras.some((p) => isPrivatePath(p) !== wantPrivate)) {
    patch.extra_image_paths = await Promise.all(extras.map((p) => placePhoto(admin, p, wantPrivate, moved)));
  }
  if (Object.keys(patch).length) {
    const { error } = await admin.from('challenges').update(patch).eq('id', id);
    if (error) throw new Error(`challenges: ${error.message}`);
  }
  const { data: comments } = await admin.from('comments').select('id, image_path').eq('challenge_id', id).not('image_path', 'is', null);
  for (const c of (comments ?? []) as { id: string; image_path: string }[]) {
    if (isPrivatePath(c.image_path) === wantPrivate) continue;
    const target = await placePhoto(admin, c.image_path, wantPrivate, moved);
    const { error } = await admin.from('comments').update({ image_path: target }).eq('id', c.id);
    if (error) throw new Error(`comments: ${error.message}`);
  }
  // Alte Dateien erst löschen, wenn die Zeilen auf die neuen zeigen
  for (const bucket of [PHOTO_BUCKET, PRIVATE_BUCKET]) {
    const old = [...moved.keys()].filter((p) => bucketOf(p) === bucket);
    if (old.length) await admin.storage.from(bucket).remove(old);
  }
  return moved.size;
}

/** Nächtlich: Fotos aller gelöschten Posts, die noch öffentlich liegen */
async function placeDeletedPosts(admin: SupabaseClient): Promise<number> {
  const { data } = await admin.from('challenges').select(`id, extra_image_paths, ${POST_COLUMNS.join(', ')}`).eq('status', 'deleted');
  let count = 0;
  for (const row of (data ?? []) as PostRow[]) {
    const { data: comments } = await admin.from('comments').select('image_path').eq('challenge_id', row.id).not('image_path', 'is', null);
    const paths = [...POST_COLUMNS.map((c) => row[c]), ...(row.extra_image_paths ?? []), ...(comments ?? []).map((c) => c.image_path as string)];
    if (paths.some((p) => p && !isPrivatePath(p))) count += await placePostPhotos(admin, row.id);
  }
  return count;
}

// ---------------------------------------------------------------------------
// Inhalt prüfen (Maria Arkadieff, 2026-12-30: „ja“ zur nächtlichen Prüfung). Die Speicher `photos` und
// `photos-private` prüfen beim Hochladen nur die Angabe der Art, die sich frei setzen lässt. Die App wandelt Fotos
// vorher in JPEG oder PNG um, eine andere Datei kommt also nur an der App vorbei hinein. Dieser Schritt liest die
// ersten 32 Bytes jeder Datei und meldet alles, was weder JPEG, PNG, WebP, GIF, HEIC noch AVIF ist.
// Er löscht noch nichts (Koordinator, 2026-12-30: erst nur melden, Liste prüfen, Maria zeigen, dann löschen).
// Videos liegen bei Cloudflare, nicht in diesen Speichern. Die Meldung steht im Log der Function („fotos-inhalt“).
// ---------------------------------------------------------------------------

const INHALT_BUCKETS = ['photos', 'photos-private'] as const;
/** Höchstens so viele Dateien je Lauf, die neuesten zuerst */
const INHALT_MAX = 3000;

type Fremd = { bucket: string; path: string; kopf: string };

async function inhaltPruefen(alle: File[]): Promise<{ geprueft: number; fremd: Fremd[]; fehler: number }> {
  const url = Deno.env.get('SUPABASE_URL')!;
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const liste = alle
    .filter((f) => (INHALT_BUCKETS as readonly string[]).includes(f.bucket))
    .sort((a, b) => (b.created ?? '').localeCompare(a.created ?? ''))
    .slice(0, INHALT_MAX);
  const fremd: Fremd[] = [];
  let geprueft = 0;
  let fehler = 0;
  for (let i = 0; i < liste.length; i += 10) {
    await Promise.all(
      liste.slice(i, i + 10).map(async (f) => {
        const pfad = f.path.split('/').map(encodeURIComponent).join('/');
        try {
          const r = await fetch(`${url}/storage/v1/object/authenticated/${f.bucket}/${pfad}`, {
            headers: { Authorization: `Bearer ${key}`, apikey: key, Range: 'bytes=0-31' },
          });
          if (!r.ok) {
            fehler++;
            await r.body?.cancel();
            return;
          }
          const kopf = new Uint8Array(await r.arrayBuffer()).subarray(0, 32);
          geprueft++;
          if (!bildArt(kopf)) fremd.push({ bucket: f.bucket, path: f.path, kopf: kopfHex(kopf) });
        } catch {
          fehler++;
        }
      }),
    );
  }
  for (const f of fremd) console.warn('fotos-inhalt fremd', f.bucket, f.path, f.kopf);
  return { geprueft, fremd, fehler };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  let remove = false;
  let post: unknown;
  try {
    const body = await req.json();
    remove = body?.loeschen === true;
    post = body?.post;
  } catch {
    // leerer Body: nur zeigen
  }
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  if (post !== undefined) {
    if (typeof post !== 'string' || !UUID.test(post)) return reply({ error: 'post' }, 400);
    const caller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      auth: { persistSession: false },
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: who } = await caller.auth.getUser();
    // Aufrufgrenze (2026-12-28, ../_shared/grenze.ts): je Konto, ohne Anmeldung je Anschluss, vor dem Nachschlagen
    const halt = await grenze(admin, regeln('fotos-aufraeumen', who.user?.id ?? (await anschluss(req))));
    if (halt) return zuViele(cors, halt);
    const { data: row } = await admin.from('challenges').select('author_id, status').eq('id', post).maybeSingle();
    // Fotos eines gelöschten Posts in den privaten Speicher bringen darf jeder Aufruf, das macht der nächtliche Lauf
    // ohnehin. Alles andere nur die Ersteller:in.
    if (row?.status !== 'deleted') {
      if (!who.user) return reply({ error: 'auth' }, 401);
      if (row?.author_id !== who.user.id) return reply({ error: 'forbidden' }, 403);
    }
    try {
      return reply({ verschoben: await placePostPhotos(admin, post) });
    } catch (e) {
      console.error('fotos-aufraeumen post', (e as Error).message);
      return reply({ error: 'move' }, 500);
    }
  }
  // Prüfen und Aufräumen über alle Fotos nur für den nächtlichen Datenbank-Auftrag (2026-12-28): Kopfzeile
  // x-kiez-intern. Vorher konnte jeder Aufruf das Durchsuchen aller Speicher anstoßen. Ohne Migration wie bisher.
  if ((await istIntern(req, admin)) === false) return reply({ error: 'auth' }, 401);
  try {
    // Erst Fotos gelöschter Posts privat machen; was dabei frei wird, löscht der nächste Lauf (jünger als 24 Stunden)
    if (remove) await placeDeletedPosts(admin).catch((e) => console.error('fotos-aufraeumen gelöscht', (e as Error).message));
    const keep = await referenced(admin);
    const now = Date.now();
    let checked = 0;
    const orphans: File[] = [];
    const alle: File[] = [];
    for (const bucket of BUCKETS) {
      for (const f of await files(admin, bucket)) {
        alle.push(f);
        checked++;
        const old = f.created ? now - new Date(f.created).getTime() > MIN_AGE_MS : false;
        if (!keep.has(f.path) && old) orphans.push(f);
      }
    }
    let deleted = 0;
    if (remove) {
      for (const bucket of BUCKETS) {
        const list = orphans.filter((o) => o.bucket === bucket).map((o) => o.path);
        for (let i = 0; i < list.length; i += 100) {
          const { data, error } = await admin.storage.from(bucket).remove(list.slice(i, i + 100));
          if (error) throw new Error(`${bucket}: ${error.message}`);
          deleted += data?.length ?? 0;
        }
      }
    }
    // Nur melden, nie löschen; scheitert die Prüfung, läuft das Aufräumen trotzdem
    const inhalt = await inhaltPruefen(alle).catch((e) => {
      console.error('fotos-inhalt', (e as Error).message);
      return null;
    });
    return reply({
      inhalt: inhalt && { geprueft: inhalt.geprueft, fremd: inhalt.fremd.length, fehler: inhalt.fehler },
      geprueft: checked,
      verweise: keep.size,
      verwaist: Object.fromEntries(BUCKETS.map((b) => [b, orphans.filter((o) => o.bucket === b).length])),
      geloescht: deleted,
    });
  } catch (e) {
    console.error('fotos-aufraeumen', (e as Error).message);
    return reply({ error: (e as Error).message }, 500);
  }
});
