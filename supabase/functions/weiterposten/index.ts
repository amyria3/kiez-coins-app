// Weiterposten auf BlueSky, Mastodon, Instagram, Facebook, LinkedIn und Telegram (Daria, 05.11.2026; Facebook
// 09.11.2026; LinkedIn und Telegram 2026-11-28). Alle sechs Schnittstellen kosten nichts. Hat der Post ein Video, geht
// es auf Instagram und Facebook als Reel raus, auf BlueSky und Mastodon als Video statt der Fotos (beide mischen nicht),
// auf Telegram im Album an der Stelle seines Standbilds (Maria Arkadieff, 2026-12-23).
//
// Anfragen (POST, mit Anmeldung der Person im Header Authorization):
//   { action: 'connect', platform: 'bluesky', handle, password }      App-Passwort aus BlueSky › Einstellungen
//   { action: 'connect', platform: 'mastodon', instance, token }      Zugangs-Token aus Mastodon › Entwicklung
//   { action: 'connect', platform: 'instagram', token, account_id? }  Zugangs-Token aus Meta for Developers (Instagram-Login,
//                                                                    oder Unified Login mit Kennung des Instagram-Kontos)
//   { action: 'connect', platform: 'facebook', token }                Seiten-Zugangs-Token einer Facebook-Seite (pages_manage_posts)
//   { action: 'post', challengeId, platforms: ['bluesky', 'mastodon', 'instagram', 'facebook'], look?: { frame, watermark } }
//                                                                    look: Foto im Rahmen, mit Logo; ohne Angabe beides an
//   { action: 'post_event', eventId, platforms, look? }               Termin aus dem Schaufenster (Daria, 2026-11-18)
//   Posts und Termine aus exklusiven Schaufenstern (visibility 'invite') gehen nur nach Telegram, mit Link in die App
//   (Daria, 2026-11-28); andere Plattformen antworten mit { error: 'exclusive' }.
//   { action: 'delete', challengeId, platforms? }                    Weiterposts dort wieder löschen (ohne platforms: alle)
//   { action: 'linkedin_start', returnTo }                           Anmeldung bei LinkedIn beginnen: gibt { url } zurück.
//                                                                    LinkedIn kehrt zur Edge Function `linkedin-anmeldung` zurück,
//                                                                    die den Zugang speichert und nach returnTo weiterleitet.
//   { action: 'meta_start', platform: 'facebook' | 'instagram', returnTo }
//                                                                    Anmeldung bei Meta beginnen (Maria Arkadieff, 2026-12-21):
//                                                                    gibt { url } zurück. Meta kehrt zur Edge Function
//                                                                    `meta-anmeldung` zurück, die den Zugang speichert.
//   { action: 'telegram_start' }                                     Telegram verbinden: gibt { url } zu t.me/<bot>?start=<code>
//                                                                    zurück. „Starten“ im Chat mit dem Bot verbindet über die
//                                                                    Edge Function `telegram-bot` (Webhook).
//   { action: 'telegram_chats' }                                     Kanäle und Gruppen, in denen der Bot für die Person postet:
//                                                                    { bot, chats: [{ chat_id, title, kind, username }] }
//   { action: 'telegram_remove', chatId }                            Dort nicht mehr posten; der Bot verlässt den Chat
//   Hat der Post ein Video und ist der Rahmen gewählt, brennt erst der Workflow `video-rahmen` (GitHub Actions) den
//   Rahmen ein; bis dahin antwortet post mit { error: 'running' } und die Zeilen in crosspost_posts stehen auf „läuft“.
//   Der Workflow meldet sich mit seinem OIDC-Token (Header X-GitHub-OIDC), siehe framingRequest und github.ts.
// Antworten: { handle } bei connect, { results: { bluesky: { url } | { error } } } bei post, sonst { error }.
//
// Gepostet werden nur eigene Posts, die eine öffentliche Seite bekommen dürfen (share_challenge, Migration
// 20261103000200_teilen). Der Weiterpost enthält Titel, Text, das Foto und den Link kiezcoins.de/c/<id>.
// Zugänge stehen verschlüsselt in Supabase Vault (Migration 20261114000100_weiterposten_vault). Schreiben über
// crosspost_save, Lesen über crosspost_accounts_of, beide nur mit dem Service-Schlüssel.
//
// SUPABASE_URL, SUPABASE_ANON_KEY und SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit. Für LinkedIn zusätzlich
// LINKEDIN_CLIENT_ID (Secret der Edge Functions, aus dem LinkedIn Developer Portal). Für Telegram TELEGRAM_BOT_TOKEN
// (von @BotFather); den Benutzernamen des Bots fragt die Funktion bei Telegram ab (getMe). Für den Rahmen um Videos
// GITHUB_DISPATCH_TOKEN (github.ts); ohne ihn gehen Videos ohne Rahmen raus.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { AwsClient } from 'npm:aws4fetch@1.0.20';

import { grenze, istIntern, regeln, zuViele } from '../_shared/grenze.ts';
import { objectSize, r2Config, signedUrl } from '../_shared/r2.ts';
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';
import { Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts';

import { fromFramingWorkflow, startFraming } from './github.ts';
import { FULL_LOOK, framePhoto, frameVideo, type Look } from './rahmen.ts';
import { framedKey, framingsNeeded, parseWaiting, videoSize, videoType, WAITING_STALE_MS, waitingMark } from './video.ts';
import {
  alreadyGone,
  TELEGRAM_CAPTION_MAX,
  TELEGRAM_TEXT_MAX,
  telegramLink,
  telegramText,
  type TelegramChat,
  type TelegramRef,
} from './telegram.ts';

type Platform = 'bluesky' | 'mastodon' | 'instagram' | 'facebook' | 'linkedin' | 'telegram';
const PLATFORMS: Platform[] = ['bluesky', 'mastodon', 'instagram', 'facebook', 'linkedin', 'telegram'];
const isPlatform = (p: unknown): p is Platform => PLATFORMS.includes(p as Platform);
type Account = { platform: Platform; handle: string; instance: string; secret: string };
type Post = {
  id: string;
  title: string;
  body: string;
  link: string;
  image?: { bytes: Uint8Array; type: string; width?: number; height?: number };
  imageUrl?: string;
  /**
   * Alle Fotos des Posts in der Reihenfolge der App (bis zu 3, Migration 20261020000700), das erste ist `image`.
   * Weiterposten nimmt alle mit, nicht nur das erste (Maria Arkadieff, 22.12.2026).
   */
  photos?: Photo[];
  /**
   * Erstes noch abspielbares Video des Posts (Migration 20261222000600_videos), als signierte Adresse bei Cloudflare
   * R2. Instagram und Facebook posten es als Reel statt der Fotos (Maria Arkadieff, 2026-12-23: „Weiterposten von
   * Videos als Shorts“).
   */
  video?: Video;
  /** Gerahmte Fassung des ersten Videos in genau 9:16 für die Reels bei Instagram und Facebook, wenn es sie gibt */
  reelUrl?: string;
  /** Alle noch abspielbaren Videos nach Stelle im Post (`slot` = Stelle des Standbilds in `photos`) */
  videos?: Video[];
};
/** Video in R2: signierte Adresse und die Datei selbst, einmal je Anfrage geladen und von allen Plattformen geteilt */
type Video = { url: string; key: string; slot: number; bytes: () => Promise<Uint8Array<ArrayBuffer>> };
/** `caption`: Bildunterschrift dieses Fotos (Migration 20261223001100), leer = keine */
type Photo = { image: NonNullable<Post['image']>; url?: string; caption?: string };
/** Fotos des Posts; ältere Aufrufer kennen nur `image` */
const photosOf = (post: Post): Photo[] => post.photos?.length ? post.photos : post.image ? [{ image: post.image, url: post.imageUrl }] : [];
/** Höchstzahl Fotos je Post: BlueSky 4 (app.bsky.embed.images), Mastodon 4, Telegram 10, Instagram 20 */
const BLUESKY_PHOTOS_MAX = 4;
const MASTODON_PHOTOS_MAX = 4;
const TELEGRAM_PHOTOS_MAX = 10;
const INSTAGRAM_PHOTOS_MAX = 20;
/** Alt-Text eines Fotos: Titel, bei mehreren mit Nummer */
const altOf = (post: Post, i: number, n: number) =>
  photosOf(post)[i]?.caption || (n > 1 ? `${post.title} (${i + 1}/${n})`.trim() : post.title);

/**
 * Text mit den Bildunterschriften nummeriert am Ende, für Kanäle mit nur einem Text je Post (Instagram) und für das
 * erste Foto eines Telegram-Albums: „1/3 Asakusa …“ (Maria Arkadieff, 2026-12-23). Ohne Unterschriften der Text selbst.
 */
const withCaptions = (body: string, photos: Photo[], only?: number[]) => {
  const lines = photos
    .map((p, i) => (p.caption && (!only || only.includes(i)) ? `${i + 1}/${photos.length} ${p.caption}` : ''))
    .filter(Boolean);
  return lines.length ? [body, lines.join('\n')].filter(Boolean).join('\n\n') : body;
};

const BLUESKY = 'https://bsky.social';
/** BlueSky nimmt Bilder bis 1 MB, Texte bis 300 Zeichen. Mastodon Texte bis 500 Zeichen. */
const BLUESKY_IMAGE_MAX = 1_000_000;
/** Kantenlängen und JPEG-Qualitäten, mit denen ein zu großes Foto für BlueSky verkleinert wird, der Reihe nach */
const BLUESKY_SHRINK: [number, number][] = [[2000, 85], [1600, 80], [1600, 70], [1200, 70], [1000, 60]];
const BLUESKY_TEXT_MAX = 300;
/** Videodienst von BlueSky; ein kurzes Video ist meist nach Sekunden fertig, gewartet wird höchstens 60 Sekunden */
const BLUESKY_VIDEO = 'https://video.bsky.app';
const BLUESKY_VIDEO_TRIES = 30;
const BLUESKY_VIDEO_WAIT_MS = 2000;
/** Mastodon wandelt Videos im Hintergrund um; gewartet wird höchstens 60 Sekunden */
const MASTODON_VIDEO_TRIES = 30;
const MASTODON_VIDEO_WAIT_MS = 2000;
/** Telegram nimmt beim Hochladen durch den Bot Dateien bis 50 MB, so groß ist auch ein Video in KiezCoins höchstens */
const TELEGRAM_FILE_MAX = 50 * 1024 * 1024;
const MASTODON_TEXT_MAX = 500;
/** Instagram: Bildunterschrift bis 2200 Zeichen, nur JPEG, Foto ist Pflicht. */
const INSTAGRAM = 'https://graph.instagram.com';
const INSTAGRAM_API = `${INSTAGRAM}/v21.0`;
const INSTAGRAM_TEXT_MAX = 2200;
/** Facebook: nur Seiten, keine privaten Profile (die Schnittstelle erlaubt das nicht). Foto ist freiwillig. */
const FACEBOOK = 'https://graph.facebook.com';
const FACEBOOK_API = `${FACEBOOK}/v21.0`;
/**
 * LinkedIn: persönliches Profil über „Share on LinkedIn“ (Recht w_member_social). Text bis 3000 Zeichen, Foto
 * freiwillig. Die Schnittstelle ist versioniert (JJJJMM); eine Version gilt etwa ein Jahr.
 */
const LINKEDIN_API = 'https://api.linkedin.com/rest';
const LINKEDIN_VERSION = '202610';
const LINKEDIN_TEXT_MAX = 3000;
/** Rückkehr-Adressen nach der Anmeldung bei LinkedIn und Meta: nur die App und die Web-App */
const LOGIN_RETURN = /^(kiezcoins:\/\/|exp:\/\/|https:\/\/app\.kiezcoins\.de\/|http:\/\/localhost:\d+\/)/;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const clip = (value: string, max: number) => value.slice(0, max);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Abruf bei der Instanz der Person (BlueSky, Mastodon). Folgt keiner Weiterleitung: Eine Weiterleitung könnte auf
 * eine interne Adresse zeigen, die die Prüfung des Hostnamens umgeht (CRA-Risikobewertung, Befund 9, 2026-11-16).
 */
async function instanceFetch(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, { ...init, redirect: 'manual' });
  if (res.status >= 300 && res.status < 400) throw new Error(`redirect ${res.status}`);
  return res;
}

/** Nur echte öffentliche Adressen, keine IPs und kein localhost (die Funktion ruft die Adresse selbst auf). */
function normalizeInstance(value: string): string | null {
  try {
    const url = new URL(/^https?:\/\//.test(value) ? value : `https://${value}`);
    if (url.protocol !== 'https:') return null;
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || !host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':')) return null;
    return `https://${host}`;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// BlueSky (AT-Protokoll)
// ---------------------------------------------------------------------------

async function blueskySession(instance: string, identifier: string, password: string) {
  const res = await instanceFetch(`${instance}/xrpc/com.atproto.server.createSession`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  if (!res.ok) throw new Error('login');
  return (await res.json()) as BlueskySession;
}

type BlueskySession = {
  accessJwt: string;
  did: string;
  handle: string;
  didDoc?: { service?: { id?: string; type?: string; serviceEndpoint?: string }[] };
};

const graphemes = (value: string) => [...new Intl.Segmenter('de', { granularity: 'grapheme' }).segment(value)].map((s) => s.segment);

/** Text bis zur Grenze kürzen, in Graphemen gezählt (Emojis zählen wie ein Zeichen). */
function clipGraphemes(value: string, max: number) {
  const parts = graphemes(value);
  return parts.length <= max ? value : `${parts.slice(0, Math.max(0, max - 1)).join('').trimEnd()}…`;
}

/**
 * Foto für BlueSky: unverändert, wenn es klein genug ist, sonst als JPEG verkleinert, bis es unter 1 MB liegt.
 * Gibt auch die Maße zurück, damit BlueSky das Foto im richtigen Seitenverhältnis zeigt.
 */
async function blueskyPhoto(image: NonNullable<Post['image']>) {
  if (image.bytes.length <= BLUESKY_IMAGE_MAX && image.width && image.height) return image;
  if (image.bytes.length <= BLUESKY_IMAGE_MAX) {
    const size = await Image.decode(image.bytes).then((d) => ({ width: d.width, height: d.height })).catch(() => ({}));
    return { ...image, ...size } as typeof image & { width?: number; height?: number };
  }
  const decoded = await Image.decode(image.bytes);
  for (const [edge, quality] of BLUESKY_SHRINK) {
    const scaled = decoded.clone();
    if (Math.max(scaled.width, scaled.height) > edge) {
      if (scaled.width >= scaled.height) scaled.resize(edge, Image.RESIZE_AUTO);
      else scaled.resize(Image.RESIZE_AUTO, edge);
    }
    const bytes = await scaled.encodeJPEG(quality);
    if (bytes.length <= BLUESKY_IMAGE_MAX) return { bytes, type: 'image/jpeg', width: scaled.width, height: scaled.height };
  }
  return undefined;
}

async function postBluesky(account: Account, post: Post): Promise<string> {
  const session = await blueskySession(account.instance, account.handle, account.secret);
  const auth = { Authorization: `Bearer ${session.accessJwt}` };
  const encoder = new TextEncoder();

  // Text: Titel, Text, Link. Der Link bekommt eine Facette, damit er klickbar ist.
  const tail = `\n\n${post.link}`;
  const head = clipGraphemes([post.title, post.body].filter(Boolean).join('\n\n'), BLUESKY_TEXT_MAX - graphemes(tail).length);
  const text = head + tail;
  const byteStart = encoder.encode(head + '\n\n').length;
  const facets = [
    {
      index: { byteStart, byteEnd: byteStart + encoder.encode(post.link).length },
      features: [{ $type: 'app.bsky.richtext.facet#link', uri: post.link }],
    },
  ];

  let embed: Record<string, unknown> | undefined;
  // Video statt der Fotos: BlueSky zeigt je Post ein Video oder Fotos, nicht beides. Scheitert das Video (etwa die
  // Tagesgrenze von BlueSky), gehen die Fotos raus.
  if (post.video) {
    embed = await blueskyVideo(account, session, post, post.video).catch((e) => {
      console.error('bluesky video', (e as Error).message);
      return undefined;
    });
  }
  const photos = embed ? [] : photosOf(post).slice(0, BLUESKY_PHOTOS_MAX);
  const images: Record<string, unknown>[] = [];
  for (const [i, { image }] of photos.entries()) {
    // Fotos aus der App haben oft 1 bis 2,5 MB, BlueSky nimmt nur bis 1 MB: dann erst verkleinern (Daria, 13.11.2026)
    const photo = await blueskyPhoto(image).catch(() => undefined);
    if (!photo) continue;
    const upload = await instanceFetch(`${account.instance}/xrpc/com.atproto.repo.uploadBlob`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': photo.type },
      body: photo.bytes,
    });
    if (upload.ok) {
      const { blob } = await upload.json();
      const aspectRatio = photo.width && photo.height ? { width: photo.width, height: photo.height } : undefined;
      images.push({ alt: altOf(post, i, photos.length), image: blob, aspectRatio });
    } else {
      console.error('bluesky uploadBlob', upload.status, await upload.text().catch(() => ''));
    }
  }
  if (images.length) embed = { $type: 'app.bsky.embed.images', images };
  // Verkleinern oder Upload gescheitert: Linkkarte ohne Bild
  embed ??= { $type: 'app.bsky.embed.external', external: { uri: post.link, title: post.title, description: clip(post.body, 300) } };

  const res = await instanceFetch(`${account.instance}/xrpc/com.atproto.repo.createRecord`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      repo: session.did,
      collection: 'app.bsky.feed.post',
      record: { $type: 'app.bsky.feed.post', text, facets, embed, langs: ['de'], createdAt: new Date().toISOString() },
    }),
  });
  if (!res.ok) throw new Error(`post ${res.status}`);
  const { uri } = (await res.json()) as { uri: string };
  return `https://bsky.app/profile/${session.handle}/post/${uri.split('/').pop()}`;
}

/**
 * Video für BlueSky über den Videodienst video.bsky.app: Er wandelt das Video um und legt es beim eigenen Server der
 * Person (PDS) ab. Dafür braucht es einen kurzlebigen Dienst-Token des PDS. Gibt das fertige Embed zurück.
 */
async function blueskyVideo(account: Account, session: BlueskySession, post: Post, video: Video): Promise<Record<string, unknown>> {
  const pds =
    session.didDoc?.service?.find((s) => s.id === '#atproto_pds' || s.type === 'AtprotoPersonalDataServer')?.serviceEndpoint ??
    account.instance;
  const params = new URLSearchParams({
    aud: `did:web:${new URL(pds).hostname}`,
    lxm: 'com.atproto.repo.uploadBlob',
    exp: String(Math.floor(Date.now() / 1000) + 30 * 60),
  });
  const authRes = await instanceFetch(`${account.instance}/xrpc/com.atproto.server.getServiceAuth?${params}`, {
    headers: { Authorization: `Bearer ${session.accessJwt}` },
  });
  if (!authRes.ok) throw new Error(`auth ${authRes.status}`);
  const { token } = (await authRes.json()) as { token: string };
  const bytes = await video.bytes();
  const name = `${crypto.randomUUID()}.${video.key.split('.').pop()}`;
  const upload = await fetch(
    `${BLUESKY_VIDEO}/xrpc/app.bsky.video.uploadVideo?did=${encodeURIComponent(session.did)}&name=${encodeURIComponent(name)}`,
    { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': videoType(video.key) }, body: bytes },
  );
  type Job = { jobId?: string; state?: string; blob?: unknown; error?: string; message?: string };
  const answer = (await upload.json().catch(() => ({}))) as Job & { jobStatus?: Job };
  // Dasselbe Video schon einmal hochgeladen: BlueSky antwortet mit dem alten Auftrag
  let job: Job = answer.jobStatus ?? answer;
  if (!job.jobId && !job.blob) throw new Error(`upload ${upload.status} ${clip(job.message ?? job.error ?? '', 200)}`.trim());
  for (let i = 0; !job.blob && i < BLUESKY_VIDEO_TRIES; i++) {
    if (job.state === 'JOB_STATE_FAILED') throw new Error(`failed ${clip(job.error ?? job.message ?? '', 200)}`.trim());
    await wait(BLUESKY_VIDEO_WAIT_MS);
    const res = await fetch(`${BLUESKY_VIDEO}/xrpc/app.bsky.video.getJobStatus?jobId=${encodeURIComponent(job.jobId ?? '')}`);
    if (res.ok) job = ((await res.json()) as { jobStatus: Job }).jobStatus;
  }
  if (!job.blob) throw new Error('processing');
  const size = videoSize(bytes);
  return { $type: 'app.bsky.embed.video', video: job.blob, alt: post.title, ...(size ? { aspectRatio: size } : {}) };
}

// ---------------------------------------------------------------------------
// Mastodon
// ---------------------------------------------------------------------------

async function mastodonAccount(instance: string, token: string) {
  const res = await instanceFetch(`${instance}/api/v1/accounts/verify_credentials`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error('login');
  return (await res.json()) as { acct: string };
}


async function postMastodon(account: Account, post: Post): Promise<string> {
  const auth = { Authorization: `Bearer ${account.secret}` };
  const mediaIds: string[] = [];
  // Mastodon nimmt je Beitrag ein Video oder bis zu 4 Fotos. Scheitert das Video, gehen die Fotos raus.
  if (post.video) {
    const id = await mastodonVideo(account, post, post.video).catch((e) => {
      console.error('mastodon video', (e as Error).message);
      return undefined;
    });
    if (id) mediaIds.push(id);
  }
  const photos = mediaIds.length ? [] : photosOf(post).slice(0, MASTODON_PHOTOS_MAX);
  for (const [i, { image }] of photos.entries()) {
    const form = new FormData();
    form.append('file', new Blob([image.bytes], { type: image.type }), 'foto');
    form.append('description', altOf(post, i, photos.length));
    const media = await instanceFetch(`${account.instance}/api/v2/media`, { method: 'POST', headers: auth, body: form });
    if (media.ok) mediaIds.push(((await media.json()) as { id: string }).id);
  }
  const tail = `\n\n${post.link}`;
  // Mastodon zählt jeden Link als 23 Zeichen
  const head = clip([post.title, post.body].filter(Boolean).join('\n\n'), MASTODON_TEXT_MAX - 25);
  const body = JSON.stringify({ status: head + tail, media_ids: mediaIds, visibility: 'public', language: 'de' });
  // Ein Schlüssel pro Aufruf: schützt die Wiederholungen unten vor Doppelposts, erlaubt aber neues Posten nach dem Löschen
  const idempotencyKey = `${post.id}-${crypto.randomUUID()}`;
  // Ein frisch hochgeladenes Foto ist manchmal noch in Arbeit (422). Dann kurz warten und noch einmal.
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await instanceFetch(`${account.instance}/api/v1/statuses`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body,
    });
    if (res.ok) return ((await res.json()) as { url: string }).url;
    if (res.status !== 422 || !mediaIds.length) throw new Error(`post ${res.status}`);
    await wait(2000);
  }
  throw new Error('media');
}

/** Video zu Mastodon hochladen; Mastodon wandelt es im Hintergrund um (202), bis dahin fehlt `url` */
async function mastodonVideo(account: Account, post: Post, video: Video): Promise<string> {
  const auth = { Authorization: `Bearer ${account.secret}` };
  const form = new FormData();
  form.append('file', new Blob([await video.bytes()], { type: videoType(video.key) }), `video.${video.key.split('.').pop()}`);
  form.append('description', post.title);
  const res = await instanceFetch(`${account.instance}/api/v2/media`, { method: 'POST', headers: auth, body: form });
  if (!res.ok) throw new Error(`upload ${res.status}`);
  const media = (await res.json()) as { id: string; url: string | null };
  for (let i = 0; !media.url && i < MASTODON_VIDEO_TRIES; i++) {
    await wait(MASTODON_VIDEO_WAIT_MS);
    const check = await instanceFetch(`${account.instance}/api/v1/media/${media.id}`, { headers: auth });
    // 206: noch in Arbeit, 200: fertig
    if (check.status === 200) media.url = ((await check.json()) as { url: string | null }).url;
  }
  if (!media.url) throw new Error('processing');
  return media.id;
}

// ---------------------------------------------------------------------------
// Instagram (Instagram-API mit Instagram-Login). Das Foto holt Instagram selbst über die öffentliche Adresse.
// ---------------------------------------------------------------------------

async function instagram(
  path: string,
  token: string,
  init?: { method?: string; params?: Record<string, string> },
  api: string = INSTAGRAM_API,
) {
  const url = new URL(`${api}/${path}`);
  for (const [k, v] of Object.entries(init?.params ?? {})) url.searchParams.set(k, v);
  url.searchParams.set('access_token', token);
  const res = await fetch(url, { method: init?.method ?? 'GET' });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`instagram ${res.status} ${clip(body?.error?.message ?? '', 200)}`.trim());
  return body as Record<string, unknown>;
}

/**
 * Zwei Arten Token (Maria Arkadieff, 2026-12-22): Instagram-Login (graph.instagram.com, „me“) und den Token, den das
 * Meta-Dashboard bei „API setup with Unified login“ erzeugt. Letzterer ist ein Systemnutzer-Token ohne Ablauf; er gilt
 * nur auf graph.facebook.com und kennt kein „me“, deshalb braucht er die Kennung des Instagram-Kontos (steht im
 * Dashboard unter dem Kontonamen). instance hält dann `${FACEBOOK}/<Kennung>`, wie bei Facebook-Seiten.
 */
const instagramRoute = (account: Pick<Account, 'instance'>) =>
  account.instance.startsWith(FACEBOOK)
    ? { api: FACEBOOK_API, me: account.instance.slice(FACEBOOK.length + 1) }
    : { api: INSTAGRAM_API, me: 'me' };

async function instagramAccount(token: string, accountId: string) {
  try {
    const me = await instagram('me', token, { params: { fields: 'user_id,username' } });
    return { username: String(me.username ?? ''), instance: INSTAGRAM };
  } catch {
    if (!/^\d{5,25}$/.test(accountId)) throw new Error('login');
  }
  try {
    const ig = await instagram(accountId, token, { params: { fields: 'id,username' } }, FACEBOOK_API);
    return { username: String(ig.username ?? ''), instance: `${FACEBOOK}/${accountId}` };
  } catch {
    throw new Error('login');
  }
}

/** Hier löscht KiezCoins nicht, die Person löscht den Beitrag dort selbst. reason: warum (für die Meldung in der App). */
class ByHand extends Error {
  constructor(readonly reason: 'instagram_login' | 'permission') {
    super('by_hand');
  }
}

/**
 * Instagram-Beitrag (Foto, Karussell, Reel) löschen: DELETE /<Medien-ID> (Meta, seit 03.12.2025). Das geht nur auf
 * graph.facebook.com mit der Berechtigung instagram_manage_contents, also mit dem Token aus „Unified login“ bzw.
 * Facebook-Login. Ein Token vom Instagram-Login (graph.instagram.com) kann es nicht, ein Token ohne die Berechtigung
 * auch nicht („(#10) Insufficient permissions“, 2026-12-22). Dann bleibt es beim Selbst-Löschen.
 */
async function deleteInstagram(account: Account, link: string, page?: Account) {
  const id = link.split('#').pop();
  if (!id || !/^\d+$/.test(id)) throw new Error('delete id');
  // Der Systemnutzer-Token aus „Unified login“ bekommt instagram_manage_contents nicht (Meta-Dashboard, 23.12.2026).
  // Darum zuerst der Token der verbundenen Facebook-Seite: Er darf es, wenn das Instagram-Konto mit der Seite verknüpft
  // ist und die Anmeldung „Weiterposten auf Seiten“ instagram_manage_contents enthält. Sonst der Instagram-Token.
  const tokens = [page?.secret, instagramRoute(account).api === FACEBOOK_API ? account.secret : undefined].filter(
    (t): t is string => !!t,
  );
  if (!tokens.length) throw new ByHand('instagram_login');
  for (const token of tokens) {
    try {
      await instagram(id, token, { method: 'DELETE' }, FACEBOOK_API);
      return;
    } catch (e) {
      const message = (e as Error).message;
      // Erst die Berechtigung: Meta meldet fehlende Rechte auch als „does not exist … missing permissions“
      if (/instagram 403|\(#10\)|\(#200\)|permission/i.test(message)) continue;
      // Dort schon gelöscht
      if (/instagram 404|does not exist/.test(message)) return;
      throw e;
    }
  }
  throw new ByHand('permission');
}

async function postInstagram(account: Account, post: Post): Promise<string> {
  if (post.video) return postInstagramReel(account, post, post.reelUrl ?? post.video.url);
  // Instagram nimmt nur Posts mit Foto, und nur JPEG
  if (!post.imageUrl || (post.image && !/jpe?g/.test(post.image.type))) throw new Error('no_photo');
  const { api, me } = instagramRoute(account);
  const caption = `${clip([post.title, post.body].filter(Boolean).join('\n\n'), INSTAGRAM_TEXT_MAX - post.link.length - 4)}\n\n${post.link}`;
  // Instagram lädt jedes Foto erst herunter. Bis es fertig ist, kurz warten.
  const ready = async (id: string) => {
    for (let attempt = 0; attempt < 10; attempt++) {
      const status = await instagram(id, account.secret, { params: { fields: 'status_code' } }, api);
      if (status.status_code === 'FINISHED') return;
      if (status.status_code === 'ERROR' || status.status_code === 'EXPIRED') throw new Error(`media ${status.status_code}`);
      await wait(2000);
    }
  };
  const usable = photosOf(post)
    .filter((p) => p.url && /jpe?g/.test(p.image.type))
    .slice(0, INSTAGRAM_PHOTOS_MAX);
  const urls = usable.map((p) => p.url!);
  let creationId: string;
  if (urls.length > 1) {
    // Instagram hat nur einen Text fürs Karussell: Bildunterschriften nummeriert ans Ende (Maria Arkadieff, 2026-12-23)
    const text = withCaptions([post.title, post.body].filter(Boolean).join('\n\n'), usable);
    const caption = `${clip(text, INSTAGRAM_TEXT_MAX - post.link.length - 4)}\n\n${post.link}`;
    // Mehrere Fotos als Karussell: erst jedes Foto als Teil, dann der Beitrag mit der Bildunterschrift
    const children: string[] = [];
    for (const url of urls) {
      const child = await instagram(`${me}/media`, account.secret, { method: 'POST', params: { image_url: url, is_carousel_item: 'true' } }, api);
      children.push(String(child.id));
    }
    for (const child of children) await ready(child);
    const container = await instagram(
      `${me}/media`,
      account.secret,
      { method: 'POST', params: { media_type: 'CAROUSEL', children: children.join(','), caption } },
      api,
    );
    creationId = String(container.id);
  } else {
    const container = await instagram(`${me}/media`, account.secret, { method: 'POST', params: { image_url: post.imageUrl, caption } }, api);
    creationId = String(container.id);
  }
  await ready(creationId);
  const published = await instagram(`${me}/media_publish`, account.secret, { method: 'POST', params: { creation_id: creationId } }, api);
  const media = await instagram(String(published.id), account.secret, { params: { fields: 'permalink' } }, api);
  // Kennung vorne an den Link, damit das Löschen sie findet (Permalinks enthalten sie nicht)
  return `${media.permalink ?? 'https://www.instagram.com/'}#${published.id}`;
}

/**
 * Video als Reel. Instagram lädt das Video selbst von der signierten Adresse und verarbeitet es; das dauert länger als
 * ein Foto, deshalb bis gut eine Minute warten. share_to_feed: das Reel erscheint auch im Profilraster.
 */
async function postInstagramReel(account: Account, post: Post, videoUrl: string): Promise<string> {
  const { api, me } = instagramRoute(account);
  const caption = `${clip([post.title, post.body].filter(Boolean).join('\n\n'), INSTAGRAM_TEXT_MAX - post.link.length - 4)}\n\n${post.link}`;
  const container = await instagram(
    `${me}/media`,
    account.secret,
    { method: 'POST', params: { media_type: 'REELS', video_url: videoUrl, caption, share_to_feed: 'true' } },
    api,
  );
  const id = String(container.id);
  for (let attempt = 0; ; attempt++) {
    const status = await instagram(id, account.secret, { params: { fields: 'status_code' } }, api);
    if (status.status_code === 'FINISHED') break;
    if (status.status_code === 'ERROR' || status.status_code === 'EXPIRED') throw new Error(`reel ${status.status_code}`);
    if (attempt >= REEL_WAIT_TRIES) throw new Error('reel timeout');
    await wait(REEL_WAIT_MS);
  }
  const published = await instagram(`${me}/media_publish`, account.secret, { method: 'POST', params: { creation_id: id } }, api);
  const media = await instagram(String(published.id), account.secret, { params: { fields: 'permalink' } }, api);
  return `${media.permalink ?? 'https://www.instagram.com/'}#${published.id}`;
}

/** Warten auf die Verarbeitung eines Videos bei Meta: 25 × 3 Sekunden. Mehr nicht: Die Funktion darf insgesamt nur 150 Sekunden laufen (Supabase Free) */
const REEL_WAIT_TRIES = 25;
const REEL_WAIT_MS = 3000;

// ---------------------------------------------------------------------------
// Facebook-Seite (Graph-API mit Seiten-Zugangs-Token). Das Foto holt Facebook selbst über die öffentliche Adresse.
// ---------------------------------------------------------------------------

async function facebook(path: string, token: string, init?: { method?: string; params?: Record<string, string> }) {
  const url = new URL(`${FACEBOOK_API}/${path}`);
  for (const [k, v] of Object.entries(init?.params ?? {})) url.searchParams.set(k, v);
  url.searchParams.set('access_token', token);
  const res = await fetch(url, { method: init?.method ?? 'GET' });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`facebook ${res.status} ${clip(body?.error?.message ?? '', 200)}`.trim());
  return body as Record<string, unknown>;
}

/** Mit einem Seiten-Token liefert `me` die Seite selbst */
async function facebookPage(token: string) {
  try {
    const me = await facebook('me', token, { params: { fields: 'id,name' } });
    if (!me.id) throw new Error('login');
    return { id: String(me.id), name: String(me.name ?? '') };
  } catch {
    throw new Error('login');
  }
}

async function postFacebook(account: Account, post: Post): Promise<string> {
  const message = [post.title, post.body, post.link].filter(Boolean).join('\n\n');
  // instance enthält die Kennung der Seite
  const page = account.instance.split('/').pop()!;
  if (post.video) return postFacebookVideo(account, page, post.reelUrl ?? post.video.url, message);
  const withUrl = photosOf(post).filter((p) => p.url);
  const urls = withUrl.map((p) => p.url!);
  let created: Record<string, unknown>;
  if (urls.length > 1) {
    // Mehrere Fotos in einem Beitrag: erst unveröffentlicht hochladen, dann der Beitrag mit allen (Graph-API, attached_media).
    // Jedes Foto trägt seine Bildunterschrift (Maria Arkadieff, 2026-12-23).
    const params: Record<string, string> = { message };
    for (const [i, url] of urls.entries()) {
      const caption = withUrl[i].caption;
      const photo = await facebook(`${page}/photos`, account.secret, { method: 'POST', params: { url, published: 'false', ...(caption ? { caption } : {}) } });
      params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: String(photo.id) });
    }
    created = await facebook(`${page}/feed`, account.secret, { method: 'POST', params });
  } else {
    created = post.imageUrl
      ? await facebook(`${page}/photos`, account.secret, { method: 'POST', params: { url: post.imageUrl, caption: message } })
      : await facebook(`${page}/feed`, account.secret, { method: 'POST', params: { message, link: post.link } });
  }
  const id = String(created.post_id ?? created.id);
  const info = await facebook(id, account.secret, { params: { fields: 'permalink_url' } }).catch(() => ({}) as Record<string, unknown>);
  // Kennung hinten an den Link, damit das Löschen sie findet
  return `${info.permalink_url ?? `https://www.facebook.com/${id}`}#${id}`;
}

/**
 * Video auf der Seite: als Reel (Reels Publishing API, höchstens 90 Sekunden und 30 am Tag). Nimmt Facebook es als
 * Reel nicht an, etwa weil es länger ist (unsere Videos dürfen bis 120 Sekunden), geht es als normales Video raus.
 * Facebook holt das Video selbst von der signierten Adresse (file_url).
 */
async function postFacebookVideo(account: Account, page: string, videoUrl: string, message: string): Promise<string> {
  let id: string;
  try {
    const start = await facebook(`${page}/video_reels`, account.secret, { method: 'POST', params: { upload_phase: 'start' } });
    id = String(start.video_id);
    const upload = await fetch(`https://rupload.facebook.com/video-upload/v21.0/${id}`, {
      method: 'POST',
      headers: { Authorization: `OAuth ${account.secret}`, file_url: videoUrl },
    });
    if (!upload.ok) throw new Error(`facebook upload ${upload.status}`);
    await facebook(`${page}/video_reels`, account.secret, {
      method: 'POST',
      params: { upload_phase: 'finish', video_id: id, video_state: 'PUBLISHED', description: message },
    });
  } catch (e) {
    console.error('facebook reel', (e as Error).message);
    const video = await facebook(`${page}/videos`, account.secret, { method: 'POST', params: { file_url: videoUrl, description: message } });
    id = String(video.id);
  }
  const info = await facebook(id, account.secret, { params: { fields: 'permalink_url' } }).catch(() => ({}) as Record<string, unknown>);
  const link = String(info.permalink_url ?? `/${id}`);
  return `${link.startsWith('http') ? link : `https://www.facebook.com${link}`}#${id}`;
}

async function deleteFacebook(account: Account, link: string) {
  const id = link.split('#').pop();
  if (!id) throw new Error('delete id');
  try {
    await facebook(id, account.secret, { method: 'DELETE' });
  } catch (e) {
    // Dort schon gelöscht
    if (!/facebook 404|does not exist/.test((e as Error).message)) throw e;
  }
}

// ---------------------------------------------------------------------------
// LinkedIn (Posts-API, persönliches Profil). Den Zugang holt die Edge Function `linkedin-anmeldung` per OAuth.
// ---------------------------------------------------------------------------

const linkedinHeaders = (token: string) => ({
  Authorization: `Bearer ${token}`,
  'LinkedIn-Version': LINKEDIN_VERSION,
  'X-Restli-Protocol-Version': '2.0.0',
  'Content-Type': 'application/json',
});

/** LinkedIn liest den Text als „little text“: Diese Zeichen brauchen einen Backslash, sonst fällt der Post durch. */
const linkedinEscape = (value: string) => value.replace(/[\\|{}@\[\]()<>#*_~]/g, (c) => `\\${c}`);

async function linkedinImage(account: Account, image: NonNullable<Post['image']>): Promise<string> {
  const init = await fetch(`${LINKEDIN_API}/images?action=initializeUpload`, {
    method: 'POST',
    headers: linkedinHeaders(account.secret),
    body: JSON.stringify({ initializeUploadRequest: { owner: account.instance } }),
  });
  if (!init.ok) throw new Error(`linkedin image ${init.status}`);
  const { value } = (await init.json()) as { value: { uploadUrl: string; image: string } };
  const upload = await fetch(value.uploadUrl, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${account.secret}`, 'Content-Type': image.type },
    body: image.bytes,
  });
  if (!upload.ok) throw new Error(`linkedin upload ${upload.status}`);
  return value.image;
}

async function postLinkedin(account: Account, post: Post): Promise<string> {
  // Erst kürzen, dann maskieren: Masken verlängern den Text, deshalb mit Puffer
  const text = linkedinEscape(clip([post.title, post.body].filter(Boolean).join('\n\n'), LINKEDIN_TEXT_MAX - post.link.length - 400));
  // Ohne Foto geht der Post als Text mit Link raus; scheitert das Foto, ebenso
  const imageUrn = post.image ? await linkedinImage(account, post.image).catch(() => undefined) : undefined;
  const res = await fetch(`${LINKEDIN_API}/posts`, {
    method: 'POST',
    headers: linkedinHeaders(account.secret),
    body: JSON.stringify({
      author: account.instance,
      commentary: `${text}\n\n${post.link}`,
      visibility: 'PUBLIC',
      distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
      ...(imageUrn ? { content: { media: { id: imageUrn, altText: clip(post.title, 300) } } } : {}),
      lifecycleState: 'PUBLISHED',
      isReshareDisabledByAuthor: false,
    }),
  });
  if (res.status === 401) throw new Error('expired');
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(`linkedin ${res.status} ${clip(body?.message ?? '', 200)}`.trim());
  }
  // Die Kennung (urn:li:share:… oder urn:li:ugcPost:…) steht im Kopf der Antwort und im Link
  const urn = res.headers.get('x-restli-id');
  if (!urn) throw new Error('linkedin id');
  return `https://www.linkedin.com/feed/update/${urn}/`;
}

async function deleteLinkedin(account: Account, link: string) {
  const urn = link.split('/').filter(Boolean).pop();
  if (!urn?.startsWith('urn:li:')) throw new Error('delete id');
  const res = await fetch(`${LINKEDIN_API}/posts/${encodeURIComponent(urn)}`, {
    method: 'DELETE',
    headers: linkedinHeaders(account.secret),
  });
  // 404: dort schon gelöscht
  if (!res.ok && res.status !== 404) throw new Error(`delete ${res.status}`);
}

// ---------------------------------------------------------------------------
// Telegram (Bot-API, Daria 2026-11-28). Ein Bot für alle: TELEGRAM_BOT_TOKEN. Telegram: instance = Chat-ID des
// privaten Chats mit dem Bot (gleich der Telegram-Kennung der Person), secret = dieselbe Kennung (Vault braucht einen
// Wert). Jeder Post geht in den privaten Chat zum Weiterleiten in Gruppen ohne Bots, und zusätzlich in jeden Kanal und
// jede Gruppe aus telegram_chats, in die die Person den Bot aufgenommen hat (Migration 20261128000200).
// ---------------------------------------------------------------------------

/** Aufruf der Bot-API; Fehler mit der Beschreibung von Telegram */
async function telegram(method: string, body: Record<string, unknown> | FormData) {
  const token = Deno.env.get('TELEGRAM_BOT_TOKEN');
  if (!token) throw new Error('not_configured');
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    ...(body instanceof FormData ? { body } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: unknown; description?: string };
  if (!data.ok) throw new Error(`telegram ${res.status} ${clip(data.description ?? '', 200)}`.trim());
  return data.result;
}

/** Benutzername des Bots ohne @, einmal je Instanz bei Telegram abgefragt. Leer, wenn Telegram nicht eingerichtet ist. */
let botName: Promise<string> | undefined;
const telegramBot = () =>
  (botName ??= telegram('getMe', {})
    .then((me) => String((me as { username?: string }).username ?? ''))
    .catch(() => {
      botName = undefined;
      return '';
    }));

/** Kanäle und Gruppen, die die Person (Telegram-Kennung) mit dem Bot verbunden hat */
async function telegramChatsOf(admin: SupabaseClient, telegramUser: string): Promise<TelegramChat[]> {
  const { data } = await admin
    .from('telegram_chats')
    .select('chat_id, title, kind, username')
    .eq('added_by', Number(telegramUser))
    .order('created_at');
  return (data ?? []) as TelegramChat[];
}

/** Sendet den Post in einen Chat. Bei mehreren Fotos ein Album, der Text steht am ersten Foto. Erste Nachricht zuerst. */
async function sendTelegram(chat: number, post: Post, withVideos = true): Promise<TelegramRef[]> {
  const photos = photosOf(post).slice(0, TELEGRAM_PHOTOS_MAX);
  // Videos stehen im Album an der Stelle ihres Standbilds; Telegram mischt Fotos und Videos in einem Album
  const videos = withVideos ? (post.videos ?? []).filter((v) => v.slot < photos.length) : [];
  if (videos.length) {
    try {
      return await sendTelegramMedia(chat, post, photos, videos);
    } catch (e) {
      console.error('telegram video', chat, (e as Error).message);
      return sendTelegram(chat, post, false);
    }
  }
  if (photos.length > 1) {
    const form = new FormData();
    form.set('chat_id', String(chat));
    const media = photos.map(({ image }, i) => {
      form.set(`p${i}`, new Blob([image.bytes], { type: image.type }), `kiezcoins-${i + 1}.jpg`);
      // Text des Posts am ersten Foto, dazu dessen Bildunterschrift; die weiteren Fotos tragen ihre eigene (2026-12-23)
      const caption = i ? photos[i].caption : telegramText(post.title, withCaptions(post.body, photos, [0]), post.link, TELEGRAM_CAPTION_MAX);
      return { type: 'photo', media: `attach://p${i}`, ...(caption ? { caption } : {}) };
    });
    form.set('media', JSON.stringify(media));
    const messages = (await telegram('sendMediaGroup', form)) as { message_id: number }[];
    return messages.map((m) => ({ chat, message: m.message_id }));
  }
  let result: { message_id: number };
  if (post.image) {
    const form = new FormData();
    form.set('chat_id', String(chat));
    form.set('caption', telegramText(post.title, post.body, post.link, TELEGRAM_CAPTION_MAX));
    form.set('photo', new Blob([post.image.bytes], { type: post.image.type }), 'kiezcoins.jpg');
    result = (await telegram('sendPhoto', form)) as { message_id: number };
  } else {
    result = (await telegram('sendMessage', {
      chat_id: chat,
      text: telegramText(post.title, post.body, post.link, TELEGRAM_TEXT_MAX),
    })) as { message_id: number };
  }
  return [{ chat, message: result.message_id }];
}

/** Album oder einzelnes Video mit Videos an der Stelle ihrer Standbilder, Text am ersten Teil */
async function sendTelegramMedia(chat: number, post: Post, photos: Photo[], videos: Video[]): Promise<TelegramRef[]> {
  const form = new FormData();
  form.set('chat_id', String(chat));
  const caption = telegramText(post.title, photos.length > 1 ? withCaptions(post.body, photos, [0]) : post.body, post.link, TELEGRAM_CAPTION_MAX);
  const media: Record<string, unknown>[] = [];
  for (const [i, { image }] of photos.entries()) {
    const video = videos.find((v) => v.slot === i);
    if (video) {
      const bytes = await video.bytes();
      if (bytes.length > TELEGRAM_FILE_MAX) throw new Error('too_large');
      const ext = video.key.split('.').pop();
      form.set(`v${i}`, new Blob([bytes], { type: videoType(video.key) }), `kiezcoins-${i + 1}.${ext}`);
      const size = videoSize(bytes);
      media.push({ type: 'video', media: `attach://v${i}`, supports_streaming: true, ...(size ?? {}) });
    } else {
      form.set(`p${i}`, new Blob([image.bytes], { type: image.type }), `kiezcoins-${i + 1}.jpg`);
      media.push({ type: 'photo', media: `attach://p${i}` });
    }
    const own = photos[i].caption;
    if (i && own) media[i] = { ...media[i], caption: own };
  }
  media[0] = { ...media[0], caption };
  if (media.length > 1) {
    form.set('media', JSON.stringify(media));
    const messages = (await telegram('sendMediaGroup', form)) as { message_id: number }[];
    return messages.map((m) => ({ chat, message: m.message_id }));
  }
  // Nur ein Video: sendVideo mit der Datei unter dem Feld `video`
  const { width, height } = media[0] as { width?: number; height?: number };
  form.set('video', form.get('v0') as File);
  form.delete('v0');
  form.set('caption', caption);
  form.set('supports_streaming', 'true');
  if (width && height) {
    form.set('width', String(width));
    form.set('height', String(height));
  }
  const result = (await telegram('sendVideo', form)) as { message_id: number };
  return [{ chat, message: result.message_id }];
}

/**
 * Erst der private Chat, dann die Kanäle und Gruppen. Klappt es irgendwo, gilt der Post als weitergepostet; die
 * Kennungen aller gesendeten Nachrichten stehen in `refs` zum Löschen. Klappt es nirgends, kommt der erste Fehler.
 */
async function postTelegram(admin: SupabaseClient, account: Account, post: Post): Promise<Sent> {
  const targets: { chat: number; username: string | null }[] = [
    { chat: Number(account.instance), username: null },
    ...(await telegramChatsOf(admin, account.instance)).map((c) => ({ chat: Number(c.chat_id), username: c.username })),
  ];
  const sent: { ref: TelegramRef; username: string | null }[] = [];
  const refs: TelegramRef[] = [];
  let firstError: Error | undefined;
  for (const [i, target] of targets.entries()) {
    try {
      const messages = await sendTelegram(target.chat, post);
      sent.push({ ref: messages[0], username: target.username });
      refs.push(...messages);
    } catch (e) {
      // Privater Chat gesperrt (403): Die Person hat den Bot blockiert oder den Chat gelöscht
      const error = i === 0 && /telegram 403/.test((e as Error).message) ? new Error('blocked') : (e as Error);
      firstError ??= error;
      console.error('telegram', target.chat, error.message);
    }
  }
  if (!sent.length) throw firstError ?? new Error('telegram');
  return { url: telegramLink(sent, await telegramBot()), refs };
}

/** Alle Nachrichten eines Weiterposts löschen. Weitergeleitete Kopien in Gruppen bleiben, die hat die Person gesendet. */
async function deleteTelegram(refs: unknown) {
  for (const ref of Array.isArray(refs) ? (refs as TelegramRef[]) : []) {
    try {
      await telegram('deleteMessage', { chat_id: ref.chat, message_id: ref.message });
    } catch (e) {
      if (!alreadyGone((e as Error).message)) throw e;
    }
  }
}

// ---------------------------------------------------------------------------
// Löschen: Der Link in crosspost_posts enthält die Kennung des Posts (letzter Teil des Pfads).
// ---------------------------------------------------------------------------

async function deleteBluesky(account: Account, link: string) {
  const session = await blueskySession(account.instance, account.handle, account.secret);
  const res = await instanceFetch(`${account.instance}/xrpc/com.atproto.repo.deleteRecord`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.accessJwt}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ repo: session.did, collection: 'app.bsky.feed.post', rkey: link.split('/').pop() }),
  });
  if (!res.ok) throw new Error(`delete ${res.status}`);
}

async function deleteMastodon(account: Account, link: string) {
  const id = new URL(link).pathname.split('/').pop();
  const res = await instanceFetch(`${account.instance}/api/v1/statuses/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${account.secret}` },
  });
  // 404: dort schon gelöscht
  if (!res.ok && res.status !== 404) throw new Error(`delete ${res.status}`);
}

// ---------------------------------------------------------------------------

/** Post einmal pro Anfrage laden; das Foto kommt im gewählten Look (Rahmen, Logo) */
async function loadPost(admin: SupabaseClient, challengeId: string, look: Look): Promise<Omit<Post, 'link'>> {
  const { data: c, error } = await admin
    .from('challenges')
    .select('*')
    .eq('id', challengeId)
    .single();
  if (error || !c) throw new Error('challenge');
  const path = c.image_after_path ?? c.image_path ?? c.image_before_path;
  // Post nur mit Text (Migration 20261107000100): Ohne Beschreibung gehen die Blätter als Text weiter (2026-11-29)
  const pages = Array.isArray(c.pages) ? (c.pages as unknown[]).filter((x): x is string => typeof x === 'string') : [];
  const body = (c.body ?? '').trim() || pages.map((x) => x.trim()).filter(Boolean).join('\n\n');
  const extras = Array.isArray(c.extra_image_paths) ? (c.extra_image_paths as unknown[]).filter((x): x is string => typeof x === 'string' && !!x) : [];
  // Mehrere Fotos (Hauptfoto + bis zu 2 weitere): alle weiterposten, jedes mit Seitenzahl im Rahmen (Maria, 22.12.2026)
  const paths = c.image_path && extras.length ? [c.image_path, ...extras] : [path];
  const author = look.frame ? await loadAuthor(admin, c.author_id) : undefined;
  // Bildunterschrift je Foto (Migration 20261223001100); `*` oben, damit das Laden auch ohne die Spalte klappt
  const captions = Array.isArray(c.photo_captions) && paths.length > 1 ? (c.photo_captions as unknown[]) : [];
  const photos: Photo[] = [];
  for (const [i, p] of paths.entries()) {
    const loaded = await loadImage(admin, p, i ? `${c.id}-${i + 1}` : c.id, c.author_id, look, { index: i, count: paths.length }, author);
    const caption = typeof captions[i] === 'string' ? (captions[i] as string).trim() : '';
    if (loaded.image) photos.push({ image: loaded.image, url: loaded.imageUrl, ...(caption ? { caption } : {}) });
  }
  const videos = await loadVideos(c.videos, look.frame);
  const reelUrl = look.frame ? await loadReelUrl(c.videos) : undefined;
  return { id: c.id, title: (c.title ?? '').trim(), body, image: photos[0]?.image, imageUrl: photos[0]?.url, photos, video: videos[0], reelUrl, videos };
}

/** Höchstgröße eines Videos, wie in der App und in der Edge Function `videos` */
const VIDEO_MAX_BYTES = 50 * 1024 * 1024;

/** Signierte Adresse gilt 6 Stunden: genug, bis Instagram und Facebook das Video geholt haben */
const VIDEO_URL_SECONDS = 6 * 60 * 60;

type VideoRow = { slot: number; key: string; until: string };

/** Videos (nach Stelle im Post), deren 7 Tage noch laufen */
function playableVideos(videos: unknown): VideoRow[] {
  return (Array.isArray(videos) ? (videos as { slot?: unknown; key?: unknown; until?: unknown }[]) : [])
    .filter((v) => typeof v?.key === 'string' && typeof v.until === 'string' && Date.parse(v.until) > Date.now())
    .map((v) => ({ slot: Number(v.slot ?? 0), key: v.key as string, until: v.until as string }))
    .sort((a, b) => a.slot - b.slot);
}

const r2Client = (config: NonNullable<ReturnType<typeof r2Config>>) =>
  new AwsClient({ accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey, service: 's3', region: 'auto' });

/**
 * Abspielbare Videos; ohne R2-Zugang oder Video eine leere Liste. Mit `framed` das gerahmte Video aus dem Workflow
 * `video-rahmen`, wo es eins gibt (Maria Arkadieff, 2026-12-23), sonst das Original.
 */
async function loadVideos(videos: unknown, framed = false): Promise<Video[]> {
  const rows = playableVideos(videos);
  const config = r2Config();
  if (!rows.length || !config) return [];
  const client = r2Client(config);
  return Promise.all(
    rows.map(async (row) => {
      const key = framed && (await objectSize(client, config, framedKey(row.key))) ? framedKey(row.key) : row.key;
      const url = await signedUrl(client, config, key, 'GET', VIDEO_URL_SECONDS);
      let bytes: Promise<Uint8Array<ArrayBuffer>> | undefined;
      const load = async () => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`r2 ${res.status}`);
        // Nicht mehr in den Speicher laden als die App hochladen lässt (src/data/video.ts, MAX_VIDEO_BYTES)
        if (Number(res.headers.get('Content-Length') ?? 0) > VIDEO_MAX_BYTES) {
          await res.body?.cancel();
          throw new Error('video zu groß');
        }
        return new Uint8Array(await res.arrayBuffer());
      };
      return {
        key,
        url,
        slot: row.slot,
        // Einmal laden, auch wenn mehrere Plattformen es brauchen; nach einem Fehler beim nächsten Mal neu versuchen
        bytes: () => (bytes ??= load().catch((e) => {
          bytes = undefined;
          throw e;
        })),
      };
    }),
  );
}

/** Adresse der 9:16-Fassung des ersten Videos (Reels), wenn der Workflow sie gebaut hat */
async function loadReelUrl(videos: unknown): Promise<string | undefined> {
  const first = playableVideos(videos)[0];
  const config = r2Config();
  if (!first || !config) return undefined;
  const client = r2Client(config);
  const key = framedKey(first.key, true);
  return (await objectSize(client, config, key)) ? signedUrl(client, config, key, 'GET', VIDEO_URL_SECONDS) : undefined;
}

/**
 * Foto eines Posts oder Termins laden und, wenn gewünscht, rahmen. Gibt die Bytes (BlueSky, Mastodon) und eine
 * öffentliche Adresse (Instagram, Facebook) zurück.
 */
async function loadImage(
  admin: SupabaseClient,
  path: string | null,
  id: string,
  authorId: string | null,
  look: Look,
  page?: { index: number; count: number },
  author?: Awaited<ReturnType<typeof loadAuthor>>,
) {
  let image: Post['image'];
  // Private Fotos (`<ordner>/p_<datei>`, Migration 20261116000100) liegen nicht öffentlich. Normal zieht die App sie
  // beim Wechsel auf Kiez/Überall um; klappte das nicht, lädt die Funktion sie aus dem privaten Speicher.
  const isPrivate = !!path && (path.split('/')[1] ?? '').startsWith('p_');
  let imageUrl = path && !isPrivate ? `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/photos/${path}` : undefined;
  if (path) {
    const { data } = await admin.storage.from(isPrivate ? 'photos-private' : 'photos').download(path);
    if (data) image = { bytes: new Uint8Array(await data.arrayBuffer()), type: data.type || 'image/jpeg' };
  }
  if (image && look.frame) {
    try {
      const framed = await framePhoto(image.bytes, author ?? (await loadAuthor(admin, authorId)), look, page);
      image = { bytes: framed.bytes, type: 'image/jpeg', width: framed.width, height: framed.height };
      // Instagram und Facebook holen das Foto über eine öffentliche Adresse
      const framedPath = `weiterposten/${id}.jpg`;
      const { error: uploadError } = await admin.storage
        .from('photos')
        .upload(framedPath, framed.bytes, { contentType: 'image/jpeg', upsert: true });
      if (!uploadError) imageUrl = `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/photos/${framedPath}?v=${Date.now()}`;
    } catch (e) {
      // Rahmen gescheitert: Foto ohne Rahmen
      console.error('rahmen', (e as Error).message);
    }
  }
  return { image, imageUrl };
}

// ---------- Termine aus dem Schaufenster (Daria, 2026-11-18) ----------

const ZONE = 'Europe/Berlin';
const dayOf = (iso: string) =>
  new Intl.DateTimeFormat('de-DE', { timeZone: ZONE, weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(iso)).replace('.,', ',');
const timeOf = (iso: string) => new Intl.DateTimeFormat('de-DE', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
/** „Fr, 20.11. um 19:00“, „Fr, 20.11. von 19:00 bis 22:00“ wie auf der öffentlichen Seite (api/s.mjs) */
function whenOf(startsAt: string, endsAt: string | null): string {
  if (!endsAt) return `${dayOf(startsAt)} um ${timeOf(startsAt)}`;
  if (dayOf(endsAt) === dayOf(startsAt)) return `${dayOf(startsAt)} von ${timeOf(startsAt)} bis ${timeOf(endsAt)}`;
  return `${dayOf(startsAt)} ${timeOf(startsAt)} bis ${dayOf(endsAt)} ${timeOf(endsAt)}`;
}

type EventRow = {
  id: string;
  showcase_id: string;
  author_id: string;
  title: string;
  body: string | null;
  image_path: string | null;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
  cancelled_at: string | null;
};

/**
 * Termin als Post: Titel, darunter Zeit und Ort, dann der Text. Der Link führt zur öffentlichen Seite des Schaufensters
 * mit dem Kalender-Abo. Ohne eigenes Bild nimmt die Funktion das Titelbild des Schaufensters (Instagram braucht ein Foto).
 */
async function loadEvent(admin: SupabaseClient, e: EventRow, cover: string | null, address: string | null, look: Look) {
  const place = e.location?.trim() || address?.trim() || '';
  const body = [`${whenOf(e.starts_at, e.ends_at)}${place ? `\n${place.replace(/\s*\n\s*/g, ', ')}` : ''}`, (e.body ?? '').trim()]
    .filter(Boolean)
    .join('\n\n');
  return { id: e.id, title: e.title.trim(), body, ...(await loadImage(admin, e.image_path ?? cover, e.id, e.author_id, look)) };
}

/** Name und Profilbild für den Rahmen */
async function loadAuthor(admin: SupabaseClient, authorId: string | null) {
  if (!authorId) return undefined;
  const { data: p } = await admin.from('profiles').select('handle, avatar_path').eq('id', authorId).maybeSingle();
  if (!p?.handle) return undefined;
  let avatar: Uint8Array | undefined;
  if (p.avatar_path) {
    const { data } = await admin.storage.from('photos').download(p.avatar_path);
    if (data) avatar = new Uint8Array(await data.arrayBuffer());
  }
  return { name: String(p.handle), avatar };
}

/** Ergebnis eines Weiterposts: Link dort; bei Telegram dazu die gesendeten Nachrichten */
type Sent = { url: string; refs?: TelegramRef[] };

const sendTo = (admin: SupabaseClient, platform: Platform, account: Account, post: Post): Promise<Sent> =>
  platform === 'telegram' ? postTelegram(admin, account, post) : sendElsewhere(platform, account, post).then((url) => ({ url }));

const sendElsewhere = (platform: Platform, account: Account, post: Post) =>
  platform === 'bluesky'
    ? postBluesky(account, post)
    : platform === 'mastodon'
      ? postMastodon(account, post)
      : platform === 'instagram'
        ? postInstagram(account, post)
        : platform === 'linkedin'
          ? postLinkedin(account, post)
          : postFacebook(account, post);

// ---------- Exklusive Schaufenster (Daria, 2026-11-28) ----------
// Posts und Termine sehen dort nur Team und Eingeladene. Sie gehen nur nach Telegram, wo der Betrieb Chat, Kanäle und
// Gruppen selbst wählt. Der Link führt in die App: Mitglieder sehen den Post, alle anderen Name, Logo und Angaben.
// Den Einladungslink hängt KiezCoins nicht an.

const EXCLUSIVE_PLATFORMS: Platform[] = ['telegram'];
const appShowcaseLink = (showcaseId: string) => `https://app.kiezcoins.de/schaufenster/${showcaseId}`;

/**
 * Schaufenster-ID, wenn der Post in einem exklusiven Schaufenster steht und die Person ihn weiterposten darf;
 * false, wenn er dort steht, aber nicht weiter darf; null für alle anderen Posts (dann gilt share_challenge).
 */
async function exclusiveShowcaseOf(admin: SupabaseClient, asUser: SupabaseClient, challengeId: string, userId: string) {
  const { data: c } = await admin
    .from('challenges')
    .select('author_id, showcase_id, group_id, status, very_private')
    .eq('id', challengeId)
    .maybeSingle();
  if (!c?.showcase_id) return null;
  const { data: s } = await admin.from('showcases').select('visibility').eq('id', c.showcase_id).maybeSingle();
  if (s?.visibility !== 'invite') return null;
  const { data: allowed } = await asUser.rpc('can_post_showcase', { p_showcase: c.showcase_id });
  const ok = c.author_id === userId && allowed === true && !c.group_id && !c.very_private && !['draft', 'deleted'].includes(c.status);
  return ok ? (c.showcase_id as string) : false;
}

const parseLook = (value: unknown): Look => {
  const v = (value ?? {}) as Partial<Look>;
  return { frame: v.frame !== false, watermark: v.watermark !== false };
};

type Results = Record<string, { url?: string; error?: string }>;

/**
 * Darf der Post auf dieser Plattform (noch einmal) raus? Ja, wenn es dort nichts gibt oder es scheiterte. Ein Post,
 * der auf seinen Video-Rahmen wartet, geht weiter, wenn der Workflow fertig ist (`resume`) oder sich 30 Minuten nicht
 * gemeldet hat.
 */
function isOpen(previous: { status: string; error: string | null } | undefined, resume: boolean) {
  if (!previous || previous.status === 'error') return true;
  const waiting = previous.status === 'running' ? parseWaiting(previous.error) : null;
  return !!waiting && (resume || Date.now() - waiting.at > WAITING_STALE_MS);
}

/**
 * Fehlt für diese Plattformen noch eine gerahmte Fassung (mitwachsend oder 9:16 für Reels)? Nur, wenn der Workflow
 * sich starten lässt (Token gesetzt).
 */
async function needsFraming(admin: SupabaseClient, challengeId: string, platforms: Platform[]): Promise<boolean> {
  const config = r2Config();
  if (!config || !Deno.env.get('GITHUB_DISPATCH_TOKEN')) return false;
  const { data } = await admin.from('challenges').select('videos').eq('id', challengeId).maybeSingle();
  const rows = playableVideos(data?.videos);
  if (!rows.length) return false;
  const client = r2Client(config);
  const keys = framingsNeeded(rows.map((r) => r.slot), platforms).flatMap((f) => {
    const key = rows.find((r) => r.slot === f.slot)!.key;
    return [...(f.plain ? [framedKey(key)] : []), ...(f.reel ? [framedKey(key, true)] : [])];
  });
  const sizes = await Promise.all(keys.map((key) => objectSize(client, config, key)));
  return sizes.some((size) => !size);
}

/**
 * Post auf die gewählten Plattformen. Hat er ein Video ohne Rahmen und ist der Rahmen gewählt, startet erst der
 * Workflow `video-rahmen` (Maria Arkadieff, 2026-12-23); die Plattformen stehen bis dahin auf „läuft“, der Workflow
 * ruft danach `rahmen_fertig`. Startet er nicht, geht das Video ohne Rahmen raus.
 */
async function postPlatforms(
  admin: SupabaseClient,
  userId: string,
  challengeId: string,
  platforms: Platform[],
  look: Look,
  exclusive: string | null,
  options: { frameVideos?: boolean; resume?: boolean },
): Promise<Results> {
  const { data: all } = await admin.rpc('crosspost_accounts_of', { p_user: userId });
  const accounts = ((all ?? []) as Account[]).filter((a) => platforms.includes(a.platform));
  const { data: done } = await admin
    .from('crosspost_posts')
    .select('platform, status, url, error')
    .eq('challenge_id', challengeId);

  const results: Results = {};
  const open: { platform: Platform; account: Account }[] = [];
  for (const platform of platforms) {
    if (exclusive && !EXCLUSIVE_PLATFORMS.includes(platform)) {
      results[platform] = { error: 'exclusive' };
      continue;
    }
    const account = accounts.find((a) => a.platform === platform);
    if (!account) {
      results[platform] = { error: 'not_connected' };
      continue;
    }
    // Jeder Post höchstens einmal pro Plattform; nach einem Fehler darf es noch einmal klappen
    const previous = (done ?? []).find((d) => d.platform === platform);
    if (!isOpen(previous, !!options.resume)) {
      results[platform] = previous?.url ? { url: previous.url } : { error: 'running' };
      continue;
    }
    open.push({ platform, account });
  }
  if (!open.length) return results;

  if (options.frameVideos && look.frame && (await needsFraming(admin, challengeId, open.map((o) => o.platform)))) {
    const error = waitingMark({ watermark: look.watermark, showcase: exclusive, at: Date.now() });
    await admin
      .from('crosspost_posts')
      .upsert(open.map(({ platform }) => ({ challenge_id: challengeId, platform, user_id: userId, status: 'running', url: null, error })));
    if (await startFraming(challengeId)) {
      for (const { platform } of open) results[platform] = { error: 'running' };
      return results;
    }
  }

  // Das Foto (mit Rahmen) einmal für alle Plattformen vorbereiten
  let base: Promise<Omit<Post, 'link'>> | undefined;
  // Plattformen gleichzeitig: Reels und Videos warten bei jedem Dienst auf die Umwandlung, nacheinander käme das
  // über die Laufzeitgrenze der Edge Function. Fotos und Videodateien lädt base einmal für alle.
  await Promise.all(open.map(async ({ platform, account }) => {
    await admin
      .from('crosspost_posts')
      .upsert({ challenge_id: challengeId, platform, user_id: userId, status: 'running', url: null, error: null });
    try {
      base ??= loadPost(admin, challengeId, look);
      const link = exclusive ? appShowcaseLink(exclusive) : `https://kiezcoins.de/c/${challengeId}?von=${platform}`;
      const post: Post = { ...(await base), link };
      const sent = await sendTo(admin, platform, account, post);
      await admin
        .from('crosspost_posts')
        .update({ status: 'ok', url: sent.url, refs: sent.refs ?? null })
        .eq('challenge_id', challengeId)
        .eq('platform', platform);
      results[platform] = { url: sent.url };
    } catch (e) {
      const message = clip((e as Error).message || 'error', 500);
      await admin.from('crosspost_posts').update({ status: 'error', error: message }).eq('challenge_id', challengeId).eq('platform', platform);
      results[platform] = { error: message };
    }
  }));
  return results;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Gerahmtes Video: Link zum Hochladen gilt 30 Minuten */
const FRAMED_UPLOAD_SECONDS = 30 * 60;

/**
 * Anfragen des Workflows `video-rahmen` (Maria Arkadieff, 2026-12-23), angemeldet mit seinem OIDC-Token von GitHub im
 * Header X-GitHub-OIDC. Gilt nur für Posts, deren Weiterposts auf den Rahmen warten.
 *   { action: 'rahmen_auftrag', challengeId }  → { videos: [{ slot, src, plain, reel }] }  Original, 1 Stunde lesbar;
 *                                               plain: mitwachsende Folie bauen, reel: Folie in 9:16 für Reels bauen
 *   { action: 'rahmen_bild', challengeId, slot, width, height, reel? } → { png (Base64), W, H, x, y, w, h, dst }
 *                                               Rahmen als PNG mit Fenster, dst: Link zum Hochladen
 *   { action: 'rahmen_fertig', challengeId }                  → { results }  jetzt weiterposten, mit Rahmen, wo es einen gibt
 * Die Antworten enthalten Namen, Profilbild und Links: Der Workflow schreibt sie nicht ins Protokoll (Repo ist öffentlich).
 */
async function framingRequest(req: Request, oidc: string): Promise<Response> {
  if (!(await fromFramingWorkflow(oidc))) return reply({ error: 'auth' }, 401);
  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return reply({ error: 'input' }, 400);
  }
  const challengeId = typeof input.challengeId === 'string' ? input.challengeId : '';
  if (!UUID.test(challengeId)) return reply({ error: 'input' }, 400);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: rows } = await admin
    .from('crosspost_posts')
    .select('platform, user_id, status, error')
    .eq('challenge_id', challengeId)
    .eq('status', 'running');
  const waiting = (rows ?? [])
    .map((r) => ({ ...r, waiting: parseWaiting(r.error) }))
    .filter((r): r is typeof r & { waiting: NonNullable<ReturnType<typeof parseWaiting>> } => !!r.waiting);
  if (!waiting.length) return reply({ error: 'nothing_waiting' }, 409);
  const { data: c } = await admin.from('challenges').select('author_id, status, videos').eq('id', challengeId).maybeSingle();
  const config = r2Config();
  if (!c || !config) return reply({ error: 'challenge' }, 404);
  const videos = playableVideos(c.videos);
  const client = r2Client(config);
  const { watermark, showcase } = waiting[0].waiting;

  if (input.action === 'rahmen_auftrag') {
    const needed = framingsNeeded(videos.map((v) => v.slot), waiting.map((r) => r.platform));
    return reply({
      videos: await Promise.all(needed.map(async (f) => ({
        ...f,
        src: await signedUrl(client, config, videos.find((v) => v.slot === f.slot)!.key, 'GET', 60 * 60),
      }))),
    });
  }

  if (input.action === 'rahmen_bild') {
    const video = videos.find((v) => v.slot === Number(input.slot));
    const width = Number(input.width);
    const height = Number(input.height);
    const ok = (n: number) => Number.isInteger(n) && n >= 16 && n <= 8192;
    if (!video || !ok(width) || !ok(height)) return reply({ error: 'input' }, 400);
    const reel = input.reel === true;
    const frame = await frameVideo(width, height, await loadAuthor(admin, c.author_id), { frame: true, watermark }, reel);
    const dst = await signedUrl(client, config, framedKey(video.key, reel), 'PUT', FRAMED_UPLOAD_SECONDS);
    const { png, ...size } = frame;
    return reply({ png: encodeBase64(png), ...size, dst });
  }

  if (input.action === 'rahmen_fertig') {
    if (['draft', 'deleted'].includes(c.status)) {
      // Inzwischen gelöscht: nichts mehr weiterposten
      await admin
        .from('crosspost_posts')
        .update({ status: 'error', error: 'deleted' })
        .eq('challenge_id', challengeId)
        .in('platform', waiting.map((r) => r.platform));
      return reply({ results: {} });
    }
    const results = await postPlatforms(
      admin,
      waiting[0].user_id,
      challengeId,
      waiting.map((r) => r.platform as Platform),
      { frame: true, watermark },
      showcase,
      { resume: true },
    );
    return reply({ results });
  }

  return reply({ error: 'input' }, 400);
}

/**
 * Geplante Posts weiterposten (Maria Arkadieff, 27.12.2026; Migration 20261228000100_geplant_veroeffentlichen.sql).
 * Der Zeitplaner in der Datenbank veröffentlicht fällige Entwürfe im Namen der Person und markiert sie mit
 * `crosspost_pending`. Danach ruft er diese Function mit action `geplant` auf, ohne Anmeldung und ohne Daten: Gepostet
 * wird nur, was die Datenbank markiert hat, zu den Diensten, die die Person beim Planen gewählt hat. Ein fremder Aufruf
 * kann also höchstens anstehende Arbeit ein paar Sekunden früher anstoßen; seit den Aufrufgrenzen kommt er ohne den
 * Schlüssel aus Vault gar nicht mehr durch.
 * Rahmen und Logo kommen aus `publish_look`. Die Function `ki` hat sie beim Planen schon mit den Freischaltungen der
 * Person bestimmt (weiterposten_rahmen, weiterposten_ohne_logo).
 */
async function scheduledRequest(req: Request): Promise<Response> {
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  // Nur der Zeitplaner der Datenbank (Kopfzeile x-kiez-intern, ../_shared/grenze.ts). null: Migration
  // 20261228001000_aufrufgrenzen noch nicht eingespielt, dann wie bisher.
  if ((await istIntern(req, admin)) === false) return reply({ error: 'auth' }, 401);
  // Inzwischen gelöscht oder wieder Entwurf: nichts mehr weiterposten
  await admin.from('challenges').update({ crosspost_pending: false }).eq('crosspost_pending', true).neq('status', 'open');
  const { data: rows } = await admin
    .from('challenges')
    .select('id, author_id, publish_platforms, publish_look')
    .eq('crosspost_pending', true)
    .eq('status', 'open')
    .limit(20);
  const done: Record<string, Results> = {};
  for (const row of rows ?? []) {
    // Zuerst die Markierung nehmen, damit ein zweiter Aufruf denselben Post nicht noch einmal postet
    const { data: claimed } = await admin
      .from('challenges')
      .update({ crosspost_pending: false })
      .eq('id', row.id)
      .eq('crosspost_pending', true)
      .select('id');
    if (!claimed?.length) continue;
    const platforms = ((row.publish_platforms ?? []) as unknown[]).filter(isPlatform);
    if (!platforms.length) continue;
    // Zweite Sicherung: Nur Posts, die share_challenge im Namen der Person freigegeben hat (dieselbe Prüfung wie beim
    // Weiterposten aus der App). Geplant werden nur Entwürfe, und Schaufenster haben keine; exklusive gibt es hier nicht.
    const { data: shared } = await admin
      .from('challenge_shares')
      .select('challenge_id')
      .eq('challenge_id', row.id)
      .eq('user_id', row.author_id)
      .maybeSingle();
    if (!shared) {
      done[row.id as string] = Object.fromEntries(platforms.map((p) => [p, { error: 'not_shareable' }]));
      continue;
    }
    done[row.id as string] = await postPlatforms(admin, row.author_id as string, row.id as string, platforms, parseLook(row.publish_look), null, {
      frameVideos: true,
    });
  }
  return reply({ results: done });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  // Workflow `video-rahmen` (GitHub Actions) meldet sich mit seinem eigenen Token, nicht als Person
  const oidc = req.headers.get('X-GitHub-OIDC');
  if (oidc) return framingRequest(req, oidc);
  // Zeitplaner der Datenbank (geplante Posts), ohne Anmeldung, siehe scheduledRequest
  const body = await req.clone().json().catch(() => null);
  if (body && typeof body === 'object' && (body as { action?: unknown }).action === 'geplant') return scheduledRequest(req);

  const authorization = req.headers.get('Authorization') ?? '';
  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: auth } = await asUser.auth.getUser();
  const user = auth.user;
  if (!user || user.is_anonymous) return reply({ error: 'auth' }, 401);
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  // Aufrufgrenze je Konto (2026-12-28, ../_shared/grenze.ts), vor jeder Arbeit
  const halt = await grenze(admin, regeln('weiterposten', user.id));
  if (halt) return zuViele(cors, halt);

  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return reply({ error: 'input' }, 400);
  }
  const str = (key: string) => (typeof input[key] === 'string' ? (input[key] as string).trim() : '');

  if (input.action === 'connect') {
    const platform = input.platform;
    let account: Omit<Account, 'platform'>;
    try {
      if (platform === 'bluesky') {
        const handle = str('handle').replace(/^@/, '');
        const password = str('password');
        if (!handle || !password) return reply({ error: 'input' }, 400);
        const session = await blueskySession(BLUESKY, handle, password);
        account = { handle: session.handle, instance: BLUESKY, secret: password };
      } else if (platform === 'mastodon') {
        const instance = normalizeInstance(str('instance'));
        const token = str('token');
        if (!instance || !token) return reply({ error: 'input' }, 400);
        const { acct } = await mastodonAccount(instance, token);
        account = { handle: acct.includes('@') ? acct : `${acct}@${new URL(instance).hostname}`, instance, secret: token };
      } else if (platform === 'instagram') {
        const token = str('token');
        if (!token) return reply({ error: 'input' }, 400);
        const { username, instance } = await instagramAccount(token, str('account_id'));
        account = { handle: username || 'instagram', instance, secret: token };
      } else if (platform === 'facebook') {
        const token = str('token');
        if (!token) return reply({ error: 'input' }, 400);
        const page = await facebookPage(token);
        account = { handle: page.name || 'Facebook-Seite', instance: `${FACEBOOK}/${page.id}`, secret: token };
      } else {
        return reply({ error: 'platform' }, 400);
      }
    } catch {
      return reply({ error: 'login' }, 400);
    }
    const { error } = await admin.rpc('crosspost_save', {
      p_user: user.id,
      p_platform: platform,
      p_handle: account.handle,
      p_instance: account.instance,
      p_secret: account.secret,
    });
    if (error) return reply({ error: 'save' }, 500);
    // Von Hand eingetragen: Ablauf unbekannt. Instagram verlängert `meta-anmeldung` täglich, ein Seiten-Token läuft nicht ab.
    await admin.from('crosspost_accounts').update({ expires_at: null }).eq('user_id', user.id).eq('platform', platform);
    return reply({ handle: account.handle });
  }

  if (input.action === 'linkedin_start') {
    // Anmeldung bei LinkedIn (Daria, 2026-11-28): Zufallswert merken, dann zur Anmeldeseite von LinkedIn
    const returnTo = str('returnTo');
    const clientId = Deno.env.get('LINKEDIN_CLIENT_ID');
    if (!LOGIN_RETURN.test(returnTo)) return reply({ error: 'input' }, 400);
    if (!clientId) return reply({ error: 'not_configured' }, 503);
    const state = crypto.randomUUID();
    const { error } = await admin.from('linkedin_oauth_states').insert({ state, user_id: user.id, return_to: returnTo });
    if (error) return reply({ error: 'save' }, 500);
    const auth = new URL('https://www.linkedin.com/oauth/v2/authorization');
    auth.searchParams.set('response_type', 'code');
    auth.searchParams.set('client_id', clientId);
    auth.searchParams.set('redirect_uri', `${url}/functions/v1/linkedin-anmeldung`);
    auth.searchParams.set('state', state);
    auth.searchParams.set('scope', 'openid profile w_member_social');
    return reply({ url: auth.toString() });
  }

  if (input.action === 'meta_start') {
    // Anmeldung bei Facebook oder Instagram (Maria Arkadieff, 2026-12-21): Zufallswert merken, dann zur Anmeldeseite
    const platform = input.platform;
    const returnTo = str('returnTo');
    if ((platform !== 'facebook' && platform !== 'instagram') || !LOGIN_RETURN.test(returnTo)) return reply({ error: 'input' }, 400);
    const clientId = Deno.env.get(platform === 'facebook' ? 'FACEBOOK_APP_ID' : 'INSTAGRAM_APP_ID');
    if (!clientId) return reply({ error: 'not_configured' }, 503);
    const state = crypto.randomUUID();
    const { error } = await admin.from('meta_oauth_states').insert({ state, user_id: user.id, platform, return_to: returnTo });
    if (error) return reply({ error: 'save' }, 500);
    const redirect = `${url}/functions/v1/meta-anmeldung`;
    const auth =
      platform === 'facebook' ? new URL('https://www.facebook.com/v21.0/dialog/oauth') : new URL('https://www.instagram.com/oauth/authorize');
    auth.searchParams.set('client_id', clientId);
    auth.searchParams.set('redirect_uri', redirect);
    auth.searchParams.set('response_type', 'code');
    auth.searchParams.set('state', state);
    // Facebook Login for Business nimmt die Rechte aus einer Konfiguration (config_id) statt aus scope. Die Konfiguration
    // steht bei Meta unter Facebook Login for Business › Konfigurationen (Rechte wie unten, Token-Typ Nutzer-Token).
    const configId = platform === 'facebook' ? Deno.env.get('FACEBOOK_CONFIG_ID') : undefined;
    if (configId) auth.searchParams.set('config_id', configId);
    else
      auth.searchParams.set(
        'scope',
        platform === 'facebook'
          ? 'pages_show_list,pages_manage_posts,pages_read_engagement'
          : 'instagram_business_basic,instagram_business_content_publish',
      );
    return reply({ url: auth.toString() });
  }

  if (input.action === 'telegram_start') {
    // Telegram verbinden (Daria, 2026-11-28): Code merken, dann zum Bot. „Starten“ dort schickt „/start <code>“ an den
    // Webhook `telegram-bot`, der den Chat mit der Person verbindet.
    const bot = await telegramBot();
    if (!bot) return reply({ error: 'not_configured' }, 503);
    const code = crypto.randomUUID().replaceAll('-', '');
    const { error } = await admin.from('telegram_link_codes').insert({ code, user_id: user.id });
    if (error) return reply({ error: 'save' }, 500);
    return reply({ url: `https://t.me/${bot}?start=${code}` });
  }

  if (input.action === 'telegram_chats' || input.action === 'telegram_remove') {
    const bot = await telegramBot();
    const { data: all } = await admin.rpc('crosspost_accounts_of', { p_user: user.id });
    const account = ((all ?? []) as Account[]).find((a) => a.platform === 'telegram');
    if (!account) return reply({ bot, chats: [] });
    if (input.action === 'telegram_remove') {
      const chatId = Number(input.chatId);
      const chats = await telegramChatsOf(admin, account.instance);
      if (!chats.some((c) => Number(c.chat_id) === chatId)) return reply({ error: 'input' }, 400);
      // Erst den Chat verlassen, dann die Zeile löschen; ist der Bot schon raus, reicht das Löschen
      await telegram('leaveChat', { chat_id: chatId }).catch(() => undefined);
      await admin.from('telegram_chats').delete().eq('chat_id', chatId);
    }
    return reply({ bot, chats: await telegramChatsOf(admin, account.instance) });
  }

  if (input.action === 'post') {
    const challengeId = str('challengeId');
    const platforms = (Array.isArray(input.platforms) ? input.platforms : []).filter(isPlatform);
    if (!challengeId || !platforms.length) return reply({ error: 'input' }, 400);

    // Post aus einem exklusiven Schaufenster (Daria, 2026-11-28): nur Telegram, Link in die App, keine öffentliche Seite
    const exclusive = await exclusiveShowcaseOf(admin, asUser, challengeId, user.id);
    if (exclusive === false) return reply({ error: 'not_shareable' }, 403);
    if (!exclusive) {
      // Prüft Ersteller:in und ob der Post öffentlich sein darf; gibt ihn zugleich für die Seite kiezcoins.de/c/<id> frei
      const { error: shareError } = await asUser.rpc('share_challenge', { p_challenge_id: challengeId });
      if (shareError) return reply({ error: 'not_shareable' }, 403);
    }

    // Rahmen und Logo, wie unter Funktionen gewählt; erlaubt ist, was die Freischaltung hergibt (Daria, 2026-11-13):
    // beides eigene Funktionen, im Moment für alle an; gesperrt wird später über public.features.default_on
    const wanted = input.look === undefined ? FULL_LOOK : parseLook(input.look);
    const feature = async (key: string, fallback: boolean) => {
      const { data, error } = await asUser.rpc('feature_an', { p_key: key });
      return error || typeof data !== 'boolean' ? fallback : data;
    };
    const look: Look = {
      frame: wanted.frame && (await feature('weiterposten_rahmen', true)),
      watermark: wanted.watermark || !(await feature('weiterposten_ohne_logo', true)),
    };
    const results = await postPlatforms(admin, user.id, challengeId, platforms, look, exclusive || null, { frameVideos: true });
    return reply({ results });
  }

  if (input.action === 'post_event') {
    // Termin aus einem Schaufenster weiterposten (Daria, 2026-11-18, Migration 20261118000400). Darf, wer im
    // Schaufenster posten darf; der Termin braucht eine öffentliche Seite, auf die der Link zeigt.
    const eventId = str('eventId');
    const platforms = (Array.isArray(input.platforms) ? input.platforms : []).filter(isPlatform);
    if (!eventId || !platforms.length) return reply({ error: 'input' }, 400);
    const { data: event } = await admin
      .from('showcase_events')
      .select('id, showcase_id, author_id, title, body, image_path, starts_at, ends_at, location, cancelled_at')
      .eq('id', eventId)
      .maybeSingle();
    if (!event || (event as EventRow).cancelled_at) return reply({ error: 'not_shareable' }, 403);
    const e = event as EventRow;
    const { data: allowed } = await asUser.rpc('can_post_showcase', { p_showcase: e.showcase_id });
    const { data: showcase } = await admin
      .from('showcases')
      .select('slug, visibility, cover_path, address')
      .eq('id', e.showcase_id)
      .maybeSingle();
    const { data: online } = await admin.rpc('showcase_online', { p_showcase: e.showcase_id });
    // Exklusives Schaufenster (Daria, 2026-11-28): nur Telegram, Link in die App; online muss es dafür nicht sein
    const exclusive = showcase?.visibility === 'invite';
    if (allowed !== true || !showcase || (!exclusive && (showcase.visibility !== 'public' || online !== true))) {
      return reply({ error: 'not_shareable' }, 403);
    }

    const { data: all } = await admin.rpc('crosspost_accounts_of', { p_user: user.id });
    const accounts = ((all ?? []) as Account[]).filter((a) => platforms.includes(a.platform));
    const { data: done } = await admin.from('crosspost_event_posts').select('platform, status, url').eq('event_id', eventId);
    const wanted = input.look === undefined ? FULL_LOOK : parseLook(input.look);
    const featureOn = async (key: string, fallback: boolean) => {
      const { data, error } = await asUser.rpc('feature_an', { p_key: key });
      return error || typeof data !== 'boolean' ? fallback : data;
    };
    const look: Look = {
      frame: wanted.frame && (await featureOn('weiterposten_rahmen', true)),
      watermark: wanted.watermark || !(await featureOn('weiterposten_ohne_logo', true)),
    };
    const results: Record<string, { url?: string; error?: string }> = {};
    let base: Promise<Omit<Post, 'link'>> | undefined;
    for (const platform of platforms) {
      if (exclusive && !EXCLUSIVE_PLATFORMS.includes(platform)) {
        results[platform] = { error: 'exclusive' };
        continue;
      }
      const account = accounts.find((a) => a.platform === platform);
      if (!account) {
        results[platform] = { error: 'not_connected' };
        continue;
      }
      const previous = (done ?? []).find((d) => d.platform === platform);
      if (previous && previous.status !== 'error') {
        results[platform] = previous.url ? { url: previous.url } : { error: 'running' };
        continue;
      }
      await admin
        .from('crosspost_event_posts')
        .upsert({ event_id: eventId, platform, user_id: user.id, status: 'running', url: null, error: null });
      try {
        base ??= loadEvent(admin, e, showcase.cover_path, showcase.address, look);
        const link = exclusive ? appShowcaseLink(e.showcase_id) : `https://kiezcoins.de/s/${showcase.slug}?von=${platform}`;
        const post: Post = { ...(await base), link };
        const sent = await sendTo(admin, platform, account, post);
        await admin
          .from('crosspost_event_posts')
          .update({ status: 'ok', url: sent.url, refs: sent.refs ?? null })
          .eq('event_id', eventId)
          .eq('platform', platform);
        results[platform] = { url: sent.url };
      } catch (err) {
        const message = clip((err as Error).message || 'error', 500);
        await admin.from('crosspost_event_posts').update({ status: 'error', error: message }).eq('event_id', eventId).eq('platform', platform);
        results[platform] = { error: message };
      }
    }
    return reply({ results });
  }

  if (input.action === 'delete') {
    // Weiterposts eines Posts dort wieder löschen. Nur die eigenen Zeilen. Die Zeile bleibt mit Fehler 'deleted'
    // stehen: Beim Wiederherstellen postet die App dorthin neu (post versucht Zeilen mit Fehler erneut).
    const challengeId = str('challengeId');
    if (!challengeId) return reply({ error: 'input' }, 400);
    const { data: posts } = await admin
      .from('crosspost_posts')
      .select('platform, url, refs')
      .eq('challenge_id', challengeId)
      .eq('user_id', user.id)
      .eq('status', 'ok');
    const { data: accounts } = await admin.rpc('crosspost_accounts_of', { p_user: user.id });
    const only = Array.isArray(input.platforms) ? (input.platforms as unknown[]) : null;
    const results: Record<string, { deleted?: boolean; error?: string; reason?: string }> = {};
    for (const { platform, url: link, refs } of (posts ?? []).filter((p) => !only || only.includes(p.platform))) {
      const account = (accounts ?? []).find((a) => a.platform === platform) as Account | undefined;
      if (!account || !link) {
        results[platform] = { error: 'not_connected' };
        continue;
      }
      try {
        if (platform === 'instagram') {
          const page = (accounts ?? []).find((a) => a.platform === 'facebook') as Account | undefined;
          await deleteInstagram(account, link, page);
        } else if (platform === 'bluesky') await deleteBluesky(account, link);
        else if (platform === 'mastodon') await deleteMastodon(account, link);
        else if (platform === 'linkedin') await deleteLinkedin(account, link);
        else if (platform === 'telegram') await deleteTelegram(refs);
        else await deleteFacebook(account, link);
        await admin
          .from('crosspost_posts')
          .update({ status: 'error', error: 'deleted', url: null, refs: null })
          .eq('challenge_id', challengeId)
          .eq('platform', platform);
        results[platform] = { deleted: true };
      } catch (e) {
        if (e instanceof ByHand) {
          // Der Beitrag steht noch, die Zeile bleibt „ok“; die App verlinkt ihn zum Selbst-Löschen
          results[platform] = { error: 'by_hand', reason: e.reason };
          continue;
        }
        const message = clip((e as Error).message || 'error', 500);
        await admin.from('crosspost_posts').update({ error: message }).eq('challenge_id', challengeId).eq('platform', platform);
        results[platform] = { error: message };
      }
    }
    return reply({ results });
  }

  return reply({ error: 'action' }, 400);
});
