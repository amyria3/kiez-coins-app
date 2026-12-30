// kiezcoins.de/sitemap.xml: die festen Seiten der Webseite (Maria Arkadieff, 22.12.2026, damit Suchmaschinen und
// KI-Suchen sie finden) und alle öffentlichen Schaufenster (/s/<kurzname>) für Suchmaschinen (Daria, 2026-11-10).
// vercel.json leitet /sitemap.xml hierher. Die Liste kommt aus der Datenbankfunktion public_showcase_slugs
// (Migration 20261110001900_schaufenster_sitemap.sql). Fehlt die Funktion noch, bleibt die Sitemap leer statt kaputt.

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://aqxzxpxrshizlaqyjplw.supabase.co';
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_WqrL7Y7Wm0l9cq4tHQpjAQ_iooAaNe0';
const SITE = 'https://kiezcoins.de';
const SLUG = /^[a-z0-9][a-z0-9-]{2,39}$/;

import * as crossposting from '../scripts/site/crossposting.mjs';
import * as toDoListe from '../scripts/site/themen/to-do-liste.mjs';
import * as habitTracker from '../scripts/site/themen/habit-tracker.mjs';
import * as kalender from '../scripts/site/themen/kalender.mjs';
import * as gemeinsamerKalender from '../scripts/site/themen/gemeinsamer-kalender.mjs';
import * as visitenkarte from '../scripts/site/themen/visitenkarte.mjs';
import * as nachbarschaft from '../scripts/site/themen/nachbarschaft.mjs';
import * as cafe from '../scripts/site/themen/cafe.mjs';
import * as bufferAlternative from '../scripts/site/themen/buffer-alternative.mjs';
import * as kiPosten from '../scripts/site/themen/ki-posten.mjs';

// Feste Seiten aus scripts/build-download-site.mjs, nur die ohne „noindex“. Die Startseite in allen Sprachen ist seit
// 22.12.2026 auffindbar (Maria Arkadieff: „Erstmal nur Startseite und Weiterposten“); /betriebe, /finanzierung und
// /kater tragen weiter noindex. Die Themenseiten (#1104) kommen mit ihren Pfaden aus denselben Dateien, aus denen
// build-download-site.mjs sie baut, damit eine neue Themenseite nicht in der Sitemap fehlt (fehlte bis 23.12.2026).
// Themenseiten mit `export const noindex = true` bleiben draußen.
export const THEMEN = [crossposting, toDoListe, habitTracker, kalender, gemeinsamerKalender, visitenkarte, nachbarschaft, cafe, bufferAlternative, kiPosten];
export const SEITEN = ['/', '/en/', '/fr/', '/ar/', '/he/', '/ru/', '/uk/', ...THEMEN.filter((t) => !t.noindex).flatMap((t) => t.pfad), '/de/faq', '/en/faq'];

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
  // Themenseiten tragen ihr Datum `stand` als lastmod, damit Suchmaschinen sehen, wann sich eine Seite geändert hat.
  const stand = new Map(THEMEN.flatMap((t) => (t.stand ? t.pfad.map((p) => [p, t.stand]) : [])));
  const fest = (p) => `  <url><loc>${SITE}${p}</loc>${stand.has(p) ? `<lastmod>${stand.get(p)}</lastmod>` : ''}</url>`;
  const eintraege = [...SEITEN.map(fest), ...schaufenster.map(zeile('s'))].join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${eintraege}
</urlset>
`;
  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=3600' },
  });
}
