// deno test --no-lock --node-modules-dir=none supabase/functions/kalender/anhaenge_test.ts
import { assertEquals } from 'jsr:@std/assert@1';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { withStoredFiles } from './anhaenge.ts';
import type { Out } from './termine.ts';

/** Speicher zum Mitschreiben: merkt sich Ablagen, meldet beim zweiten Mal „exists“ wie Supabase */
function fakeAdmin() {
  const uploads: { path: string; type: string }[] = [];
  const signed: { path: string; download?: string | boolean }[] = [];
  const bucket = {
    upload: (path: string, _b: Uint8Array, o: { contentType: string }) => {
      const again = uploads.some((u) => u.path === path);
      uploads.push({ path, type: o.contentType });
      return Promise.resolve({ error: again ? { message: 'The resource already exists', statusCode: '409' } : null });
    },
    createSignedUrl: (path: string, _s: number, o?: { download?: string | boolean }) => {
      signed.push({ path, download: o?.download });
      return Promise.resolve({ data: { signedUrl: `https://x.supabase.co/sign/${path}` } });
    },
  };
  return { admin: { storage: { from: () => bucket } } as unknown as SupabaseClient, uploads, signed };
}

const base = { title: 'T', start: '2027-01-08T10:00:00.000Z', allDay: false, calendar: 'Arbeit' };

Deno.test('Mitgeschickte Dateien: einmal ablegen, Link in attachments, embedded weg, HTML nur als Download', async () => {
  const { admin, uploads, signed } = fakeAdmin();
  const pdf = { name: 'Plan.pdf', type: 'application/pdf', size: 10, base64: 'SGFsbG8gV2VsdA==' };
  const html = { name: 'x.html', type: 'text/html', size: 3, base64: 'PGI+' };
  const events: Out[] = [
    { ...base, id: 'a:1', attachments: [{ url: 'https://example.org/a.txt' }], embedded: [pdf, html] },
    { ...base, id: 'a:2', embedded: [pdf] },
    { ...base, id: 'b:1' },
  ];
  const out = await withStoredFiles(admin, 'u1', events);
  assertEquals(out.map((e) => 'embedded' in e), [false, false, false]);
  const [a, b, c] = out;
  assertEquals(a.attachments?.length, 3);
  assertEquals(a.attachments?.[1].stored, true);
  assertEquals(a.attachments?.[1].size, 10);
  assertEquals(b.attachments?.[0].url, a.attachments?.[1].url);
  assertEquals(c.attachments, undefined);
  // PDF einmal für beide Termine, HTML als octet-stream
  assertEquals(uploads.length, 2);
  assertEquals(uploads.every((u) => u.path.startsWith('u1/') && u.path.length === 3 + 64), true);
  assertEquals(uploads.find((u) => u.type !== 'application/pdf')?.type, 'application/octet-stream');
  assertEquals(signed.find((s) => s.download)?.download, 'x.html');
});

Deno.test('Klappt das Ablegen nicht, bleibt die Datei mit Name und Größe', async () => {
  const admin = { storage: { from: () => ({ upload: () => Promise.reject(new Error('down')) }) } } as unknown as SupabaseClient;
  const [e] = await withStoredFiles(admin, 'u1', [{ ...base, id: 'a:1', embedded: [{ name: 'Plan.pdf', size: 10, base64: 'SGFsbG8gV2VsdA==' }] }]);
  assertEquals(e.attachments, undefined);
  assertEquals(e.skippedFiles, [{ name: 'Plan.pdf', size: 10 }]);
});
