import { supabase } from '../lib/supabase';

/**
 * Zustimmung zu Bedingungen, Regeln und Datenschutz (wie im Onboarding von KiezCoins, `onboarding/features`).
 * Ein Konto, das zuerst den Kalender nutzt, hat sie noch nicht gegeben; „Weiter“ im Schritt „Kalender verbinden“
 * holt sie nach. `null`: unbekannt (ohne Netz).
 */
export async function hasConsent(userId: string): Promise<boolean | null> {
  const { data, error } = await supabase.from('profile_settings').select('terms_accepted_at').eq('user_id', userId).maybeSingle();
  if (error) return null;
  return !!(data as { terms_accepted_at: string | null } | null)?.terms_accepted_at;
}

/** Setzt Alter, Bedingungen und Datenschutz auf jetzt, nur wo noch nichts steht. */
export async function giveConsent(userId: string): Promise<boolean> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('profile_settings')
    .update({ age_confirmed_at: now, terms_accepted_at: now, privacy_accepted_at: now, updated_at: now })
    .eq('user_id', userId)
    .is('terms_accepted_at', null);
  return !error;
}
