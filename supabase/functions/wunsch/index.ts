// Wünsche für fehlende Funktionen von kiezcoins.de (/de/wunsch, /en/feature-request), mit bis zu drei Screenshots
// (Maria Arkadieff, 2026-12-30: „einfache Seite hierfür. Sehr simpel“, „mit der Möglichkeit von Screenshot“).
// Tabelle und Bucket: Migration 20261230004000_wuensche.sql, beide nur für service_role.
//
// POST multipart/form-data, ohne Anmeldung:
//   wunsch (5–2000 Zeichen), email (optional), sprache ('de' | 'en'), von (optional, z. B. 'kalender-app'),
//   bild (0–3 Dateien, je höchstens 5 MB, PNG, JPEG oder WebP, am Inhalt geprüft, nicht an der Endung)
//   → 200 { ok: true }
//   → 400 { error: 'zu_kurz' | 'ungueltig' | 'bild_art' | 'bild_gross' | 'bild_viele' | 'eingabe' }
//   → 429 Aufrufgrenze je Anschluss (../_shared/grenze.ts, Bereich 'wunsch') · 503 { error: 'notaus' } · 500 Störung
// POST { aufraeumen: true } mit x-kiez-intern (pg_cron, täglich): löscht Wünsche und Screenshots nach 180 Tagen.
//
// Ausrollen ohne JWT-Prüfung (die Seite hat keine Anmeldung):
//   gh api -X POST repos/amyria3/kiez-coins-app/actions/workflows/edge-function-deploy.yml/dispatches -f ref=main -f "inputs[function]=wunsch"
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { anschluss, grenze, istIntern, regeln, zuViele } from '../_shared/grenze.ts';

const BUCKET = 'wuensche';
const MAX_BILDER = 3;
const MAX_BYTES = 5 * 1024 * 1024;
const LOESCHFRIST_TAGE = 180;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Freitext ohne Steuerzeichen; Zeilenumbrüche nur, wenn erlaubt */
function plain(value: FormDataEntryValue | null, max: number, multiline = false): string {
  if (typeof value !== 'string') return '';
  const v = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ');
  return (multiline ? v : v.replace(/\n/g, ' ')).replace(/[ \t]+/g, ' ').trim().slice(0, max);
}

/** Art des Bildes aus den ersten Bytes. Die Angabe des Browsers zählt nicht, sie lässt sich frei setzen. */
function bildArt(b: Uint8Array): { mime: string; endung: string } | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { mime: 'image/png', endung: 'png' };
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', endung: 'jpg' };
  const ascii = (von: number, bis: number) => String.fromCharCode(...b.subarray(von, bis));
  if (b.length > 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { mime: 'image/webp', endung: 'webp' };
  return null;
}

async function aufraeumen(admin: SupabaseClient): Promise<Response> {
  const grenzeZeit = new Date(Date.now() - LOESCHFRIST_TAGE * 86400_000).toISOString();
  const { data, error } = await admin.from('wuensche').select('id, bilder').lt('created_at', grenzeZeit).limit(500);
  if (error) return reply({ error: error.message }, 500);
  const dateien = (data ?? []).flatMap((w) => w.bilder ?? []);
  for (let i = 0; i < dateien.length; i += 100) {
    const { error: e } = await admin.storage.from(BUCKET).remove(dateien.slice(i, i + 100));
    if (e) return reply({ error: e.message }, 500);
  }
  const ids = (data ?? []).map((w) => w.id);
  if (ids.length) {
    const { error: e } = await admin.from('wuensche').delete().in('id', ids);
    if (e) return reply({ error: e.message }, 500);
  }
  return reply({ ok: true, geloescht: ids.length, dateien: dateien.length });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'eingabe' }, 405);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  // Aufräumen kommt als JSON von der Datenbank selbst
  if ((req.headers.get('content-type') ?? '').includes('application/json')) {
    const body = await req.json().catch(() => null);
    if (body?.aufraeumen !== true) return reply({ error: 'eingabe' }, 400);
    if ((await istIntern(req, admin)) !== true) return reply({ error: 'auth' }, 401);
    return aufraeumen(admin);
  }

  // Ohne Anmeldung: zuerst die Grenze je Anschluss, bevor irgendetwas gelesen oder gespeichert wird
  const halt = await grenze(admin, regeln('wunsch', await anschluss(req)));
  if (halt) return zuViele(cors, halt);
  const { data: aus } = await admin.rpc('notaus_aus', { p_key: 'wunsch' });
  if (aus === true) return reply({ error: 'notaus' }, 503);

  // Mehr als drei volle Bilder plus Text kann kein gültiges Formular sein
  const laenge = Number(req.headers.get('content-length') ?? '0');
  if (laenge > MAX_BILDER * MAX_BYTES + 64 * 1024) return reply({ error: 'bild_gross' }, 400);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return reply({ error: 'eingabe' }, 400);
  }
  const wunsch = plain(form.get('wunsch'), 2000, true);
  const email = plain(form.get('email'), 254).toLowerCase() || null;
  const sprache = form.get('sprache') === 'en' ? 'en' : 'de';
  const vonRoh = plain(form.get('von'), 40);
  const von = /^[a-z0-9-]{1,40}$/.test(vonRoh) ? vonRoh : null;
  if (wunsch.length < 5) return reply({ error: 'zu_kurz' }, 400);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return reply({ error: 'ungueltig' }, 400);

  const dateien = form.getAll('bild').filter((f): f is File => f instanceof File && f.size > 0);
  if (dateien.length > MAX_BILDER) return reply({ error: 'bild_viele' }, 400);
  const bilder: { bytes: Uint8Array; mime: string; endung: string }[] = [];
  for (const f of dateien) {
    if (f.size > MAX_BYTES) return reply({ error: 'bild_gross' }, 400);
    const bytes = new Uint8Array(await f.arrayBuffer());
    const art = bildArt(bytes);
    if (!art) return reply({ error: 'bild_art' }, 400);
    bilder.push({ bytes, ...art });
  }

  // Ein Ordner je Wunsch, Namen ohne etwas vom Original (der Dateiname kann Persönliches enthalten)
  const ordner = crypto.randomUUID();
  const pfade: string[] = [];
  for (const [i, b] of bilder.entries()) {
    const pfad = `${ordner}/${i + 1}.${b.endung}`;
    const { error } = await admin.storage.from(BUCKET).upload(pfad, b.bytes, { contentType: b.mime, upsert: false });
    if (error) {
      console.error('wunsch: hochladen', error.message);
      if (pfade.length) await admin.storage.from(BUCKET).remove(pfade);
      return reply({ error: 'speicher' }, 500);
    }
    pfade.push(pfad);
  }

  const { error } = await admin.from('wuensche').insert({ wunsch, email, sprache, von, bilder: pfade });
  if (error) {
    console.error('wunsch: speichern', error.code, error.message);
    if (pfade.length) await admin.storage.from(BUCKET).remove(pfade);
    return reply({ error: 'speicher' }, 500);
  }
  return reply({ ok: true });
});
