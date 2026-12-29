// Push-Nachrichten verschicken (Daria, 2026-11-16, Migration 20261116000300_push).
// Seit 2026-12-20 holt sie für Expo auch die Quittung ab (checkReceipts). Seit 2026-12-23 übersetzt sie Titel und Text
// in die Sprache jedes Geräts (`push_subscriptions.lang`, ./texte.ts).
//
// 1. GET /functions/v1/push?key   → { publicKey } für das Web-Push-Abo in der App (öffentlicher VAPID-Schlüssel)
// 2. POST { id? }                 → verschickt offene Zeilen aus push_outbox (mit id nur diese, sonst die der letzten
//    Stunde) an alle Geräte der Person: Web-Push (Web-App) und Expo-Push (Android-App). Abgelaufene Geräte (404/410,
//    DeviceNotRegistered) fliegen raus. Die Datenbank stößt das per pg_net an, gleich nach dem Einreihen.
//
// Ohne JWT-Prüfung, denn pg_net schickt keinen Sitzungs-Token. Seit 2026-12-28 schickt die Datenbank stattdessen die
// Kopfzeile x-kiez-intern mit dem Schlüssel aus Supabase Vault (../_shared/grenze.ts, Migration 20261228001000);
// ohne ihn verschickt POST nichts. Auch vorher ging nur, was schon in der Warteschlange stand, jede Zeile einmal.
//   npx supabase functions deploy push --no-verify-jwt --project-ref aqxzxpxrshizlaqyjplw
// Secrets (einmal, siehe scripts/push-schluessel.mjs): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.
// SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

import { istIntern } from '../_shared/grenze.ts';

import { calendarUrl, devicesFor } from './geraete.ts';
import { translatePush } from './texte.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
if (VAPID_PUBLIC && VAPID_PRIVATE) webpush.setVapidDetails('mailto:kontakt@kiezcoins.de', VAPID_PUBLIC, VAPID_PRIVATE);

type Outbox = { id: number; user_id: string; category: string; title: string; body: string; url: string };
type Device = { id: string; kind: 'web' | 'expo'; endpoint: string; p256dh: string | null; auth: string | null; lang: string | null; app?: 'kiezcoins' | 'kalender' | null };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method === 'GET') return reply({ publicKey: VAPID_PUBLIC || null });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  // Ohne eingespielte Migration (kein Schlüssel): wie bisher
  if ((await istIntern(req, admin)) === false) return reply({ error: 'auth' }, 401);
  let id: number | undefined;
  try {
    const body = await req.json();
    if (typeof body?.id === 'number') id = body.id;
  } catch {
    // ohne Body: alle offenen
  }

  let query = admin.from('push_outbox').select('id, user_id, category, title, body, url').is('sent_at', null);
  query = id ? query.eq('id', id) : query.gte('created_at', new Date(Date.now() - 60 * 60 * 1000).toISOString()).limit(100);
  const { data: rows, error } = await query;
  if (error) return reply({ error: error.message }, 500);

  let sent = 0;
  // Expo-Tickets je Zeile: Ob Apple oder Google wirklich zugestellt haben, sagt Expo erst später (receipts)
  const tickets: { ticket: string; rowId: number; deviceId: string }[] = [];
  for (const row of (rows ?? []) as Outbox[]) {
    // Gleich als verschickt markieren, damit ein zweiter Aufruf dieselbe Zeile nicht noch einmal schickt
    const { data: claimed } = await admin
      .from('push_outbox')
      .update({ sent_at: new Date().toISOString() })
      .eq('id', row.id)
      .is('sent_at', null)
      .select('id');
    if (!claimed?.length) continue;
    // Ohne Spalte `app` (Migration 20261229000300) zählt jedes Gerät als KiezCoins, ohne `lang` (20261223000800) wie
    // bisher auf Deutsch
    let devices: unknown[] | null = null;
    for (const columns of ['id, kind, endpoint, p256dh, auth, lang, app', 'id, kind, endpoint, p256dh, auth, lang', 'id, kind, endpoint, p256dh, auth']) {
      const { data, error } = await admin.from('push_subscriptions').select(columns).eq('user_id', row.user_id);
      if (!error) {
        devices = data;
        break;
      }
    }
    const errors: string[] = [];
    let ok = 0;
    const payload: Payload = { title: row.title, body: row.body, url: row.url, tag: `${row.category}-${row.id}` };
    // Mehrere Konten auf einem Gerät (Migration 20261130000200): Dort nennt der Titel das Konto, und der Link wechselt
    // beim Tippen in dieses Konto (`?konto=`, src/app/_layout.tsx).
    // Erinnerungen in den Kalender, wenn die Person ihn hat; alles andere an KiezCoins (./geraete.ts)
    const list = devicesFor(row.category, (devices ?? []) as Device[]);
    if (row.category === 'messages' && list.some((d) => d.kind === 'expo')) payload.sender = await sender(admin, row.url, row.user_id);
    const { data: shared } = list.length
      ? await admin
          .from('push_subscriptions')
          .select('endpoint')
          .in('endpoint', list.map((d) => d.endpoint))
          .neq('user_id', row.user_id)
      : { data: [] };
    const sharedEndpoints = new Set(((shared ?? []) as { endpoint: string }[]).map((s) => s.endpoint));
    let handle = '';
    if (sharedEndpoints.size) {
      const { data: profile } = await admin.from('profiles').select('handle').eq('id', row.user_id).maybeSingle();
      handle = ((profile as { handle?: string | null } | null)?.handle ?? '').trim();
    }
    const forAccount = (p: Payload): Payload => ({
      ...p,
      title: handle ? `${handle} · ${p.title}`.slice(0, 160) : p.title,
      url: `${p.url}${p.url.includes('?') ? '&' : '?'}konto=${row.user_id}`,
    });
    for (const d of list) {
      // Sprache des Geräts; was die Tafel nicht kennt (Nachrichten, Kommentare, Neuigkeiten), bleibt wie geschrieben
      const local = { ...payload, ...translatePush(d.lang, row.category, row.title, row.body) };
      const shared = sharedEndpoints.has(d.endpoint) ? forAccount(local) : local;
      // Die Kalender-App hat eigene Seiten; Knöpfe richten sich weiter nach dem alten Link (expoCategory)
      const out = d.app === 'kalender' ? { ...shared, url: calendarUrl(shared.url), category: expoCategory(shared) } : shared;
      try {
        if (d.kind === 'web') await sendWeb(d, d.lang ? { ...out, lang: d.lang } : out);
        else {
          const ticket = await sendExpo(d, out);
          if (ticket) tickets.push({ ticket, rowId: row.id, deviceId: d.id });
        }
        await admin.from('push_subscriptions').update({ last_ok_at: new Date().toISOString() }).eq('id', d.id);
        sent++;
        ok++;
      } catch (e) {
        const message = (e as Error).message ?? String(e);
        if (/^gone/.test(message)) await admin.from('push_subscriptions').delete().eq('id', d.id);
        else errors.push(`${d.kind}: ${message}`.slice(0, 200));
      }
    }
    if (errors.length) await admin.from('push_outbox').update({ error: errors.join(' | ').slice(0, 500) }).eq('id', row.id);
    // Eine Zeile je Mitteilung im Protokoll der Function (Prüfung 2026-12-28: bisher stand dort nichts, ob und wohin
    // verschickt wurde). Ohne Inhalt und ohne Empfänger:in, nur Art, Zahl der Geräte und Fehler.
    console.log(`push ${row.id} ${row.category}: ${ok}/${list.length} Geräte${errors.length ? `, Fehler: ${errors.join(' | ').slice(0, 200)}` : ''}`);
  }
  // Nach der Antwort weiterlaufen lassen, damit pg_net nicht wartet
  if (tickets.length) EdgeRuntime.waitUntil(checkReceipts(admin, tickets));
  return reply({ ok: true, sent });
});

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

/**
 * Rückmeldung von Expo abholen (20.12.2026): Ein angenommenes Ticket heißt nur, dass Expo die Nachricht hat. Scheitert
 * die Zustellung bei Apple (APNs) oder Google (FCM), steht das erst in der Quittung. Fehler landen in
 * `push_outbox.error`, abgemeldete Geräte fliegen raus. Quittungen liegen meist nach Sekunden vor.
 */
async function checkReceipts(
  admin: ReturnType<typeof createClient>,
  tickets: { ticket: string; rowId: number; deviceId: string }[],
) {
  await new Promise((r) => setTimeout(r, 15_000));
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/getReceipts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ids: tickets.map((t) => t.ticket) }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      data?: Record<string, { status: string; message?: string; details?: { error?: string } }>;
    };
    for (const t of tickets) {
      const r = json.data?.[t.ticket];
      if (!r || r.status !== 'error') continue;
      if (r.details?.error === 'DeviceNotRegistered') {
        await admin.from('push_subscriptions').delete().eq('id', t.deviceId);
        continue;
      }
      await admin
        .from('push_outbox')
        .update({ error: `expo-quittung ${r.details?.error ?? ''} ${r.message ?? ''}`.trim().slice(0, 500) })
        .eq('id', t.rowId);
    }
  } catch (e) {
    console.error('push: Quittungen', (e as Error).message);
  }
}

/** `lang`: Sprache des Geräts, nur für Web-Push; der Service Worker beschriftet damit die Knöpfe (public/sw.js) */
/** `category`: Knöpfe, schon festgelegt (Kalender-App, deren Link anders aussieht); sonst aus dem Link (expoCategory) */
type Payload = { title: string; body: string; url: string; tag: string; sender?: Sender; lang?: string; category?: string | null };
type Sender = { id: string; avatar: string | null };

/**
 * Profilbild in der Nachrichten-Mitteilung (Maria, 2026-12-22: Bild der Absender:in groß, App-Symbol klein ist „okay“).
 * iPhone: Die Notification Service Extension aus `@pierrecapo/expo-notification-service-extension` lädt das Bild und
 * macht daraus eine Communication Notification (app.json, src/data/pushNative.native.ts). Dafür braucht die Nachricht
 * `mutableContent`. Profilbilder liegen im öffentlichen Speicher `photos`; ohne Bild zeigt iOS die Initialen.
 */
async function sender(admin: ReturnType<typeof createClient>, url: string, recipient: string): Promise<Sender | undefined> {
  const id = /^\/chat\/([0-9a-f-]{36})/i.exec(url)?.[1];
  if (!id) return undefined;
  // Schalter „Profilbild“ unter Nachrichten (Maria, 2026-12-23, Migration 20261223000400_push_chat_vorschau): aus →
  // ohne Bild und ohne mutableContent, die Mitteilung kommt mit dem App-Symbol.
  const { data: settings } = await admin.from('profile_settings').select('push_message_avatar').eq('user_id', recipient).maybeSingle();
  if ((settings as { push_message_avatar?: boolean } | null)?.push_message_avatar === false) return undefined;
  const { data } = await admin.from('profiles').select('avatar_path').eq('id', id).maybeSingle();
  const path = (data as { avatar_path?: string | null } | null)?.avatar_path ?? null;
  // Private Fotos (`<id>/p_…`) bekäme die Erweiterung ohne Anmeldung nicht
  const avatar = path && !/\/p_/.test(path) ? admin.storage.from('photos').getPublicUrl(path).data.publicUrl : null;
  return { id, avatar };
}

/**
 * Erinnerungen und Termine miauen (Maria, 2026-12-21). Ton und Kanal sind in der App angelegt
 * (src/data/pushNative.native.ts, app.json `sounds`). Ältere Builds ohne die Datei spielen den Standardton.
 */
/**
 * Knöpfe in der Mitteilung (2026-12-22): eigene Erinnerung „Erledigt“/„In einer Stunde“, Nachricht „Antworten“.
 * Mit Ort (`ort=`, 2026-12-28) dazu „In Google Maps öffnen“, bei Terminen aus Kalender und Schaufenster mit
 * „Termin anzeigen“.
 * Die Kategorien legt die App an (src/data/pushNative.native.ts); gleiche Zuordnung wie src/data/pushTarget.ts.
 * Ältere Builds kennen die Kategorie nicht und zeigen die Mitteilung ohne Knöpfe.
 */
function expoCategory(p: Payload): string | null {
  const category = p.tag.slice(0, p.tag.indexOf('-'));
  const url = p.url;
  const place = /[?&]ort=[^&#]/.test(url);
  if (category === 'reminders' && /^\/routine\/[0-9a-f-]{36}([?#]|$)/i.test(url)) return place ? 'erinnerung-ort' : 'erinnerung';
  if (category === 'reminders' && place && /^\/routine([?#]|$)/i.test(url)) return 'termin-ort';
  if (category === 'messages' && /^\/chat\/[0-9a-f-]{36}([?#]|$)/i.test(url)) return 'nachricht';
  return null;
}

/**
 * Dringlichkeit (2026-12-23, Maria: „Wichtig ist: Mitteilungen, wenn jemand schreibt und bei Terminen“): Nachrichten
 * und Erinnerungen gehen mit hoher Priorität an Android, sonst darf das System sie im Ruhezustand verzögern. Alles
 * andere mit normaler, damit Android die App nicht wegen zu vieler dringender Mitteilungen herabstuft.
 */
const expoPriority = (p: Payload) =>
  p.tag.startsWith('messages-') || p.tag.startsWith('reminders-') ? 'high' : 'normal';

const expoSound = (p: Payload) =>
  p.tag.startsWith('reminders-') ? { sound: 'kater_erinnerung.wav', channelId: 'erinnerungen' } : { sound: 'default' };

async function sendWeb(d: Device, payload: Payload) {
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) throw new Error('VAPID-Schlüssel fehlen');
  try {
    await webpush.sendNotification(
      { endpoint: d.endpoint, keys: { p256dh: d.p256dh ?? '', auth: d.auth ?? '' } },
      JSON.stringify(payload),
      // Gleiche Dringlichkeit wie bei Expo (expoPriority): Nachrichten und Erinnerungen dürfen Chrome und Firefox auf
      // Android nicht bis zum Aufwachen des Geräts zurückhalten (Prüfung 2026-12-28)
      { TTL: 24 * 60 * 60, urgency: expoPriority(payload) === 'high' ? 'high' : 'normal' },
    );
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) throw new Error('gone');
    throw new Error(`web ${status ?? ''} ${(e as Error).message}`.trim());
  }
}

/** Gibt die Ticket-Nummer zurück, unter der Expo später die Quittung führt */
const categoryOf = (p: Payload) => (p.category !== undefined ? p.category : expoCategory(p));

async function sendExpo(d: Device, payload: Payload): Promise<string | null> {
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      to: d.endpoint,
      title: payload.title,
      body: payload.body,
      data: payload.sender
        ? { url: payload.url, senderId: payload.sender.id, senderAvatar: payload.sender.avatar }
        : { url: payload.url },
      ...(payload.sender ? { mutableContent: true } : {}),
      priority: expoPriority(payload),
      ...expoSound(payload),
      ...(categoryOf(payload) ? { categoryId: categoryOf(payload) } : {}),
    }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    data?: { status?: string; id?: string; details?: { error?: string }; message?: string };
  };
  if (json.data?.status === 'error') {
    if (json.data.details?.error === 'DeviceNotRegistered') throw new Error('gone');
    throw new Error(`expo ${json.data.message ?? ''}`);
  }
  if (!res.ok) throw new Error(`expo ${res.status}`);
  return json.data?.id ?? null;
}
