// Rahmen um Videos einbrennen (Maria Arkadieff, 2026-12-23), läuft im Workflow `.github/workflows/video-rahmen.yml`.
// Die Edge Function `weiterposten` startet ihn für einen Post, liefert Original und Rahmen (PNG mit Fenster) und postet
// weiter, wenn hier alles fertig ist. Angemeldet wird mit dem OIDC-Token von GitHub, ein Geheimnis braucht es hier nicht.
//
// Das Repo ist öffentlich, sein Protokoll auch: Links, Namen und Bilder aus den Antworten nie ausgeben. ffmpeg arbeitet
// darum nur mit lokalen Dateien und meldet nur Fehler.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const FUNCTION_URL = 'https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/weiterposten';
/** Öffentlicher Schlüssel (anon, wie in der App), nur für das Tor von Supabase; angemeldet wird mit X-GitHub-OIDC */
const ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFxeHp4cHhyc2hpemxhcXlqcGx3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE0ODYyNjUsImV4cCI6MjEwNzA2MjI2NX0.-M-WftodA9O-lrtyDzPnRALgHxFMQ-wj7REJPIGPcfw';
const AUDIENCE = 'kiezcoins-weiterposten';
/** Wie die Originale: höchstens 120 s, Datenrate so, dass die Datei unter 50 MB bleibt (Telegram) */
const MAX_SECONDS = 120;

const challenge = process.env.CHALLENGE ?? '';
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(challenge)) {
  console.error('Keine gültige Post-ID');
  process.exit(1);
}

async function oidcToken() {
  const res = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=${AUDIENCE}`, {
    headers: { Authorization: `bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` },
  });
  if (!res.ok) throw new Error(`OIDC ${res.status}`);
  return (await res.json()).value;
}

/** Aufruf der Edge Function; jedes Mal ein frisches Token, es gilt nur wenige Minuten */
async function call(action, extra = {}) {
  const res = await fetch(FUNCTION_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ANON}`, 'X-GitHub-OIDC': await oidcToken(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, challengeId: challenge, ...extra }),
  });
  if (!res.ok) throw new Error(`${action} ${res.status}`);
  return res.json();
}

/**
 * Eingang für ffprobe und ffmpeg: nur MP4/MOV und WebM (wie `videos_ok`), nur lokale Dateien. Das Original stammt von
 * einer Person und kann statt eines Videos etwas anderes sein, etwa eine Wiedergabeliste, die weitere Dateien nachlädt.
 */
const INPUT = ['-format_whitelist', 'mov,matroska', '-protocol_whitelist', 'file'];

const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'] }).toString();

/** Maße, wie das Video abgespielt wird: bei Drehung um 90 oder 270 Grad Breite und Höhe getauscht */
function shownSize(file) {
  const info = JSON.parse(
    run('ffprobe', ['-v', 'error', ...INPUT, '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation', '-of', 'json', file]),
  );
  const s = info.streams?.[0];
  if (!s?.width || !s?.height) throw new Error('keine Bildspur');
  const rotation = Math.abs(Number(s.side_data_list?.find((d) => 'rotation' in d)?.rotation ?? 0)) % 180;
  return rotation === 90 ? { width: s.height, height: s.width } : { width: s.width, height: s.height };
}

/** Original laden und jede bestellte Fassung bauen: mitwachsende Folie, 9:16 für Reels (Instagram, Facebook) */
async function frame(video) {
  const src = `in-${video.slot}`;
  const res = await fetch(video.src);
  if (!res.ok) throw new Error(`Original ${res.status}`);
  writeFileSync(src, Buffer.from(await res.arrayBuffer()));
  const size = shownSize(src);
  if (video.plain) await encode(video, src, size, false);
  if (video.reel) await encode(video, src, size, true);
}

async function encode(video, src, { width, height }, reel) {
  const f = await call('rahmen_bild', { slot: video.slot, width, height, reel });
  writeFileSync('rahmen.png', Buffer.from(f.png, 'base64'));
  const out = `out-${video.slot}${reel ? '-reel' : ''}.mp4`;
  // Video auf das Fenster zuschneiden, auf die Folie setzen, Rahmen darüber (Ecken des Fensters weich)
  const graph =
    `[0:v]scale=${f.w}:${f.h}:force_original_aspect_ratio=increase,crop=${f.w}:${f.h},setsar=1,` +
    `pad=${f.W}:${f.H}:${f.x}:${f.y}:color=white[v];[v][1:v]overlay=0:0,format=yuv420p[o]`;
  run('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    ...INPUT, '-i', src, '-i', 'rahmen.png',
    '-filter_complex', graph,
    '-map', '[o]', '-map', '0:a?',
    '-t', String(MAX_SECONDS),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-maxrate', '3M', '-bufsize', '6M', '-profile:v', 'high',
    '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart',
    out,
  ]);
  const bytes = readFileSync(out);
  const put = await fetch(f.dst, { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: bytes });
  if (!put.ok) throw new Error(`Hochladen ${put.status}`);
  console.log(`Video ${video.slot + 1}${reel ? ' (Reel)' : ''}: ${width}×${height} → ${f.W}×${f.H}, ${(bytes.length / 1e6).toFixed(1)} MB`);
}

let failed = false;
try {
  const { videos } = await call('rahmen_auftrag');
  for (const video of videos) {
    try {
      await frame(video);
    } catch (e) {
      failed = true;
      console.error(`Video ${video.slot + 1}: ${e.message}`);
    }
  }
} catch (e) {
  failed = true;
  console.error(e.message);
} finally {
  // Immer weiterposten: Wo der Rahmen fehlt, geht das Original raus
  try {
    const { results } = await call('rahmen_fertig');
    for (const [platform, r] of Object.entries(results ?? {})) console.log(`${platform}: ${r.url ? 'ok' : 'Fehler'}`);
  } catch (e) {
    failed = true;
    console.error(e.message);
  }
}
process.exit(failed ? 1 : 0);
