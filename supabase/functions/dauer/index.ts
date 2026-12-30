// Dauer mit Claude schätzen (Maria Arkadieff, 2026-12-30: „Ja“ auf „Beim Anlegen wählt Claude die Dauer vor. Der
// Schalter ist zuerst aus, weil der Titel an Anthropic geht. 1.000 Schätzungen kosten etwa 4 Cent. Soll ich das
// bauen?“). Der Kalender fragt nur, wenn die Person den Schalter unter „Passende Zeiten“ eingeschaltet hat, und nur für
// eine neue Aufgabe, deren Dauer sie noch nicht selbst gewählt hat.
//
// POST { titel }   Titel einer neuen Aufgabe; Telefonnummern, Mail-Adressen, Links und Namen nach einer Anrede hat das
//                  Gerät schon durch Platzhalter ersetzt (packages/daten/data/messagePrivacy.ts)
//   → 200 { minuten }   eine der Dauern zum Antippen (15, 30, 45, 60, 90, 120, 180) oder null, wenn Claude unsicher ist
//   → 401 nicht angemeldet · 400 ohne Titel · 429 Aufrufgrenze · 503 { grund: 'notaus' | 'nicht_eingerichtet' } · 502 Störung
//
// Gespeichert wird nichts, auch kein Protokoll mit Text. Anthropic bekommt nur den Titel, keinen Namen und kein Konto.
//
// Ausrollen mit JWT-Prüfung (die App schickt die Sitzung mit), über den Workflow „Edge Function ausrollen“.
// Notaus: Zeile `dauer_ki` (Migration 20261230013000_notaus_dauer). Secret ANTHROPIC_API_KEY ist schon gesetzt.
import Anthropic from 'npm:@anthropic-ai/sdk@1.24.0';
import { createClient } from 'npm:@supabase/supabase-js@2';

import { grenze, regeln, zuViele } from '../_shared/grenze.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANTHROPIC_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const anthropic = ANTHROPIC_KEY ? new Anthropic({ apiKey: ANTHROPIC_KEY }) : null;

/** Klein und schnell wie bei `sprache`: ein Titel, eine Zahl */
const MODEL = 'claude-haiku-5-5';
const MAX_TITEL = 200;
/** Dieselben Dauern wie die Chips im Formular (packages/routine/PlanFields.tsx, MAX_STEPS) */
const DAUERN = [15, 30, 45, 60, 90, 120, 180];

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const SYSTEM = [
  'Du schätzt, wie lange eine Aufgabe aus einer persönlichen Aufgabenliste dauert, nur aus ihrem Titel. Der Titel kann in jeder Sprache sein.',
  'Wähle die Dauer, die für die meisten Menschen am besten passt, aus 15, 30, 45, 60, 90, 120 oder 180 Minuten.',
  'Platzhalter wie [Person 1] oder [Link 1] stehen für entfernte Angaben.',
  'Ist der Titel zu unklar für eine sinnvolle Schätzung, antworte mit 0.',
].join('\n');

const TOOL = {
  name: 'dauer',
  description: 'Geschätzte Dauer der Aufgabe in Minuten, 0 wenn unklar',
  input_schema: {
    type: 'object' as const,
    properties: { minuten: { type: 'integer', enum: [0, ...DAUERN] } },
    required: ['minuten'],
  },
};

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
  const halt = await grenze(limiter, regeln('dauer', user.id));
  if (halt) return zuViele(cors, halt);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const titel = typeof body?.titel === 'string' ? body.titel.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, MAX_TITEL) : '';
  if (!titel) return reply({ error: 'ohne_titel' }, 400);

  const { data: off } = await db.rpc('notaus_aus', { p_key: 'dauer_ki' });
  if (off === true) return reply({ grund: 'notaus' }, 503);
  if (!anthropic) return reply({ grund: 'nicht_eingerichtet' }, 503);

  try {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 50,
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      tools: [TOOL],
      tool_choice: { type: 'tool', name: TOOL.name },
      messages: [{ role: 'user', content: `Aufgabe: ${titel}` }],
    });
    const call = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
    const m = (call?.input as { minuten?: unknown } | undefined)?.minuten;
    return reply({ minuten: typeof m === 'number' && DAUERN.includes(m) ? m : null });
  } catch (e) {
    // Nur die Art des Fehlers ins Protokoll, nie den Titel
    console.error('dauer', (e as Error).name, (e as { status?: number }).status ?? '');
    return reply({ error: 'stoerung' }, 502);
  }
});
