import { status } from './notfall';
import { periodEnd } from './plans';
import { applyPlans } from './shield';
import { loadDayTimes, loadPending, loadPlans, loadWarning, savePending, savePlans } from './store';

/** Hebt die laufende Sperre einer Sperrzeit bis zu ihrem Ende auf. Die nächste gilt wieder. */
export async function releasePlan(id: string): Promise<void> {
  const day = loadDayTimes();
  const list = await loadPlans();
  const next = list.map((p) => (p.id === id ? { ...p, releasedUntil: periodEnd(p, new Date(), day).toISOString() } : p));
  await savePlans(next);
  applyPlans(next, day, await loadWarning());
}

/**
 * Offene Bitte an die Vertrauensperson nachsehen (beim Öffnen von „Deine Sperrzeiten“). `frei` hebt die Sperre auf,
 * `abgelehnt` und `abgelaufen` vergessen die Bitte. Ohne Netz bleibt sie offen.
 */
export async function settlePending(): Promise<'frei' | 'abgelehnt' | 'abgelaufen' | null> {
  const pending = await loadPending();
  if (!pending) return null;
  const s = await status(pending.request).catch(() => null);
  if (!s || s.status === 'offen') return null;
  await savePending(null);
  if (s.status === 'frei') await releasePlan(pending.plan);
  return s.status;
}
