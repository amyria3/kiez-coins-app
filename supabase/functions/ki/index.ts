// MCP-Server für die eigene KI der Mitglieder (Daria, 2026-11-29: „ich möchte, dass das meine KI machen kann“).
// Claude und ChatGPT binden ihn als eigenen Connector über die Adresse …/functions/v1/ki ein.
//
// Anmeldung: OAuth 2.1 über den OAuth-Server von Supabase Auth (Public Beta). Ohne gültiges Token antwortet der Server
// mit 401 und verweist im Kopf WWW-Authenticate auf …/functions/v1/ki/.well-known/oauth-protected-resource. Dort steht
// Supabase Auth als Anmeldestelle; die Zustimmung gibt die Person auf app.kiezcoins.de/oauth/consent.
// Alle Werkzeuge arbeiten mit dem Token der Person, die Regeln der Datenbank (RLS) gelten wie in der App.
// Weiterposten ruft die Edge Function `weiterposten` mit demselben Token auf, wie die App.
//
// Umfang (Maria Arkadieff, 2026-12-12): alles, was die App beim Posten kann, außer Coins. Werkzeuge in mcp.ts, Prüfung
// der Eingaben ebenfalls in mcp.ts. Plan: Documentation, kiez-coins/offen/2026-11-29_offen_ki-schnittstelle.md.
//
// Deploy ohne JWT-Prüfung, denn der erste Aufruf kommt ohne Token und braucht den 401 mit Verweis; die Function
// prüft das Token selbst:
//   npx supabase functions deploy ki --no-verify-jwt --project-ref aqxzxpxrshizlaqyjplw
// SUPABASE_URL und SUPABASE_ANON_KEY stellt Supabase selbst bereit. Keine weiteren Secrets.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { prepareImage } from './bild.ts';
import {
  authenticateHeader,
  coordsFromNominatim,
  handleRpc,
  isErr,
  parseChallengeInput,
  parseAfterInput,
  parseCrosspostInput,
  parseEditInput,
  parseListCount,
  parsePostId,
  parsePostInput,
  parsePublishInput,
  parseRiddleInput,
  parseUncrosspostInput,
  PAGES_PER_POST,
  postAudience,
  postKind,
  postPreview,
  POST_DAYS,
  privatePhotos,
  protectedResource,
  riddleStats,
  splitParts,
  toolText,
  type Audience,
  type ImageInput,
  type Look,
  type Platform,
  type StickerSpec,
  type ToolHandler,
} from './mcp.ts';
import { newPhotoPath } from './bildkopf.ts';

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
 * Ohne Punkt zeigt der Kiez-Feed einen Post allen, auch weit weg. Eine Anfrage an Nominatim mit Kennung, wie dessen
 * Regeln es verlangen. Klappt sie nicht, bleibt der Post ohne Punkt, wie in der App ohne Standortfreigabe.
 */
async function placeCoords(place: string): Promise<{ lat: number; lng: number } | Record<string, never>> {
  if (!place || place === 'Kiez') return {};
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=de&q=${encodeURIComponent(place)}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'KiezCoins-KI (kiezcoins.de)' }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return {};
    return coordsFromNominatim(await res.json()) ?? {};
  } catch {
    return {};
  }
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
  const coords = await placeCoords(place);
  return { fields: { ...audience, ...veryPrivate, ...coords }, privatePhotos: privatePhotos(a), location: place };
}

async function insertRow(ctx: Ctx, row: Record<string, unknown>): Promise<string> {
  const { data, error } = await ctx.db.from('challenges').insert({ author_id: ctx.userId, ...row }).select('id').single();
  if (error) fail(error.message);
  return (data as { id: string }).id;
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
      const [{ data: groups }, { data: showcases }] = await Promise.all([
        ids.length ? db.from('groups').select('id, name').in('id', ids) : Promise.resolve({ data: [] }),
        ids.length ? db.from('showcases').select('id, name, group_id, visibility').in('group_id', ids) : Promise.resolve({ data: [] }),
      ]);
      const own = await Promise.all(
        ((showcases ?? []) as { id: string; name: string; group_id: string; visibility: string }[]).map(async (s) => {
          const { data } = await db.rpc('can_post_showcase', { p_showcase: s.id });
          return data === true && (await showcasePostingOn(ctx, s.group_id)) ? s : null;
        }),
      );
      const keys = ['raetsel', 'sticker', 'schaufenster', 'weiterposten', 'weiterposten_rahmen', 'weiterposten_ohne_logo'];
      const features = Object.fromEntries(await Promise.all(keys.map(async (k) => [k, await featureOn(ctx, k)] as const)));
      const g = (groups ?? []) as { id: string; name: string }[];
      const s = own.filter((x): x is NonNullable<typeof x> => !!x);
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
      }));
      const lines = posts.map(
        (p) =>
          `${p.id} · ${p.angelegt.slice(0, 10)} · ${p.art} · ${p.publikum} · ${p.status} · ${p.titel || p.text || '(ohne Text)'}` +
          (p.bilder ? ` · ${p.bilder} ${p.bilder === 1 ? 'Bild' : 'Bilder'}` : '') +
          (p.raetsel ? ` · gelöst von ${p.raetsel.geloest}, falsche Versuche ${p.raetsel.versuche}` : '') +
          (p.weitergepostet.length ? ` · weitergepostet: ${p.weitergepostet.map((w) => w.plattform).join(', ')}` : ''),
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
      const days = post.type === 'individual' ? (input.days ?? 7) : POST_DAYS;
      const { error: e2 } = await db.rpc('publish_challenge', { p_challenge_id: post.id, p_deadline: daysFromNow(days) });
      if (e2) return toolText(`Veröffentlichen ging nicht: ${e2.message}`, undefined, true);
      const link = postLink(post.id);
      if (!input.platforms.length) return toolText(`Ist veröffentlicht: ${link}`, { id: post.id, link });
      if (post.riddle_question) return toolText(`Ist veröffentlicht (${link}). Rätsel gehen nicht auf andere Plattformen weiter.`, { id: post.id, link }, true);
      return crosspost(authorization, post.id, input.platforms, input.look, 'Ist veröffentlicht');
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
      const lines = Object.entries(results).map(([p, r]) => `${p}: ${r.deleted ? 'gelöscht' : `Fehler ${r.error}`}`);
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
      const { data: sent } = await db.from('crosspost_posts').select('platform').eq('challenge_id', id).eq('status', 'ok');
      let extra = '';
      if (sent?.length) {
        const { answer } = await callCrosspost(authorization, { action: 'delete', challengeId: id });
        const results = (answer.results ?? {}) as Record<string, { deleted?: boolean; error?: string }>;
        extra = ` Weiterposts: ${Object.entries(results).map(([p, r]) => `${p} ${r.deleted ? 'gelöscht' : `Fehler ${r.error}`}`).join(', ')}.`;
      }
      return toolText(`Post gelöscht. Wiederherstellen geht in KiezCoins.${extra}`, { id });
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

  let message: unknown;
  try {
    message = await req.json();
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }
  const handlers = tools({ db, userId: user.id, authorization });
  if (Array.isArray(message)) {
    const answers = (await Promise.all(message.map((m) => handleRpc(m, handlers)))).filter((a) => a !== null);
    return answers.length ? json(answers) : new Response(null, { status: 202, headers: cors });
  }
  const answer = await handleRpc(message, handlers);
  return answer === null ? new Response(null, { status: 202, headers: cors }) : json(answer);
});
