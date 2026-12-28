// Visitenkarte per Mail (Daria, 2026-11-17: „möchte ich es auch per Mail senden können (aus dem public interface),
// das wäre ne Mail von KiezCoins mit dem Link und der Visitenkarte (nicht als pdf als Code)“).
//
// Die öffentliche Seite kiezcoins.de/s/<kurzname> (api/s.mjs) ruft die Funktion ohne Anmeldung auf. Sie holt das
// Schaufenster über public_showcase (Sichtbarkeit „Demokratisch“, online), bei „Etwas exklusiver“ über den Link zur
// Digitalen Visitenkarte oder als Rahmen (siehe unten), und schickt die Karte als HTML-Mail (mail.ts) über Brevo.
//
// Schutz vor Missbrauch: kein Freitext, nur ein optionaler Vorname (Name und Ort der Begegnung nur vom Team). Höchstens 5 Mails je Gerät und Stunde,
// 20 je Gerät und Tag, 2 je Empfängeradresse und Tag, 50 je Schaufenster und Tag. Gerät und Empfängeradresse stehen
// nur als Prüfsumme in showcase_card_mails (Migration 20261117000500); Zeilen älter als 30 Tage löscht die Funktion.
// Gegen Massenversand über viele Geräte (Daria, 2026-11-18): höchstens 30 Mails je Stunde und 120 je Tag über alle
// Schaufenster zusammen. Brevo erlaubt im Gratis-Tarif 300 Mails am Tag, und die Anmelde-Codes (konto-ohne-mail)
// laufen über dasselbe Konto; sie sollen nie wegen Visitenkarten ausfallen.
// Ein verstecktes Feld „website“ fängt einfache Bots ab.
//
// Anfrage: POST { slug, to, from?, an?, ort?, selbst?, k?, website? }  Antwort: { ok: true } oder { error }
// `k`: Schlüssel der Karte (Migration 20261201000700_nur_visitenkarte). Nur mit dem richtigen Schlüssel, und nur wenn
// die angemeldete Person ihn erzeugt hat, stehen in der Mail auch Adresse, Mail, Telefon und Links, die nur auf der
// Visitenkarte stehen; sonst dasselbe wie auf der Seite.
// `selbst`: Die Person sendet sich die Karte selbst („An mich per Mail senden“, Daria, 2026-11-24).
// `an` (Name der Person), `ort` (Ort der Begegnung) und `nachricht` zählen nur, wenn ein Mitglied des Teams angemeldet schickt
// (Daria, 2026-11-24: dieselben Felder wie „Kontakt speichern und per Mail schicken“).
// Fehler: input, email, name, not_found, limit, mail, off (im Notaus abgeschaltet, Status 503)
//
// Kontakt schicken und Kontakte tauschen (Daria, 2026-11-23): POST { slug, art: 'kontakt', name, email, phone?, ort?,
// nachricht?, karte, einwilligung: true, website? }. Die Funktion schickt die Angaben an die Kontakt-Mail des
// Schaufensters („Antworten“ geht an die Person) und, wenn `karte` gesetzt ist, der Person die Visitenkarte. Sie
// speichert die Angaben nicht; in showcase_card_mails steht je Mail nur eine Zeile mit Prüfsummen, wie oben.
// Höchstens 20 Kontakte je Schaufenster und Tag. Zusätzliche Fehler: consent, no_contact (Schaufenster ohne Mail).
// Seit 2026-11-24 heißt das in der App „Nachricht oder Frage senden“: Die Karte an die Person enthält ihre Nachricht
// als Kopie (cardMail mit `copy`).
//
// Secrets (Supabase › Edge Functions › Secrets): BREVO_API_KEY wie bei konto-ohne-mail.
// SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit.
import { createClient } from 'npm:@supabase/supabase-js@2';
import QRCode from 'npm:qrcode@1.5.4';

import { anschluss, anschlussVon, grenze, regeln, zuViele } from '../_shared/grenze.ts';

import { cardMail, cleanMeetingPlace, cleanRecipientName, cleanSenderName, contactMail, isEmail, personMail, type CardMailData, type Meeting, type QrMatrix } from './mail.ts';

const SITE = 'https://kiezcoins.de';
// Dieselbe bei Brevo bestätigte Absenderadresse wie bei konto-ohne-mail
const SENDER = { name: 'KiezCoins', email: 'registration.noreply@kiezcoins.de' };
const LIMITS = { deviceHour: 5, deviceDay: 20, recipientDay: 2, showcaseDay: 50, allHour: 30, allDay: 120, contactDay: 20 };

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** SHA-256 mit geheimem Zusatz: Gerät und Adresse lassen sich vergleichen, aber nicht zurückrechnen */
async function hash(kind: string, value: string): Promise<string> {
  const pepper = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${pepper}:${kind}:${value}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const foto = (url: string, path?: string | null) =>
  path && !(path.split('/')[1] ?? '').startsWith('p_')
    ? `${url}/storage/v1/object/public/photos/${path.split('/').map(encodeURIComponent).join('/')}`
    : undefined;

/** Freitext aus dem Formular: ohne Steuerzeichen, gekürzt; Zeilenumbrüche nur, wenn erlaubt */
function plain(value: unknown, max: number, multiline = false): string {
  if (typeof value !== 'string') return '';
  const v = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ');
  return (multiline ? v : v.replace(/\n/g, ' ')).replace(/[ \t]+/g, ' ').trim().slice(0, max);
}

/** Ist die Funktion im Notaus abgeschaltet (public.notaus_aus)? Fehler: nein, damit eine Störung keine Mail sperrt. */
async function switchedOff(key: string): Promise<boolean> {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('notaus_aus', { p_key: key });
  return !error && data === true;
}

const today = () =>
  new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());

function qrMatrix(value: string): QrMatrix {
  const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  // Die Ruhezone gibt die Mail selbst: 8 px weißer Rand um den Code, also zwei Module
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => !!qr.modules.get(r, c)));
}

/**
 * Eigene Visitenkarte per Mail (Daria, 2026-12-03): POST { art: 'person', k, to, an?, ort?, nachricht?, kopie? } mit
 * Anmeldung. Nur die Person, der die Karte gehört, darf sie so senden; dann zählen auch Name, Ort und Nachricht, wie
 * beim Team eines Schaufensters. „Antworten“ geht an die Adresse ihres Kontos, `kopie` schickt ihr dieselbe Karte mit
 * Empfänger:in, Datum und Ort als Erinnerung. Grenzen wie oben; gezählt wird je Karte in showcase_card_mails.card_id
 * (Migration 20261203000200). Fehler: input, email, auth, not_found, limit, mail
 */
async function personCard(req: Request, input: Record<string, unknown>): Promise<Response> {
  const token = typeof input.k === 'string' && /^[0-9a-f]{64}$/.test(input.k) ? input.k : '';
  if (!token) return reply({ error: 'input' }, 400);
  const to = typeof input.to === 'string' ? input.to.trim() : '';
  if (!isEmail(to)) return reply({ error: 'email' }, 400);
  const url = Deno.env.get('SUPABASE_URL')!;
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: auth } = jwt ? await db.auth.getUser(jwt) : { data: { user: null } };
  const user = auth?.user;
  if (!user) return reply({ error: 'auth' }, 401);
  const { data: grant } = await db.from('card_share_links').select('team_card_id, expires_at').eq('token', token).maybeSingle();
  if (!grant?.team_card_id || new Date(grant.expires_at).getTime() <= Date.now()) return reply({ error: 'not_found' }, 404);
  const { data: c } = await db.from('team_cards').select('*').eq('id', grant.team_card_id).maybeSingle();
  if (!c || c.user_id !== user.id || !c.enabled) return reply({ error: 'not_found' }, 404);
  const cardKey = token;
  // Konten ohne Mail haben eine erfundene Adresse (konto-ohne-mail): dann keine Kopie und kein „Antworten“
  const own = user.email && !user.email.endsWith('@ohne-mail.kiezcoins.de') && isEmail(user.email) ? user.email : '';

  const ip = anschlussVon(req);
  const device = await hash('geraet', ip);
  const recipient = await hash('empfaenger', to.toLowerCase());
  const hourAgo = new Date(Date.now() - 3600e3).toISOString();
  const dayAgo = new Date(Date.now() - 86400e3).toISOString();
  const count = async (column: string | null, value: string, since: string) => {
    let q = db.from('showcase_card_mails').select('id', { count: 'exact', head: true }).gte('created_at', since);
    if (column) q = q.eq(column, value);
    const { count: n } = await q;
    return n ?? 0;
  };
  const [deviceHour, deviceDay, recipientDay, cardDay, allHour, allDay] = await Promise.all([
    count('device_hash', device, hourAgo),
    count('device_hash', device, dayAgo),
    count('recipient_hash', recipient, dayAgo),
    count('card_id', c.id, dayAgo),
    count(null, '', hourAgo),
    count(null, '', dayAgo),
  ]);
  if (allHour >= LIMITS.allHour || allDay >= LIMITS.allDay) {
    console.warn(`visitenkarte-mail: Grenze für alle erreicht (Stunde ${allHour}, Tag ${allDay})`);
    return reply({ error: 'limit' }, 429);
  }
  if (deviceHour >= LIMITS.deviceHour || deviceDay >= LIMITS.deviceDay || recipientDay >= LIMITS.recipientDay || cardDay >= LIMITS.showcaseDay) {
    return reply({ error: 'limit' }, 429);
  }
  const key = Deno.env.get('BREVO_API_KEY');
  if (!key) return reply({ error: 'mail' }, 503);

  // Rahmen: Logo und Angaben des Schaufensters, wenn die Karte zu einem gehört (wie auf der Karte selbst)
  const showcaseQuery = db.from('showcases').select('name, logo_path, kiez, services, address, email, phone, links, website, opening_hours');
  const { data: s } = c.showcase_id
    ? await showcaseQuery.eq('id', c.showcase_id).maybeSingle()
    // Beim Umzug einer Schaufensterkarte zur persönlichen Karte bleibt der Schlüssel als einzige Verbindung erhalten.
    : await showcaseQuery.eq('card_key', cardKey).maybeSingle();
  const links: string[] = Array.isArray(c.links) ? c.links : [];
  const showcaseLinks: string[] = Array.isArray(s?.links) ? s.links : s?.website ? [s.website] : [];
  const data: CardMailData = {
    name: c.name,
    kiez: s?.kiez || undefined,
    role: c.role || undefined,
    showcaseName: s?.name || undefined,
    address: s?.address || undefined,
    email: c.email || s?.email || undefined,
    phone: c.phone || s?.phone || undefined,
    openingHours: s?.opening_hours || undefined,
    services: s?.services || undefined,
    links: [...new Set([...links, ...showcaseLinks])].filter((l) => /^https:\/\//i.test(l)),
    url: `${SITE}/k/${cardKey}`,
    logoUrl: foto(url, c.photo_path) ?? foto(url, s?.logo_path),
  };
  const meeting: Meeting = {
    name: cleanRecipientName(input.an) || undefined,
    place: cleanMeetingPlace(input.ort) || undefined,
    message: plain(input.nachricht, 1000, true) || undefined,
    date: today(),
  };
  const send = async (address: string, mail: { subject: string; html: string; text: string }, replyTo: { email: string; name: string } | null, tag: string) => {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender: { ...SENDER, name: `${c.name} über KiezCoins`.slice(0, 70) }, ...(replyTo ? { replyTo } : {}), to: [{ email: address }], subject: mail.subject, htmlContent: mail.html, textContent: mail.text, tags: [tag] }),
    });
    if (!res.ok) console.error(`visitenkarte-mail: Brevo ${res.status} ${(await res.text().catch(() => '')).slice(0, 300)}`);
    return res.ok;
  };
  if (!(await send(to, personMail(data, meeting), own ? { email: own, name: c.name } : null, 'visitenkarte-person'))) return reply({ error: 'mail' }, 502);
  await db.from('showcase_card_mails').insert({ showcase_id: c.showcase_id ?? null, card_id: c.id, device_hash: device, recipient_hash: recipient });
  // Die Kopie zählt nicht zu den Grenzen: Sie geht immer nur an die eigene Adresse
  let kopie: boolean | undefined;
  if (input.kopie === true && own) kopie = await send(own, personMail(data, meeting, { to, name: meeting.name }), null, 'visitenkarte-kopie');
  return reply({ ok: true, ...(kopie === false ? { kopie: false } : {}) });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  // Notaus (Daria, 2026-12-04, Migration 20261207000100): Häkchen bei karte_mail in public.notaus sperrt jede Mail
  // dieser Funktion sofort. Fehlt die Datenbankfunktion noch, gilt die Funktion als an.
  if (await switchedOff('karte_mail')) return reply({ error: 'off' }, 503);

  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return reply({ error: 'input' }, 400);
  }
  // Verstecktes Feld ausgefüllt: so tun, als wäre die Mail raus
  if (typeof input.website === 'string' && input.website) return reply({ ok: true });
  // Aufrufgrenze je Anschluss (2026-12-28, ../_shared/grenze.ts), bevor Karte oder Schaufenster nachgeschlagen werden.
  // Die genauen Grenzen für Mails (LIMITS) zählen weiter danach.
  const limiter = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const halt = await grenze(limiter, regeln('visitenkarte-mail', await anschluss(req)));
  if (halt) return zuViele(cors, halt);
  if (input.art === 'person') return personCard(req, input);
  const slug = typeof input.slug === 'string' ? input.slug.trim().toLowerCase() : '';
  if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(slug)) return reply({ error: 'input' }, 400);
  const contact = input.art === 'kontakt';
  // Visitenkarte: Empfänger:in `to`. Kontakt: die Person selbst, die Karte geht nur mit `karte` an sie.
  const to = (typeof (contact ? input.email : input.to) === 'string' ? String(contact ? input.email : input.to) : '').trim();
  if (!isEmail(to)) return reply({ error: 'email' }, 400);
  const sender = contact ? '' : cleanSenderName(input.from);
  if (sender === null) return reply({ error: 'name' }, 400);
  const person = {
    name: plain(input.name, 80),
    phone: plain(input.phone, 30),
    place: plain(input.ort, 120),
    message: plain(input.nachricht, 1000, true),
  };
  const sendCard = !contact || input.karte === true;
  if (contact) {
    if (!person.name) return reply({ error: 'name' }, 400);
    if (person.phone && !/^\+?[0-9 ()/-]{5,30}$/.test(person.phone)) return reply({ error: 'phone' }, 400);
    if (input.einwilligung !== true) return reply({ error: 'consent' }, 400);
  }

  const url = Deno.env.get('SUPABASE_URL')!;
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const requestedKey = typeof input.k === 'string' && /^[0-9a-f]{64}$/.test(input.k) ? input.k : '';
  // „Etwas exklusiver“ (Maria Arkadieff, 2026-12-09, Fund 2): public_showcase gibt es dort nicht, deshalb kam bisher
  // jede Karten-Mail mit 404 zurück. Jetzt: Mit einem Link zur Digitalen Visitenkarte, der zu diesem Schaufenster gehört,
  // die Karte ohne Ausgeblendetes (showcase_card_by_key), sonst der Rahmen (showcase_frame, Migration 20261209001100):
  // Name, Logo, Kurztext und Kiez. Der Link in der Mail ist der, mit dem die Person kam.
  const { data: open } = await db.rpc('public_showcase', { p_slug: slug });
  const { data: byKey } = requestedKey ? await db.rpc('showcase_card_by_key', { p_slug: slug, p_key: requestedKey }) : { data: null };
  const { data: frame } = open || byKey ? { data: null } : await db.rpc('showcase_frame', { p_slug: slug });
  const s = open ?? byKey ?? frame;
  if (!s) return reply({ error: 'not_found' }, 404);
  // Angaben nur für die Karte (Daria, 2026-12-01): mit dem Schlüssel dazu, aber nur für die Person, die den Link gerade
  // erzeugt hat (Team, Nur per Mail senden und Kontakt speichern und per Mail senden). Seit 09.12.2026 sieht ein Link
  // alles nur auf dem ersten Gerät, das ihn öffnet (Maria Arkadieff, Migration 20261209000900); wer einen
  // weitergeleiteten Link hat, bekommt darüber auch per Mail nicht mehr. Links des Teams ohne Ausgeblendetes sind schon
  // beim Erzeugen abgelaufen (Migration 20261209001100) und bekommen hier deshalb nie mehr.
  let cardKey = byKey ? requestedKey : '';
  if (requestedKey) {
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: auth } = jwt ? await db.auth.getUser(jwt) : { data: { user: null } };
    const { data: grant } = auth?.user
      ? await db.from('card_share_links').select('token').eq('token', requestedKey).eq('owner_id', auth.user.id).eq('showcase_id', s.id).gt('expires_at', new Date().toISOString()).maybeSingle()
      : { data: null };
    if (grant) {
      const { data: extra } = await db.from('showcases').select('address, lat, lng, email, phone, links, website').eq('id', s.id).maybeSingle();
      if (extra) Object.assign(s, extra);
      cardKey = requestedKey;
    }
  }
  // Kontakte gehen an die Kontakt-Mail, auch wenn sie nur auf der Karte steht (sie steht dann nicht in der Mail an die
  // Person). Direkt aus der Tabelle, weil public_showcase_full bei „Etwas exklusiver“ nichts liefert.
  const { data: own } = await db.from('showcases').select('email').eq('id', s.id).maybeSingle();
  const teamMail = typeof (own ?? s).email === 'string' ? String((own ?? s).email).trim() : '';
  if (contact && !isEmail(teamMail)) return reply({ error: 'no_contact' }, 404);

  const ip = anschlussVon(req);
  const device = await hash('geraet', ip);
  const recipient = await hash('empfaenger', to.toLowerCase());
  // Kontakte zählen je Schaufenster, getrennt von Visitenkarten an die Adresse des Teams
  const team = await hash('kontakt', `${s.id}`);
  const hourAgo = new Date(Date.now() - 3600e3).toISOString();
  const dayAgo = new Date(Date.now() - 86400e3).toISOString();
  // Ohne Spalte zählt die Abfrage alle Mails (Grenze über alle Schaufenster)
  const count = async (column: string | null, value: string, since: string) => {
    let q = db.from('showcase_card_mails').select('id', { count: 'exact', head: true }).gte('created_at', since);
    if (column) q = q.eq(column, value);
    const { count: n } = await q;
    return n ?? 0;
  };
  const [deviceHour, deviceDay, recipientDay, showcaseDay, allHour, allDay, contactDay] = await Promise.all([
    count('device_hash', device, hourAgo),
    count('device_hash', device, dayAgo),
    count('recipient_hash', recipient, dayAgo),
    count('showcase_id', s.id, dayAgo),
    count(null, '', hourAgo),
    count(null, '', dayAgo),
    count('recipient_hash', team, dayAgo),
  ]);
  if (allHour >= LIMITS.allHour || allDay >= LIMITS.allDay) {
    // Auffällig viele Mails insgesamt: im Log der Funktion sichtbar (Supabase › Edge Functions › Logs)
    console.warn(`visitenkarte-mail: Grenze für alle erreicht (Stunde ${allHour}, Tag ${allDay})`);
    return reply({ error: 'limit' }, 429);
  }
  if (
    deviceHour >= LIMITS.deviceHour ||
    deviceDay >= LIMITS.deviceDay ||
    (sendCard && recipientDay >= LIMITS.recipientDay) ||
    showcaseDay >= LIMITS.showcaseDay ||
    (contact && contactDay >= LIMITS.contactDay)
  ) {
    return reply({ error: 'limit' }, 429);
  }

  const key = Deno.env.get('BREVO_API_KEY');
  if (!key) return reply({ error: 'mail' }, 503);
  const links: string[] = Array.isArray(s.links) && s.links.length ? s.links : s.website ? [s.website] : [];
  const data: CardMailData = {
    name: s.name,
    kiez: s.kiez || undefined,
    address: s.address || undefined,
    email: s.email || undefined,
    phone: s.phone || undefined,
    openingHours: s.opening_hours || undefined,
    services: s.services || undefined,
    links: links.filter((l) => /^https:\/\//i.test(l)),
    url: `${SITE}/s/${s.slug}${cardKey ? `/visitenkarte?k=${cardKey}` : ''}`,
    logoUrl: foto(url, s.logo_path),
    // Folgen in der App wie auf der öffentlichen Seite (api/s.mjs); ohne Konto über das Onboarding und zurück
    appUrl: `https://app.kiezcoins.de/schaufenster/${encodeURIComponent(s.id)}?folgen=1`,
  };
  // Eine Mail über Brevo; false, wenn Brevo ablehnt (Grund im Log der Funktion)
  const send = async (address: string, mail: { subject: string; html: string; text: string }, replyTo: { email: string; name: string } | null, tag: string) => {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: SENDER,
        ...(replyTo ? { replyTo } : {}),
        to: [{ email: address }],
        subject: mail.subject,
        htmlContent: mail.html,
        textContent: mail.text,
        tags: [tag],
      }),
    });
    if (!res.ok) {
      // Brevo lehnt ab (z. B. Schlüssel, Absender oder IP nicht freigegeben): Grund im Log der Funktion (Daria, 2026-11-18:
      // „Ich habe keine Mail bekommen“, die Funktion meldete nur 502).
      console.error(`visitenkarte-mail: Brevo ${res.status} ${(await res.text().catch(() => '')).slice(0, 300)}`);
    }
    return res.ok;
  };

  if (contact) {
    // Zuerst an das Team: Ohne diese Mail ist der Kontakt nicht angekommen
    const mail = contactMail(s.name, data.url, { name: person.name, email: to, phone: person.phone || undefined, place: person.place || undefined, message: person.message || undefined, cardSent: sendCard }, today());
    if (!(await send(teamMail, mail, { email: to, name: person.name }, 'visitenkarte-kontakt'))) return reply({ error: 'mail' }, 502);
    await db.from('showcase_card_mails').insert({ showcase_id: s.id, device_hash: device, recipient_hash: team });
  }
  // Name und Ort der Begegnung (Daria, 2026-11-24): nur vom Team des Schaufensters, sonst bleiben sie weg. So kann
  // niemand über die öffentliche Seite eigenen Text in fremde Postfächer schicken.
  let meeting: Meeting | undefined;
  const meetName = contact ? '' : cleanRecipientName(input.an);
  const meetPlace = contact ? '' : cleanMeetingPlace(input.ort);
  // Nachricht des Teams (Daria, 2026-11-24: „wieso sollte ich hier nicht eine Nachricht hinzufügen können“), auch nur vom Team
  const meetMessage = contact ? '' : plain(input.nachricht, 1000, true);
  if (meetName || meetPlace || meetMessage) {
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    });
    const { data: isTeam } = await asUser.rpc('can_post_showcase', { p_showcase: s.id });
    if (isTeam === true) meeting = { name: meetName || undefined, place: meetPlace || undefined, message: meetMessage || undefined, date: today() };
  }
  if (sendCard) {
    // Antworten gehen an die Kontakt-Mail des Schaufensters, wenn es eine gibt
    // Nachricht oder Frage: die Kopie mit der Nachricht; „An mich per Mail senden“: die Karte an sich selbst
    const kind = contact ? { copy: person.message || undefined } : { self: input.selbst === true };
    const mail = cardMail(data, qrMatrix(data.url), kind.self ? '' : sender, meeting, kind);
    const ok = await send(to, mail, data.email ? { email: data.email, name: data.name } : null, 'visitenkarte');
    // Beim Tausch ist der Kontakt schon beim Team: Die Seite sagt dann, dass nur die Karte fehlt
    if (!ok) return reply(contact ? { ok: true, karte: false } : { error: 'mail' }, contact ? 200 : 502);
    await db.from('showcase_card_mails').insert({ showcase_id: s.id, device_hash: device, recipient_hash: recipient });
  }
  // Aufräumen: Für die Grenzen reicht ein Tag, 30 Tage bleiben für Rückfragen zu Missbrauch
  await db.from('showcase_card_mails').delete().lt('created_at', new Date(Date.now() - 30 * 86400e3).toISOString());
  return reply({ ok: true });
});
