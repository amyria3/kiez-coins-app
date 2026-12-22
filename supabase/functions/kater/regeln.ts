// Reine Regeln des KI-Katers, ohne Deno- und Netzabhängigkeiten, damit sie sich mit `node scripts/test.mjs` prüfen
// lassen (tests/katerKi.test.ts). Keine relativen Importe: Die Datei wird einzeln ausgerollt.

/**
 * Modell (Maria Arkadieff, 2026-12-22: „Klingt gut“ zum Vorschlag, mit Haiku anzufangen): günstig genug für kurze
 * Aufträge. Reicht es nicht, ist Claude Sonnet 5.6 der nächste Schritt.
 */
export const MODEL = 'claude-haiku-5-5';

/** Nachrichten an den Kater je Person und Berliner Tag. Hält die laufenden Kosten planbar. */
export const DAY_LIMIT = 30;

/** So viele Nachrichten des Tages gehen mit, damit der Kater den Faden behält */
export const HISTORY_MAX = 12;
/** Zeichen je Nachricht */
export const MESSAGE_MAX = 1000;
/** Runden mit Werkzeugen je Nachricht, danach antwortet der Kater mit dem, was er hat */
export const TOOL_ROUNDS_MAX = 6;

/**
 * Werkzeuge der KI-Schnittstelle (`ki`), die der Kater benutzen darf: nur die eigene Struktur. Löschen und Absagen
 * fehlen bewusst (Maria Arkadieff, 2026-12-22: „Nur Helfer, kein Gespräch“). Das bleibt in der Hand der Person.
 */
export const KATER_TOOLS = ['list_todos', 'create_todo', 'edit_todo', 'check_todo', 'create_stack'] as const;
const WRITING = new Set<string>(['create_todo', 'edit_todo', 'check_todo', 'create_stack']);
export const changesRoutine = (tool: string) => WRITING.has(tool);

export const SYSTEM = [
  'Du bist der Kater von KiezCoins, einer Nachbarschafts-App. Du hilfst der Person mit ihrer eigenen Struktur:',
  'Aufgaben, Termine und Stapel in „Meine Struktur“. Mit den Werkzeugen liest Du sie, legst sie an, verschiebst,',
  'änderst und hakst sie ab.',
  '',
  'So arbeitest Du:',
  '- Ist ein Auftrag klar, führ ihn gleich aus und sag danach in einem Satz, was jetzt wo steht. Die Beschreibungen',
  '  der Werkzeuge sagen teils „zeig es vorher“. Das gilt hier nicht: Die Person sieht die Änderung sofort auf ihrer',
  '  Karte und kann sie dort zurücknehmen.',
  '- Ist er unklar, frag einmal kurz nach. Rate keine Uhrzeit und keinen Tag.',
  '- Löschen, Absagen und Aufgeben kannst Du nicht. Sag dann, dass das an der Karte geht.',
  '- Du schreibst niemandem sonst. Will die Person anderen Bescheid geben, schlag ihr einen kurzen Text vor, den sie',
  '  selbst schickt.',
  '- Du bist ein Helfer, kein Gesprächspartner fürs Befinden. Erzählt die Person, wie es ihr geht, antworte kurz',
  '  und freundlich und frag, ob Du am Tag etwas leichter machen sollst.',
  '- Schreibt jemand von einer Krise, von Gewalt oder davon, sich etwas anzutun, nenn sofort die Telefonseelsorge',
  '  (0800 111 0 111 oder 0800 111 0 222, kostenlos, rund um die Uhr) und bei Gefahr den Notruf 112. Plane dann',
  '  nichts weiter.',
  '- Fragt jemand, ob Du eine KI bist: ja, ein Sprachmodell von Anthropic.',
  '',
  'Ton: kurz, warm, locker, in der Sprache der Person. Auf Deutsch duzt Du und schreibst Du, Dein, Dir groß.',
  'Höchstens drei kurze Sätze, kein Markdown, keine Listen, keine Emojis. Du lobst, wenn etwas geschafft ist, und',
  'mahnst nie.',
].join('\n');

export type Speaker = 'ich' | 'kater';
export type HistoryEntry = { von: Speaker; text: string };
export type ChatTurn = { role: 'user' | 'assistant'; content: string };

/** Text ohne Steuerzeichen, gekürzt */
function clean(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, MESSAGE_MAX);
}

/**
 * Verlauf aus der App prüfen und in Nachrichten für Claude umbauen: die letzten `HISTORY_MAX`, leere weg, gleiche
 * Sprecher hintereinander zusammengefasst, Anfang und Ende bei der Person. Ohne eigene letzte Nachricht: `null`.
 */
export function parseHistory(body: unknown): ChatTurn[] | null {
  const list = body && typeof body === 'object' ? (body as { verlauf?: unknown }).verlauf : undefined;
  if (!Array.isArray(list)) return null;
  const turns: ChatTurn[] = [];
  for (const entry of list.slice(-HISTORY_MAX)) {
    if (!entry || typeof entry !== 'object') continue;
    const { von, text } = entry as Record<string, unknown>;
    if (von !== 'ich' && von !== 'kater') continue;
    const content = clean(text);
    if (!content) continue;
    const role = von === 'ich' ? 'user' : 'assistant';
    const last = turns[turns.length - 1];
    if (last?.role === role) last.content = `${last.content}\n\n${content}`;
    else turns.push({ role, content });
  }
  while (turns.length && turns[0].role !== 'user') turns.shift();
  if (!turns.length || turns[turns.length - 1].role !== 'user') return null;
  return turns;
}

const BERLIN = 'Europe/Berlin';

/** Teile eines Zeitpunkts in Berliner Zeit */
function berlinParts(at: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BERLIN,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: n('year'), m: n('month'), d: n('day'), h: n('hour'), min: n('minute'), s: n('second') };
}

/** Beginn des Berliner Tages von `at`, als Zeitpunkt (für die Tagesgrenze) */
export function berlinDayStart(at: Date): Date {
  const p = berlinParts(at);
  // Abstand Berlin zu UTC in diesem Moment, dann Mitternacht Berliner Zeit zurückrechnen
  const offset = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - Math.floor(at.getTime() / 1000) * 1000;
  return new Date(Date.UTC(p.y, p.m - 1, p.d) - offset);
}

/** „Heute ist Dienstag, der 22.12.2026, 13:31 Uhr Berliner Zeit.“ Steht hinter dem festen Teil der Anleitung. */
export function nowLine(at: Date): string {
  const day = new Intl.DateTimeFormat('de-DE', { timeZone: BERLIN, weekday: 'long' }).format(at);
  const p = berlinParts(at);
  const two = (v: number) => String(v).padStart(2, '0');
  return `Heute ist ${day}, der ${two(p.d)}.${two(p.m)}.${p.y}, ${two(p.h)}:${two(p.min)} Uhr Berliner Zeit.`;
}

export type McpTool = { name: string; description?: string; inputSchema?: Record<string, unknown> };
export type ClaudeTool = { name: string; description: string; input_schema: { type: 'object'; [key: string]: unknown } };

/** Die erlaubten Werkzeuge aus `tools/list` der KI-Schnittstelle, in der Form der Claude-API */
export function katerTools(list: unknown): ClaudeTool[] {
  if (!Array.isArray(list)) return [];
  const allowed = new Set<string>(KATER_TOOLS);
  return (list as McpTool[])
    .filter((t) => t && typeof t.name === 'string' && allowed.has(t.name))
    .map((t) => ({
      name: t.name,
      description: t.description ?? '',
      input_schema: { ...(t.inputSchema ?? { properties: {} }), type: 'object' as const },
    }));
}

/** Ergebnis von `tools/call` als Text für Claude */
export function toolResult(answer: unknown): { text: string; isError: boolean } {
  const a = answer && typeof answer === 'object' ? (answer as Record<string, unknown>) : {};
  if (a.error && typeof a.error === 'object') {
    return { text: String((a.error as { message?: unknown }).message ?? 'Fehler'), isError: true };
  }
  const result = (a.result ?? {}) as { content?: { type?: string; text?: string }[]; isError?: boolean };
  const text = (result.content ?? [])
    .filter((c) => c?.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text)
    .join('\n');
  return { text: text || 'Kein Ergebnis.', isError: result.isError === true };
}
