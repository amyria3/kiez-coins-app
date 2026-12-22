// Videos in Posts (Maria Arkadieff, 2026-12-22): Links zum Hochladen und Abspielen für den Speicher Cloudflare R2.
// Die Dateien liegen im Eimer `kiezcoins-videos` (EU), dessen Löschregel alles nach 7 Tagen entfernt (Maria,
// 2026-11-22: „sie müssen bei uns nicht ewig gespeichert werden“). Migration 20261222000600_videos.
//
// Aktionen (POST, JSON):
//   { action: 'upload', type }        Person mit Konto (auch Testkonto) bekommt { key, url, until }: Adresse, an die die App das
//                                     Video per PUT schickt (15 Minuten gültig), Name im eigenen Ordner.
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

import { r2Config, signedUrl } from '../_shared/r2.ts';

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
    // Auch Testkonten ohne Anmeldung: Sie dürfen Fotos posten, also auch Videos
    if (!user) return reply({ error: 'auth' }, 401);
    const type = typeof input.type === 'string' ? input.type : 'video/mp4';
    const ext = TYPES[type];
    if (!ext) return reply({ error: 'type' }, 400);
    const key = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const url = await signedUrl(client, config, key, 'PUT', UPLOAD_SECONDS);
    // Ende der 7 Tage, eine Stunde vor der Löschregel des Eimers (zählt ab dem Hochladen): So zeigt die App nie einen
    // Abspielknopf für eine schon gelöschte Datei
    const until = new Date(Date.now() + VIDEO_DAYS * 24 * 60 * 60 * 1000 - 60 * 60 * 1000).toISOString();
    return reply({ key, url, until });
  }

  if (input.action === 'play') {
    const id = typeof input.challengeId === 'string' ? input.challengeId : '';
    if (!/^[0-9a-f-]{36}$/.test(id)) return reply({ error: 'input' }, 400);
    // Mit den Rechten der fragenden Person: Ohne Leserecht gibt es keine Zeile und damit keinen Link
    const { data } = await asCaller.from('challenges').select('videos').eq('id', id).maybeSingle();
    const videos = Array.isArray(data?.videos) ? (data!.videos as { key?: string; until?: string }[]) : [];
    const now = Date.now();
    const urls: Record<string, string> = {};
    for (const v of videos) {
      if (typeof v?.key !== 'string' || !v.until || Date.parse(v.until) <= now) continue;
      urls[v.key] = await signedUrl(client, config, v.key, 'GET', PLAY_SECONDS);
    }
    return reply({ urls });
  }

  return reply({ error: 'action' }, 400);
});
