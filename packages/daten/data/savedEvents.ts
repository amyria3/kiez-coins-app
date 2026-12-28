// Gemerkte Schaufenster-Termine, wie Routine in KiezCoins sie liest (`savedEvents` in src/data/showcase.ts), ohne
// Bilder: Der Kalender zeigt nur Titel, Zeit, Ort und das Schaufenster.
import { supabase } from '../lib/supabase';

export type SavedShowcaseEvent = {
  id: string;
  title: string;
  startsAt: string;
  endsAt?: string;
  location?: string;
  cancelled: boolean;
  showcase: string;
};

/** Gemerkte Termine ab heute, nach Beginn; bei einem Fehler leer */
export async function loadSavedEvents(userId: string): Promise<SavedShowcaseEvent[]> {
  const { data, error } = await supabase
    .from('event_saves')
    .select('event:showcase_events(id, title, starts_at, ends_at, location, cancelled_at, showcase:showcases(name))')
    .eq('user_id', userId);
  if (error || !data) return [];
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  return (data as unknown as { event: Record<string, unknown> | null }[])
    .map((r) => r.event)
    .filter((e): e is Record<string, unknown> => !!e && new Date(e.starts_at as string) >= since)
    .map((e) => ({
      id: e.id as string,
      title: e.title as string,
      startsAt: e.starts_at as string,
      endsAt: (e.ends_at as string | null) ?? undefined,
      location: (e.location as string | null) ?? undefined,
      cancelled: !!e.cancelled_at,
      showcase: (e.showcase as { name: string } | null)?.name ?? '',
    }))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
