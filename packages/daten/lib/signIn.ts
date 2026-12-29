import { Platform } from 'react-native';
import type { AuthError } from '@supabase/supabase-js';

import { antwortVon, grenzeAus, grenzeText } from './grenze';
import { supabase } from './supabase';
import { t } from '@kiezcoins/sprache/texts';

// Anmelden mit E-Mail-Code oder Passwort, für alle Apps gleich (KiezCoins, Kalender). Supabase Auth verschickt die
// Codes über Brevo als registration.noreply@kiezcoins.de. Was nach dem Anmelden geladen wird, regelt jede App selbst
// (KiezCoins: src/data/auth.tsx).

/** Mindestlänge für Passwörter, gilt in Anmeldung und Konto */
export const MIN_PASSWORD = 8;

/** Zweiter Code innerhalb einer Minute: Supabase sendet keinen neuen, der letzte gilt aber weiter. */
export const CODE_RATE_LIMIT = 'Zu viele Codes auf einmal. Warte kurz und versuche es dann noch mal.';

/** Supabase-Fehler in Kater-taugliches Deutsch übersetzen. */
export function authErrorText(error: AuthError): string {
  switch (error.code) {
    case 'otp_expired':
      return 'Der Code ist abgelaufen oder stimmt nicht. Lass Dir einen neuen Code senden.';
    case 'otp_disabled':
    case 'signup_disabled':
    case 'user_not_found':
      return 'Zu dieser Adresse gibt es noch kein Konto. Lass Dir einen Code senden.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return CODE_RATE_LIMIT;
    case 'email_address_invalid':
      return 'Diese E-Mail-Adresse ist ungültig. Bitte prüfe sie.';
    case 'invalid_credentials':
      return 'E-Mail oder Passwort stimmen nicht.';
    case 'user_already_exists':
    case 'email_exists':
      return 'Zu dieser Adresse gibt es schon ein Konto. Melde Dich mit Code oder Passwort an.';
    case 'same_password':
      return 'Das ist schon Dein Passwort. Nimm ein anderes.';
    case 'reauthentication_needed':
      return 'Melde Dich bitte neu an und versuche es dann noch mal.';
    case 'weak_password':
      return 'Das Passwort ist zu schwach. Nimm mindestens 8 Zeichen.';
    case 'email_not_confirmed':
      return 'Diese Adresse ist noch nicht bestätigt. Schreibe uns, dann schalten wir Dich frei.';
    case 'user_banned':
      return 'Dieses Konto ist gesperrt. Schreibe uns, wenn Du Einspruch einlegen willst.';
  }
  if (error.status === 0 || /fetch|network/i.test(error.message)) {
    return 'Keine Verbindung. Prüfe Dein Internet und versuche es noch mal.';
  }
  return 'Die Anmeldung ging nicht. Das liegt bei uns, nicht an Dir.';
}

/** Schickt einen Code an die Adresse. Mit `createUser` legt Supabase bei Bedarf ein Konto an. Gibt eine Fehlermeldung zurück oder null. */
export async function sendCode(email: string, createUser: boolean): Promise<string | null> {
  // Im Browser führt der Link in der Mail zurück auf die Seite, auf der der Code angefordert wurde, etwa
  // app.kiezcoins.de/schaufenster, und nicht auf die Startseite (Prüfung Anmeldeweg für Geschäfte, 26.12.2026).
  // Steht die Adresse nicht in den erlaubten Weiterleitungen von Supabase, nimmt Supabase wie bisher die Startseite.
  // Die Netzwerk-App liegt seit 29.12.2026 unter /network; der Link nennt die Adresse ohne /network, wie sie in den
  // erlaubten Weiterleitungen steht. web-app/vercel.json leitet sie samt Parametern nach /network weiter.
  // Der Kalender liegt seit 29.12.2026 unter /calendar; der Link nennt weiter /kalender, wie bisher in den erlaubten
  // Weiterleitungen, vercel.json leitet ihn samt Parametern und Anmeldedaten nach /calendar weiter.
  const emailRedirectTo =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.location.href
          .split('#')[0]
          .replace(/^(https?:\/\/[^/]+)\/network(?=[/?]|$)/, '$1')
          .replace(/^(https?:\/\/[^/]+)\/calendar(?=[/?]|$)/, '$1/kalender')
      : undefined;
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: createUser, emailRedirectTo } });
  return error ? authErrorText(error) : null;
}

/** Prüft den Code. Gibt eine Fehlermeldung zurück oder null. */
export async function verifyCode(email: string, code: string): Promise<string | null> {
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
  return error ? authErrorText(error) : null;
}

/** Neues Konto mit Passwort anlegen. Gibt eine Fehlermeldung zurück oder null. */
export async function signUpWithPassword(email: string, password: string): Promise<string | null> {
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { has_password: true } } });
  if (error) return authErrorText(error);
  // Ohne Sitzung verlangt Supabase noch eine Bestätigungsmail („Confirm email“ ist an).
  if (!data.session) return 'Konto angelegt, aber noch nicht freigeschaltet. Schreibe uns bitte.';
  return null;
}

/** Mit Passwort anmelden. Gibt eine Fehlermeldung zurück oder null. */
export async function signInWithPassword(email: string, password: string): Promise<string | null> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return authErrorText(error);
  // Ältere Passwort-Konten haben den Merker noch nicht.
  if (!data.user.user_metadata?.has_password) {
    await supabase.auth.updateUser({ data: { has_password: true } });
  }
  return null;
}

/** Mit Passwort anmelden und ohne Konto eins anlegen. Gibt eine Fehlermeldung zurück oder null. */
export async function signInOrUpWithPassword(email: string, password: string): Promise<string | null> {
  // Ein Weg für alle (Daria, 24.10.2026): Erst anmelden. Klappt das nicht, gibt es entweder kein Konto
  // (dann anlegen) oder das Passwort stimmt nicht (dann meldet Supabase beim Anlegen „gibt es schon“).
  const signIn = await supabase.auth.signInWithPassword({ email, password });
  if (!signIn.error) {
    if (!signIn.data.user.user_metadata?.has_password) {
      await supabase.auth.updateUser({ data: { has_password: true } });
    }
    return null;
  }
  if (signIn.error.code !== 'invalid_credentials') return authErrorText(signIn.error);
  if (password.length < MIN_PASSWORD) {
    return t('E-Mail oder Passwort stimmen nicht. Ein neues Passwort braucht mindestens {MIN_PASSWORD} Zeichen.', { MIN_PASSWORD });
  }
  const signUp = await supabase.auth.signUp({ email, password, options: { data: { has_password: true } } });
  if (signUp.error) {
    if (signUp.error.code === 'user_already_exists' || signUp.error.code === 'email_exists') {
      return 'E-Mail oder Passwort stimmen nicht.';
    }
    return authErrorText(signUp.error);
  }
  if (!signUp.data.session) return 'Konto angelegt, aber noch nicht freigeschaltet. Schreibe uns bitte.';
  return null;
}

export type HandleResult = { error: string | null; created?: boolean; copySent?: boolean };

/**
 * Anmelden ohne E-Mail mit Deckname und Passwort (Daria, 27.10.2026), in KiezCoins und im Kalender (Blatt M). Gibt es
 * zum Decknamen kein Konto ohne E-Mail, legt die Function `konto-ohne-mail` eins an; auf Wunsch geht einmal eine Kopie
 * an eine Adresse, die nicht gespeichert wird.
 */
export async function signInOrUpWithHandle(handle: string, password: string, copyTo: string): Promise<HandleResult> {
  const name = handle.trim();
  const { data: loginEmail, error: lookupError } = await supabase.rpc('login_email_for_handle', { p_handle: name });
  // Aufrufgrenze je Anschluss (Migration 20261228002000): 30 Nachfragen in 10 Minuten, Fenster fest
  if (lookupError?.hint === 'rate_limit') {
    const warten = 600 - (Math.floor(Date.now() / 1000) % 600);
    return { error: grenzeText({ warten, alle: false }, { selbst: t('Von Deinem Internetanschluss kamen gerade sehr viele Anmeldungen.'), wieder: (n) => t('Du kannst Dich {n, plural, one {in einer Minute} other {in # Minuten}} wieder anmelden.', { n }) }) };
  }
  if (lookupError) return { error: 'Keine Verbindung. Prüfe Dein Internet und versuche es noch mal.' };
  if (loginEmail) {
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail as string, password });
    if (!error) return { error: null };
    if (error.code === 'invalid_credentials') return { error: 'Deckname oder Passwort stimmen nicht.' };
    return { error: authErrorText(error) };
  }
  if (password.length < MIN_PASSWORD) {
    return { error: t('Ein neues Passwort braucht mindestens {MIN_PASSWORD} Zeichen.', { MIN_PASSWORD }) };
  }
  const { data, error } = await supabase.functions.invoke<{ email?: string; copySent?: boolean; error?: string }>(
    'konto-ohne-mail',
    { body: { handle: name, password, copyTo: copyTo.trim() || undefined } },
  );
  if (error || !data?.email) {
    // Bei Status ≠ 2xx steckt der Grund im Body der Antwort.
    const body = await antwortVon(error, data);
    // Aufrufgrenze (2026-12-28): je Anschluss oder für alle, mit der Wartezeit
    const halt = grenzeAus(body);
    if (halt) return { error: grenzeText(halt, { selbst: t('Von Deinem Internetanschluss kamen gerade sehr viele Anmeldungen.'), wieder: (n) => t('Du kannst Dich {n, plural, one {in einer Minute} other {in # Minuten}} wieder anmelden.', { n }) }) };
    switch (body?.error) {
      case 'handle_taken':
        return { error: 'Diesen Decknamen gibt es schon. Melde Dich mit E-Mail an oder nimm einen anderen.' };
      case 'weak_password':
        return { error: t('Ein neues Passwort braucht mindestens {MIN_PASSWORD} Zeichen.', { MIN_PASSWORD }) };
      case 'copy_invalid':
        return { error: 'Diese E-Mail-Adresse ist ungültig. Bitte prüfe sie.' };
    }
    return { error: 'Die Anmeldung ging nicht. Das liegt bei uns, nicht an Dir.' };
  }
  const signIn = await supabase.auth.signInWithPassword({ email: data.email, password });
  if (signIn.error) return { error: authErrorText(signIn.error) };
  return { error: null, created: true, copySent: !!data.copySent };
}
