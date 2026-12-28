// Anmeldung bei Facebook und Instagram für das Weiterposten (Maria Arkadieff, 21.12.2026: „Ja, vereinfachen, unbedingt“).
// Vorher legte jede Person bei Meta for Developers eine eigene App an und holte den Token von Hand. Jetzt meldet sie
// sich wie bei LinkedIn bei Meta an, und diese Funktion holt den Zugang über die KiezCoins-App bei Meta.
//
// 1. Rückkehr von der Anmeldung (Meta leitet hierher weiter):
//      GET /functions/v1/meta-anmeldung?code=…&state=…        (oder ?error=…&state=…, wenn die Person abbricht)
//    Facebook: Code → Nutzer-Token (1 Stunde) → langer Nutzer-Token (60 Tage) → /me/accounts → Seiten-Token der ersten
//    freigegebenen Seite. Ein Seiten-Token aus einem langen Nutzer-Token läuft nicht ab.
//    Instagram: Code → kurzer Token (1 Stunde) → langer Token (60 Tage). Den verlängert Schritt 2.
//    Danach zurück in die App: <returnTo>?facebook=ok|fehler|keine-seite bzw. <returnTo>?instagram=ok|fehler
//    Begonnen wird die Anmeldung in der Edge Function `weiterposten` (action 'meta_start'), die state, Plattform und
//    returnTo in meta_oauth_states ablegt (Migration 20261221000300). Ohne passende Zeile geht nichts weiter.
// 2. Täglich per pg_cron: POST { action: 'refresh' } verlängert Instagram-Zugänge, die in den nächsten 20 Tagen
//    ablaufen oder deren Ablauf unbekannt ist (von Hand eingetragene Token). Das gilt auch für Token aus der Anleitung.
//    Die Anfrage gibt nichts preis und verlängert nur, was ohnehin verbunden ist.
//
// Secrets: FACEBOOK_APP_ID, FACEBOOK_APP_SECRET (Meta for Developers › App › Einstellungen › Allgemein),
// FACEBOOK_CONFIG_ID (Facebook Login for Business › Konfigurationen; liest `weiterposten`),
// INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET (App › Instagram › API-Einrichtung mit Instagram-Login). Deploy ohne
// Anmeldung, denn Meta und pg_cron rufen die Adresse ohne Supabase-Token auf:
//   npx supabase functions deploy meta-anmeldung --no-verify-jwt --project-ref aqxzxpxrshizlaqyjplw
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { anschluss, grenze, istIntern, regeln, zuVieleSeite } from '../_shared/grenze.ts';

/** Eine Anmeldung gilt 10 Minuten */
const STATE_MAX_AGE_MS = 10 * 60 * 1000;
const FACEBOOK_API = 'https://graph.facebook.com/v21.0';
const INSTAGRAM = 'https://graph.instagram.com';
/** Instagram-Zugänge verlängern, die in weniger als 20 Tagen ablaufen */
const REFRESH_BEFORE_MS = 20 * 24 * 60 * 60 * 1000;

type Platform = 'facebook' | 'instagram';
type Result = 'ok' | 'fehler' | 'keine-seite';

const back = (returnTo: string, platform: Platform, result: Result) => {
  const target = new URL(returnTo);
  target.searchParams.set(platform, result);
  return new Response(null, { status: 302, headers: { Location: target.toString() } });
};

const redirectUri = () => `${Deno.env.get('SUPABASE_URL')}/functions/v1/meta-anmeldung`;

async function getJson(url: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${new URL(url).pathname} ${res.status} ${String((body as { error?: { message?: string } })?.error?.message ?? '').slice(0, 200)}`.trim());
  return body as Record<string, unknown>;
}

async function save(admin: SupabaseClient, user: string, platform: Platform, handle: string, instance: string, secret: string, expiresAt: string | null) {
  const { error } = await admin.rpc('crosspost_save', { p_user: user, p_platform: platform, p_handle: handle, p_instance: instance, p_secret: secret });
  if (error) throw new Error('save');
  await admin.from('crosspost_accounts').update({ expires_at: expiresAt }).eq('user_id', user).eq('platform', platform);
}

/** Facebook: Seiten-Token der ersten Seite, die die Person bei der Anmeldung freigegeben hat */
async function connectFacebook(admin: SupabaseClient, user: string, code: string): Promise<Result> {
  const id = Deno.env.get('FACEBOOK_APP_ID') ?? '';
  const secret = Deno.env.get('FACEBOOK_APP_SECRET') ?? '';
  const short = new URL(`${FACEBOOK_API}/oauth/access_token`);
  short.search = new URLSearchParams({ client_id: id, client_secret: secret, redirect_uri: redirectUri(), code }).toString();
  const userToken = String((await getJson(short.toString())).access_token ?? '');
  const long = new URL(`${FACEBOOK_API}/oauth/access_token`);
  long.search = new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: id, client_secret: secret, fb_exchange_token: userToken }).toString();
  const longToken = String((await getJson(long.toString())).access_token ?? '');
  const pages = new URL(`${FACEBOOK_API}/me/accounts`);
  pages.search = new URLSearchParams({ fields: 'id,name,access_token', access_token: longToken }).toString();
  const list = ((await getJson(pages.toString())).data ?? []) as { id: string; name?: string; access_token?: string }[];
  const page = list.find((p) => p.access_token);
  if (!page?.access_token) return 'keine-seite';
  await save(admin, user, 'facebook', page.name || 'Facebook-Seite', `https://graph.facebook.com/${page.id}`, page.access_token, null);
  return 'ok';
}

/** Instagram: langer Token (60 Tage) des Business- oder Creator-Kontos */
async function connectInstagram(admin: SupabaseClient, user: string, code: string): Promise<Result> {
  const secret = Deno.env.get('INSTAGRAM_APP_SECRET') ?? '';
  const short = await getJson('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: Deno.env.get('INSTAGRAM_APP_ID') ?? '',
      client_secret: secret,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri(),
      code,
    }),
  });
  const long = new URL(`${INSTAGRAM}/access_token`);
  long.search = new URLSearchParams({ grant_type: 'ig_exchange_token', client_secret: secret, access_token: String(short.access_token ?? '') }).toString();
  const token = await getJson(long.toString());
  const accessToken = String(token.access_token ?? '');
  const me = new URL(`${INSTAGRAM}/v21.0/me`);
  me.search = new URLSearchParams({ fields: 'user_id,username', access_token: accessToken }).toString();
  const profile = await getJson(me.toString());
  const expiresAt = new Date(Date.now() + Number(token.expires_in ?? 0) * 1000).toISOString();
  await save(admin, user, 'instagram', String(profile.username ?? '') || 'instagram', INSTAGRAM, accessToken, expiresAt);
  return 'ok';
}

/** Instagram-Zugänge verlängern, die bald ablaufen oder deren Ablauf unbekannt ist */
async function refreshInstagram(admin: SupabaseClient) {
  const soon = new Date(Date.now() + REFRESH_BEFORE_MS).toISOString();
  const { data: due } = await admin
    .from('crosspost_accounts')
    .select('user_id, handle, instance')
    .eq('platform', 'instagram')
    // Nur Instagram-Login-Token laufen ab; Unified-Login-Token (instance graph.facebook.com/…) gelten ohne Ablauf
    .eq('instance', INSTAGRAM)
    .or(`expires_at.is.null,expires_at.lt.${soon}`);
  let refreshed = 0;
  for (const row of due ?? []) {
    try {
      const { data: all } = await admin.rpc('crosspost_accounts_of', { p_user: row.user_id });
      const current = (all as { platform: string; secret: string }[] | null)?.find((a) => a.platform === 'instagram');
      if (!current?.secret) continue;
      const url = new URL(`${INSTAGRAM}/refresh_access_token`);
      url.search = new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: current.secret }).toString();
      const token = await getJson(url.toString());
      const expiresAt = new Date(Date.now() + Number(token.expires_in ?? 0) * 1000).toISOString();
      await save(admin, row.user_id, 'instagram', row.handle, row.instance, String(token.access_token ?? current.secret), expiresAt);
      refreshed += 1;
    } catch (e) {
      // Zu jung (unter 24 Stunden) oder schon abgelaufen: morgen noch einmal; abgelaufen zeigt die App „Neu verbinden“
      console.error('instagram verlängern', (e as Error).message);
    }
  }
  return { due: due?.length ?? 0, refreshed };
}

Deno.serve(async (req) => {
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  if (req.method === 'POST') {
    // Verlängern nur für den nächtlichen Datenbank-Auftrag (2026-12-28, ../_shared/grenze.ts). Ohne Migration wie bisher.
    if ((await istIntern(req, admin)) === false) return new Response('forbidden', { status: 403 });
    const input = await req.json().catch(() => ({}));
    if (input?.action !== 'refresh') return new Response('input', { status: 400 });
    return Response.json(await refreshInstagram(admin));
  }
  if (req.method !== 'GET') return new Response('method', { status: 405 });
  // Rückweg von Meta ohne Anmeldung: Aufrufgrenze je Anschluss (2026-12-28), vor dem Nachschlagen
  const halt = await grenze(admin, regeln('meta-anmeldung', await anschluss(req)));
  if (halt) return zuVieleSeite(halt);

  const params = new URL(req.url).searchParams;
  const state = params.get('state') ?? '';
  // Instagram hängt manchmal #_ an den Code
  const code = (params.get('code') ?? '').replace(/#_$/, '');

  // Zeile holen und gleich löschen: Jeder Zufallswert gilt nur einmal
  const { data: row } = await admin
    .from('meta_oauth_states')
    .delete()
    .eq('state', state)
    .select('user_id, platform, return_to, created_at')
    .maybeSingle();
  if (!state || !row) return new Response('Diese Anmeldung ist abgelaufen. Bitte starte sie in KiezCoins neu.', { status: 400 });
  const platform = row.platform as Platform;
  if (Date.now() - new Date(row.created_at).getTime() > STATE_MAX_AGE_MS || !code) return back(row.return_to, platform, 'fehler');

  try {
    const result = platform === 'facebook' ? await connectFacebook(admin, row.user_id, code) : await connectInstagram(admin, row.user_id, code);
    return back(row.return_to, platform, result);
  } catch (e) {
    console.error('meta-anmeldung', platform, (e as Error).message);
    return back(row.return_to, platform, 'fehler');
  }
});
