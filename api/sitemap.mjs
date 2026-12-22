// kiezcoins.de/sitemap.xml: die festen Seiten der Webseite (Maria Arkadieff, 22.12.2026, damit Suchmaschinen und
// KI-Suchen sie finden) und alle öffentlichen Schaufenster (/s/<kurzname>) für Suchmaschinen (Daria, 2026-11-10).
// vercel.json leitet /sitemap.xml hierher. Die Liste kommt aus der Datenbankfunktion public_showcase_slugs
// (Migration 20261110001900_schaufenster_sitemap.sql). Fehlt die Funktion noch, bleibt die Sitemap leer statt kaputt.

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://aqxzxpxrshizlaqyjplw.supabase.co';
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_WqrL7Y7Wm0l9cq4tHQpjAQ_iooAaNe0';
const SITE = 'https://kiezcoins.de';
const SLUG = /^[a-z0-9][a-z0-9-]{2,39}$/;

// Feste Seiten aus scripts/build-download-site.mjs, nur die ohne „noindex“. Die Startseite in allen Sprachen ist seit
// 22.12.2026 auffindbar (Maria Arkadieff: „Erstmal nur Startseite und Weiterposten“); /betriebe, /finanzierung und
// /kater tragen weiter noindex.
export const SEITEN = ['/', '/en/', '/fr/', '/ar/', '/he/', '/ru/', '/uk/', '/de/crossposting', '/en/crossposting', '/de/faq', '/en/faq'];

// Keine Digitalen Visitenkarten: Sie sind ausschließlich über ihren Link erreichbar (Maria, 09.12.2026,
// Entscheidungszweig Z1, Migration 20261209000300_karte_nur_per_link).

async function ladeSlugs(fn = 'public_showcase_slugs', muster = SLUG) {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!res.ok) return [];
    const rows = await res.json();
    return Array.isArray(rows) ? rows.filter((r) => muster.test(r?.slug ?? '')) : [];
  } catch {
    return [];
  }
}

export async function GET() {
  const schaufenster = await ladeSlugs();
  const zeile = (pfad) => (r) => {
    const lastmod = r.lastmod ? `<lastmod>${new Date(r.lastmod).toISOString()}</lastmod>` : '';
    return `  <url><loc>${SITE}/${pfad}/${r.slug}</loc>${lastmod}</url>`;
  };
  const eintraege = [...SEITEN.map((p) => `  <url><loc>${SITE}${p}</loc></url>`), ...schaufenster.map(zeile('s'))].join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${eintraege}
</urlset>
`;
  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=3600' },
  });
}
