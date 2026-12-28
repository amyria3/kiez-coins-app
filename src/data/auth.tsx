import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Platform } from 'react-native';
import type { AuthError, Session } from '@supabase/supabase-js';

import { refreshStoredSession, supabase } from '@kiezcoins/daten/lib/supabase';
import { rememberKnownEmail } from '../lib/knownEmails';
import { MAX_ACCOUNTS, readAccounts, removeAccount, subscribeAccounts, upsertAccount, type StoredAccount } from '../lib/accountVault';
import { leavePushOnThisDevice } from './push';
import { ensureOwnProfile, errorText, loadOwnProfile, saveOwnProfile } from './remote';
import { useStore } from './store';
import { readStartCache, saveCachedProfile } from './startCache';
import type { Profile } from './types';
import { t } from '@kiezcoins/sprache/texts';
import { antwortVon, grenzeAus, grenzeText } from './grenze';

/** Mindestlänge für Passwörter, gilt in Anmeldung und Konto */
export const MIN_PASSWORD = 8;

/** Konten ohne E-Mail haben intern eine erfundene Adresse unter dieser Domain (Edge Function `konto-ohne-mail`). */
const NO_EMAIL_DOMAIN = '@ohne-mail.kiezcoins.de';

/** true für die erfundene Adresse eines Kontos ohne E-Mail. Die App zeigt sie nie an. */
export const isHiddenEmail = (email: string | undefined | null) => !!email?.endsWith(NO_EMAIL_DOMAIN);

/** Echte Adresse des Kontos oder leer. */
export const visibleEmail = (email: string | undefined | null) => (email && !isHiddenEmail(email) ? email : '');

// Anmeldung per E-Mail-Code (sendCode/verifyCode, onboarding/email → onboarding/code). Supabase Auth
// verschickt die Codes über Brevo als registration.noreply@kiezcoins.de. Alternativ meldet sich die
// Nutzerin mit Passwort an. Das Passwort legt sie unter `account/password` fest oder ändert es dort;
// bei vergessenem Passwort meldet sie sich per Code an und legt dort ein neues fest.
// Nach dem Anmelden lädt die App Profil und Einstellungen aus den Tabellen `profiles` und
// `profile_settings` sowie alle Daten für den Feed. Änderungen am Profil werden zurückgeschrieben.

type Auth = {
  session: Session | null;
  /** true, bis die gespeicherte Sitzung vom Gerät gelesen ist */
  loading: boolean;
  /** Schickt einen Code an die Adresse. Mit `createUser` legt Supabase bei Bedarf ein Konto an. */
  sendCode: (email: string, createUser: boolean) => Promise<string | null>;
  /** Prüft den Code. Gibt eine Fehlermeldung zurück oder null. */
  verifyCode: (email: string, code: string) => Promise<string | null>;
  /** Neues Konto mit Passwort anlegen. Gibt eine Fehlermeldung zurück oder null. */
  signUpWithPassword: (email: string, password: string) => Promise<string | null>;
  /** Mit Passwort anmelden. Gibt eine Fehlermeldung zurück oder null. */
  signInWithPassword: (email: string, password: string) => Promise<string | null>;
  /** Mit Passwort anmelden und ohne Konto eins anlegen. Gibt eine Fehlermeldung zurück oder null. */
  signInOrUpWithPassword: (email: string, password: string) => Promise<string | null>;
  /**
   * Konto ohne E-Mail (Deckname und Passwort): Erst anmelden, gibt es zum Decknamen kein solches Konto,
   * eins anlegen. `copyTo` bekommt Deckname und Passwort einmal per Mail und wird nicht gespeichert.
   */
  signInOrUpWithHandle: (handle: string, password: string, copyTo: string) => Promise<HandleResult>;
  /**
   * Testkonto ohne Anmeldung (Daria, 27.10.2026): anonyme Anmeldung von Supabase. Beiträge tragen
   * die Marke „Testaccount“, nach 7 Tagen löscht die Datenbank das Konto. Gibt eine Fehlermeldung zurück oder null.
   */
  startTest: () => Promise<string | null>;
  /** true für ein Testkonto (anonym angemeldet). E-Mail nachtragen macht daraus ein echtes Konto. */
  isTest: boolean;
  /** true, wenn das Konto keine echte E-Mail-Adresse hat. */
  noEmail: boolean;
  /** true, wenn das Konto ein Passwort hat (Merker `has_password` in den Nutzer-Metadaten). */
  hasPassword: boolean;
  /** Passwort für das angemeldete Konto festlegen oder ändern. Gibt eine Fehlermeldung zurück oder null. */
  setPassword: (password: string) => Promise<string | null>;
  /** Schickt einen Code an die neue Adresse. Gibt eine Fehlermeldung zurück oder null. */
  requestEmailChange: (email: string) => Promise<string | null>;
  /** Prüft den Code der neuen Adresse und schließt den Wechsel ab. */
  confirmEmailChange: (email: string, code: string) => Promise<string | null>;
  /**
   * Meldet das aktive Konto auf diesem Gerät ab und entfernt es aus der Kontenliste. Gibt es weitere Konten,
   * wechselt die App zum zuletzt genutzten; dann ist das Ergebnis `true`.
   */
  signOut: () => Promise<boolean>;
  /** Konten auf diesem Gerät, das aktive zuerst (src/lib/accountVault.ts) */
  accounts: StoredAccount[];
  /** true, wenn noch ein Konto dazukommen darf: höchstens 5, nicht aus einem Testkonto heraus */
  canAddAccount: boolean;
  /** Zu einem gespeicherten Konto wechseln, ohne Passwort. Gibt eine Fehlermeldung zurück oder null. */
  switchAccount: (userId: string) => Promise<string | null>;
};

const SKIP_ONCE = 'skip-once';

/** Sitzung in die Kontenliste schreiben. Testkonten nicht: Sie verschwinden beim Abmelden ohnehin. */
function remember(next: Session, active: boolean) {
  if (next.user.is_anonymous) return;
  upsertAccount({
    userId: next.user.id,
    accessToken: next.access_token,
    refreshToken: next.refresh_token,
    expiresAt: next.expires_at,
    ...(active ? { usedAt: Date.now() } : {}),
  });
}

export type HandleResult = { error: string | null; created?: boolean; copySent?: boolean };

const AuthContext = createContext<Auth | null>(null);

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

export function AuthProvider({ children }: { children: ReactNode }) {
  const { profile, dispatch, load } = useStore();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  /** Zuletzt mit Supabase abgeglichener Stand, damit nicht jede Änderung doppelt geschrieben wird. */
  const lastSynced = useRef<string>('');
  /** Erst schreiben, wenn das Profil aus der Datenbank gelesen ist, sonst überschreibt der leere Startstand es. */
  const profileLoaded = useRef(false);
  /** Person, für die Profil und Feed schon geladen sind (oder gerade laden). */
  const appliedUserId = useRef<string | null>(null);
  /** true, sobald getSession die gespeicherte Sitzung übernommen hat. Vorher kümmert sich nur getSession ums Laden. */
  const started = useRef(false);
  /** Laden für eine Sitzung (im Effekt unten gesetzt), damit der Kontowechsel nach einem Fehler zurück kann */
  const applyRef = useRef<(next: Session | null) => Promise<void>>(async () => undefined);
  const [accounts, setAccounts] = useState<StoredAccount[]>([]);

  useEffect(() => {
    readAccounts().then(setAccounts);
    return subscribeAccounts(setAccounts);
  }, []);

  useEffect(() => {
    /**
     * Profil und Feed laden. `onReady` kommt, sobald die App etwas zeigen kann: mit gespeichertem Stand
     * sofort, sonst nach dem Profil. Der Feed lädt danach weiter und zeigt bis dahin seinen eigenen Ladezustand.
     */
    const apply = async (next: Session | null, onReady?: () => void) => {
      // Anderes Konto als bisher (Konto hinzugefügt oder gewechselt): Stand des alten Kontos zuerst leeren, sonst
      // mischen sich Profil und Feed beider Konten (2026-11-30)
      if (appliedUserId.current && next && appliedUserId.current !== next.user.id) {
        profileLoaded.current = false;
        lastSynced.current = '';
        dispatch({ type: 'signOut' });
      }
      setSession(next);
      appliedUserId.current = next?.user.id ?? null;
      profileLoaded.current = false;
      if (!next) return;
      const userId = next.user.id;
      remember(next, true);
      const cached = await readStartCache(userId);
      if (cached?.profile) {
        dispatch({ type: 'updateProfile', patch: cached.profile });
        if (cached.data) dispatch({ type: 'loaded', userId, data: cached.data, fromCache: true });
        // Nur mit fertigem Onboarding sofort starten. Sonst entscheidet der Start (src/app/index.tsx) nach einem
        // veralteten Stand und schickt Leute ins Onboarding zurück; dann lieber auf die Datenbank warten.
        if (cached.profile.onboarded) onReady?.();
      }
      // Profil und Feed gleichzeitig laden statt nacheinander
      const feed = load(userId);
      try {
        let fromDb = await loadOwnProfile(userId);
        // Kein Profil in der Datenbank (sollte der Trigger anlegen): nachholen, sonst speichert die App ins Leere.
        if (!fromDb) {
          await ensureOwnProfile().catch(() => undefined);
          fromDb = await loadOwnProfile(userId);
        }
        const patch: Partial<Profile> = { email: visibleEmail(next.user.email), ...fromDb };
        dispatch({ type: 'updateProfile', patch });
        lastSynced.current = SKIP_ONCE;
        if (fromDb) saveCachedProfile(userId, patch);
        if (fromDb?.handle && !next.user.is_anonymous) upsertAccount({ userId, name: fromDb.handle });
        if (!next.user.is_anonymous) rememberKnownEmail(next.user.email);
      } catch {
        // Ohne Verbindung bleibt der lokale Stand; der Feed zeigt dann „offline“.
      }
      profileLoaded.current = true;
      onReady?.();
      await feed;
    };

    applyRef.current = (next) => apply(next);

    supabase.auth.getSession().then(async ({ data }) => {
      started.current = true;
      await apply(data.session, () => setLoading(false));
      setLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      // Nur bei echten Wechseln neu laden, nicht bei jedem Token-Refresh.
      // Supabase empfiehlt, im Callback nichts abzuwarten, daher setTimeout.
      // Im Browser meldet Supabase bei jedem Zurückwechseln in den Tab erneut SIGNED_IN (auth-js
      // `_recoverAndRefresh`), z. B. nach Kamera, Fotoauswahl oder Teilen. Für dieselbe Person nicht neu
      // laden: Sonst setzt der gespeicherte Startstand den Feed zurück, und die App wirkt wie neu geladen.
      // Auch beim Start kommt SIGNED_IN für die gespeicherte Sitzung; die lädt getSession, sonst lädt alles doppelt.
      // Jede Sitzung einer anderen Person lädt, egal mit welchem Ereignis: Startet die App offline mit abgelaufenem
      // Token, kommt die Sitzung erst mit TOKEN_REFRESHED zurück, und ohne Laden blieben Profil und Feed leer.
      if (next && started.current && next.user.id !== appliedUserId.current) setTimeout(() => apply(next), 0);
      // Dieselbe Sitzung mit demselben Token behält ihr Objekt (Daria, 2026-11-13). Sonst liefen bei jedem
      // Zurückwechseln alle Effekte neu, die an `session` hängen, und Seiten luden ihre Daten neu.
      else setSession((prev) => (prev && next && prev.user.id === next.user.id && prev.access_token === next.access_token ? prev : next));
      // Jede neue Sitzung (auch die erneuerte) in die Kontenliste, sonst wäre beim Wechsel das Token veraltet
      if (next && started.current) remember(next, false);
      if (event === 'SIGNED_OUT') {
        // Auch wenn Supabase selbst abmeldet (Sitzung beendet): Das Konto verlässt die Liste
        if (appliedUserId.current) removeAccount(appliedUserId.current);
        appliedUserId.current = null;
        dispatch({ type: 'signOut' });
      }
    });
    return () => data.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Zu einem gespeicherten Konto wechseln (Daria, 2026-11-30). Erst erneuert ein eigener Client die gespeicherte
   * Sitzung; nur wenn das klappt, übernimmt die App sie. So bleibt man bei einem Fehler im aktuellen Konto.
   */
  const switchTo = useCallback(async (userId: string): Promise<string | null> => {
    const target = (await readAccounts()).find((a) => a.userId === userId);
    if (!target) return t('Dieses Konto ist auf diesem Gerät nicht mehr angemeldet.');
    if (userId === appliedUserId.current) return null;
    const { data, error } = await refreshStoredSession(target.refreshToken);
    if (error || !data.session) {
      // Sitzung beendet (z. B. Passwort geändert, anderswo abgemeldet): Konto verlässt die Liste, neu anmelden
      if (error && !/fetch|network/i.test(error.message)) {
        await removeAccount(userId);
        return t('Melde Dich bei {name} bitte neu an.', { name: target.name || t('diesem Konto') });
      }
      return t('Keine Verbindung. Prüfe Dein Internet und versuche es noch mal.');
    }
    await upsertAccount({
      userId,
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at,
      usedAt: Date.now(),
    });
    // Erst nichts mehr speichern, dann den Stand leeren: Sonst schriebe der Abgleich das leere Profil ins alte Konto
    profileLoaded.current = false;
    lastSynced.current = '';
    dispatch({ type: 'signOut' });
    const { error: setError } = await supabase.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
    if (setError) {
      // Zurück ins bisherige Konto
      appliedUserId.current = null;
      const { data: current } = await supabase.auth.getSession();
      await applyRef.current(current.session);
      return authErrorText(setError);
    }
    return null;
  }, [dispatch]);

  // Profiländerungen (Deckname, Ansprache, Kiez, Kodex, Push, Pause, Onboarding fertig) speichern.
  useEffect(() => {
    if (!session || !profileLoaded.current) return;
    const { email: _email, ...rest } = profile;
    const next = JSON.stringify(rest);
    if (lastSynced.current === SKIP_ONCE) {
      // Gerade aus der Datenbank gelesen, nichts zu speichern.
      lastSynced.current = next;
      return;
    }
    if (next === lastSynced.current) return;
    const timer = setTimeout(() => {
      lastSynced.current = next;
      saveOwnProfile(session.user.id, profile)
        // Startspeicher mitziehen, sonst startet die App beim nächsten Mal mit dem alten Profil (z. B. Onboarding offen)
        .then(() => saveCachedProfile(session.user.id, profile))
        .catch((error) => {
        lastSynced.current = ''; // beim nächsten Mal erneut versuchen
        // Ohne Netz still; sonst sagen, dass die Änderung nicht angekommen ist, mit Grund (Daria, 30.10.2026)
        if (!/fetch|network/i.test((error as Error)?.message ?? '')) Alert.alert(t('Profil nicht gespeichert'), errorText(error));
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [session, profile]);

  const value = useMemo<Auth>(
    () => ({
      session,
      loading,
      sendCode: async (email, createUser) => {
        // Im Browser führt der Link in der Mail zurück auf die Seite, auf der der Code angefordert wurde, etwa
        // app.kiezcoins.de/schaufenster, und nicht auf die Startseite (Prüfung Anmeldeweg für Geschäfte, 26.12.2026).
        // Steht die Adresse nicht in den erlaubten Weiterleitungen von Supabase, nimmt Supabase wie bisher die Startseite.
        const emailRedirectTo = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.href.split('#')[0] : undefined;
        const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: createUser, emailRedirectTo } });
        return error ? authErrorText(error) : null;
      },
      verifyCode: async (email, code) => {
        const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
        return error ? authErrorText(error) : null;
      },
      signUpWithPassword: async (email, password) => {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { has_password: true } } });
        if (error) return authErrorText(error);
        // Ohne Sitzung verlangt Supabase noch eine Bestätigungsmail („Confirm email“ ist an).
        if (!data.session) return 'Konto angelegt, aber noch nicht freigeschaltet. Schreibe uns bitte.';
        return null;
      },
      signInWithPassword: async (email, password) => {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) return authErrorText(error);
        // Ältere Passwort-Konten haben den Merker noch nicht.
        if (!data.user.user_metadata?.has_password) {
          await supabase.auth.updateUser({ data: { has_password: true } });
        }
        return null;
      },
      signInOrUpWithPassword: async (email, password) => {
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
      },
      signInOrUpWithHandle: async (handle, password, copyTo) => {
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
      },
      startTest: async () => {
        const { error } = await supabase.auth.signInAnonymously();
        if (!error) return null;
        if (error.code === 'anonymous_provider_disabled') return 'Testkonten sind gerade ausgeschaltet. Melde Dich bitte mit E-Mail an.';
        return authErrorText(error);
      },
      isTest: !!session?.user.is_anonymous,
      noEmail: isHiddenEmail(session?.user.email),
      hasPassword: !!session?.user.user_metadata?.has_password,
      setPassword: async (password) => {
        const { error } = await supabase.auth.updateUser({ password, data: { has_password: true } });
        return error ? authErrorText(error) : null;
      },
      requestEmailChange: async (email) => {
        const { error } = await supabase.auth.updateUser({ email });
        return error ? authErrorText(error) : null;
      },
      confirmEmailChange: async (email, code) => {
        const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email_change' });
        if (error) return authErrorText(error);
        dispatch({ type: 'updateProfile', patch: { email } });
        return null;
      },
      signOut: async () => {
        const userId = session?.user.id;
        // Push für dieses Konto auf diesem Gerät abmelden, solange die Sitzung noch gilt
        await leavePushOnThisDevice();
        if (userId) await removeAccount(userId);
        // Nur dieses Gerät abmelden. Klappt auch, wenn das Konto gerade gelöscht wurde.
        await supabase.auth.signOut({ scope: 'local' });
        dispatch({ type: 'signOut' });
        // Weitere Konten auf dem Gerät: zum zuletzt genutzten wechseln
        for (const other of await readAccounts()) {
          if (other.userId === userId) continue;
          if (!(await switchTo(other.userId))) return true;
        }
        return false;
      },
      accounts,
      canAddAccount: !session?.user.is_anonymous && accounts.length < MAX_ACCOUNTS,
      switchAccount: (userId) => switchTo(userId),
    }),
    [session, loading, dispatch, accounts, switchTo],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth muss innerhalb von <AuthProvider> verwendet werden');
  return auth;
}
