// Mitgeschickte Dateien importierter Termine (Maria Arkadieff, 2026-12-28: „Es sollen keine Informationen verloren
// gehen“). Outlook packt Anhänge manchmal direkt in den Termin statt als Link. index.ts legt sie hier im privaten
// Speicher `kalender-anhaenge` ab (Migration 20261228000400_termin_anhaenge) und gibt einen Link, der nach 7 Tagen
// abläuft. Aufräumen: `cleanup` beim Abgleich.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

import type { EventAttachment } from '../../../packages/daten/data/calendarDetails.ts';
import type { Embedded, Out } from './termine.ts';

const BUCKET = 'kalender-anhaenge';
const LINK_SECONDS = 7 * 24 * 3600;

/**
 * Arten, die der Speicher so ausliefert, wie der Kalender sie nennt. Alles andere (auch HTML und SVG, die im Browser
 * Skripte ausführen könnten) geht als `application/octet-stream` und wird heruntergeladen statt geöffnet.
 */
const SAFE_TYPES = /^(application\/pdf|image\/(png|jpeg|gif|webp|heic|heif)|text\/(plain|csv|calendar)|application\/(zip|msword|rtf|vnd\.ms-[a-z.+-]+|vnd\.openxmlformats-officedocument\.[a-z.+-]+|vnd\.oasis\.opendocument\.[a-z.+-]+|vnd\.apple\.[a-z.+-]+))$/;
/** Diese öffnet der Browser direkt, der Rest kommt als Download mit dem Dateinamen */
const SHOW_INLINE = /^(application\/pdf|image\/(png|jpeg|gif|webp))$/;

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

function bytesOf(base64: string): Uint8Array<ArrayBuffer> | null {
  try {
    const raw = atob(base64);
    const out = new Uint8Array(new ArrayBuffer(raw.length));
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** Legt eine Datei ab (einmal je Inhalt und Person) und gibt den Eintrag für `attachments` zurück */
async function store(admin: SupabaseClient, userId: string, f: Embedded): Promise<EventAttachment | null> {
  try {
    return await storeOnce(admin, userId, f);
  } catch {
    return null;
  }
}

async function storeOnce(admin: SupabaseClient, userId: string, f: Embedded): Promise<EventAttachment | null> {
  const bytes = bytesOf(f.base64);
  if (!bytes || !bytes.length) return null;
  const path = `${userId}/${hex(await crypto.subtle.digest('SHA-256', bytes))}`;
  const type = f.type && SAFE_TYPES.test(f.type) ? f.type : 'application/octet-stream';
  const { error } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: type, upsert: false });
  // Liegt schon da: gleiche Datei, gleicher Pfad
  if (error && !/exists|duplicate|409/i.test(`${error.message} ${(error as { statusCode?: string }).statusCode ?? ''}`)) return null;
  const inline = SHOW_INLINE.test(type);
  const { data } = await admin.storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS, inline ? undefined : { download: f.name || true });
  if (!data?.signedUrl) return null;
  return { url: data.signedUrl, ...(f.name ? { name: f.name } : {}), ...(f.type ? { type: f.type } : {}), size: bytes.length, stored: true };
}

/**
 * Macht aus `embedded` Einträge in `attachments` und nimmt `embedded` heraus. Gleiche Dateien (z. B. an jedem Termin
 * einer Serie) werden nur einmal abgelegt. Klappt das Ablegen nicht, steht die Datei mit Name und Größe in `skippedFiles`,
 * damit man weiß, dass es sie gibt.
 */
export async function withStoredFiles(admin: SupabaseClient, userId: string, events: Out[]): Promise<Out[]> {
  const done = new Map<string, Promise<EventAttachment | null>>();
  return await Promise.all(
    events.map(async ({ embedded, ...e }) => {
      if (!embedded?.length) return e;
      const stored = (
        await Promise.all(
          embedded.map((f) => {
            if (!done.has(f.base64)) done.set(f.base64, store(admin, userId, f));
            return done.get(f.base64)!;
          }),
        )
      );
      const kept = stored.filter((a): a is EventAttachment => !!a);
      const lost = embedded.filter((_, i) => !stored[i]).map(({ base64: _b, ...meta }) => meta);
      return {
        ...e,
        ...(kept.length ? { attachments: [...(e.attachments ?? []), ...kept] } : {}),
        ...(lost.length ? { skippedFiles: [...(e.skippedFiles ?? []), ...lost] } : {}),
      };
    }),
  );
}

/** Beim Abgleich: alte Dateien und die von Personen ohne eingebundenen Kalender löschen */
export async function cleanup(admin: SupabaseClient): Promise<number> {
  const { data } = await admin.rpc('kalender_anhaenge_veraltet');
  const names = ((data ?? []) as unknown[]).map((n) => (typeof n === 'string' ? n : (n as { kalender_anhaenge_veraltet?: string })?.kalender_anhaenge_veraltet)).filter((n): n is string => !!n);
  for (let i = 0; i < names.length; i += 100) await admin.storage.from(BUCKET).remove(names.slice(i, i + 100));
  return names.length;
}
