// MCP-Server für die eigene KI der Mitglieder (Daria, 2026-11-29: „ich möchte, dass das meine KI machen kann“).
// Claude und ChatGPT binden ihn als eigenen Connector über die Adresse …/functions/v1/ki ein.
//
// Anmeldung: OAuth 2.1 über den OAuth-Server von Supabase Auth (Public Beta). Ohne gültiges Token antwortet der Server
// mit 401 und verweist im Kopf WWW-Authenticate auf …/functions/v1/ki/.well-known/oauth-protected-resource. Dort steht
// Supabase Auth als Anmeldestelle; die Zustimmung gibt die Person auf app.kiezcoins.de/oauth/consent.
// Alle Werkzeuge arbeiten mit dem Token der Person, die Regeln der Datenbank (RLS) gelten wie in der App.
// Weiterposten ruft die Edge Function `weiterposten` mit demselben Token auf, wie die App.
//
// Umfang (Maria Arkadieff, 2026-12-12): alles, was die App beim Posten kann, außer Coins; seit 21.12.2026 auch Aufgaben,
// Termine und Stapel aus Routine und Termine im Schaufenster. Werkzeuge in mcp.ts, Prüfung
// der Eingaben ebenfalls in mcp.ts. Plan: Documentation, kiez-coins/offen/2026-11-29_offen_ki-schnittstelle.md.
//
// Deploy ohne JWT-Prüfung, denn der erste Aufruf kommt ohne Token und braucht den 401 mit Verweis; die Function
// prüft das Token selbst:
//   npx supabase functions deploy ki --no-verify-jwt --project-ref aqxzxpxrshizlaqyjplw
// Notaus: Zeile `ki` in public.notaus.
// SUPABASE_URL und SUPABASE_ANON_KEY stellt Supabase selbst bereit. Keine weiteren Secrets.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { prepareImage } from './bild.ts';
import {
  authenticateHeader,
  capitalizeFirst,
  coordsFromNominatim,
  eventWhen,
  EVENTS_MAX,
  germanDay,
  given,
  handleBatch,
  handleRpc,
  isAppointment,
  isoWeekdayOf,
  isErr,
  parseChallengeInput,
  parseAfterInput,
  parseCrosspostInput,
  parseEditInput,
  parseEventInput,
  parseId,
  parseListCount,
  parsePostId,
  parsePostInput,
  parsePublishInput,
  germanAt,
  parseRiddleInput,
  parseStackName,
  parseTodoEnd,
  parseTodoInput,
  parseUncrosspostInput,
  PAGES_PER_POST,
  postAudience,
  postKind,
  postPreview,
  POST_DAYS,
  privatePhotos,
  protectedResource,
  riddleStats,
  shiftDay,
  splitParts,
  TODO_ENDS,
  todoKindOf,
  todoWhen,
  toolText,
  zoneDate,
  zonedToUtc,
  type Audience,
  type EventRecord,
  type ImageInput,
  type Look,
  type Platform,
  type StackChoice,
  type StickerSpec,
  type TodoRecord,
  type ToolHandler,
} from './mcp.ts';
import { newPhotoPath } from './bildkopf.ts';
import { grenze, regeln, zuViele } from '../_shared/grenze.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const RESOURCE = `${SUPABASE_URL}/functions/v1/ki`;
const METADATA = `${RESOURCE}/.well-known/oauth-protected-resource`;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Expose-Headers': 'WWW-Authenticate',
};
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', ...extra } });

const unauthorized = () =>
  json({ error: 'unauthorized' }, 401, { 'WWW-Authenticate': authenticateHeader(METADATA) });

const postLink = (id: string) => `https://app.kiezcoins.de/challenge/${id}`;
const daysFromNow = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

/** Fehler mit einer Meldung für die Person: handleRpc gibt sie als isError weiter */
const fail = (message: string): never => {
  throw new Error(message);
};

/** Ergebnis von `weiterposten` delete je Plattform als Text. by_hand: Der Beitrag steht noch, die Person löscht ihn dort selbst. */
const deleteResult = (r: { deleted?: boolean; error?: string }) =>
  r.deleted ? 'gelöscht' : r.error === 'by_hand' ? 'nicht gelöscht, das lehnt die Plattform ab; bitte dort selbst löschen' : `Fehler ${r.error}`;

/** Fotos eines gelöschten Posts samt Kommentarbildern in den privaten Speicher, wie die App (`fotos-aufraeumen`) */
async function hidePostPhotos(authorization: string, id: string) {
  await fetch(`${SUPABASE_URL}/functions/v1/fotos-aufraeumen`, {
    method: 'POST',
    headers: { Authorization: authorization, apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ post: id }),
  }).catch(() => undefined);
}

/** Ruft `weiterposten` mit dem Token der Person auf, wie die App */
async function callCrosspost(authorization: string, body: Record<string, unknown>) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/weiterposten`, {
    method: 'POST',
    headers: { Authorization: authorization, apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, answer: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

/** Weiterposten und das Ergebnis als Text zusammenfassen */
async function crosspost(authorization: string, id: string, platforms: Platform[], look: Look | undefined, intro: string) {
  const link = postLink(id);
  const { status, answer } = await callCrosspost(authorization, { action: 'post', challengeId: id, platforms, ...(look ? { look } : {}) });
  const results = answer.results as Record<string, { url?: string; error?: string }> | undefined;
  if (!results) {
    const why = answer.error === 'not_shareable' ? 'Der Post ist nicht veröffentlicht, nicht öffentlich oder nicht Deiner' : (answer.error ?? status);
    return toolText(`${intro} (${link}), Weiterposten ging nicht: ${why}.`, { id, link, crosspost: answer }, true);
  }
  const lines = Object.entries(results).map(([p, r]) => (r.url ? `${p}: ${r.url}` : `${p}: Fehler ${r.error}`));
  return toolText(`${intro}: ${link}\nWeiterposten:\n${lines.join('\n')}`, { id, link, crosspost: results });
}

type Ctx = { db: SupabaseClient; userId: string; authorization: string };

/** Freischaltung wie useFeature in der App; ohne Antwort gilt der Standard „an“ */
async function featureOn(ctx: Ctx, key: string) {
  const { data, error } = await ctx.db.rpc('feature_an', { p_key: key });
  return error || typeof data !== 'boolean' ? true : data;
}

/**
 * Entwurf planen (Migration 20261228000100_geplant_veroeffentlichen.sql). Rahmen und Logo werden jetzt mit den
 * Freischaltungen der Person bestimmt, wie `weiterposten` es beim sofortigen Weiterposten tut, und so gespeichert;
 * der Zeitplaner postet später ohne Anmeldung der Person.
 */
async function schedule(ctx: Ctx, id: string, at: string, platforms: Platform[], wanted: Look | undefined, link: string) {
  const look: Look | null = platforms.length
    ? {
        frame: (wanted?.frame ?? true) && (await featureOn(ctx, 'weiterposten_rahmen')),
        watermark: (wanted?.watermark ?? true) || !(await featureOn(ctx, 'weiterposten_ohne_logo')),
      }
    : null;
  const { error } = await ctx.db.rpc('schedule_challenge', { p_challenge_id: id, p_at: at, p_platforms: platforms, p_look: look });
  if (error) {
    const why = /schedule_challenge/.test(error.message) ? 'Planen ist auf dem Server noch nicht eingerichtet.' : error.message;
    return toolText(`Als Entwurf gespeichert (${link}), Planen ging nicht: ${why}`, { id, link, draft: true }, true);
  }
  const where = platforms.length ? `, danach weiter zu ${platforms.join(', ')}` : '';
  return toolText(`Geplant: erscheint am ${germanAt(at)} Uhr${where}. Bis dahin ein Entwurf: ${link}`, { id, link, draft: true, um: at, platforms });
}

/** Gibt es die Spalte schon (Migration eingespielt)? */
async function hasColumn(ctx: Ctx, column: string) {
  const { error } = await ctx.db.from('challenges').select(column).limit(0);
  return !error;
}

/** Bild laden, als JPEG in den eigenen Ordner legen (öffentlich oder mit `p_` privat) und den Pfad zurückgeben */
/**
 * Foto aus einem eigenen Post holen (bild_aus_post, Maria Arkadieff 12.12.2026). Nur eigene Posts (author_id), gelesen mit
 * dem Zugang der Person: Die Rechteprüfung der Datenbank und des Speichers bleibt maßgeblich, es entsteht kein Weg zu fremden Fotos.
 */
async function postImageBytes(ctx: Ctx, image: { post: string; nr: number }): Promise<Uint8Array> {
  const { data, error } = await ctx.db
    .from('challenges')
    .select('image_path, extra_image_paths, status')
    .eq('id', image.post)
    .eq('author_id', ctx.userId)
    .maybeSingle();
  if (error) return fail(error.message);
  const row = data as { image_path: string | null; extra_image_paths: string[] | null; status: string } | null;
  if (!row || row.status === 'deleted') return fail('bild_aus_post: Diesen Post gibt es nicht unter Deinen Posts.');
  const paths = [row.image_path, ...(row.extra_image_paths ?? [])].filter((p): p is string => !!p);
  if (!paths.length) return fail('bild_aus_post: Dieser Post hat kein Foto.');
  const path = paths[image.nr - 1];
  if (!path) return fail(`bild_aus_post: Der Post hat nur ${paths.length} ${paths.length === 1 ? 'Bild' : 'Bilder'}.`);
  const bucket = path.split('/')[1]?.startsWith('p_') ? 'photos-private' : 'photos';
  const { data: blob, error: loadError } = await ctx.db.storage.from(bucket).download(path);
  if (loadError || !blob) return fail('bild_aus_post: Das Foto ließ sich nicht laden.');
  return new Uint8Array(await blob.arrayBuffer());
}

async function uploadImage(ctx: Ctx, image: ImageInput, isPrivate: boolean, uploaded: string[]): Promise<string> {
  const bytes = await prepareImage('post' in image ? { bytes: await postImageBytes(ctx, image) } : image);
  const path = newPhotoPath(ctx.userId, isPrivate);
  const bucket = isPrivate ? 'photos-private' : 'photos';
  const { error } = await ctx.db.storage.from(bucket).upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
  if (error) fail(`Das Bild ließ sich nicht speichern: ${error.message}`);
  uploaded.push(path);
  return path;
}

/** Fotos wieder löschen, wenn der Post nicht entstand. Fehler egal: `fotos-aufraeumen` räumt Waisen täglich weg. */
async function removeImages(ctx: Ctx, paths: string[]) {
  for (const path of paths) {
    await ctx.db.storage.from(path.split('/')[1]?.startsWith('p_') ? 'photos-private' : 'photos').remove([path]).catch(() => {});
  }
}

/**
 * Punkt zum Ort, wie die App ihn beim Anlegen mitschickt (Maria Arkadieff, 12.12.2026, Prüfung der Schnittstelle):
 * Ohne Punkt zeigt der Kiez-Feed einen Post allen, auch weit weg, und sortiert ihn ans Ende. Eine Anfrage an
 * Nominatim mit Kennung, wie dessen Regeln es verlangen, bei Fehler ein zweiter Versuch. `undefined`, wenn beides
 * scheitert; dann greift `lastCoords`.
 */
async function placeCoords(place: string): Promise<{ lat: number; lng: number } | undefined> {
  if (!place || place === 'Kiez') return undefined;
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=de&q=${encodeURIComponent(place)}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'KiezCoins-KI (kiezcoins.de)' }, signal: AbortSignal.timeout(5000) });
      if (res.ok) return coordsFromNominatim(await res.json()) ?? undefined;
    } catch {
      // Zeitlimit oder Netz: noch einmal versuchen
    }
  }
  return undefined;
}

/**
 * Rückfall, wenn Nominatim nicht antwortet (2026-12-23: Hiroshige-Post stand ohne Punkt ganz unten im Kiez-Feed):
 * der Punkt des letzten eigenen Posts am selben Ort.
 */
async function lastCoords(ctx: Ctx, place: string): Promise<{ lat: number; lng: number } | undefined> {
  if (!place || place === 'Kiez') return undefined;
  const { data } = await ctx.db
    .from('challenges')
    .select('lat, lng')
    .eq('author_id', ctx.userId)
    .eq('location', place)
    .not('lat', 'is', null)
    .not('lng', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const row = data as { lat: number; lng: number } | null;
  return row ? { lat: row.lat, lng: row.lng } : undefined;
}

/** Darf die Gruppe gerade im Schaufenster posten? Schalter `schaufenster` und `schaufenster_posten` wie in der App */
async function showcasePostingOn(ctx: Ctx, groupId: string) {
  const [online, posting] = await Promise.all(
    ['schaufenster', 'schaufenster_posten'].map((key) => ctx.db.rpc('gruppen_feature', { p_key: key, p_group_id: groupId })),
  );
  return online.data !== false && posting.data !== false;
}

/** Sticker-Angaben in die Form der Datenbank: Pfad statt ID, nur eigene Sticker (der Trigger prüft das noch einmal) */
async function resolveStickers(ctx: Ctx, specs: StickerSpec[] | null) {
  if (!specs) return null;
  if (!(await featureOn(ctx, 'sticker'))) fail('Eigene Sticker sind für Dich gerade nicht freigeschaltet.');
  const { data, error } = await ctx.db.from('stickers').select('id, path');
  if (error) fail(error.message);
  const own = (data ?? []) as { id: string; path: string }[];
  return specs.map((s) => {
    const hit = own.find((o) => o.id === s.ref || o.path === s.ref);
    if (!hit) fail(`Den Sticker ${s.ref} gibt es nicht unter Deinen Stickern (list_stickers).`);
    return { path: hit!.path, x: s.x, y: s.y, s: s.s, r: s.r };
  });
}

type Target = { fields: Record<string, unknown>; privatePhotos: boolean; location: string };

/**
 * Publikum in Spalten der Zeile, mit Prüfung wie in der App: Gruppe nur als Mitglied, Schaufenster nur mit Recht zu
 * posten (can_post_showcase). Fotos im Schaufenster liegen privat, wenn es nicht „Demokratisch“ ist.
 */
async function resolveAudience(ctx: Ctx, a: Audience, location: string | null): Promise<Target> {
  const veryPrivate = a.veryPrivate ? { very_private: true } : {};
  if (a.kind === 'gruppe') {
    const { data } = await ctx.db.from('group_members').select('group_id').eq('group_id', a.groupId!).eq('user_id', ctx.userId).maybeSingle();
    if (!data) fail('In dieser Gruppe bist Du nicht (list_audiences).');
    return { fields: { group_id: a.groupId, ...veryPrivate }, privatePhotos: true, location: location ?? '' };
  }
  if (a.kind === 'schaufenster') {
    const { data: allowed } = await ctx.db.rpc('can_post_showcase', { p_showcase: a.showcaseId });
    if (allowed !== true) fail('In diesem Schaufenster darfst Du nicht posten (list_audiences).');
    const { data } = await ctx.db.from('showcases').select('name, address, kiez, visibility, group_id').eq('id', a.showcaseId!).maybeSingle();
    const s = data as { name: string; address: string | null; kiez: string | null; visibility: string; group_id: string } | null;
    if (!s) fail('Dieses Schaufenster gibt es nicht.');
    if (!(await showcasePostingOn(ctx, s!.group_id))) fail('Posten ist in diesem Schaufenster gerade ausgeschaltet.');
    return {
      fields: { showcase_id: a.showcaseId, ...(a.inGroup ? { in_group: true } : {}) },
      privatePhotos: s!.visibility !== 'public',
      location: location ?? (s!.address || s!.kiez || s!.name),
    };
  }
  let place = location;
  if (!place) {
    const { data } = await ctx.db.from('profiles').select('kiez').eq('id', ctx.userId).maybeSingle();
    place = ((data as { kiez?: string | null } | null)?.kiez ?? '').trim() || 'Kiez';
  }
  const audience = a.kind === 'privat' ? { visibility: 'private' } : a.kind === 'kiez' ? { local_only: true } : {};
  const coords = (await placeCoords(place)) ?? (await lastCoords(ctx, place)) ?? {};
  return { fields: { ...audience, ...veryPrivate, ...coords }, privatePhotos: privatePhotos(a), location: place };
}

async function insertRow(ctx: Ctx, row: Record<string, unknown>): Promise<string> {
  const { data, error } = await ctx.db.from('challenges').insert({ author_id: ctx.userId, ...row }).select('id').single();
  if (error) fail(error.message);
  return (data as { id: string }).id;
}

// ---------------------------------------------------------------------------
// Routine und Schaufenster-Termine (Maria Arkadieff, 21.12.2026). Wie packages/daten/data/reminders.ts, stacks.ts und showcase.ts.
// ---------------------------------------------------------------------------

const TODO_COLUMNS = 'id, want, description, per_week, preferred_day, weekdays, on_date, at_time, until_time, required, place, phone, link, stack_id, created_at';
type TodoDbRow = TodoRecord & { id: string; created_at: string };

/** Routine wie useRoutineAvailable: Feature `routine` */
async function routineOn(ctx: Ctx) {
  if (!(await featureOn(ctx, 'routine'))) fail('Routine ist für Dich gerade nicht freigeschaltet.');
}

/** Offene eigene Aufgabe (RLS: nur eigene) */
async function loadTodo(ctx: Ctx, id: string): Promise<TodoDbRow> {
  const { data, error } = await ctx.db.from('reminders').select(TODO_COLUMNS).eq('id', id).is('archived_at', null).maybeSingle();
  if (error) fail(error.message);
  if (!data) fail('Diese Aufgabe gibt es nicht unter Deinen offenen Aufgaben (list_todos).');
  return data as unknown as TodoDbRow;
}

/** Stapel auflösen: vorhandenen prüfen oder neuen anlegen (wie stackIdOf). `created`: zum Aufräumen, wenn danach etwas scheitert. */
async function resolveStack(ctx: Ctx, stack: StackChoice): Promise<{ stackId: string | null | undefined; name?: string; created?: string }> {
  if (stack === undefined || stack === null) return { stackId: stack };
  if ('id' in stack) {
    const { data } = await ctx.db.from('reminder_stacks').select('id, name').eq('id', stack.id).maybeSingle();
    if (!data) fail('Diesen Stapel gibt es nicht unter Deinen Stapeln (list_todos).');
    return { stackId: stack.id, name: (data as { name: string }).name };
  }
  const { data, error } = await ctx.db.from('reminder_stacks').insert({ name: stack.name }).select('id').single();
  if (error) fail(error.message);
  const id = (data as { id: string }).id;
  return { stackId: id, name: stack.name, created: id };
}

/** Schaufenster, in denen die Person gerade posten darf (Recht und Schalter wie in der App) */
async function postableShowcases(ctx: Ctx) {
  const { data: members, error } = await ctx.db.from('group_members').select('group_id').eq('user_id', ctx.userId);
  if (error) fail(error.message);
  const ids = ((members ?? []) as { group_id: string }[]).map((m) => m.group_id);
  if (!ids.length) return [];
  const { data: showcases } = await ctx.db.from('showcases').select('id, name, group_id, visibility').in('group_id', ids);
  const own = await Promise.all(
    ((showcases ?? []) as { id: string; name: string; group_id: string; visibility: string }[]).map(async (s) => {
      const { data } = await ctx.db.rpc('can_post_showcase', { p_showcase: s.id });
      return data === true && (await showcasePostingOn(ctx, s.group_id)) ? s : null;
    }),
  );
  return own.filter((x): x is NonNullable<typeof x> => !!x);
}

/** Ein Schaufenster, in dem die Person Termine anlegen und ändern darf (RLS: can_post_showcase / may_post_showcase) */
async function showcaseForEvents(ctx: Ctx, showcaseId: string) {
  const { data: allowed } = await ctx.db.rpc('can_post_showcase', { p_showcase: showcaseId });
  if (allowed !== true) fail('In diesem Schaufenster darfst Du keine Termine anlegen oder ändern (list_audiences).');
  const { data } = await ctx.db.from('showcases').select('id, name, group_id, visibility').eq('id', showcaseId).maybeSingle();
  const s = data as { id: string; name: string; group_id: string; visibility: string } | null;
  if (!s) return fail('Dieses Schaufenster gibt es nicht.');
  if (!(await showcasePostingOn(ctx, s.group_id))) fail('Posten ist in diesem Schaufenster gerade ausgeschaltet.');
  return s;
}

const EVENT_COLUMNS = 'id, showcase_id, title, body, location, starts_at, ends_at, cancelled_at, image_path';
type EventDbRow = EventRecord & { id: string; showcase_id: string; cancelled_at: string | null; image_path: string | null };

async function loadEventRow(ctx: Ctx, id: string): Promise<EventDbRow> {
  const { data, error } = await ctx.db.from('showcase_events').select(EVENT_COLUMNS).eq('id', id).maybeSingle();
  if (error) fail(error.message);
  if (!data) fail('Diesen Termin gibt es nicht (list_events).');
  return data as unknown as EventDbRow;
}

const showcaseLink = (id: string) => `https://app.kiezcoins.de/schaufenster/${id}`;

/** Termin weiterposten wie crosspostEvent in der App; exklusive Schaufenster nur nach Telegram (prüft `weiterposten`) */
async function crosspostEvent(ctx: Ctx, eventId: string, platforms: Platform[], look: Look | undefined, intro: string) {
  if (!(await featureOn(ctx, 'weiterposten'))) return toolText(`${intro}. Weiterposten ist für Dich gerade nicht freigeschaltet.`, { id: eventId }, true);
  const { status, answer } = await callCrosspost(ctx.authorization, { action: 'post_event', eventId, platforms, ...(look ? { look } : {}) });
  const results = answer.results as Record<string, { url?: string; error?: string }> | undefined;
  if (!results) {
    const why = answer.error === 'not_shareable' ? 'Das Schaufenster ist nicht öffentlich online' : (answer.error ?? status);
    return toolText(`${intro}, Weiterposten ging nicht: ${why}.`, { id: eventId, crosspost: answer }, true);
  }
  const lines = Object.entries(results).map(([p, r]) =>
    r.url ? `${p}: ${r.url}` : `${p}: ${r.error === 'exclusive' ? 'aus exklusiven Schaufenstern nur Telegram' : `Fehler ${r.error}`}`,
  );
  return toolText(`${intro}.\nWeiterposten:\n${lines.join('\n')}`, { id: eventId, crosspost: results });
}

function tools(ctx: Ctx): Record<string, ToolHandler> {
  const { db, userId, authorization } = ctx;
  return {
    list_platforms: async () => {
      const { data, error } = await db.from('crosspost_accounts').select('platform, handle, instance');
      if (error) fail(error.message);
      const rows = (data ?? []) as { platform: string; handle: string | null; instance: string | null }[];
      if (!rows.length) return toolText('Keine Plattform verbunden. Verbinden geht in KiezCoins unter Funktionen › Weiterposten.', { platforms: [] });
      const list = rows.map((r) => `${r.platform}${r.handle ? ` (${r.handle})` : ''}`).join(', ');
      return toolText(`Verbunden: ${list}.`, { platforms: rows });
    },

    list_audiences: async () => {
      const { data: members, error } = await db.from('group_members').select('group_id').eq('user_id', userId);
      if (error) fail(error.message);
      const ids = ((members ?? []) as { group_id: string }[]).map((m) => m.group_id);
      const [{ data: groups }, s] = await Promise.all([
        ids.length ? db.from('groups').select('id, name').in('id', ids) : Promise.resolve({ data: [] }),
        postableShowcases(ctx),
      ]);
      const keys = ['raetsel', 'sticker', 'schaufenster', 'routine', 'weiterposten', 'weiterposten_rahmen', 'weiterposten_ohne_logo'];
      const features = Object.fromEntries(await Promise.all(keys.map(async (k) => [k, await featureOn(ctx, k)] as const)));
      const g = (groups ?? []) as { id: string; name: string }[];
      const lines = [
        'Immer: ueberall, kiez, privat.',
        g.length ? `Gruppen:\n${g.map((x) => `${x.id} · ${x.name}`).join('\n')}` : 'Keine Gruppen.',
        s.length ? `Schaufenster:\n${s.map((x) => `${x.id} · ${x.name}`).join('\n')}` : 'Kein Schaufenster, in dem Du posten darfst.',
        `Funktionen: ${Object.entries(features).map(([k, v]) => `${k} ${v ? 'an' : 'aus'}`).join(', ')}.`,
      ];
      return toolText(lines.join('\n'), {
        gruppen: g,
        schaufenster: s.map((x) => ({ id: x.id, name: x.name, gruppe_id: x.group_id, stufe: x.visibility })),
        funktionen: features,
      });
    },

    list_stickers: async () => {
      const [{ data: collections, error }, { data: stickers }] = await Promise.all([
        db.from('sticker_collections').select('id, name').order('created_at'),
        db.from('stickers').select('id, collection_id, path').order('created_at'),
      ]);
      if (error) fail(error.message);
      const all = (stickers ?? []) as { id: string; collection_id: string; path: string }[];
      if (!all.length) return toolText('Noch keine eigenen Sticker. Hochladen geht in KiezCoins unter Dein Konto › Sticker.', { kollektionen: [] });
      const { data: signed } = await db.storage.from('stickers').createSignedUrls(all.map((s) => s.path), 3600);
      const urls = new Map(((signed ?? []) as { path: string | null; signedUrl: string }[]).map((x) => [x.path, x.signedUrl]));
      const list = ((collections ?? []) as { id: string; name: string }[]).map((c) => ({
        id: c.id,
        name: c.name,
        sticker: all.filter((s) => s.collection_id === c.id).map((s) => ({ id: s.id, pfad: s.path, ansehen: urls.get(s.path) ?? null })),
      }));
      const lines = list.map((c) => `${c.name}:\n${c.sticker.map((s) => `${s.id}${s.ansehen ? ` · ${s.ansehen}` : ''}`).join('\n')}`);
      return toolText(lines.join('\n\n'), { kollektionen: list });
    },

    create_post: async (args) => {
      const input = parsePostInput(args);
      if (isErr(input)) return toolText(input.error, undefined, true);
      const target = await resolveAudience(ctx, input.audience, input.location);
      const stickers = await resolveStickers(ctx, input.stickers);
      const uploaded: string[] = [];
      try {
        const [imagePath, ...extraPaths] = input.image
          ? await Promise.all([input.image, ...input.extras].map((img) => uploadImage(ctx, img, target.privatePhotos, uploaded)))
          : [null];
        const base = {
          type: 'photo',
          title: input.title,
          body: input.body,
          location: target.location,
          deadline: daysFromNow(POST_DAYS),
          ...target.fields,
          ...(input.draft ? { status: 'draft' } : {}),
        };
        let id: string;
        if (imagePath) {
          id = await insertRow(ctx, {
            ...base,
            image_path: imagePath,
            ...(extraPaths.length ? { extra_image_paths: extraPaths } : {}),
            ...(input.photoText ? { photo_text: input.photoText.text, photo_text_x: input.photoText.x, photo_text_y: input.photoText.y } : {}),
            ...(stickers ? { stickers } : {}),
          });
        } else {
          // Langer Text: mehrere Posts, vom letzten zum ersten, damit jeder Teil den nächsten kennt (createInParts)
          const parts = input.pages.length > PAGES_PER_POST ? splitParts(input.pages) : [input.pages];
          let next: string | null = null;
          for (let i = parts.length - 1; i >= 0; i--) {
            next = await insertRow(ctx, {
              ...base,
              pages: parts[i],
              sheet_font: input.sheetFont,
              ...(parts.length > 1 ? { series_part: i + 1, series_count: parts.length, next_part_id: next } : {}),
            });
          }
          id = next!;
        }
        const link = postLink(id);
        const what = imagePath ? 'Bild-Post' : input.pages.length > PAGES_PER_POST ? `Text in ${Math.ceil(input.pages.length / PAGES_PER_POST)} Teilen` : 'Post';
        if (input.at) return schedule(ctx, id, input.at, input.platforms, input.look, link);
        if (input.draft) return toolText(`Entwurf gespeichert. Veröffentlichen mit publish_draft oder in KiezCoins: ${link}`, { id, link, draft: true });
        if (!input.platforms.length) return toolText(`${what} ist veröffentlicht: ${link}`, { id, link });
        return crosspost(authorization, id, input.platforms, input.look, `${what} ist veröffentlicht`);
      } catch (e) {
        await removeImages(ctx, uploaded);
        throw e;
      }
    },

    create_riddle: async (args) => {
      const input = parseRiddleInput(args);
      if (isErr(input)) return toolText(input.error, undefined, true);
      if (!(await featureOn(ctx, 'raetsel'))) return toolText('Rätsel sind für Dich gerade nicht freigeschaltet.', undefined, true);
      // Gestaltung und Bild an der Frage kommen mit der Migration aus PR #963. Vorher bleiben Sticker der Belohnung
      // beim Veröffentlichen im Post stehen und wären für alle sichtbar: dann lieber gar nicht.
      const designed = !!(input.questionFont || input.questionStickers || input.rewardStickers);
      if (designed && !(await hasColumn(ctx, 'riddle_question_stickers'))) {
        return toolText('Schrift und Sticker am Rätsel kommen mit dem nächsten Update der Datenbank. Bis dahin ohne.', undefined, true);
      }
      if (input.questionImage && !(await hasColumn(ctx, 'riddle_question_image_path'))) {
        return toolText('Ein Bild an der Frage kommt mit dem nächsten Update der Datenbank. Bis dahin ohne.', undefined, true);
      }
      const target = await resolveAudience(ctx, input.audience, input.location);
      const [questionStickers, rewardStickers] = await Promise.all([
        resolveStickers(ctx, input.questionStickers),
        resolveStickers(ctx, input.rewardStickers),
      ]);
      const uploaded: string[] = [];
      try {
        // Fotos eines Rätsels nie im öffentlichen Speicher (can_read_private_photo)
        const [imagePath, questionImagePath] = await Promise.all([
          input.image ? uploadImage(ctx, input.image, true, uploaded) : null,
          input.questionImage ? uploadImage(ctx, input.questionImage, true, uploaded) : null,
        ]);
        const until = daysFromNow(POST_DAYS);
        // Wie das Formular der App: ohne Titel, Belohnung mit Bild = Foto und Text darunter, sonst Blätter. Erst
        // Entwurf, dann publish_challenge: Es zieht Belohnung, Sticker und Lösungen in derselben Transaktion in
        // `riddles` um, so stehen sie nie in einem sichtbaren Post.
        const id = await insertRow(ctx, {
          type: 'photo',
          title: '',
          body: imagePath ? input.rewardText : '',
          location: target.location,
          ...target.fields,
          ...(imagePath ? { image_path: imagePath } : { pages: input.rewardPages, sheet_font: input.rewardFont }),
          ...(rewardStickers ? { stickers: rewardStickers } : {}),
          deadline: until,
          status: 'draft',
          riddle_question: input.question,
          riddle_answers: input.answers,
          ...(input.questionFont ? { riddle_question_font: input.questionFont } : {}),
          ...(questionStickers ? { riddle_question_stickers: questionStickers } : {}),
          ...(questionImagePath ? { riddle_question_image_path: questionImagePath } : {}),
        });
        uploaded.length = 0;
        const link = postLink(id);
        const facts = { id, link, frage: input.question, loesungen: input.answers };
        if (input.draft) return toolText(`Rätsel als Entwurf gespeichert. Veröffentlichen mit publish_draft oder in KiezCoins: ${link}`, { ...facts, draft: true });
        const { error } = await db.rpc('publish_challenge', { p_challenge_id: id, p_deadline: until });
        if (error) {
          return toolText(`Das Rätsel ist als Entwurf gespeichert, Veröffentlichen ging nicht: ${error.message} ${link}`, { ...facts, draft: true }, true);
        }
        return toolText(`Rätsel ist veröffentlicht: ${link}`, facts);
      } catch (e) {
        await removeImages(ctx, uploaded);
        throw e;
      }
    },

    create_challenge: async (args) => {
      const input = parseChallengeInput(args);
      if (isErr(input)) return toolText(input.error, undefined, true);
      const target = await resolveAudience(ctx, input.audience, input.kind === 'we' ? input.location : null);
      const uploaded: string[] = [];
      try {
        const imagePath = input.image ? await uploadImage(ctx, input.image, target.privatePhotos, uploaded) : null;
        if (input.kind === 'me') {
          // Wie startBeforeAfter in der App: Entwurf mit Vorher, Publikum setzen, gleich offen im Feed
          const { data, error } = await db.rpc('start_before_after', {
            p_group_id: input.audience.groupId,
            p_title: input.title,
            p_before_text: input.text,
            p_image_before_path: imagePath,
          });
          if (error) fail(error.message);
          const id = data as string;
          uploaded.length = 0;
          // Nur Publikum: Spaltenrechte am Entwurf gelten für Sichtbarkeit, nicht für den Punkt
          const { group_id: _group, lat: _lat, lng: _lng, ...audience } = target.fields;
          if (Object.keys(audience).length) {
            const { error: e2 } = await db.from('challenges').update(audience).eq('id', id).eq('status', 'draft');
            if (e2) fail(e2.message);
          }
          const { error: e3 } = await db.rpc('open_before_after', { p_challenge_id: id });
          if (e3) fail(e3.message);
          return toolText(`Me-Challenge ist veröffentlicht. Das Nachher fügst Du in KiezCoins hinzu: ${postLink(id)}`, { id, link: postLink(id) });
        }
        const id = await insertRow(ctx, {
          type: 'individual',
          title: input.title,
          body: input.text,
          location: target.location,
          ...target.fields,
          image_path: imagePath,
          ...(input.edensteine ? { edensteine: input.edensteine } : {}),
          ...(input.people > 1 || input.joinMode !== 'open' ? { max_participants: input.people, join_mode: input.joinMode } : {}),
          deadline: daysFromNow(input.days),
          ...(input.draft ? { status: 'draft' } : {}),
        });
        uploaded.length = 0;
        const link = postLink(id);
        if (input.draft) return toolText(`We-Challenge als Entwurf gespeichert. Veröffentlichen mit publish_draft oder in KiezCoins: ${link}`, { id, link, draft: true });
        if (!input.platforms.length) return toolText(`We-Challenge ist veröffentlicht: ${link}`, { id, link });
        return crosspost(authorization, id, input.platforms, input.look, 'We-Challenge ist veröffentlicht');
      } catch (e) {
        await removeImages(ctx, uploaded);
        throw e;
      }
    },

    list_posts: async (args) => {
      const { data, error } = await db
        .from('challenges')
        .select('id, type, title, body, pages, image_path, extra_image_paths, riddle_question, status, visibility, local_only, group_id, showcase_id, very_private, created_at')
        .eq('author_id', userId)
        .neq('status', 'deleted')
        .order('created_at', { ascending: false })
        .limit(parseListCount(args.anzahl));
      if (error) fail(error.message);
      const rows = (data ?? []) as {
        id: string;
        type: string;
        title: string | null;
        body: string | null;
        pages: unknown;
        image_path: string | null;
        extra_image_paths: string[] | null;
        riddle_question: string | null;
        status: string;
        visibility: string | null;
        local_only: boolean | null;
        group_id: string | null;
        showcase_id: string | null;
        very_private: boolean | null;
        created_at: string;
      }[];
      if (!rows.length) return toolText('Noch keine Posts.', { posts: [] });
      const { data: sent } = await db
        .from('crosspost_posts')
        .select('challenge_id, platform, status, url')
        .in('challenge_id', rows.map((r) => r.id));
      const done = (sent ?? []) as { challenge_id: string; platform: string; status: string; url: string | null }[];
      // Geplante Entwürfe (Migration 20261228000100); vorher gibt es die Spalten nicht, dann eben ohne
      const drafts = rows.filter((r) => r.status === 'draft').map((r) => r.id);
      const { data: planned } = drafts.length
        ? await db.from('challenges').select('id, publish_at, publish_platforms, publish_error').in('id', drafts)
        : { data: [] };
      const plans = new Map(
        ((planned ?? []) as { id: string; publish_at: string | null; publish_platforms: string[] | null; publish_error: string | null }[]).map((p) => [p.id, p]),
      );
      // Rätsel: Lösende und falsche Versuche aus den Kommentaren (falsch geraten = normaler Kommentar)
      const riddleIds = rows.filter((r) => r.riddle_question).map((r) => r.id);
      const { data: notes } = riddleIds.length
        ? await db.from('comments').select('challenge_id, riddle_solved').in('challenge_id', riddleIds)
        : { data: [] };
      const comments = (notes ?? []) as { challenge_id: string; riddle_solved: boolean | null }[];
      const posts = rows.map((r) => ({
        id: r.id,
        link: postLink(r.id),
        art: postKind(r),
        publikum: postAudience(r),
        titel: (r.title ?? '').trim(),
        text: postPreview(r.body, r.pages, r.riddle_question),
        status: r.status,
        angelegt: r.created_at,
        // Für bild_aus_post: wie viele Bilder der Post hat
        bilder: (r.image_path ? 1 : 0) + (r.extra_image_paths?.length ?? 0),
        weitergepostet: done.filter((d) => d.challenge_id === r.id && d.status === 'ok').map((d) => ({ plattform: d.platform, url: d.url })),
        ...(r.riddle_question ? { raetsel: riddleStats(comments.filter((c) => c.challenge_id === r.id)) } : {}),
        ...(plans.get(r.id)?.publish_at ? { geplant: { um: plans.get(r.id)!.publish_at!, weiterposten: plans.get(r.id)!.publish_platforms ?? [] } } : {}),
        ...(plans.get(r.id)?.publish_error ? { planen_fehler: plans.get(r.id)!.publish_error! } : {}),
      }));
      const lines = posts.map(
        (p) =>
          `${p.id} · ${p.angelegt.slice(0, 10)} · ${p.art} · ${p.publikum} · ${p.status} · ${p.titel || p.text || '(ohne Text)'}` +
          (p.bilder ? ` · ${p.bilder} ${p.bilder === 1 ? 'Bild' : 'Bilder'}` : '') +
          (p.raetsel ? ` · gelöst von ${p.raetsel.geloest}, falsche Versuche ${p.raetsel.versuche}` : '') +
          (p.weitergepostet.length ? ` · weitergepostet: ${p.weitergepostet.map((w) => w.plattform).join(', ')}` : '') +
          (p.geplant ? ` · geplant für ${germanAt(p.geplant.um)}${p.geplant.weiterposten.length ? `, weiter zu ${p.geplant.weiterposten.join(', ')}` : ''}` : '') +
          (p.planen_fehler ? ` · geplantes Veröffentlichen ging nicht: ${p.planen_fehler}` : ''),
      );
      return toolText(lines.join('\n'), { posts });
    },

    publish_draft: async (args) => {
      const input = parsePublishInput(args);
      if (isErr(input)) return toolText(input.error, undefined, true);
      const { data, error } = await db.from('challenges').select('id, type, status, author_id, pages, riddle_question').eq('id', input.id).maybeSingle();
      if (error) fail(error.message);
      const post = data as { id: string; type: string; status: string; author_id: string; pages: string[] | null; riddle_question: string | null } | null;
      if (!post || post.author_id !== userId) return toolText('Diesen Post gibt es nicht, oder er ist nicht Deiner.', undefined, true);
      if (post.status !== 'draft') return toolText('Der Post ist kein Entwurf.', undefined, true);
      if (post.type === 'before_after') return toolText('Me-Challenges veröffentlichst Du in KiezCoins.', undefined, true);
      // Lange Texte verteilt die App beim Veröffentlichen auf mehrere Posts; das bleibt in der App
      if ((post.pages?.length ?? 0) > PAGES_PER_POST) return toolText('Dieser Entwurf hat mehr als 10 Blätter. Veröffentlichen geht in KiezCoins.', undefined, true);
      if (post.type !== 'individual' && input.days !== null) return toolText('frist_tage gilt nur für We-Challenges.', undefined, true);
      if (input.at) return schedule(ctx, post.id, input.at, input.platforms, input.look, postLink(post.id));
      const days = post.type === 'individual' ? (input.days ?? 7) : POST_DAYS;
      const { error: e2 } = await db.rpc('publish_challenge', { p_challenge_id: post.id, p_deadline: daysFromNow(days) });
      if (e2) return toolText(`Veröffentlichen ging nicht: ${e2.message}`, undefined, true);
      const link = postLink(post.id);
      if (!input.platforms.length) return toolText(`Ist veröffentlicht: ${link}`, { id: post.id, link });
      if (post.riddle_question) return toolText(`Ist veröffentlicht (${link}). Rätsel gehen nicht auf andere Plattformen weiter.`, { id: post.id, link }, true);
      return crosspost(authorization, post.id, input.platforms, input.look, 'Ist veröffentlicht');
    },

    unschedule_draft: async (args) => {
      const id = parsePostId(args.post_id);
      if (isErr(id)) return toolText(id.error, undefined, true);
      const { error } = await db.rpc('schedule_challenge', { p_challenge_id: id, p_at: null });
      if (error) return toolText(error.message, undefined, true);
      return toolText(`Planung zurückgenommen. Der Entwurf bleibt: ${postLink(id)}`, { id });
    },

    edit_post: async (args) => {
      const input = parseEditInput(args);
      if (isErr(input)) return toolText(input.error, undefined, true);
      const { data, error } = await db
        .from('challenges')
        .select(
          'id, author_id, status, type, title, body, location, deadline, edensteine, bounty_amount, pages, image_path, ' +
            'riddle_question, group_id, showcase_id, assignee_id',
        )
        .eq('id', input.id)
        .maybeSingle();
      if (error) fail(error.message);
      const post = data as {
        id: string;
        author_id: string;
        status: string;
        type: string;
        title: string | null;
        body: string | null;
        location: string | null;
        deadline: string;
        edensteine: number | null;
        bounty_amount: number | null;
        pages: string[] | null;
        image_path: string | null;
        riddle_question: string | null;
        group_id: string | null;
        showcase_id: string | null;
        assignee_id: string | null;
      } | null;
      if (!post || post.author_id !== userId) return toolText('Diesen Post gibt es nicht, oder er ist nicht Deiner.', undefined, true);
      // Wie die App: kein Stift beim Rätsel (Bearbeiten schriebe den Inhalt zurück in den Post)
      if (post.riddle_question) return toolText('Rätsel lassen sich nicht bearbeiten. Löschen und neu anlegen geht.', undefined, true);
      if (post.type === 'before_after') return toolText('Me-Challenges bearbeitest Du in KiezCoins; das Nachher geht mit add_after.', undefined, true);
      // Coins bleiben in der App (Maria Arkadieff, 12.12.2026)
      if ((post.bounty_amount ?? 0) > 0) return toolText('Dieser Post hat Coins. Bearbeiten geht in KiezCoins.', undefined, true);
      if (post.status !== 'open' || post.assignee_id) {
        return toolText('Bearbeiten geht bei veröffentlichten Posts, die niemand angenommen hat. Entwürfe: löschen und neu anlegen.', undefined, true);
      }
      if (input.pages && !post.pages) return toolText('Blätter gibt es nur bei Text-Posts.', undefined, true);
      if (input.audience && (post.group_id || post.showcase_id)) return toolText('Publikum ändern geht nicht in Gruppen und Schaufenstern.', undefined, true);
      // Die App zieht beim Wechsel die Fotos in den passenden Speicher um; das bleibt bei ihr
      if (input.audience && post.image_path) return toolText('Bei Posts mit Bild änderst Du das Publikum in KiezCoins.', undefined, true);
      const changed: string[] = [];
      if (input.title !== null || input.body !== null || input.location !== null) {
        const { error: e2 } = await db.rpc('edit_open_challenge', {
          p_challenge_id: post.id,
          p_title: input.title ?? post.title ?? '',
          p_body: input.body ?? post.body ?? '',
          p_location: input.location ?? post.location ?? '',
          p_bounty_amount: post.bounty_amount,
          p_deadline: post.deadline,
          p_edensteine: post.edensteine,
        });
        if (e2) return toolText(`Ändern ging nicht: ${e2.message}`, undefined, true);
        changed.push('Text');
      }
      if (input.pages) {
        const { error: e3 } = await db.rpc('set_challenge_pages', { p_challenge_id: post.id, p_pages: input.pages, p_font: input.sheetFont });
        if (e3) return toolText(`Blätter ändern ging nicht: ${e3.message}`, undefined, true);
        changed.push('Blätter');
      }
      if (input.audience) {
        const { error: e4 } = await db.rpc('set_challenge_audience', {
          p_challenge_id: post.id,
          p_private: input.audience === 'privat',
          p_local_only: input.audience === 'kiez',
        });
        if (e4) return toolText(`Publikum ändern ging nicht: ${e4.message}`, undefined, true);
        changed.push('Publikum');
      }
      const link = postLink(post.id);
      return toolText(`Geändert (${changed.join(', ')}): ${link}`, { id: post.id, link, geaendert: changed });
    },

    add_after: async (args) => {
      const input = parseAfterInput(args);
      if (isErr(input)) return toolText(input.error, undefined, true);
      const { data, error } = await db
        .from('challenges')
        .select('id, author_id, type, status, finished_at, visibility, group_id, very_private')
        .eq('id', input.id)
        .maybeSingle();
      if (error) fail(error.message);
      const post = data as {
        id: string;
        author_id: string;
        type: string;
        status: string;
        finished_at: string | null;
        visibility: string | null;
        group_id: string | null;
        very_private: boolean | null;
      } | null;
      if (!post || post.author_id !== userId) return toolText('Diesen Post gibt es nicht, oder er ist nicht Deiner.', undefined, true);
      if (post.type !== 'before_after') return toolText('Ein Nachher gibt es nur bei Me-Challenges.', undefined, true);
      if (post.finished_at || (post.status !== 'open' && post.status !== 'draft')) return toolText('Diese Me-Challenge ist schon fertig.', undefined, true);
      const uploaded: string[] = [];
      try {
        // Wie isPrivateChallenge in der App: privat, Gruppe oder sehr privat
        const isPrivate = post.visibility === 'private' || !!post.group_id || !!post.very_private;
        const afterPath = input.image ? await uploadImage(ctx, input.image, isPrivate, uploaded) : null;
        const { error: e2 } = await db.rpc('update_before_after', {
          p_challenge_id: post.id,
          p_after_text: input.text || null,
          p_image_after_path: afterPath,
        });
        if (e2) fail(e2.message);
        uploaded.length = 0;
        // „Posten“ wie in der App: Die Datenbank setzt Vorher und Nachher zusammen
        const { error: e3 } = await db.rpc('finish_before_after', { p_challenge_id: post.id });
        if (e3) return toolText(`Das Nachher ist gespeichert, Posten ging nicht: ${e3.message} ${postLink(post.id)}`, { id: post.id }, true);
        return toolText(`Nachher ist gepostet: ${postLink(post.id)}`, { id: post.id, link: postLink(post.id) });
      } catch (e) {
        await removeImages(ctx, uploaded);
        throw e;
      }
    },

    crosspost_post: async (args) => {
      const input = parseCrosspostInput(args);
      if (isErr(input)) return toolText(input.error, undefined, true);
      const { data, error } = await db.from('challenges').select('id, status, author_id, riddle_question').eq('id', input.id).maybeSingle();
      if (error) fail(error.message);
      const post = data as { id: string; status: string; author_id: string; riddle_question: string | null } | null;
      if (!post || post.author_id !== userId) return toolText('Diesen Post gibt es nicht, oder er ist nicht Deiner.', undefined, true);
      // Wie in der App: Draußen gäbe es nur die Frage, ohne Weg zur Lösung
      if (post.riddle_question) return toolText('Rätsel gehen nicht auf andere Plattformen weiter.', undefined, true);
      if (post.status === 'draft') return toolText('Der Post ist ein Entwurf. Erst veröffentlichen (publish_draft), dann weiterposten.', undefined, true);
      return crosspost(authorization, post.id, input.platforms, input.look, 'Post');
    },

    delete_crosspost: async (args) => {
      const input = parseUncrosspostInput(args);
      if (isErr(input)) return toolText(input.error, undefined, true);
      const { status, answer } = await callCrosspost(authorization, { action: 'delete', challengeId: input.id, ...(input.platforms ? { platforms: input.platforms } : {}) });
      const results = answer.results as Record<string, { deleted?: boolean; error?: string }> | undefined;
      if (!results) return toolText(`Zurücknehmen ging nicht: ${answer.error ?? status}.`, { answer }, true);
      if (!Object.keys(results).length) return toolText('Dieser Post ist nirgends weitergepostet.', { results });
      const lines = Object.entries(results).map(([p, r]) => `${p}: ${deleteResult(r)}`);
      return toolText(lines.join('\n'), { results });
    },

    delete_post: async (args) => {
      const id = parsePostId(args.post_id);
      if (isErr(id)) return toolText(id.error, undefined, true);
      const { data, error } = await db.from('challenges').select('id, status, author_id').eq('id', id).maybeSingle();
      if (error) fail(error.message);
      const post = data as { id: string; status: string; author_id: string } | null;
      if (!post || post.author_id !== userId) return toolText('Diesen Post gibt es nicht, oder er ist nicht Deiner.', undefined, true);
      if (post.status === 'deleted') return toolText('Der Post ist schon gelöscht.', { id });
      if (post.status === 'draft') {
        // Wie deleteDraft in der App
        const { error: e2 } = await db.from('challenges').delete().eq('id', id).eq('status', 'draft');
        if (e2) fail(e2.message);
        return toolText('Entwurf gelöscht.', { id });
      }
      // Wie die App: löschen (wiederherstellbar), dann Weiterposts dort entfernen
      const { error: e3 } = await db.rpc('delete_challenge', { p_challenge_id: id });
      if (e3) return toolText(`Löschen ging nicht: ${e3.message}`, undefined, true);
      await hidePostPhotos(authorization, id);
      const { data: sent } = await db.from('crosspost_posts').select('platform').eq('challenge_id', id).eq('status', 'ok');
      let extra = '';
      if (sent?.length) {
        const { answer } = await callCrosspost(authorization, { action: 'delete', challengeId: id });
        const results = (answer.results ?? {}) as Record<string, { deleted?: boolean; error?: string }>;
        extra = ` Weiterposts: ${Object.entries(results).map(([p, r]) => `${p} ${deleteResult(r)}`).join(', ')}.`;
      }
      return toolText(`Post gelöscht. Wiederherstellen geht in KiezCoins.${extra}`, { id });
    },

    list_todos: async () => {
      await routineOn(ctx);
      const today = zoneDate(new Date());
      const dayFrom = zonedToUtc(today, '00:00').toISOString();
      const weekFrom = zonedToUtc(shiftDay(today, 1 - isoWeekdayOf(today)), '00:00').toISOString();
      const [{ data, error }, { data: stackRows }] = await Promise.all([
        db.from('reminders').select(TODO_COLUMNS).is('archived_at', null).order('created_at'),
        db.from('reminder_stacks').select('id, name').order('created_at'),
      ]);
      if (error) fail(error.message);
      // Wie loadReminders: Einmalige von gestern fallen heraus, Aufgaben ohne Datum, sobald sie an einem früheren Tag erledigt wurden
      const dated = ((data ?? []) as unknown as TodoDbRow[]).filter((r) => !r.on_date || r.on_date >= today);
      const undated = dated.filter((r) => todoKindOf(r) === 'ohne_datum').map((r) => r.id);
      const { data: before } = undated.length
        ? await db.from('reminder_done').select('reminder_id').in('reminder_id', undated).lt('done_at', dayFrom)
        : { data: [] };
      const finished = new Set(((before ?? []) as { reminder_id: string }[]).map((d) => d.reminder_id));
      const rows = dated.filter((r) => !finished.has(r.id));
      const { data: done } = rows.length
        ? await db.from('reminder_done').select('reminder_id, done_at').in('reminder_id', rows.map((r) => r.id)).gte('done_at', weekFrom)
        : { data: [] };
      const doneRows = (done ?? []) as { reminder_id: string; done_at: string }[];
      const stacks = (stackRows ?? []) as { id: string; name: string }[];
      const todos = rows.map((r) => {
        const mine = doneRows.filter((d) => d.reminder_id === r.id);
        return {
          id: r.id,
          was: r.want,
          art: todoKindOf(r),
          termin: isAppointment(r),
          wann: todoWhen(r),
          ...(r.description ? { beschreibung: r.description } : {}),
          ...(r.place ? { ort: r.place } : {}),
          ...(r.phone ? { telefon: r.phone } : {}),
          ...(r.link ? { link: r.link } : {}),
          stapel_id: r.stack_id,
          heute_erledigt: mine.some((d) => d.done_at >= dayFrom),
          diese_woche_erledigt: mine.length,
        };
      });
      if (!todos.length && !stacks.length) return toolText('Keine offenen Aufgaben oder Termine.', { aufgaben: [], stapel: [] });
      const line = (t: (typeof todos)[number]) =>
        `${t.id} · ${t.termin ? capitalizeFirst(t.was) : `Ich will ${t.was}`} · ${t.wann}${t.heute_erledigt ? ' · heute erledigt' : ''}`;
      const loose = todos.filter((t) => !t.stapel_id || !stacks.some((s) => s.id === t.stapel_id));
      const parts = [
        loose.length ? loose.map(line).join('\n') : 'Keine Aufgaben außerhalb von Stapeln.',
        ...stacks.map((s) => {
          const on = todos.filter((t) => t.stapel_id === s.id);
          return `Stapel ${s.name} (${s.id}):\n${on.length ? on.map(line).join('\n') : '(leer)'}`;
        }),
      ];
      return toolText(`${parts.join('\n\n')}\n\nZeiten in Berliner Zeit.`, { aufgaben: todos, stapel: stacks });
    },

    create_todo: async (args) => {
      await routineOn(ctx);
      const input = parseTodoInput(args, null);
      if (isErr(input)) return toolText(input.error, undefined, true);
      const stack = await resolveStack(ctx, input.stack);
      const { data, error } = await db
        .from('reminders')
        .insert({ ...input.row, ...(stack.stackId ? { stack_id: stack.stackId } : {}) })
        .select('id')
        .single();
      if (error) {
        if (stack.created) await db.from('reminder_stacks').delete().eq('id', stack.created);
        fail(error.message);
      }
      const id = (data as { id: string }).id;
      const name = isAppointment(input.row) ? capitalizeFirst(input.row.want) : `Ich will ${input.row.want}`;
      return toolText(`Angelegt: „${name}“, ${todoWhen(input.row)}${stack.name ? `, auf Stapel ${stack.name}` : ''}. Steht in KiezCoins unter Routine.`, {
        id,
        wann: todoWhen(input.row),
        stapel_id: stack.stackId ?? null,
      });
    },

    edit_todo: async (args) => {
      await routineOn(ctx);
      const id = parseId(args.aufgabe_id, 'der Aufgabe (list_todos)');
      if (isErr(id)) return toolText(id.error, undefined, true);
      const old = await loadTodo(ctx, id);
      const input = parseTodoInput(args, old);
      if (isErr(input)) return toolText(input.error, undefined, true);
      const stack = await resolveStack(ctx, input.stack);
      const { error } = await db
        .from('reminders')
        .update({ ...input.row, ...(stack.stackId !== undefined ? { stack_id: stack.stackId } : {}) })
        .eq('id', id);
      if (error) {
        if (stack.created) await db.from('reminder_stacks').delete().eq('id', stack.created);
        fail(error.message);
      }
      const where = stack.stackId === null && old.stack_id ? ', vom Stapel genommen' : stack.name ? `, auf Stapel ${stack.name}` : '';
      return toolText(`Geändert: „${input.row.want}“, ${todoWhen(input.row)}${where}.`, { id, wann: todoWhen(input.row) });
    },

    check_todo: async (args) => {
      await routineOn(ctx);
      const id = parseId(args.aufgabe_id, 'der Aufgabe (list_todos)');
      if (isErr(id)) return toolText(id.error, undefined, true);
      const todo = await loadTodo(ctx, id);
      const today = zoneDate(new Date());
      const { data, error } = await db
        .from('reminder_done')
        .select('id')
        .eq('reminder_id', id)
        .gte('done_at', zonedToUtc(today, '00:00').toISOString())
        .order('done_at', { ascending: false });
      if (error) fail(error.message);
      const doneToday = (data ?? []) as { id: string }[];
      if (args.rueckgaengig === true) {
        // Wie undoReminderDone: die jüngste Erledigung von heute
        if (!doneToday.length) return toolText('Heute ist hier nichts abgehakt.', { id });
        const { error: e2 } = await db.from('reminder_done').delete().eq('id', doneToday[0].id);
        if (e2) fail(e2.message);
        return toolText(`Haken von heute zurückgenommen: „${todo.want}“.`, { id });
      }
      if (doneToday.length) return toolText(`„${todo.want}“ ist heute schon abgehakt.`, { id });
      if (todo.on_date && todo.on_date > today) {
        return toolText(`„${todo.want}“ ist erst am ${germanDay(todo.on_date)} dran. Abhaken geht an ihrem Tag.`, { id }, true);
      }
      const { error: e3 } = await db.from('reminder_done').insert({ reminder_id: id });
      if (e3) fail(e3.message);
      return toolText(`Abgehakt: „${todo.want}“.`, { id });
    },

    delete_todo: async (args) => {
      await routineOn(ctx);
      const input = parseTodoEnd(args);
      if (isErr(input)) return toolText(input.error, undefined, true);
      const todo = await loadTodo(ctx, input.id);
      const how = TODO_ENDS[input.how];
      if (how === null) {
        // Wie eraseReminder: mit Erledigungen und Aussetzern (on delete cascade), nicht rückgängig
        const { error } = await db.from('reminders').delete().eq('id', input.id);
        if (error) fail(error.message);
        return toolText(`„${todo.want}“ ist endgültig gelöscht, auch aus Kalender und Statistik.`, { id: input.id });
      }
      const { error } = await db.from('reminders').update({ archived_at: new Date().toISOString(), ended_as: how }).eq('id', input.id);
      if (error) fail(error.message);
      const appointment = isAppointment(todo);
      const said =
        how === 'deleted'
          ? 'gelöscht. Was erledigt war, bleibt im Kalender'
          : how === 'given_up'
            ? 'aufgegeben. Zurückholen geht in KiezCoins im Papierkorb von Routine'
            : `${appointment ? 'abgesagt' : 'abgebrochen'}. Zurückholen geht in KiezCoins im Papierkorb von Routine`;
      return toolText(`„${todo.want}“ ist ${said}.`, { id: input.id, wie: input.how });
    },

    create_stack: async (args) => {
      await routineOn(ctx);
      const name = parseStackName(args.name);
      if (isErr(name)) return toolText(name.error, undefined, true);
      const { data, error } = await db.from('reminder_stacks').insert({ name }).select('id').single();
      if (error) fail(error.message);
      const id = (data as { id: string }).id;
      return toolText(`Stapel ${name} ist angelegt (${id}).`, { id, name });
    },

    rename_stack: async (args) => {
      await routineOn(ctx);
      const id = parseId(args.stapel_id, 'des Stapels (list_todos)');
      if (isErr(id)) return toolText(id.error, undefined, true);
      const name = parseStackName(args.name);
      if (isErr(name)) return toolText(name.error, undefined, true);
      const { data, error } = await db.from('reminder_stacks').update({ name }).eq('id', id).select('id');
      if (error) fail(error.message);
      if (!data?.length) return toolText('Diesen Stapel gibt es nicht unter Deinen Stapeln (list_todos).', undefined, true);
      return toolText(`Der Stapel heißt jetzt ${name}.`, { id, name });
    },

    delete_stack: async (args) => {
      await routineOn(ctx);
      const id = parseId(args.stapel_id, 'des Stapels (list_todos)');
      if (isErr(id)) return toolText(id.error, undefined, true);
      // Seine Aufgaben bleiben als einzelne Karten (on delete set null)
      const { data, error } = await db.from('reminder_stacks').delete().eq('id', id).select('name');
      if (error) fail(error.message);
      if (!data?.length) return toolText('Diesen Stapel gibt es nicht unter Deinen Stapeln (list_todos).', undefined, true);
      return toolText(`Stapel ${(data[0] as { name: string }).name} ist gelöscht. Seine Aufgaben bleiben als einzelne Karten.`, { id });
    },

    list_events: async (args) => {
      let showcases: { id: string; name: string }[];
      if (given(args.schaufenster_id)) {
        const id = parseId(args.schaufenster_id, 'des Schaufensters (list_audiences)');
        if (isErr(id)) return toolText(id.error, undefined, true);
        const { data } = await db.from('showcases').select('id, name').eq('id', id).maybeSingle();
        if (!data) return toolText('Dieses Schaufenster gibt es nicht, oder Du siehst es nicht.', undefined, true);
        showcases = [data as { id: string; name: string }];
      } else showcases = await postableShowcases(ctx);
      if (!showcases.length) return toolText('Kein Schaufenster, in dem Du posten darfst.', { termine: [] });
      const past = args.vergangene === true;
      let query = db.from('showcase_events').select(EVENT_COLUMNS).in('showcase_id', showcases.map((s) => s.id));
      if (!past) query = query.gte('starts_at', zonedToUtc(zoneDate(new Date()), '00:00').toISOString());
      const { data, error } = await query.order('starts_at', { ascending: !past }).limit(EVENTS_MAX);
      if (error) fail(error.message);
      const names = new Map(showcases.map((s) => [s.id, s.name]));
      const events = ((data ?? []) as unknown as EventDbRow[]).map((e) => ({
        id: e.id,
        schaufenster: names.get(e.showcase_id) ?? '',
        schaufenster_id: e.showcase_id,
        titel: e.title,
        wann: eventWhen(e),
        beginn: e.starts_at,
        ende: e.ends_at,
        ...(e.location ? { ort: e.location } : {}),
        ...(e.body ? { text: e.body } : {}),
        bild: !!e.image_path,
        abgesagt: !!e.cancelled_at,
      }));
      if (!events.length) return toolText(past ? 'Keine Termine.' : 'Keine Termine ab heute.', { termine: [] });
      const lines = events.map((e) => `${e.id} · ${e.schaufenster} · ${e.wann} · ${e.titel}${e.ort ? ` · ${e.ort}` : ''}${e.abgesagt ? ' · abgesagt' : ''}`);
      return toolText(`${lines.join('\n')}\n\nZeiten in Berliner Zeit.`, { termine: events });
    },

    create_event: async (args) => {
      const showcaseId = parseId(args.schaufenster_id, 'des Schaufensters (list_audiences)');
      if (isErr(showcaseId)) return toolText(showcaseId.error, undefined, true);
      const input = parseEventInput(args, null);
      if (isErr(input)) return toolText(input.error, undefined, true);
      const showcase = await showcaseForEvents(ctx, showcaseId);
      const uploaded: string[] = [];
      try {
        // Terminbilder liegen privat, wenn das Schaufenster nicht „Demokratisch“ ist (isPrivateShowcasePhoto)
        const imagePath = input.image ? await uploadImage(ctx, input.image, showcase.visibility !== 'public', uploaded) : null;
        const { data, error } = await db
          .from('showcase_events')
          .insert({ showcase_id: showcaseId, ...input.fields, image_path: imagePath })
          .select('id')
          .single();
        if (error) fail(error.message);
        uploaded.length = 0;
        const id = (data as { id: string }).id;
        const intro = `Termin „${input.fields.title}“ am ${eventWhen(input.fields)} steht im Schaufenster ${showcase.name}: ${showcaseLink(showcaseId)}`;
        if (!input.platforms.length) return toolText(intro, { id, link: showcaseLink(showcaseId) });
        return crosspostEvent(ctx, id, input.platforms, input.look, intro);
      } catch (e) {
        await removeImages(ctx, uploaded);
        throw e;
      }
    },

    edit_event: async (args) => {
      const id = parseId(args.termin_id, 'des Termins (list_events)');
      if (isErr(id)) return toolText(id.error, undefined, true);
      const old = await loadEventRow(ctx, id);
      const input = parseEventInput(args, old);
      if (isErr(input)) return toolText(input.error, undefined, true);
      const showcase = await showcaseForEvents(ctx, old.showcase_id);
      const uploaded: string[] = [];
      try {
        const imagePath = input.image ? await uploadImage(ctx, input.image, showcase.visibility !== 'public', uploaded) : undefined;
        const { data, error } = await db
          .from('showcase_events')
          .update({ ...input.fields, ...(imagePath ? { image_path: imagePath } : {}) })
          .eq('id', id)
          .select('id');
        if (error) fail(error.message);
        if (!data?.length) fail('Den Termin darfst Du nicht ändern.');
        uploaded.length = 0;
        return toolText(`Termin „${input.fields.title}“ ist geändert: ${eventWhen(input.fields)}.`, { id, link: showcaseLink(old.showcase_id) });
      } catch (e) {
        await removeImages(ctx, uploaded);
        throw e;
      }
    },

    cancel_event: async (args) => {
      const id = parseId(args.termin_id, 'des Termins (list_events)');
      if (isErr(id)) return toolText(id.error, undefined, true);
      const event = await loadEventRow(ctx, id);
      await showcaseForEvents(ctx, event.showcase_id);
      if (event.cancelled_at) return toolText(`„${event.title}“ ist schon abgesagt.`, { id });
      const { error } = await db.from('showcase_events').update({ cancelled_at: new Date().toISOString() }).eq('id', id);
      if (error) fail(error.message);
      return toolText(`„${event.title}“ am ${eventWhen(event)} ist abgesagt.`, { id });
    },

    delete_event: async (args) => {
      const id = parseId(args.termin_id, 'des Termins (list_events)');
      if (isErr(id)) return toolText(id.error, undefined, true);
      const event = await loadEventRow(ctx, id);
      await showcaseForEvents(ctx, event.showcase_id);
      const { data, error } = await db.from('showcase_events').delete().eq('id', id).select('id');
      if (error) fail(error.message);
      if (!data?.length) fail('Den Termin darfst Du nicht löschen.');
      return toolText(`„${event.title}“ ist gelöscht.`, { id });
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const path = new URL(req.url).pathname;
  if (path.endsWith('/.well-known/oauth-protected-resource')) return json(protectedResource(RESOURCE, SUPABASE_URL));
  // Kein SSE-Strom vom Server: GET ist nicht erlaubt (MCP Streamable HTTP)
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });

  const authorization = req.headers.get('Authorization') ?? '';
  if (!/^Bearer\s+\S+/i.test(authorization)) return unauthorized();
  const db = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: auth } = await db.auth.getUser();
  const user = auth.user;
  if (!user || user.is_anonymous) return unauthorized();
  // Aufrufgrenze je Konto (2026-12-28, ../_shared/grenze.ts), vor jeder Arbeit
  const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const halt = await grenze(admin, regeln('ki', user.id));
  if (halt) return zuViele(cors, halt);
  // Notaus (22.12.2026, Migration 20261222000300): Häkchen bei `ki` sperrt die Schnittstelle sofort. Fehler: nicht gesperrt.
  const { data: off } = await db.rpc('notaus_aus', { p_key: 'ki' });
  if (off === true) return json({ error: 'notaus', message: 'Die KI-Schnittstelle von KiezCoins ist gerade abgeschaltet.' }, 503);

  let message: unknown;
  try {
    message = await req.json();
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }
  const handlers = tools({ db, userId: user.id, authorization });
  if (Array.isArray(message)) {
    const answers = await handleBatch(message, handlers);
    if (!Array.isArray(answers)) return json(answers, 400);
    return answers.length ? json(answers) : new Response(null, { status: 202, headers: cors });
  }
  const answer = await handleRpc(message, handlers);
  return answer === null ? new Response(null, { status: 202, headers: cors }) : json(answer);
});
