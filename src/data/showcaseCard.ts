import { supabase } from '@kiezcoins/daten/lib/supabase';
import { merkeGrenze } from '@kiezcoins/daten/lib/grenze';

/**
 * Digitale Visitenkarte und Zahlen des Schaufensters in der App (2026-11-23): Zählen, Zusammenfassung fürs Team
 * und „Kontakt schicken“ für Mitglieder. Die Tabelle und die Funktionen stehen in der Migration
 * 20261123000100_schaufenster_zahlen.
 */

export type VisitKind = 'page' | 'card' | 'save' | 'contact';

/**
 * Zählt einen Aufruf als Zahl pro Tag, ohne Kennung (count_showcase_visit). Das Team zählt bei sich nicht mit, das
 * prüft die Datenbank. Fehler sind egal: Ohne Netz fehlt nur eine Zahl.
 */
export function countShowcaseVisit(slug: string, kind: VisitKind): void {
  supabase.rpc('count_showcase_visit', { p_slug: slug, p_kind: kind }).then(
    () => undefined,
    () => undefined,
  );
}

export type ShowcaseSummary = {
  posts: number;
  lastPostAt?: string;
  /** Zahlen der letzten 30 Tage */
  stats: {
    followers: number;
    newFollowers: number;
    pageViews: number;
    cardViews: number;
    contactSaves: number;
    contactsReceived: number;
  };
};

type SummaryRow = {
  posts: number;
  last_post_at: string | null;
  followers: number;
  new_followers: number;
  page_views: number;
  card_views: number;
  contact_saves: number;
  contacts_received: number;
};

/**
 * Zusammenfassung oben in der Verwaltung (showcase_summary, nur fürs Team). null: nichts zu laden (z. B. ohne Netz).
 */
export async function loadShowcaseSummary(showcaseId: string): Promise<ShowcaseSummary | null> {
  const { data, error } = await supabase.rpc('showcase_summary', { p_showcase: showcaseId });
  if (error || !data) return null;
  const r = data as SummaryRow;
  return {
    posts: Number(r.posts) || 0,
    lastPostAt: r.last_post_at ?? undefined,
    stats: {
      followers: Number(r.followers) || 0,
      newFollowers: Number(r.new_followers) || 0,
      pageViews: Number(r.page_views) || 0,
      cardViews: Number(r.card_views) || 0,
      contactSaves: Number(r.contact_saves) || 0,
      contactsReceived: Number(r.contacts_received) || 0,
    },
  };
}

export type ContactResult = 'ok' | 'card_failed' | 'email' | 'name' | 'phone' | 'consent' | 'limit' | 'rate_limit' | 'no_contact' | 'off' | 'error';

/**
 * „Deinen Kontakt schicken“ und „Kontakte tauschen“ aus der App (2026-11-23), dieselbe Edge Function wie das Formular
 * der Web-Visitenkarte (`visitenkarte-mail`, art 'kontakt'). Das Schaufenster bekommt Name, Mail und auf Wunsch Ort
 * und Nachricht per Mail; mit `sendCard` geht die Visitenkarte an die Person. KiezCoins speichert nichts.
 * Nach Erfolg zählt der Kontakt in der Zusammenfassung des Teams.
 */
export async function sendContactToShowcase(
  slug: string,
  input: { name: string; email: string; phone?: string; place?: string; message?: string; sendCard: boolean },
): Promise<ContactResult> {
  try {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; karte?: boolean; error?: string }>('visitenkarte-mail', {
      body: {
        slug,
        art: 'kontakt',
        name: input.name.trim(),
        email: input.email.trim(),
        phone: input.phone?.trim() ?? '',
        ort: input.place?.trim() ?? '',
        nachricht: input.message?.trim() ?? '',
        karte: input.sendCard,
        einwilligung: true,
        website: '',
      },
    });
    const body = data ?? (await (error as { context?: Response } | null)?.context?.json?.().catch(() => null));
    if (body?.ok) {
      countShowcaseVisit(slug, 'contact');
      return body.karte === false ? 'card_failed' : 'ok';
    }
    if (merkeGrenze(body)) return 'rate_limit';
    const code = body?.error;
    return code === 'email' || code === 'name' || code === 'phone' || code === 'consent' || code === 'limit' || code === 'no_contact' || code === 'off' ? code : 'error';
  } catch {
    return 'error';
  }
}
