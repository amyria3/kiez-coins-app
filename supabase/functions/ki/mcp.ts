// Reine Logik des MCP-Servers `ki` (Daria, 2026-11-29: „ich möchte, dass das meine KI machen kann“).
// Ohne Netz und ohne Deno-Importe, damit tests/kiMcp.test.ts sie mit Node prüfen kann.
// Protokoll: Model Context Protocol über Streamable HTTP, nur JSON-Antworten (kein SSE-Strom). Doku zur Prüfung:
// Documentation, kiez-coins/offen/2026-11-29_offen_ki-schnittstelle.md.

/** Plattformen, die `weiterposten` kennt (wie LIVE_PLATFORMS in src/data/crosspost.ts) */
export const PLATFORMS = ['bluesky', 'mastodon', 'instagram', 'facebook', 'linkedin', 'telegram'] as const;
export type Platform = (typeof PLATFORMS)[number];

/** Protokollversionen, die der Server versteht. Die neueste steht vorn. */
export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

/** Laufzeit eines Posts aus der KI, wie bei Posts im Schaufenster (src/app/schaufenster/[id]/post.tsx) */
export const POST_DAYS = 30;

export type JsonRpcRequest = { jsonrpc: '2.0'; id?: string | number | null; method: string; params?: Record<string, unknown> };
export type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean; structuredContent?: Record<string, unknown> };
export type ToolHandler = (args: Record<string, unknown>) => Promise<ToolResult>;

/** Höchstzahl Posts bei list_posts */
export const LIST_MAX = 20;

export const TOOLS = [
  {
    name: 'list_platforms',
    title: 'Verbundene Plattformen',
    description:
      'Listet die Plattformen, die die Person in KiezCoins unter Funktionen › Weiterposten verbunden hat. ' +
      'Nur diese Plattformen gehen bei create_post im Feld weiterposten.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'create_post',
    title: 'Post anlegen',
    description:
      'Legt in KiezCoins einen Text-Post der angemeldeten Person an, sofort im Feed oder als Entwurf, und postet ihn ' +
      'auf Wunsch auf verbundene Plattformen weiter. Fotos gehen noch nicht. Frag vor dem Aufruf nach, ob der Post ' +
      'sofort erscheinen soll und wohin er weitergeht.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Text des Posts, erscheint auf dem Text-Blatt. Höchstens 2000 Zeichen.' },
        titel: { type: 'string', description: 'Optionaler Titel, höchstens 60 Zeichen.' },
        beschreibung: {
          type: 'string',
          description: 'Optionaler Begleittext unter dem Text-Blatt, höchstens 500 Zeichen. Ohne Angabe geht beim Weiterposten der Text selbst weiter.',
        },
        ort: { type: 'string', description: 'Ort, höchstens 120 Zeichen. Ohne Angabe der Kiez der Person.' },
        entwurf: { type: 'boolean', description: 'true: nur als Entwurf speichern, nicht im Feed. Standard false.' },
        weiterposten: {
          type: 'array',
          items: { type: 'string', enum: [...PLATFORMS] },
          description: 'Plattformen zum Weiterposten, nur verbundene (list_platforms). Nicht bei Entwürfen.',
        },
      },
      required: ['text'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: 'list_posts',
    title: 'Eigene Posts',
    description:
      'Listet die neuesten eigenen Posts der Person in KiezCoins, mit ID, Titel, Anfang des Textes, Status und wohin ' +
      'sie schon weitergepostet sind. Die ID braucht crosspost_post.',
    inputSchema: {
      type: 'object',
      properties: { anzahl: { type: 'integer', minimum: 1, maximum: LIST_MAX, description: `Wie viele Posts, höchstens ${LIST_MAX}. Standard 10.` } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'crosspost_post',
    title: 'Post weiterposten',
    description:
      'Postet einen vorhandenen, veröffentlichten eigenen Post auf verbundene Plattformen weiter (list_platforms). ' +
      'Die ID kommt aus list_posts oder aus dem Link app.kiezcoins.de/challenge/<id>. Jede Plattform höchstens einmal ' +
      'pro Post. Frag vorher, wohin der Post geht: Er erscheint dort öffentlich.',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: { type: 'string', description: 'ID des Posts (UUID).' },
        weiterposten: { type: 'array', items: { type: 'string', enum: [...PLATFORMS] }, minItems: 1, description: 'Plattformen, nur verbundene.' },
      },
      required: ['post_id', 'weiterposten'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
];

export const INSTRUCTIONS =
  'KiezCoins ist eine Nachbarschafts-App. Dieser Server legt Posts im Namen der angemeldeten Person an und postet sie ' +
  'weiter, auch schon vorhandene. Frag vor jedem Post nach, ob er sofort erscheinen soll, und zeig der Person den Text ' +
  'vorher. Frag vor dem Weiterposten, wohin.';

export type PostInput = {
  text: string;
  title: string;
  body: string;
  location: string | null;
  draft: boolean;
  platforms: Platform[];
};

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s);

/** Prüft die Eingabe von create_post. Gibt die bereinigte Eingabe oder eine Fehlermeldung auf Deutsch zurück. */
export function parsePostInput(args: Record<string, unknown>): PostInput | { error: string } {
  const text = str(args.text);
  if (!text) return { error: 'Der Post braucht einen Text.' };
  if (text.length > 2000) return { error: 'Der Text ist länger als 2000 Zeichen.' };
  const title = str(args.titel);
  if (title.length > 60) return { error: 'Der Titel ist länger als 60 Zeichen.' };
  const ownBody = str(args.beschreibung);
  if (ownBody.length > 500) return { error: 'Die Beschreibung ist länger als 500 Zeichen.' };
  const location = str(args.ort);
  if (location.length > 120) return { error: 'Der Ort ist länger als 120 Zeichen.' };
  const draft = args.entwurf === true;
  const platforms = parsePlatforms(args.weiterposten);
  if ('error' in platforms) return platforms;
  if (draft && platforms.length) return { error: 'Entwürfe gehen nicht weiter. Erst veröffentlichen, dann weiterposten.' };
  // Ohne Beschreibung nimmt `weiterposten` den Text der Blätter; die App zeigt die Beschreibung unter dem Text-Blatt
  return { text, title, body: ownBody, location: location || null, draft, platforms };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Liest Plattformen aus `weiterposten`: nur bekannte, ohne Doppelte */
function parsePlatforms(value: unknown): Platform[] | { error: string } {
  const raw = Array.isArray(value) ? value : [];
  const unknown = raw.filter((p) => !(PLATFORMS as readonly unknown[]).includes(p));
  if (unknown.length) return { error: `Unbekannte Plattform: ${unknown.join(', ')}.` };
  return [...new Set(raw as Platform[])];
}

/** Prüft die Eingabe von crosspost_post. Die ID darf auch als Link kommen. */
export function parseCrosspostInput(args: Record<string, unknown>): { id: string; platforms: Platform[] } | { error: string } {
  const id = str(args.post_id).split('/').pop()?.split('?')[0] ?? '';
  if (!UUID.test(id)) return { error: 'Die ID des Posts fehlt oder stimmt nicht. Sie steht in list_posts.' };
  const platforms = parsePlatforms(args.weiterposten);
  if ('error' in platforms) return platforms;
  if (!platforms.length) return { error: 'Sag, wohin der Post weitergehen soll.' };
  return { id: id.toLowerCase(), platforms };
}

/** Anzahl für list_posts: 1 bis LIST_MAX, Standard 10 */
export const parseListCount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(LIST_MAX, Math.max(1, Math.floor(v))) : 10);

/** Kurzer Text eines Posts für list_posts: Beschreibung, sonst Anfang des Text-Blatts */
export const postPreview = (body: string | null, pages: unknown) =>
  clip((body ?? '').trim() || (Array.isArray(pages) && typeof pages[0] === 'string' ? pages[0].trim() : ''), 120);

/** Antwort eines Werkzeugs als Text, optional mit Daten */
export const toolText = (text: string, data?: Record<string, unknown>, isError = false): ToolResult => ({
  content: [{ type: 'text', text }],
  ...(data ? { structuredContent: data } : {}),
  ...(isError ? { isError: true } : {}),
});

/** Metadaten der geschützten Ressource (RFC 9728), auf die der 401 verweist */
export function protectedResource(resource: string, supabaseUrl: string) {
  return {
    resource,
    authorization_servers: [`${supabaseUrl}/auth/v1`],
    bearer_methods_supported: ['header'],
    resource_name: 'KiezCoins',
    resource_documentation: 'https://kiezcoins.de',
  };
}

/** Kopfzeile für 401: zeigt MCP-Clients den Weg zur Anmeldung */
export const authenticateHeader = (metadataUrl: string) => `Bearer resource_metadata="${metadataUrl}"`;

const rpcResult = (id: JsonRpcRequest['id'], result: unknown) => ({ jsonrpc: '2.0', id: id ?? null, result });
const rpcError = (id: JsonRpcRequest['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

/**
 * Beantwortet eine JSON-RPC-Nachricht. Benachrichtigungen (ohne id) bekommen `null`: Der Server antwortet dann
 * mit 202 ohne Inhalt.
 */
export async function handleRpc(msg: unknown, tools: Record<string, ToolHandler>): Promise<unknown | null> {
  if (!msg || typeof msg !== 'object' || (msg as JsonRpcRequest).jsonrpc !== '2.0' || typeof (msg as JsonRpcRequest).method !== 'string') {
    return rpcError(null, -32600, 'Invalid Request');
  }
  const req = msg as JsonRpcRequest;
  const isNotification = req.id === undefined;
  if (isNotification) return null;
  switch (req.method) {
    case 'initialize': {
      const asked = typeof req.params?.protocolVersion === 'string' ? (req.params.protocolVersion as string) : '';
      return rpcResult(req.id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'kiezcoins', title: 'KiezCoins', version: '0.1.0' },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return rpcResult(req.id, {});
    case 'tools/list':
      return rpcResult(req.id, { tools: TOOLS });
    case 'tools/call': {
      const name = typeof req.params?.name === 'string' ? (req.params.name as string) : '';
      const handler = tools[name];
      if (!handler) return rpcError(req.id, -32602, `Unknown tool: ${name}`);
      const args = req.params?.arguments && typeof req.params.arguments === 'object' ? (req.params.arguments as Record<string, unknown>) : {};
      try {
        return rpcResult(req.id, await handler(args));
      } catch (e) {
        return rpcResult(req.id, toolText(`Fehler: ${(e as Error).message || 'unbekannt'}`, undefined, true));
      }
    }
    default:
      return rpcError(req.id, -32601, `Method not found: ${req.method}`);
  }
}
