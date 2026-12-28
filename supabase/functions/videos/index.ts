// Videos in Posts (Maria Arkadieff, 2026-12-22): Links zum Hochladen und Abspielen für den Speicher Cloudflare R2.
// Die Dateien liegen im Eimer `kiezcoins-videos` (EU), dessen Löschregel alles nach 7 Tagen entfernt (Maria,
// 2026-11-22: „sie müssen bei uns nicht ewig gespeichert werden“). Migration 20261222000600_videos.
//
// Aktionen (POST, JSON):
//   { action: 'upload', type, size }  Person mit Konto (kein Testkonto) bekommt { key, url, until }: Adresse, an die die App
//                                     das Video per PUT schickt (15 Minuten gültig), Name im eigenen Ordner. `size` (Bytes,
//                                     höchstens 50 MB) steht in der Signatur, R2 nimmt nur eine Datei genau dieser Größe an.
//   { action: 'play', challengeId }   Links zum Abspielen (6 Stunden gültig) für die Videos eines Posts, nur wenn die
//                                     fragende Person den Post lesen darf. Entscheidet die RLS von `challenges`, auch
//                                     für Gäste im Web bei öffentlichen Posts. Antwort { urls: { <key>: <url> } }.
//
// Secrets (Supabase › Edge Functions › Secrets), angelegt von Maria:
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (kiezcoins-videos)
//   R2_ENDPOINT optional, sonst https://<account>.eu.r2.cloudflarestorage.com (Eimer mit Gerichtsstand EU)
//
// Ausrollen ohne JWT-Prüfung, die Funktion prüft selbst (Anmeldung beim Hochladen, RLS beim Abspielen). Gäste im Web
// schicken sonst nur den Publishable Key und kämen nicht durch:
//   npx supabase functions deploy videos --no-verify-jwt --project-ref aqxzxpxrshizlaqyjplw
import { createClient } from 'npm:@supabase/supabase-js@2';
import { AwsClient } from 'npm:aws4fetch@1.0.20';

import { anschluss, grenze, regeln, zuViele } from '../_shared/grenze.ts';
import { deleteObject, listFolder, objectSize, r2Config, signedUrl } from '../_shared/r2.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const UPLOAD_SECONDS = 15 * 60;
const PLAY_SECONDS = 6 * 60 * 60;
const VIDEO_DAYS = 7;
const TYPES: Record<string, string> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' };
/**
 * Grenzen je Person (2026-12-22, Code-Prüfung; 2026-12-23, Sicherheitscheck vor 1.0.1): Es gilt, was die App vorgibt
 * (src/data/video.ts, MAX_VIDEO_BYTES: 50 MB je Datei), seit 2026-12-23 fest in der Signatur des Links. Dazu höchstens so
 * viele Hochlade-Links in 24 Stunden, wie die Tagesgrenze von 10 Posts mit je 2 Videos braucht. Testkonten bekommen
 * keinen Link: Sie lassen sich ohne Mail beliebig anlegen. Größere Dateien aus der Zeit davor löscht die Function, sobald
 * sie sie sieht (beim nächsten Hochladen und beim Abspielen).
 */
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const UPLOADS_PER_DAY = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Dienstschlüssel nur zum Zählen der Aufrufe (aufruf_pruefen darf nur service_role) */
const service = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  const config = r2Config();
  if (!config) return reply({ error: 'not_configured' }, 503);

  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return reply({ error: 'input' }, 400);
  }
  // Nur ein echtes Sitzungs-JWT weiterreichen; Gäste schicken den Publishable Key und lesen dann als anon
  const auth = req.headers.get('Authorization') ?? '';
  const isJwt = /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth);
  const asCaller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: isJwt ? { Authorization: auth } : {} },
    auth: { persistSession: false },
  });
  const client = new AwsClient({ accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey, service: 's3', region: 'auto' });

  if (input.action === 'upload') {
    const { data: who } = isJwt ? await asCaller.auth.getUser() : { data: { user: null } };
    const user = who.user;
    if (!user) return reply({ error: 'auth' }, 401);
    if (user.is_anonymous) return reply({ error: 'test_account' }, 403);
    // Aufrufgrenze je Konto (2026-12-28, ../_shared/grenze.ts), vor dem Blick in den Speicher
    const halt = await grenze(service(), regeln('videos-hochladen', user.id));
    if (halt) return zuViele(cors, halt);
    const type = typeof input.type === 'string' ? input.type : 'video/mp4';
    const ext = TYPES[type];
    if (!ext) return reply({ error: 'type' }, 400);
    const size = input.size;
    if (typeof size !== 'number' || !Number.isInteger(size) || size <= 0) return reply({ error: 'size' }, 400);
    if (size > MAX_VIDEO_BYTES) return reply({ error: 'too_big', max: MAX_VIDEO_BYTES }, 413);
    // Störung beim Nachsehen: Hochladen nicht sperren, nur im Log melden (die Grenze schützt, sie soll niemanden aussperren)
    const files = await listFolder(client, config, `${user.id}/`).catch((e: Error) => {
      console.error('videos list', e.message);
      return [];
    });
    await Promise.all(files.filter((f) => f.size > MAX_VIDEO_BYTES).map((f) => deleteObject(client, config, f.key)));
    if (files.filter((f) => f.modified > Date.now() - DAY_MS).length >= UPLOADS_PER_DAY) {
      return reply({ error: 'limit', limit: UPLOADS_PER_DAY }, 429);
    }
    const key = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const url = await signedUrl(client, config, key, 'PUT', UPLOAD_SECONDS, size);
    // Ende der 7 Tage, eine Stunde vor der Löschregel des Eimers (zählt ab dem Hochladen): So zeigt die App nie einen
    // Abspielknopf für eine schon gelöschte Datei
    const until = new Date(Date.now() + VIDEO_DAYS * 24 * 60 * 60 * 1000 - 60 * 60 * 1000).toISOString();
    return reply({ key, url, until });
  }

  if (input.action === 'play') {
    const id = typeof input.challengeId === 'string' ? input.challengeId : '';
    if (!/^[0-9a-f-]{36}$/.test(id)) return reply({ error: 'input' }, 400);
    // Abspielen geht auch ohne Anmeldung: Aufrufgrenze je Anschluss (2026-12-28), vor dem Nachschlagen
    const halt = await grenze(service(), regeln('videos-abspielen', await anschluss(req)));
    if (halt) return zuViele(cors, halt);
    // Mit den Rechten der fragenden Person: Ohne Leserecht gibt es keine Zeile und damit keinen Link
    const { data } = await asCaller.from('challenges').select('videos').eq('id', id).maybeSingle();
    const videos = Array.isArray(data?.videos) ? (data!.videos as { key?: string; until?: string }[]) : [];
    const now = Date.now();
    const urls: Record<string, string> = {};
    for (const v of videos) {
      if (typeof v?.key !== 'string' || !v.until || Date.parse(v.until) <= now) continue;
      // Nur Dateien in der erlaubten Größe; zu große kamen am Formular vorbei und werden gelöscht
      const size = await objectSize(client, config, v.key).catch(() => undefined);
      if (size === null) continue;
      // Größe unbekannt (Störung): abspielen lassen, die Grenze soll niemandem das Video nehmen
      if (size !== undefined && size > MAX_VIDEO_BYTES) {
        await deleteObject(client, config, v.key);
        continue;
      }
      urls[v.key] = await signedUrl(client, config, v.key, 'GET', PLAY_SECONDS);
    }
    return reply({ urls });
  }

  return reply({ error: 'action' }, 400);
});
