// Notfall in KiezCoins Digital Detox (Maria Arkadieff, 2026-12-29; Bau freigegeben 2026-12-30). Eine laufende Sperre
// lässt sich nur im absoluten Notfall lösen, mit zwei Faktoren:
// - Mit Vertrauensperson: Sie hat Detox selbst und gibt auf ihrem iPhone frei. Gekoppelt wird per QR-Code oder per Link über das Teilen-Menü.
// - Ohne Vertrauensperson: ein Einmalcode an die eigene Mail. Schwächer, das sagt die App beim Einrichten.
// Keine Wartezeit: Antwortet die Vertrauensperson nicht, bleibt die Sperre bis zum Ende (Maria, 2026-12-29).
//
// Kein Konto: `anmelden` gibt einem Gerät eine Kennung und ein Geheimnis, gespeichert wird nur die Prüfsumme.
// Tabellen: Migration 20261230001000_detox_notfall. Die Mail-Adresse wird nicht gespeichert.
//
// Anfrage: POST { aktion, geraet?, geheimnis?, ... }. Aktionen:
//   anmelden                         → { geraet, geheimnis }
//   push { token }                   → { ok }    Expo-Push-Adresse für Bitten an die Vertrauensperson
//   einladen { name? }               → { token } Link oder QR-Code für die Vertrauensperson, einmal nutzbar, 7 Tage gültig
//   annehmen { token }               → { ok }    Das eigene Gerät wird Vertrauensperson des einladenden
//   stand                            → { vertrauensperson: bool, vertraut: [{ person, name }] }
//   loesen                           → { ok }    Vertrauensperson entfernen
//   bitten { plan, mail? }           → { id, via }
//   code { id, code }                → { status }
//   status { id }                    → { status }
//   offen                            → { bitten: [{ id, person, name, plan, seit }] }  für die Vertrauensperson
//   nachrichten { mit? }             → { nachrichten: [{ id, eigene, text, zeit }] }
//   schreiben { text, mit? }         → { ok }
//     Unterhaltung zwischen Person und Vertrauensperson (Maria, 2026-12-30). Ohne `mit` die eigene mit der
//     Vertrauensperson, mit `mit` (Kennung aus `stand` oder `offen`) die als Vertrauensperson dieser Person.
//   antworten { id, ja }             → { ok }
//   weckschluessel                   → { schluessel }  Für den Kalender auf demselben iPhone (App-Gruppe)
//   wecken { geraet, schluessel }    → { ok }    Ohne Geheimnis: stille Mitteilung, nach der Detox geänderte
//     Tageszeiten aus „Dein Tag“ übernimmt (2026-12-30). Der Schlüssel taugt nur dafür.
// Fehler: input, auth, selbst, abgelaufen, mail, code, off (Notaus, 503), rate_limit (429)
//
// Secrets: BREVO_API_KEY wie bei konto-ohne-mail. SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY stellt Supabase bereit.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { anschluss, grenze, regeln, zuViele } from '../_shared/grenze.ts';

const SENDER = { name: 'KiezCoins', email: 'registration.noreply@kiezcoins.de' };

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function hash(kind: string, value: string): Promise<string> {
  const pepper = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${pepper}:detox:${kind}:${value}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const random = (bytes: number) => {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const sixDigits = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max) : '');
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 200;
const UUID = /^[0-9a-f-]{36}$/;

async function switchedOff(db: SupabaseClient): Promise<boolean> {
  const { data, error } = await db.rpc('notaus_aus', { p_key: 'detox' });
  return !error && data === true;
}

async function sendCode(to: string, code: string, plan: string): Promise<boolean> {
  const key = Deno.env.get('BREVO_API_KEY');
  if (!key) return false;
  const body =
    `Dein Code für den Notfall in KiezCoins Digital Detox: ${code}\n\n` +
    `Er gibt Deine laufende Sperrzeit „${plan}“ frei und gilt 15 Minuten.\n\n` +
    `Hast Du den Code nicht angefordert, kannst Du diese Mail löschen.`;
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: SENDER, to: [{ email: to }], subject: `Notfall-Code: ${code}`, textContent: body }),
  });
  return res.ok;
}

async function push(token: string | null, title: string, body: string, path = '/freigaben') {
  if (!token) return;
  await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ to: token, title, body, data: { url: `kiezcoinsdetox://${path}` }, priority: 'high', sound: 'default' }),
  }).catch(() => {});
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  const halt = await grenze(db, regeln('detox', await anschluss(req)));
  if (halt) return zuViele(cors, halt);
  if (await switchedOff(db)) return reply({ error: 'off' }, 503);

  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return reply({ error: 'input' }, 400);
  }
  const action = text(input.aktion, 20);

  if (action === 'anmelden') {
    const secret = random(32);
    const { data, error } = await db.from('detox_devices').insert({ secret_hash: await hash('geheimnis', secret) }).select('id').single();
    if (error || !data) return reply({ error: 'input' }, 500);
    return reply({ geraet: data.id, geheimnis: secret });
  }

  // Der Kalender weckt Detox nach geänderten Tageszeiten. Er kennt nur Kennung und Weck-Schlüssel, nicht das Geheimnis.
  if (action === 'wecken') {
    const id = text(input.geraet, 36);
    const key = text(input.schluessel, 100);
    if (!UUID.test(id) || !key || key !== (await hash('wecken', id))) return reply({ error: 'auth' }, 401);
    const { data: target } = await db.from('detox_devices').select('push_token').eq('id', id).maybeSingle();
    if (target?.push_token) {
      // Still: ohne Titel und Text, nur `_contentAvailable`, damit iOS Detox kurz im Hintergrund weckt
      await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ to: target.push_token, _contentAvailable: true, data: { art: 'tageszeiten' }, priority: 'normal' }),
      }).catch(() => {});
    }
    return reply({ ok: true });
  }

  // Alle übrigen Aktionen: Gerät und Geheimnis
  const device = text(input.geraet, 36);
  const secret = text(input.geheimnis, 100);
  if (!UUID.test(device) || !secret) return reply({ error: 'auth' }, 401);
  const { data: me } = await db.from('detox_devices').select('id, secret_hash').eq('id', device).maybeSingle();
  if (!me || me.secret_hash !== (await hash('geheimnis', secret))) return reply({ error: 'auth' }, 401);
  await db.from('detox_devices').update({ seen_at: new Date().toISOString() }).eq('id', device);

  switch (action) {
    case 'weckschluessel':
      return reply({ schluessel: await hash('wecken', device) });
    case 'push': {
      const token = text(input.token, 200);
      if (!/^ExponentPushToken\[[A-Za-z0-9_-]+\]$/.test(token)) return reply({ error: 'input' }, 400);
      await db.from('detox_devices').update({ push_token: token }).eq('id', device);
      return reply({ ok: true });
    }
    case 'einladen': {
      const token = random(18);
      await db.from('detox_invites').delete().lt('expires_at', new Date().toISOString());
      // 7 Tage: Per Link eingeladen, muss die Vertrauensperson Detox vielleicht erst installieren (Maria, 2026-12-30)
      const expires_at = new Date(Date.now() + 7 * 24 * 3600_000).toISOString();
      const { error } = await db.from('detox_invites').insert({ token_hash: await hash('einladung', token), device, name: text(input.name, 40), expires_at });
      if (error) return reply({ error: 'input' }, 500);
      return reply({ token });
    }
    case 'annehmen': {
      const tokenHash = await hash('einladung', text(input.token, 60));
      const { data: invite } = await db.from('detox_invites').select('device, name, expires_at').eq('token_hash', tokenHash).maybeSingle();
      if (!invite || new Date(invite.expires_at) < new Date()) return reply({ error: 'abgelaufen' }, 410);
      if (invite.device === device) return reply({ error: 'selbst' }, 400);
      await db.from('detox_invites').delete().eq('token_hash', tokenHash);
      const { error } = await db.from('detox_trust').upsert({ device: invite.device, trusted: device, name: invite.name, created_at: new Date().toISOString() });
      if (error) return reply({ error: 'input' }, 500);
      return reply({ ok: true });
    }
    case 'stand': {
      const [{ data: mine }, { data: others }] = await Promise.all([
        db.from('detox_trust').select('device').eq('device', device).maybeSingle(),
        db.from('detox_trust').select('device, name').eq('trusted', device),
      ]);
      return reply({ vertrauensperson: !!mine, vertraut: (others ?? []).map((o) => ({ person: o.device, name: o.name })) });
    }
    case 'loesen': {
      await db.from('detox_trust').delete().eq('device', device);
      await db.from('detox_messages').delete().eq('device', device);
      return reply({ ok: true });
    }
    case 'bitten': {
      const plan = text(input.plan, 80);
      if (!plan) return reply({ error: 'input' }, 400);
      // Höchstens 5 Bitten je Gerät und Stunde, damit die Vertrauensperson nicht mit Mitteilungen überschüttet wird
      const askHalt = await grenze(db, [{ k: `detox-bitte:${device}`, n: 5, s: 3600 }]);
      if (askHalt) return zuViele(cors, askHalt);
      const { data: trust } = await db.from('detox_trust').select('trusted, name').eq('device', device).maybeSingle();
      if (trust) {
        const { data: row, error } = await db.from('detox_releases').insert({ device, plan_name: plan, via: 'vertrauen', expires_at: new Date(Date.now() + 24 * 3600_000).toISOString() }).select('id').single();
        if (error || !row) return reply({ error: 'input' }, 500);
        const { data: helper } = await db.from('detox_devices').select('push_token').eq('id', trust.trusted).maybeSingle();
        const who = trust.name || 'Jemand, der Dir vertraut,';
        await push(helper?.push_token ?? null, 'Bitte um Freigabe', `${who} bittet Dich im Notfall, die Sperrzeit „${plan}“ freizugeben.`);
        return reply({ id: row.id, via: 'vertrauen' });
      }
      // Ohne Vertrauensperson: Code an die eigene Mail, höchstens 3 je Gerät und Stunde, 50 je Stunde für alle
      const mail = text(input.mail, 200);
      if (!isEmail(mail)) return reply({ error: 'mail' }, 400);
      const mailHalt = await grenze(db, [{ k: `detox-mail:${device}`, n: 3, s: 3600 }, { k: 'detox-mail:alle', n: 50, s: 3600 }]);
      if (mailHalt) return zuViele(cors, mailHalt);
      const code = sixDigits();
      const { data: row, error } = await db.from('detox_releases').insert({ device, plan_name: plan, via: 'mail', code_hash: await hash('code', code) }).select('id').single();
      if (error || !row) return reply({ error: 'input' }, 500);
      if (!(await sendCode(mail, code, plan))) return reply({ error: 'mail' }, 502);
      return reply({ id: row.id, via: 'mail' });
    }
    case 'code': {
      const id = text(input.id, 36);
      const { data: r } = await db.from('detox_releases').select('id, device, via, status, code_hash, tries, expires_at').eq('id', id).maybeSingle();
      if (!r || r.device !== device || r.via !== 'mail') return reply({ error: 'input' }, 404);
      if (r.status !== 'offen') return reply({ status: r.status });
      if (new Date(r.expires_at) < new Date() || r.tries >= 5) return reply({ error: 'abgelaufen' }, 410);
      const ok = r.code_hash === (await hash('code', text(input.code, 6)));
      await db.from('detox_releases').update(ok ? { status: 'frei' } : { tries: r.tries + 1 }).eq('id', id);
      return ok ? reply({ status: 'frei' }) : reply({ error: 'code' }, 400);
    }
    case 'status': {
      const { data: r } = await db.from('detox_releases').select('device, status, expires_at').eq('id', text(input.id, 36)).maybeSingle();
      if (!r || r.device !== device) return reply({ error: 'input' }, 404);
      return reply({ status: r.status === 'offen' && new Date(r.expires_at) < new Date() ? 'abgelaufen' : r.status });
    }
    case 'offen': {
      const { data: people } = await db.from('detox_trust').select('device, name').eq('trusted', device);
      const ids = (people ?? []).map((p) => p.device);
      if (!ids.length) return reply({ bitten: [] });
      const { data: rows } = await db
        .from('detox_releases')
        .select('id, device, plan_name, created_at')
        .in('device', ids)
        .eq('status', 'offen')
        .eq('via', 'vertrauen')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false });
      const name = (d: string) => people!.find((p) => p.device === d)?.name ?? '';
      return reply({ bitten: (rows ?? []).map((r) => ({ id: r.id, person: r.device, name: name(r.device), plan: r.plan_name, seit: r.created_at })) });
    }
    case 'antworten': {
      const { data: r } = await db.from('detox_releases').select('device, status, expires_at').eq('id', text(input.id, 36)).maybeSingle();
      // Abgelaufene Bitten nicht mehr freigeben: Die Person hat sie schon als „abgelaufen“ vergessen (Prüfung 2026-12-30)
      if (!r || r.status !== 'offen' || new Date(r.expires_at) < new Date()) return reply({ error: 'abgelaufen' }, 410);
      const { data: trust } = await db.from('detox_trust').select('trusted').eq('device', r.device).maybeSingle();
      if (!trust || trust.trusted !== device) return reply({ error: 'auth' }, 403);
      const yes = input.ja === true;
      await db.from('detox_releases').update({ status: yes ? 'frei' : 'abgelehnt' }).eq('id', text(input.id, 36));
      // Die Person erfährt es sofort, nicht erst beim nächsten Öffnen (Simulator, 2026-12-30); die Liste löst die Antwort ein
      const { data: asker } = await db.from('detox_devices').select('push_token').eq('id', r.device).maybeSingle();
      await push(
        asker?.push_token ?? null,
        yes ? 'Freigegeben' : 'Abgelehnt',
        yes ? 'Deine Vertrauensperson hat die Sperre bis zu ihrem Ende aufgehoben.' : 'Deine Vertrauensperson hat abgelehnt. Die Sperre bleibt bis zu ihrem Ende.',
        '/',
      );
      return reply({ ok: true });
    }
    case 'nachrichten':
    case 'schreiben': {
      // Welche Unterhaltung: die eigene (ich sperre) oder die einer Person, deren Vertrauensperson ich bin
      const other = text(input.mit, 36);
      let owner: string;
      let asTrusted: boolean;
      let partner: string;
      if (other) {
        const { data: t } = await db.from('detox_trust').select('device, trusted').eq('device', other).maybeSingle();
        if (!t || t.trusted !== device) return reply({ error: 'auth' }, 403);
        owner = other;
        asTrusted = true;
        partner = other;
      } else {
        const { data: t } = await db.from('detox_trust').select('trusted').eq('device', device).maybeSingle();
        if (!t) return reply({ error: 'input' }, 404);
        owner = device;
        asTrusted = false;
        partner = t.trusted;
      }
      if (action === 'nachrichten') {
        await db.from('detox_messages').delete().lt('created_at', new Date(Date.now() - 30 * 24 * 3600_000).toISOString());
        const { data: rows } = await db.from('detox_messages').select('id, from_trusted, body, created_at').eq('device', owner).order('created_at').limit(200);
        return reply({ nachrichten: (rows ?? []).map((m) => ({ id: m.id, eigene: m.from_trusted === asTrusted, text: m.body, zeit: m.created_at })) });
      }
      const body = typeof input.text === 'string' ? input.text.trim().slice(0, 1000) : '';
      if (!body) return reply({ error: 'input' }, 400);
      // Höchstens 60 Nachrichten je Gerät und Stunde
      const writeHalt = await grenze(db, [{ k: `detox-nachricht:${device}`, n: 60, s: 3600 }]);
      if (writeHalt) return zuViele(cors, writeHalt);
      const { error } = await db.from('detox_messages').insert({ device: owner, from_trusted: asTrusted, body });
      if (error) return reply({ error: 'input' }, 500);
      const { data: to } = await db.from('detox_devices').select('push_token').eq('id', partner).maybeSingle();
      let title = 'Deine Vertrauensperson';
      if (!asTrusted) {
        const { data: t } = await db.from('detox_trust').select('name').eq('device', owner).maybeSingle();
        title = t?.name || 'Nachricht in Digital Detox';
      }
      await push(to?.push_token ?? null, title, body.slice(0, 140), asTrusted ? '/vertrauen' : '/freigaben');
      return reply({ ok: true });
    }
  }
  return reply({ error: 'input' }, 400);
});
