// Termine aus einer weitergeleiteten Nachricht, von Claude ausgewertet (Maria Arkadieff, 2026-12-29: zwei Wege zur
// Wahl, „mit einem lokalen Sprachmodell“ oder „von Claude ausgewertet“). Die App ruft das nur, wenn die Person diesen
// Weg gewählt und eingewilligt hat; der lokale Weg schickt nichts hierher.
//
// POST { text, heute: 'JJJJ-MM-TT', wochentag: 'Dienstag' }
//   → 200 { termine: [{ title, onDate, atTime?, untilTime?, place?, link? }] }   Die App prüft sie noch einmal
//     (packages/daten/data/messageEvents.ts, `checkFound`) und lässt Ungültiges weg.
//   → 401 nicht angemeldet · 400 ohne Text · 429 Aufrufgrenze · 503 { grund: 'notaus' | 'nicht_eingerichtet' } · 502 Störung
//
// Gespeichert wird nichts, auch kein Protokoll mit Text: Die Nachricht enthält Worte anderer Menschen. Anthropic
// bekommt nur die Nachricht und den heutigen Tag, keinen Namen und kein Konto.
//
// Ausrollen mit JWT-Prüfung (die App schickt die Sitzung mit), über den Workflow „Edge Functions ausrollen“ oder:
//   npx supabase functions deploy nachricht --project-ref aqxzxpxrshizlaqyjplw
// Secret ANTHROPIC_API_KEY ist schon gesetzt (Kater).
import Anthropic from 'npm:@anthropic-ai/sdk@1.24.0';
import { createClient } from 'npm:@supabase/supabase-js@2';

import { grenze, regeln, zuViele } from '../_shared/grenze.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANTHROPIC_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const anthropic = ANTHROPIC_KEY ? new Anthropic({ apiKey: ANTHROPIC_KEY }) : null;

/** Klein und schnell: eine Nachricht lesen braucht kein großes Modell (Kosten etwa 0,03 Cent je Nachricht) */
const MODEL = 'claude-haiku-5-5';
/** Länger ist keine Nachricht mit Terminen; mehr schickt die App auch nicht */
const MAX_TEXT = 6000;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const SYSTEM = [
  'Du liest eine Nachricht aus einem Messenger (WhatsApp, Telegram, Signal, Mail) und findest die Termine darin, für einen Kalender.',
  'Gib jeden Termin einzeln an, auch wenn mehrere in einer Nachricht stehen. Wiederkehrendes („jeden Montag“) und Vergangenes lässt Du weg.',
  'Ein Tag, den die Nachricht nicht nennt und nicht eindeutig meint, ist kein Termin. Rate nie.',
  'Kopfzeilen wie „[28.12.26, 09:12] Ali:“ sind der Zeitpunkt der Nachricht, kein Termin; „morgen“ zählt dann ab diesem Tag.',
  'title: kurz, was stattfindet, in der Sprache der Nachricht, ohne Tag und Uhrzeit. onDate: JJJJ-MM-TT. atTime und untilTime: HH:MM, 24 Stunden, nur wenn genannt.',
  'place: Ort oder Adresse, nur wenn genannt. link: eine Adresse aus der Nachricht (Videoanruf, Anmeldung), nur wenn genannt.',
].join('\n');

const TOOL = {
  name: 'termine',
  description: 'Die Termine aus der Nachricht',
  input_schema: {
    type: 'object' as const,
    properties: {
      termine: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            onDate: { type: 'string', description: 'JJJJ-MM-TT' },
            atTime: { type: 'string', description: 'HH:MM' },
            untilTime: { type: 'string', description: 'HH:MM' },
            place: { type: 'string' },
            link: { type: 'string' },
          },
          required: ['title', 'onDate'],
        },
      },
    },
    required: ['termine'],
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
  const halt = await grenze(limiter, regeln('nachricht', user.id));
  if (halt) return zuViele(cors, halt);

  const body = (await req.json().catch(() => null)) as { text?: unknown; heute?: unknown; wochentag?: unknown } | null;
  const text = str(body?.text, MAX_TEXT);
  const heute = typeof body?.heute === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.heute) ? body.heute : null;
  if (!text || !heute) return reply({ error: 'ohne_text' }, 400);
  const wochentag = str(body?.wochentag, 20) ?? '';

  const { data: off } = await db.rpc('notaus_aus', { p_key: 'nachricht_ki' });
  if (off === true) return reply({ grund: 'notaus' }, 503);
  if (!anthropic) return reply({ grund: 'nicht_eingerichtet' }, 503);

  try {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 1500,
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      tools: [TOOL],
      tool_choice: { type: 'tool', name: TOOL.name },
      messages: [{ role: 'user', content: `Heute ist ${wochentag} ${heute}.\n\nNachricht:\n${text}` }],
    });
    const call = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
    const list = (call?.input as { termine?: unknown } | undefined)?.termine;
    const termine = (Array.isArray(list) ? list : []).slice(0, 30).map((e: Record<string, unknown>) => ({
      title: str(e.title, 120),
      onDate: str(e.onDate, 10),
      atTime: str(e.atTime, 5),
      untilTime: str(e.untilTime, 5),
      place: str(e.place, 200),
      link: str(e.link, 500),
    }));
    return reply({ termine });
  } catch (e) {
    // Nur die Art des Fehlers ins Protokoll, nie den Text der Nachricht
    console.error('nachricht', (e as Error).name, (e as { status?: number }).status ?? '');
    return reply({ error: 'stoerung' }, 502);
  }
});
