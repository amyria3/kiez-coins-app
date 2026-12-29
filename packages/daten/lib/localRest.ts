/**
 * PostgREST im Kleinen, für Vorführungen ohne Datenbank (presentationKalender.ts): beantwortet Anfragen des
 * Supabase-Clients an `/rest/v1/<tabelle>` aus Tabellen im Arbeitsspeicher. Kann nur, was die Kalender-App fragt:
 * Filter eq/neq/gt/gte/lt/lte/is/in/like/ilike/cs/ov, `not.`, `or=(…)`/`and=(…)`, order (mit nullsfirst), limit/offset,
 * eine Zeile (`maybeSingle`/`single`), Anzahl (`count`, HEAD), insert, upsert (`on_conflict`, merge/ignore), update,
 * delete. Eingebettete Tabellen (`group_members(…)`) gibt es nicht: `select` liefert immer die ganze Zeile.
 * Ohne React Native, darum in tests/localRest.test.ts geprüft.
 */
const json = (value: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(status === 204 ? null : JSON.stringify(value), { status, headers: { 'content-type': 'application/json', ...headers } });

export type Row = Record<string, unknown>;

export type LocalDb = {
  tables: Map<string, Row[]>;
  /** Höchstens so viele Zeilen je Tabelle und Zeichen je Anfrage */
  maxRows: number;
  maxBody: number;
  /** Fehlermeldung, wenn eine Grenze erreicht ist */
  limitMessage: string;
  /** Standardwerte einer neuen Zeile (Schlüssel, Besitzer, Zeitpunkt) wie in der Datenbank */
  defaults: (table: string) => Row;
  /** Schlüssel, an dem ein upsert ohne `on_conflict` eine Zeile wiedererkennt */
  keyOf: (table: string) => string[];
};

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

function parseValue(raw: string): unknown {
  if (raw === 'null') return null;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return raw.replace(/^"(.*)"$/, '$1');
}

/** Wert der Zeile mit dem Filterwert vergleichen: Zahlen als Zahlen, Zeitpunkte als Zeitpunkte, sonst Text */
function compare(a: unknown, b: unknown): number {
  if (typeof a === 'number' || (typeof a === 'string' && typeof b === 'string' && /^-?\d+(\.\d+)?$/.test(a) && /^-?\d+(\.\d+)?$/.test(b))) {
    return Number(a) - Number(b);
  }
  const as = String(a);
  const bs = String(b);
  // Zeitpunkt gegen Zeitpunkt (Zeitzonen-Schreibweisen gleichziehen); reine Tage bleiben Text
  if (/^\d{4}-\d\d-\d\dT/.test(as) && /^\d{4}-\d\d-\d\dT/.test(bs)) return new Date(as).getTime() - new Date(bs).getTime();
  return as < bs ? -1 : as > bs ? 1 : 0;
}

const listOf = (raw: string) =>
  raw
    .replace(/^[({]|[)}]$/g, '')
    .split(',')
    .map((x) => parseValue(x.trim()))
    .filter((x) => x !== '');

function test(row: Row, column: string, expr: string): boolean {
  let negate = false;
  let e = expr;
  if (e.startsWith('not.')) {
    negate = true;
    e = e.slice(4);
  }
  const dot = e.indexOf('.');
  const op = e.slice(0, dot);
  const raw = e.slice(dot + 1);
  const v = row[column];
  let ok: boolean;
  switch (op) {
    case 'eq':
      ok = v !== null && v !== undefined && compare(v, parseValue(raw)) === 0;
      break;
    case 'neq':
      ok = v !== null && v !== undefined && compare(v, parseValue(raw)) !== 0;
      break;
    case 'gt':
      ok = v !== null && v !== undefined && compare(v, raw) > 0;
      break;
    case 'gte':
      ok = v !== null && v !== undefined && compare(v, raw) >= 0;
      break;
    case 'lt':
      ok = v !== null && v !== undefined && compare(v, raw) < 0;
      break;
    case 'lte':
      ok = v !== null && v !== undefined && compare(v, raw) <= 0;
      break;
    case 'is':
      ok = raw === 'null' ? v === null || v === undefined : raw === 'true' ? v === true : raw === 'false' ? v === false : false;
      break;
    case 'in':
      ok = listOf(raw).some((x) => v !== null && v !== undefined && compare(v, x) === 0);
      break;
    case 'like':
    case 'ilike': {
      const pattern = new RegExp(`^${raw.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*')}$`, op === 'ilike' ? 'i' : '');
      ok = typeof v === 'string' && pattern.test(v);
      break;
    }
    case 'cs':
      ok = Array.isArray(v) && listOf(raw).every((x) => v.some((y) => compare(y, x) === 0));
      break;
    case 'ov':
      ok = Array.isArray(v) && listOf(raw).some((x) => v.some((y) => compare(y, x) === 0));
      break;
    default:
      ok = true;
  }
  return negate ? !ok : ok;
}

/** „or=(a.is.null,a.gte.2026-12-01)“: Teile an Kommas außerhalb von Klammern trennen */
function splitTop(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts;
}

function testGroup(row: Row, kind: 'or' | 'and', inner: string): boolean {
  const parts = splitTop(inner.replace(/^\(|\)$/g, ''));
  const results = parts.map((p) => {
    if (p.startsWith('or(')) return testGroup(row, 'or', p.slice(2));
    if (p.startsWith('and(')) return testGroup(row, 'and', p.slice(3));
    const dot = p.indexOf('.');
    return test(row, p.slice(0, dot), p.slice(dot + 1));
  });
  return kind === 'or' ? results.some(Boolean) : results.every(Boolean);
}

export function matches(row: Row, params: URLSearchParams): boolean {
  for (const [key, value] of params) {
    if (RESERVED.has(key)) continue;
    if (key === 'or' || key === 'and') {
      if (!testGroup(row, key, value)) return false;
    } else if (!test(row, key, value)) return false;
  }
  return true;
}

function ordered(rows: Row[], order: string | null): Row[] {
  if (!order) return rows;
  const keys = order.split(',').map((o) => {
    const [col, ...mods] = o.split('.');
    return { col, desc: mods.includes('desc'), nullsFirst: mods.includes('nullsfirst') };
  });
  return [...rows].sort((a, b) => {
    for (const k of keys) {
      const x = a[k.col];
      const y = b[k.col];
      if (x === y) continue;
      const xn = x === null || x === undefined;
      const yn = y === null || y === undefined;
      if (xn || yn) {
        if (xn && yn) continue;
        // PostgREST: NULL zuletzt bei aufsteigend, zuerst bei absteigend
        const nullFirst = k.nullsFirst || k.desc;
        return xn ? (nullFirst ? -1 : 1) : nullFirst ? 1 : -1;
      }
      const c = compare(x, y);
      if (c) return k.desc ? -c : c;
    }
    return 0;
  });
}

export const uuid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);


function respondRows(rows: Row[], request: Request, status = 200): Response {
  const accept = request.headers.get('accept') ?? '';
  const prefer = request.headers.get('prefer') ?? '';
  const headers: Record<string, string> = {};
  if (prefer.includes('count=')) headers['content-range'] = rows.length ? `0-${rows.length - 1}/${rows.length}` : '*/0';
  if (accept.includes('vnd.pgrst.object')) {
    if (rows.length !== 1) return json({ code: 'PGRST116', details: `The result contains ${rows.length} rows`, hint: null, message: 'JSON object requested, multiple (or no) rows returned' }, 406);
    return json(rows[0], status, headers);
  }
  return json(rows, status, headers);
}

/** Anfrage an `/rest/v1/<table>` aus den Tabellen von `db` beantworten, wie PostgREST */
export async function localRest(db: LocalDb, request: Request, table: string): Promise<Response> {
  const url = new URL(request.url);
  const { tables } = db;
  const limitReached = () => json({ code: 'P0001', details: null, hint: null, message: db.limitMessage }, 400);
  const method = request.method.toUpperCase();
  const params = url.searchParams;
  const prefer = request.headers.get('prefer') ?? '';
  const rows = tables.get(table) ?? [];
  if (!tables.has(table)) tables.set(table, rows);
  const hit = () => rows.filter((r) => matches(r, params));
  // Ohne return=representation wie PostgREST: insert 201 ohne Inhalt, update und delete 204
  const back = (changed: Row[], status: number) => (prefer.includes('return=representation') ? respondRows(changed, request, status) : new Response(null, { status: status === 201 ? 201 : 204 }));

  if (method === 'GET' || method === 'HEAD') {
    let found = ordered(hit(), params.get('order'));
    const total = found.length;
    const offset = Number(params.get('offset') ?? 0);
    const limit = params.get('limit');
    found = found.slice(offset, limit ? offset + Number(limit) : undefined);
    if (method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-range': `*/${total}` } });
    const res = respondRows(found, request);
    if (prefer.includes('count=')) res.headers.set('content-range', found.length ? `${offset}-${offset + found.length - 1}/${total}` : `*/${total}`);
    return res;
  }

  const body = await request.text();
  if (body.length > db.maxBody) return limitReached();
  let parsed: unknown = null;
  try {
    parsed = body ? JSON.parse(body) : null;
  } catch {
    return json({ code: 'PGRST102', message: 'Invalid body' }, 400);
  }

  if (method === 'POST') {
    const incoming = (Array.isArray(parsed) ? parsed : [parsed]).filter(Boolean) as Row[];
    const conflict = params.get('on_conflict')?.split(',');
    const merge = prefer.includes('resolution=merge-duplicates');
    const ignore = prefer.includes('resolution=ignore-duplicates');
    const changed: Row[] = [];
    for (const row of incoming) {
      const full = { ...db.defaults(table), ...row };
      const keys = conflict ?? db.keyOf(table);
      const same = (merge || ignore || conflict) && rows.find((r) => keys.every((k) => full[k] !== undefined && compare(r[k], full[k]) === 0));
      if (same) {
        if (ignore) continue;
        Object.assign(same, row);
        changed.push(same);
        continue;
      }
      if (rows.length >= db.maxRows) return limitReached();
      rows.push(full);
      changed.push(full);
    }
    return back(changed, 201);
  }
  if (method === 'PATCH') {
    const changed = hit();
    for (const r of changed) Object.assign(r, parsed as Row);
    return back(changed, 200);
  }
  if (method === 'DELETE') {
    const gone = hit();
    tables.set(
      table,
      rows.filter((r) => !gone.includes(r)),
    );
    return back(gone, 200);
  }
  return json(null, 405);
}
