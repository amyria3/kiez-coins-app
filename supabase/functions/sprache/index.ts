// Sprechen im Kalender: freie Sätze und Korrekturen („Ups, das war falsch, ich meinte 19 Uhr“), von Claude gedeutet
// (Maria Arkadieff, 2026-12-30: „Ja.“ auf die Frage, ob der gesprochene Satz mit Titel und Zeit passender Termine nach
// einmaliger Zustimmung der Person an Anthropic gehen darf). Die App fragt erst die festen Sätze und Apples Modell auf
// dem Gerät; nur was dort offen bleibt, und nur nach der Zustimmung, kommt hierher.
//
// POST { satz, heute: 'JJJJ-MM-TT', wochentag, uhrzeit: 'HH:MM', eintraege: ['Titel, JJJJ-MM-TT HH:MM', …], letzte? }
//   → 200 { kind, entry, title, onDate, atTime }   Die App prüft das noch einmal (apps/kalender/lib/speechIntent.ts,
//     `checkGuess`: nur bekannte Einträge, gültige Zeiten, Ändern nur mit Befehlswort oder als Korrektur) und fragt
//     vor jeder Änderung nach.
//   → 401 nicht angemeldet · 400 ohne Satz · 429 Aufrufgrenze · 503 { grund: 'notaus' | 'nicht_eingerichtet' } · 502 Störung
//
// Gespeichert wird nichts, auch kein Protokoll mit Text. Anthropic bekommt Satz, Titel und Zeiten, keinen Namen und
// kein Konto.
//
// Ausrollen mit JWT-Prüfung (die App schickt die Sitzung mit), über den Workflow „Edge Function ausrollen“ oder:
//   npx supabase functions deploy sprache --project-ref aqxzxpxrshizlaqyjplw
// Secret ANTHROPIC_API_KEY ist schon gesetzt (Kater).
import Anthropic from 'npm:@anthropic-ai/sdk@1.24.0';
import { createClient } from 'npm:@supabase/supabase-js@2';

import { grenze, regeln, zuViele } from '../_shared/grenze.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANTHROPIC_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const anthropic = ANTHROPIC_KEY ? new Anthropic({ apiKey: ANTHROPIC_KEY }) : null;

/** Klein und schnell wie bei `nachricht`: ein Satz und eine kurze Liste */
const MODEL = 'claude-haiku-5-5';
/** Mehr schickt die App nicht (speechIntent.ts: MAX_SAID, 40 Einträge) */
const MAX_SATZ = 500;
const MAX_EINTRAEGE = 41;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const SYSTEM = [
  'Du deutest einen gesprochenen Satz für einen Kalender. Die Erkennung kann Wörter falsch geschrieben haben. Der Satz kann in jeder Sprache sein.',
  'kind: move = Eintrag auf anderen Tag oder andere Uhrzeit, create = neuer Eintrag, cancel = absagen oder löschen, done = erledigt, undo = die letzte Änderung zurücknehmen, unclear = alles andere oder wenn Du unsicher bist.',
  'move, cancel und done nur, wenn der Satz es ausdrücklich sagt (verschieben, verlegen, ändern, absagen, erledigt und Ähnliches) oder wenn er die letzte Änderung korrigiert. Ein ähnlicher Name allein reicht nie. Ohne solches Wort, aber mit Tag oder Uhrzeit: create.',
  'Korrektur: Sagt der Satz, dass die letzte Änderung falsch war, und nennt etwas Neues („Ups, ich meinte 19 Uhr“, „nicht Donnerstag, sondern Freitag“), dann move für denselben Eintrag mit der neuen Angabe. Nennt er nichts Neues („das war falsch“, „nimm das zurück“), dann undo. War die letzte Änderung ein neuer Eintrag und der Satz meint einen anderen Titel, dann undo.',
  'Was schon war („ich war heute joggen“), legt nichts an: unclear.',
  'entry: Nummer des gemeinten Eintrags aus der Liste, bei create, undo oder unclear -1. Rate nie: passt kein Eintrag sicher, ist es unclear.',
  'onDate als JJJJ-MM-TT, atTime als HH:MM im 24-Stunden-Format, leer wenn der Satz sie nicht nennt. title nur bei create: kurz, in der Sprache des Satzes, ohne Tag und Uhrzeit.',
].join('\n');

const TOOL = {
  name: 'deutung',
  description: 'Was der Satz am Kalender ändern soll',
  input_schema: {
    type: 'object' as const,
    properties: {
      kind: { type: 'string', enum: ['move', 'create', 'cancel', 'done', 'undo', 'unclear'] },
      entry: { type: 'integer' },
      title: { type: 'string' },
      onDate: { type: 'string', description: 'JJJJ-MM-TT oder leer' },
      atTime: { type: 'string', description: 'HH:MM oder leer' },
    },
    required: ['kind', 'entry'],
  },
};

const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);

  const db = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: auth } = await db.auth.getUser();
  const user = auth.user;
  if (!user || user.is_anonymous) return reply({ error: 'unauthorized' }, 401);
  const limiter = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const halt = await grenze(limiter, regeln('sprache', user.id));
  if (halt) return zuViele(cors, halt);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const satz = str(body?.satz, MAX_SATZ);
  const heute = typeof body?.heute === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.heute) ? body.heute : null;
  if (!satz || !heute) return reply({ error: 'ohne_satz' }, 400);
  const wochentag = str(body?.wochentag, 20) ?? '';
  const uhrzeit = typeof body?.uhrzeit === 'string' && /^\d{2}:\d{2}$/.test(body.uhrzeit) ? body.uhrzeit : '';
  const eintraege = (Array.isArray(body?.eintraege) ? body.eintraege : [])
    .slice(0, MAX_EINTRAEGE)
    .map((e) => str(e, 200))
    .filter((e): e is string => !!e);
  const letzte = str(body?.letzte, 300);

  const { data: off } = await db.rpc('notaus_aus', { p_key: 'sprache_ki' });
  if (off === true) return reply({ grund: 'notaus' }, 503);
  if (!anthropic) return reply({ grund: 'nicht_eingerichtet' }, 503);

  const frage = [
    `Heute ist ${wochentag}, ${heute}${uhrzeit ? `, ${uhrzeit} Uhr` : ''}.`,
    'Einträge:',
    ...(eintraege.length ? eintraege.map((e, i) => `${i}: ${e}`) : ['(keine)']),
    `Letzte Änderung per Sprache: ${letzte ?? 'keine'}`,
    `Satz: ${satz}`,
  ].join('\n');

  try {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 500,
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      tools: [TOOL],
      tool_choice: { type: 'tool', name: TOOL.name },
      messages: [{ role: 'user', content: frage }],
    });
    const call = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
    const g = (call?.input ?? {}) as Record<string, unknown>;
    const kind = str(g.kind, 10) ?? 'unclear';
    const entry = typeof g.entry === 'number' && Number.isInteger(g.entry) ? g.entry : -1;
    return reply({ kind, entry, title: str(g.title, 120) ?? '', onDate: str(g.onDate, 10) ?? '', atTime: str(g.atTime, 5) ?? '' });
  } catch (e) {
    // Nur die Art des Fehlers ins Protokoll, nie den Satz
    console.error('sprache', (e as Error).name, (e as { status?: number }).status ?? '');
    return reply({ error: 'stoerung' }, 502);
  }
});
