// KI-Kater (Maria Arkadieff, 2026-12-22): Die Person schreibt dem Kater in „Meine Struktur“, er ändert ihre Aufgaben,
// Termine und Stapel. Helfer, kein Gesprächspartner fürs Befinden (Karte vom 22.12.: „Nur Helfer, kein Gespräch“,
// das Gespräch kommt später). Eingabe über die Tastatur, Diktieren über die Tastatur des Handys.
//
// POST { verlauf: [{ von: 'ich' | 'kater', text }], modus?: 'helfer' | 'gespraech' }, letzte Nachricht von der Person
//   → 200 { antwort, geaendert }   geaendert: Aufgaben oder Termine haben sich geändert, die App lädt neu
//   Modus „gespraech“ (Kater-Seite, Maria 22.12.2026: „dass man mit ihm sprechen kann“): ohne Werkzeuge der
//   Schnittstelle, als Figur aus dem Kater-Kanon (regeln.ts) → 200 { antwort, aktion }. Gleiche Tagesgrenze.
//   Dazu sein Gedächtnis: die öffentlichen Posts des Kater-Kontos (KATER_KONTO), bei jeder Nachricht frisch gelesen.
//   → 401 nicht angemeldet · 400 ohne eigene Nachricht · 403 Funktion für die Person aus
//   → 429 { grund: 'grenze' } Tagesgrenze erreicht · 503 { grund: 'notaus' | 'nicht_eingerichtet' } · 502 Störung
//   → 503 { grund: 'guthaben' } Guthaben des Kontos bei Anthropic aufgebraucht: Der Kater ist für alle offline
//     (public.kater_status, Migration 20261223000900). Die App behält die Nachricht als ungelesen und schickt sie
//     später noch einmal. Höchstens alle zehn Minuten geht eine Nachricht trotzdem an Anthropic und prüft, ob er
//     zurück ist; klappt sie, ist er wieder online.
//
// Die Werkzeuge kommen aus der KI-Schnittstelle (`ki`, MCP): Der Kater ruft sie mit dem Token der Person auf, die
// Regeln der Datenbank (RLS) gelten wie in der App. Welche er darf, steht in regeln.ts.
// Gespeichert wird kein Text, nur der Zeitpunkt jeder Nachricht für die Tagesgrenze (public.kater_nachrichten,
// Migration 20261222000100), zwei Tage lang.
//
// Ausrollen mit JWT-Prüfung (die App schickt die Sitzung mit):
//   npx supabase functions deploy kater --project-ref aqxzxpxrshizlaqyjplw
// Secret (einmal, Schlüssel aus platform.claude.com › API keys):
//   npx supabase secrets set ANTHROPIC_API_KEY=… --project-ref aqxzxpxrshizlaqyjplw
// SUPABASE_URL, SUPABASE_ANON_KEY und SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit.
import Anthropic from 'npm:@anthropic-ai/sdk@1.24.0';
import { createClient } from 'npm:@supabase/supabase-js@2';

import {
  apiFehler,
  berlinDayStart,
  changesRoutine,
  DAY_LIMIT,
  gedaechtnis,
  GEDAECHTNIS_POSTS,
  GEDAECHTNIS_SPALTEN,
  GEDAECHTNIS_STATUS,
  gespraechSystem,
  guthabenLeer,
  KATER_KONTO,
  type KaterPost,
  katerTools,
  MODEL,
  musterAus,
  nowLine,
  OFFLINE_PRUEFEN_MS,
  parseHistory,
  parseModus,
  ohneSmiley,
  parseSagen,
  SAGEN_TOOL,
  smileyErlaubt,
  grussErlaubt,
  ohneGruss,
  SYSTEM,
  TOOL_ROUNDS_MAX,
  toolResult,
  draussenLine,
  KATER_ORT,
  type Wetter,
} from './regeln.ts';
// Marias Spruchdatei, gemeinsam mit App und Webseite: Muster für den Ton im Gespräch (beim Ausrollen mitgebündelt)
import { grenze, regeln, zuViele } from '../_shared/grenze.ts';
import spruecheRaw from '../../../packages/sprache/kater-sprueche.json' with { type: 'json' };

const GESPRAECH = gespraechSystem(musterAus(spruecheRaw));

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANTHROPIC_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const anthropic = ANTHROPIC_KEY ? new Anthropic({ apiKey: ANTHROPIC_KEY }) : null;

/** JSON-RPC an die KI-Schnittstelle, mit dem Token der Person */
async function callKi(authorization: string, method: string, params: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/ki`, {
    method: 'POST',
    headers: { Authorization: authorization, apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: crypto.randomUUID(), method, params }),
  });
  if (!res.ok) throw new Error(`ki ${res.status}`);
  return res.json();
}

/** Wetter in Leipzig, höchstens alle 15 Minuten neu; bei Störung null (dann sagt die Anleitung, dass er es nicht kennt) */
let wetterCache: { at: number; w: Wetter } | null = null;
async function wetter(now: Date): Promise<Wetter | null> {
  if (wetterCache && now.getTime() - wetterCache.at < 15 * 60 * 1000) return wetterCache.w;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${KATER_ORT.lat}&longitude=${KATER_ORT.lon}` +
    '&current=temperature_2m,weather_code,is_day,wind_speed_10m&daily=sunrise,sunset&timezone=Europe%2FBerlin&forecast_days=1';
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
    if (!res.ok) throw new Error(`open-meteo ${res.status}`);
    const w = (await res.json()) as Wetter;
    wetterCache = { at: now.getTime(), w };
    return w;
  } catch (e) {
    console.error('kater wetter', (e as Error).message);
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);

  const authorization = req.headers.get('Authorization') ?? '';
  const db = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: auth } = await db.auth.getUser();
  const user = auth.user;
  if (!user || user.is_anonymous) return reply({ error: 'unauthorized' }, 401);
  // Aufrufgrenze je Konto (2026-12-28, ../_shared/grenze.ts), vor jeder Arbeit; die Tagesgrenze unten bleibt
  const limiter = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const halt = await grenze(limiter, regeln('kater', user.id));
  if (halt) return zuViele(cors, halt);

  const body = await req.json().catch(() => null);
  const history = parseHistory(body);
  if (!history) return reply({ error: 'ohne_nachricht' }, 400);
  const modus = parseModus(body);

  // Notaus und Freischaltung, wie in der App; Störung beim Nachsehen: weiter, damit sie den Kater nicht sperrt
  const [{ data: off }, { data: features }] = await Promise.all([
    db.rpc('notaus_aus', { p_key: 'kater_ki' }),
    db.rpc('meine_features', {}),
  ]);
  if (off === true) return reply({ grund: 'notaus' }, 503);
  if (features && typeof features === 'object' && (features as Record<string, boolean>).kater_ki === false) {
    return reply({ error: 'aus' }, 403);
  }
  if (!anthropic) return reply({ grund: 'nicht_eingerichtet' }, 503);

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const now = new Date();

  // Guthaben aufgebraucht: offline für alle. Vor der Tagesgrenze, damit abgewiesene Nachrichten nicht mitzählen.
  // Ohne Tabelle (Migration noch nicht eingespielt) oder bei einer Störung: weiter wie bisher.
  const { data: status } = await admin.from('kater_status').select('offline_seit, geprueft_am').eq('id', true).maybeSingle();
  const offline = !!status?.offline_seit;
  if (offline && now.getTime() - new Date(status.geprueft_am ?? status.offline_seit).getTime() < OFFLINE_PRUEFEN_MS) {
    return reply({ grund: 'guthaben' }, 503);
  }
  /** Fehler von Anthropic: Guthaben leer → offline merken und melden, sonst null */
  const leer = async (e: unknown): Promise<Response | null> => {
    if (!guthabenLeer(apiFehler(e))) return null;
    console.error('kater guthaben', (e as Error).message);
    await admin
      .from('kater_status')
      .upsert({ id: true, offline_seit: status?.offline_seit ?? now.toISOString(), geprueft_am: now.toISOString() });
    return reply({ grund: 'guthaben' }, 503);
  };
  /** Antwort kam durch: Ist er als offline vermerkt, ist er jetzt wieder da */
  const zurueck = async () => {
    if (offline) await admin.from('kater_status').upsert({ id: true, offline_seit: null, geprueft_am: now.toISOString() });
  };

  // Tagesgrenze: nur Zeitpunkte, kein Text. Ältere als zwei Tage räumt jeder Aufruf der Person mit weg.
  const dayStart = berlinDayStart(now);
  await admin
    .from('kater_nachrichten')
    .delete()
    .eq('user_id', user.id)
    .lt('created_at', new Date(dayStart.getTime() - 24 * 60 * 60 * 1000).toISOString());
  // Erst eintragen, dann zählen: Zwei Nachrichten im selben Augenblick kommen so nicht beide unter der Grenze durch.
  // Eine abgewiesene Nachricht zählt mit; das ändert nichts, die Grenze ist dann ohnehin erreicht.
  await admin.from('kater_nachrichten').insert({ user_id: user.id });
  const { count } = await admin
    .from('kater_nachrichten')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .gte('created_at', dayStart.toISOString());
  if ((count ?? 0) > DAY_LIMIT) return reply({ grund: 'grenze', grenze: DAY_LIMIT }, 429);

  if (modus === 'gespraech') {
    // Gespräch auf der Kater-Seite: keine Werkzeuge der Schnittstelle, nur `sagen` mit Text und Bewegung
    try {
      // Kater-Gedächtnis: seine eigenen Posts, frisch bei jeder Nachricht. Störung beim Lesen: ohne Gedächtnis weiter
      const { data: posts, error: postsError } = await admin
        .from('challenges')
        .select(GEDAECHTNIS_SPALTEN)
        .eq('author_id', KATER_KONTO)
        // Nur Öffentliches verlässt die Datenbank (Lesen mit Dienstschlüssel, also ohne RLS); postText prüft noch einmal
        .eq('visibility', 'public')
        .is('group_id', null)
        .in('status', GEDAECHTNIS_STATUS)
        .order('created_at', { ascending: false })
        .limit(GEDAECHTNIS_POSTS * 2);
      if (postsError) console.error('kater gedaechtnis', postsError.message);
      const erinnert = gedaechtnis((posts ?? []) as KaterPost[]);
      const response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 1000,
        output_config: { effort: 'low' },
        system: [
          { type: 'text', text: GESPRAECH, cache_control: { type: 'ephemeral' } },
          // Ändert sich nur, wenn der Kater postet: eigener Zwischenspeicher-Punkt
          ...(erinnert ? [{ type: 'text' as const, text: erinnert, cache_control: { type: 'ephemeral' as const } }] : []),
          { type: 'text', text: `${nowLine(now)}\n${draussenLine(now, await wetter(now))}` },
        ],
        tools: [SAGEN_TOOL],
        tool_choice: { type: 'tool', name: SAGEN_TOOL.name },
        messages: history.map((t) => ({ role: t.role, content: t.content })),
      });
      await zurueck();
      if (response.stop_reason === 'refusal') {
        return reply({ antwort: 'Darüber rede ich nicht. Erzähl mir lieber, was im Kiez so los ist.', aktion: 'brille' });
      }
      const call = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
      const said = parseSagen(call?.input);
      if (!said) throw new Error('ohne_antwort');
      const gegruesst = grussErlaubt(history) ? said.text : ohneGruss(said.text);
      const antwort = smileyErlaubt(history) ? gegruesst : ohneSmiley(gegruesst);
      return reply({ antwort, aktion: said.aktion });
    } catch (e) {
      const ohneGuthaben = await leer(e);
      if (ohneGuthaben) return ohneGuthaben;
      console.error('kater gespraech', (e as Error).message);
      return reply({ error: 'stoerung' }, 502);
    }
  }

  try {
    const list = (await callKi(authorization, 'tools/list', {})) as { result?: { tools?: unknown } };
    const tools = katerTools(list.result?.tools);
    const messages: Anthropic.MessageParam[] = history.map((t) => ({ role: t.role, content: t.content }));
    // Fester Teil zuerst, damit er sich zwischenspeichern lässt; die Uhrzeit dahinter
    const system: Anthropic.TextBlockParam[] = [
      { type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } },
      { type: 'text', text: nowLine(now) },
    ];
    let changed = false;
    for (let round = 0; round <= TOOL_ROUNDS_MAX; round++) {
      const last = round === TOOL_ROUNDS_MAX;
      const response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 4000,
        output_config: { effort: 'low' },
        system,
        tools,
        // In der letzten Runde keine Werkzeuge mehr: Der Kater sagt, was er geschafft hat
        ...(last ? { tool_choice: { type: 'none' as const } } : {}),
        messages,
      });
      if (round === 0) await zurueck();
      if (response.stop_reason === 'refusal') {
        return reply({ antwort: 'Dabei kann ich Dir nicht helfen. Frag mich gern etwas zu Deinen Aufgaben und Terminen.', geaendert: changed });
      }
      if (response.stop_reason !== 'tool_use') {
        const text = response.content
          .filter((b): b is Anthropic.TextBlock => b.type === 'text')
          .map((b) => b.text)
          .join('\n')
          .trim();
        return reply({ antwort: text || 'Erledigt.', geaendert: changed });
      }
      messages.push({ role: 'assistant', content: response.content });
      const calls = response.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
      const results: Anthropic.ToolResultBlockParam[] = await Promise.all(
        calls.map(async (call) => {
          const answer = await callKi(authorization, 'tools/call', { name: call.name, arguments: call.input }).catch(
            (e: Error) => ({ error: { message: e.message } }),
          );
          const { text, isError } = toolResult(answer);
          if (!isError && changesRoutine(call.name)) changed = true;
          return { type: 'tool_result' as const, tool_use_id: call.id, content: text, is_error: isError };
        }),
      );
      messages.push({ role: 'user', content: results });
    }
    return reply({ antwort: 'Erledigt.', geaendert: changed });
  } catch (e) {
    const ohneGuthaben = await leer(e);
    if (ohneGuthaben) return ohneGuthaben;
    console.error('kater', (e as Error).message);
    return reply({ error: 'stoerung' }, 502);
  }
});
