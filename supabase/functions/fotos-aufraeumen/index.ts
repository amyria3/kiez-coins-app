// Verwaiste Fotos löschen (Daria, 09.12.2026: „Fotos oder Posts oder Namen aus konspirativen Gruppen dürfen auf
// keinen Fall irgendwo abrufbar sein.“).
//
// Wird ein Post, ein Konto, ein Schaufenster oder ein Kommentar gelöscht oder ein Bild ersetzt, verschwindet nur der
// Eintrag in der Datenbank. Die Datei bleibt im Speicher liegen, im Eimer `photos` sogar für alle mit der Adresse
// abrufbar. Diese Funktion löscht in `photos`, `photos-private` und `chat-anhaenge` jede Datei, auf die keine Zeile mehr
// zeigt. Anhänge im Chat verschwinden so einen Tag, nachdem der Cron-Job ihre Nachricht nach einem Monat gelöscht hat.
//
//   POST {}                    → zählt nur, was gelöscht würde: { geprueft, verweise, verwaist: { photos, … } }
//   POST { "loeschen": true }  → löscht diese Dateien über die Storage-API
//
// Ohne JWT-Prüfung, wie `push`, weil pg_cron über pg_net keinen Schlüssel schickt. Das ist unkritisch: Die Antwort
// nennt nur Zahlen, nie Pfade (die Pfade verwaister Fotos sind genau die Adressen, die niemand mehr kennen soll), und
// gelöscht wird nur, worauf keine Zeile mehr zeigt. Ruft jemand Fremdes sie auf, räumt sie nur früher auf.
// Dateien jünger als 24 Stunden bleiben, damit ein Upload, dessen Zeile gerade erst geschrieben wird, nie verloren geht.
//   npx supabase functions deploy fotos-aufraeumen --no-verify-jwt --project-ref aqxzxpxrshizlaqyjplw
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const BUCKETS = ['photos', 'photos-private', 'chat-anhaenge'] as const;
const MIN_AGE_MS = 24 * 60 * 60 * 1000;
const PAGE = 1000;

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Spalten, die auf ein Foto zeigen. Kommt eine neue dazu, gehört sie hierher, sonst löscht die Funktion ihre Fotos. */
const REFERENCES: { table: string; columns: string[]; arrays?: string[] }[] = [
  // riddle_question_image_path: Bild an der Frage eines Rätsels (Migration 20261212000100). Vor der Migration scheitert
  // die Abfrage, dann löscht die Funktion nichts.
  { table: 'challenges', columns: ['image_path', 'image_before_path', 'image_after_path', 'report_photo_path', 'riddle_question_image_path'], arrays: ['extra_image_paths'] },
  { table: 'comments', columns: ['image_path'] },
  { table: 'profiles', columns: ['avatar_path'] },
  { table: 'showcases', columns: ['logo_path', 'cover_path'] },
  { table: 'showcase_events', columns: ['image_path'] },
  { table: 'team_cards', columns: ['photo_path'] },
  // Rätsel: Fotos liegen nach dem Veröffentlichen hier, nicht mehr in challenges (Migration 20261210000100)
  { table: 'riddles', columns: ['image_path'], arrays: ['extra_image_paths'] },
  // Bilder und Dateien im Chat (Migration 20261221000100). Vor der Migration scheitert die Abfrage, dann löscht die
  // Funktion nichts.
  { table: 'messages', columns: ['attachment_path'] },
];

async function referenced(admin: SupabaseClient): Promise<Set<string>> {
  const paths = new Set<string>();
  for (const ref of REFERENCES) {
    const select = [...ref.columns, ...(ref.arrays ?? [])].join(', ');
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await admin.from(ref.table).select(select).range(from, from + PAGE - 1);
      // Ohne vollständige Liste der Verweise wird nichts gelöscht
      if (error) throw new Error(`${ref.table}: ${error.message}`);
      for (const row of (data ?? []) as Record<string, unknown>[]) {
        for (const c of ref.columns) if (typeof row[c] === 'string' && row[c]) paths.add(row[c] as string);
        for (const a of ref.arrays ?? []) for (const p of (row[a] as string[] | null) ?? []) if (p) paths.add(p);
      }
      if ((data ?? []).length < PAGE) break;
    }
  }
  return paths;
}

type File = { bucket: string; path: string; created: string | null };

/** Alle Dateien eines Eimers, eine Ordnerebene tief (`<ordner>/<datei>`, dazu Dateien ganz oben) */
async function files(admin: SupabaseClient, bucket: string): Promise<File[]> {
  const out: File[] = [];
  const list = async (prefix: string) => {
    const found: { name: string; id: string | null; created_at: string | null }[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: PAGE, offset });
      if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
      found.push(...(data ?? []));
      if ((data ?? []).length < PAGE) return found;
    }
  };
  for (const entry of await list('')) {
    if (entry.id) {
      out.push({ bucket, path: entry.name, created: entry.created_at });
      continue;
    }
    for (const file of await list(entry.name)) {
      if (file.id) out.push({ bucket, path: `${entry.name}/${file.name}`, created: file.created_at });
    }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  let remove = false;
  try {
    remove = (await req.json())?.loeschen === true;
  } catch {
    // leerer Body: nur zeigen
  }
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  try {
    const keep = await referenced(admin);
    const now = Date.now();
    let checked = 0;
    const orphans: File[] = [];
    for (const bucket of BUCKETS) {
      for (const f of await files(admin, bucket)) {
        checked++;
        const old = f.created ? now - new Date(f.created).getTime() > MIN_AGE_MS : false;
        if (!keep.has(f.path) && old) orphans.push(f);
      }
    }
    let deleted = 0;
    if (remove) {
      for (const bucket of BUCKETS) {
        const list = orphans.filter((o) => o.bucket === bucket).map((o) => o.path);
        for (let i = 0; i < list.length; i += 100) {
          const { data, error } = await admin.storage.from(bucket).remove(list.slice(i, i + 100));
          if (error) throw new Error(`${bucket}: ${error.message}`);
          deleted += data?.length ?? 0;
        }
      }
    }
    return reply({
      geprueft: checked,
      verweise: keep.size,
      verwaist: Object.fromEntries(BUCKETS.map((b) => [b, orphans.filter((o) => o.bucket === b).length])),
      geloescht: deleted,
    });
  } catch (e) {
    console.error('fotos-aufraeumen', (e as Error).message);
    return reply({ error: (e as Error).message }, 500);
  }
});
