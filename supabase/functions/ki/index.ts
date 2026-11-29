// MCP-Server für die eigene KI der Mitglieder (Daria, 2026-11-29: „ich möchte, dass das meine KI machen kann“).
// Claude und ChatGPT binden ihn als eigenen Connector über die Adresse …/functions/v1/ki ein.
//
// Anmeldung: OAuth 2.1 über den OAuth-Server von Supabase Auth (Public Beta). Ohne gültiges Token antwortet der Server
// mit 401 und verweist im Kopf WWW-Authenticate auf …/functions/v1/ki/.well-known/oauth-protected-resource. Dort steht
// Supabase Auth als Anmeldestelle; die Zustimmung gibt die Person auf app.kiezcoins.de/oauth/consent.
// Alle Werkzeuge arbeiten mit dem Token der Person, die Regeln der Datenbank (RLS) gelten wie in der App.
// Weiterposten ruft die Edge Function `weiterposten` mit demselben Token auf, wie die App.
//
// Werkzeuge: list_platforms, create_post (Text-Post, sofort oder als Entwurf, mit Weiterposten), list_posts und
// crosspost_post (vorhandenen Post weiterposten, Daria, 2026-11-29). Plan für alle Werkzeuge: Documentation,
// kiez-coins/offen/2026-11-29_offen_ki-schnittstelle.md.
//
// Deploy ohne JWT-Prüfung, denn der erste Aufruf kommt ohne Token und braucht den 401 mit Verweis; die Function
// prüft das Token selbst:
//   npx supabase functions deploy ki --no-verify-jwt --project-ref aqxzxpxrshizlaqyjplw
// SUPABASE_URL und SUPABASE_ANON_KEY stellt Supabase selbst bereit. Keine weiteren Secrets.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import {
  authenticateHeader,
  handleRpc,
  parseCrosspostInput,
  parseListCount,
  parsePostInput,
  postPreview,
  POST_DAYS,
  protectedResource,
  toolText,
  type Platform,
  type ToolHandler,
} from './mcp.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const RESOURCE = `${SUPABASE_URL}/functions/v1/ki`;
const METADATA = `${RESOURCE}/.well-known/oauth-protected-resource`;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Expose-Headers': 'WWW-Authenticate',
};
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', ...extra } });

const unauthorized = () =>
  json({ error: 'unauthorized' }, 401, { 'WWW-Authenticate': authenticateHeader(METADATA) });

const postLink = (id: string) => `https://app.kiezcoins.de/challenge/${id}`;

/** Ruft `weiterposten` mit dem Token der Person auf, wie die App, und fasst das Ergebnis als Text zusammen */
async function crosspost(authorization: string, id: string, platforms: Platform[], intro: string) {
  const link = postLink(id);
  const res = await fetch(`${SUPABASE_URL}/functions/v1/weiterposten`, {
    method: 'POST',
    headers: { Authorization: authorization, apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'post', challengeId: id, platforms }),
  });
  const answer = (await res.json().catch(() => ({}))) as { results?: Record<string, { url?: string; error?: string }>; error?: string };
  if (!answer.results) {
    const why = answer.error === 'not_shareable' ? 'Der Post ist nicht veröffentlicht oder nicht Deiner' : (answer.error ?? res.status);
    return toolText(`${intro} (${link}), Weiterposten ging nicht: ${why}.`, { id, link, crosspost: answer }, true);
  }
  const lines = Object.entries(answer.results).map(([p, r]) => (r.url ? `${p}: ${r.url}` : `${p}: Fehler ${r.error}`));
  return toolText(`${intro}: ${link}\nWeiterposten:\n${lines.join('\n')}`, { id, link, crosspost: answer.results });
}

function tools(db: SupabaseClient, userId: string, authorization: string): Record<string, ToolHandler> {
  return {
    list_platforms: async () => {
      const { data, error } = await db.from('crosspost_accounts').select('platform, handle, instance');
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as { platform: string; handle: string | null; instance: string | null }[];
      if (!rows.length) return toolText('Keine Plattform verbunden. Verbinden geht in KiezCoins unter Funktionen › Weiterposten.', { platforms: [] });
      const list = rows.map((r) => `${r.platform}${r.handle ? ` (${r.handle})` : ''}`).join(', ');
      return toolText(`Verbunden: ${list}.`, { platforms: rows });
    },

    create_post: async (args) => {
      const input = parsePostInput(args);
      if ('error' in input) return toolText(input.error, undefined, true);
      let location = input.location;
      if (!location) {
        const { data } = await db.from('profiles').select('kiez').eq('id', userId).maybeSingle();
        location = ((data as { kiez?: string | null } | null)?.kiez ?? '').trim() || 'Kiez';
      }
      // Text-Post wie in der App: type 'photo' mit einem Blatt (Migration 20261107000100)
      const { data, error } = await db
        .from('challenges')
        .insert({
          author_id: userId,
          type: 'photo',
          title: input.title,
          body: input.body,
          location,
          pages: [input.text],
          deadline: new Date(Date.now() + POST_DAYS * 24 * 60 * 60 * 1000).toISOString(),
          ...(input.draft ? { status: 'draft' } : {}),
        })
        .select('id')
        .single();
      if (error) throw new Error(error.message);
      const id = (data as { id: string }).id;
      const link = postLink(id);
      if (input.draft) return toolText(`Entwurf gespeichert. Veröffentlichen geht in KiezCoins: ${link}`, { id, link, draft: true });
      if (!input.platforms.length) return toolText(`Post ist im Feed: ${link}`, { id, link });
      return crosspost(authorization, id, input.platforms, 'Post ist im Feed');
    },

    list_posts: async (args) => {
      const { data, error } = await db
        .from('challenges')
        .select('id, title, body, pages, status, created_at')
        .eq('author_id', userId)
        .neq('status', 'deleted')
        .order('created_at', { ascending: false })
        .limit(parseListCount(args.anzahl));
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as { id: string; title: string | null; body: string | null; pages: unknown; status: string; created_at: string }[];
      if (!rows.length) return toolText('Noch keine Posts.', { posts: [] });
      const { data: sent } = await db
        .from('crosspost_posts')
        .select('challenge_id, platform, status, url')
        .in('challenge_id', rows.map((r) => r.id));
      const done = (sent ?? []) as { challenge_id: string; platform: string; status: string; url: string | null }[];
      const posts = rows.map((r) => ({
        id: r.id,
        link: postLink(r.id),
        titel: (r.title ?? '').trim(),
        text: postPreview(r.body, r.pages),
        status: r.status,
        angelegt: r.created_at,
        weitergepostet: done.filter((d) => d.challenge_id === r.id && d.status === 'ok').map((d) => ({ plattform: d.platform, url: d.url })),
      }));
      const lines = posts.map(
        (p) =>
          `${p.id} · ${p.angelegt.slice(0, 10)} · ${p.status} · ${p.titel || p.text || '(ohne Text)'}` +
          (p.weitergepostet.length ? ` · weitergepostet: ${p.weitergepostet.map((w) => w.plattform).join(', ')}` : ''),
      );
      return toolText(lines.join('\n'), { posts });
    },

    crosspost_post: async (args) => {
      const input = parseCrosspostInput(args);
      if ('error' in input) return toolText(input.error, undefined, true);
      const { data, error } = await db
        .from('challenges')
        .select('id, status, author_id')
        .eq('id', input.id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      const post = data as { id: string; status: string; author_id: string } | null;
      if (!post || post.author_id !== userId) return toolText('Diesen Post gibt es nicht, oder er ist nicht Deiner.', undefined, true);
      if (post.status === 'draft') return toolText('Der Post ist ein Entwurf. Erst in KiezCoins veröffentlichen, dann weiterposten.', undefined, true);
      return crosspost(authorization, post.id, input.platforms, 'Post');
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const path = new URL(req.url).pathname;
  if (path.endsWith('/.well-known/oauth-protected-resource')) return json(protectedResource(RESOURCE, SUPABASE_URL));
  // Kein SSE-Strom vom Server: GET ist nicht erlaubt (MCP Streamable HTTP)
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });

  const authorization = req.headers.get('Authorization') ?? '';
  if (!/^Bearer\s+\S+/i.test(authorization)) return unauthorized();
  const db = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: auth } = await db.auth.getUser();
  const user = auth.user;
  if (!user || user.is_anonymous) return unauthorized();

  let message: unknown;
  try {
    message = await req.json();
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
  }
  const handlers = tools(db, user.id, authorization);
  if (Array.isArray(message)) {
    const answers = (await Promise.all(message.map((m) => handleRpc(m, handlers)))).filter((a) => a !== null);
    return answers.length ? json(answers) : new Response(null, { status: 202, headers: cors });
  }
  const answer = await handleRpc(message, handlers);
  return answer === null ? new Response(null, { status: 202, headers: cors }) : json(answer);
});
