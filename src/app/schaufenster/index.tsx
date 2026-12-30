import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { Explanation, FieldGroup, KaterCard, Notice, QuestionHint, SettingsSections } from '@kiezcoins/ui/components/Content';
import { SwitchRow, TextField } from '@kiezcoins/ui/components/Form';
import { LoginForm, Standby, useLoginForm } from '@kiezcoins/ui/components/LoginForm';
import { NavigationBar } from '@kiezcoins/ui/components/NavigationBar';
import { NavList, NavRow } from '@kiezcoins/ui/components/Rows';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useSectionHeading } from '@kiezcoins/ui/components/SectionIndex';
import { Text } from '@kiezcoins/ui/components/T';
import { BusinessCard } from '../../components/showcase/BusinessCard';
import { ShowcaseSummary } from '../../components/showcase/ShowcaseSummary';
import { SeenBecause } from '../../components/showcase/SeenBecause';
import { TeamCards } from '../../components/showcase/TeamCards';
import { ShowcaseFunctions } from '../../components/showcase/ShowcaseFunctions';
import { ShowcaseSettingsRows, type SettingsArea } from '../../components/showcase/ShowcaseSettingsRows';
import { useAuth } from '../../data/auth';
import { CODE_RATE_LIMIT } from '@kiezcoins/daten/lib/signIn';
import { suggestKiez } from '@kiezcoins/daten/data/location';
import { isKnownEmail } from '../../lib/knownEmails';
import { loadOwnProfile } from '../../data/remote';
import { createShowcase, currentOwnShowcaseOf, handleFromShowcase, hasDigitalCard, myShowcases, showcasePublicLink, type Showcase } from '../../data/showcase';
import { useStore } from '../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { APP_NAME } from '@kiezcoins/sprache/appNames';
import { LEVEL_WORD, showcaseLevelText } from '../../data/privacy';
import { themed, color, radius, space, stroke, text } from '@kiezcoins/ui/theme/tokens';
import { useDesktop, usePageGutter } from '@kiezcoins/ui/theme/layout';
import { xHeightTop } from '@kiezcoins/ui/theme/fontMetrics';
import { useLook } from '@kiezcoins/ui/theme/look';
import { useSettingsWidth } from '@kiezcoins/ui/components/desktopColumns';

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/**
 * Pfeil zurück: Aus der App (z. B. „Dein Konto › Schaufenster“) zurück dorthin. Ohne Verlauf (Neuladen, Look-Wechsel,
 * direkter Link) führt er zu Dein Konto; vorher fehlte er dann ganz und man kam nicht heraus (Daria, 01.12.2026).
 */
function useBack() {
  const router = useRouter();
  return () => {
    if (router.canGoBack()) router.back();
    else router.replace('/account');
  };
}

/**
 * Route `schaufenster` (kiezcoins.de/schaufenster, Daria, 2026-11-10): Läden, Vereine und Clubs legen ihr Schaufenster
 * an und pflegen es, ohne den Umweg über die Social App. Dabei entsteht ein normales KiezCoins-Konto; die Seite führt
 * nur nicht durch Deckname, Kiez und Feed. Anmelden wie in der App: Code per E-Mail oder Passwort.
 * Das Schaufenster gehört intern zu einer Gruppe, die beim Anlegen mit entsteht.
 */
export default function ShowcaseHub() {
  useLook();
  useSettingsWidth();
  const back = useBack();
  const { session } = useAuth();
  const [consented, setConsented] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    if (!session) return setConsented(undefined);
    loadOwnProfile(session.user.id).then(
      (p) => setConsented(!!p?.termsAcceptedAt),
      () => setConsented(false),
    );
  }, [session]);

  // Pfeil zurück in die App, wenn es einen Verlauf gibt (z. B. „Dein Konto › Schaufenster“). Der eigene Kopf
  // ersetzt die NavigationBar, deshalb fehlte der Pfeil bisher ganz (Daria, 2026-11-10).
  // Sobald es ein Schaufenster gibt, ist sein Name der Titel. „Schaufenster“ (nicht „Dein“, es gehört zur Gruppe, Daria, 2026-11-12) steht dann aus der App in Inter in
  // der Kopfzeile neben dem Pfeil, wie auf der Seite des Schaufensters selbst (Daria, 2026-11-11). Den Pfeil gibt es
  // auch ohne Verlauf (Daria, 01.12.2026). Ohne Schaufenster (Anmelden, Zustimmung, Anlegen) bleibt es groß.
  const gutter = usePageGutter();
  const { wideNav } = useDesktop();
  // Ab 1200 px benennt die rechte Spalte über den Abschnitten, was die Seite ist (Daria, 01.12.2026)
  const makeHeader = (compact: boolean) =>
    compact ? (
      <NavigationBar title="Schaufenster" variant="back" onLeadingPress={back} asideTitle="Schaufenster verwalten" />
    ) : (
      <View>
        <NavigationBar title="" variant="back" onLeadingPress={back} />
        {/* Am Desktop mit den Kleinbuchstaben auf Zeile 2 (Maria, 2026-12-21, UX_UI_Regeln „Ausrichten“): Die Kopfzeile
            endet dort, wo ein Titel im Rang `pageTitle` beginnt (NavigationBar `barWide`), der Rang `display` rückt um
            den Unterschied der x-Höhen nach. */}
        <View style={[styles.header, { paddingHorizontal: gutter }, wideNav && { paddingTop: stroke.thin + xHeightTop(text.pageTitle) - xHeightTop(text.display) }]}>
          <Text style={styles.headline}>Schaufenster</Text>
        </View>
      </View>
    );
  const header = makeHeader(false);

  if (!session) return <Login header={header} />;
  if (consented === undefined) {
    return (
      <SubScreen title="Schaufenster" navigation="back" onLeadingPress={back} header={header}>
        <ActivityIndicator color={color.text.secondary} />
      </SubScreen>
    );
  }
  if (!consented) return <Consent header={header} onDone={() => setConsented(true)} />;
  return <Mine header={header} compactHeader={makeHeader(true)} />;
}

// ---------- Anmelden ----------

/** Adresse, an die eben ein Code ging (nur im Browser, für diesen Tab, eine Stunde wie der Code selbst) */
const PENDING_KEY = 'schaufenster-code-an';
const PENDING_MS = 60 * 60 * 1000;
function readPendingCode(): string | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(PENDING_KEY) ?? 'null') as { email: string; at: number } | null;
    return saved && Date.now() - saved.at < PENDING_MS ? saved.email : null;
  } catch {
    return null;
  }
}
function clearPendingCode() {
  try {
    if (typeof window !== 'undefined') window.sessionStorage?.removeItem(PENDING_KEY);
  } catch {}
}
function rememberPendingCode(email: string) {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(PENDING_KEY, JSON.stringify({ email, at: Date.now() }));
  } catch {}
}

function Login({ header }: { header: React.ReactNode }) {
  const back = useBack();
  const router = useRouter();
  const { sendCode, verifyCode, signInOrUpWithPassword } = useAuth();
  // Angeforderter Code übersteht ein Neuladen der Seite, etwa wenn der Browser in Instagram nach dem Wechsel zur
  // Mail-App neu lädt (Prüfung Anmeldeweg für Geschäfte, 26.12.2026)
  const pending = readPendingCode();
  const [email, setEmail] = useState(pending ?? '');
  const [mode, setMode] = useState<'email' | 'code' | 'password'>(pending ? 'code' : 'email');
  // Hat sich mit dieser Adresse auf diesem Gerät schon jemand angemeldet, heißt der Knopf „Anmelden“, sonst
  // „Registrieren“ (Maria, 26.12.2026). Der Code selbst ist derselbe.
  const [known, setKnown] = useState(false);
  useEffect(() => {
    let current = true;
    if (!isEmail(email)) return setKnown(false);
    isKnownEmail(email).then((k) => current && setKnown(k));
    return () => {
      current = false;
    };
  }, [email]);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const address = email.trim().toLowerCase();

  const run = async (action: () => Promise<string | null>, next?: () => void) => {
    setBusy(true);
    setError(undefined);
    const failure = await action();
    setBusy(false);
    if (failure) setError(failure);
    else next?.();
  };
  const passwordReady = isEmail(email) && password.length >= 8;
  // Passwort über ein echtes Formular abschicken, damit Passwort-Manager es anbieten und speichern (02.12.2026)
  const form = useLoginForm(() => {
    if (busy || !passwordReady) return;
    run(() => signInOrUpWithPassword(address, password));
  });

  // Hauptknopf direkt über „Mit Passwort anmelden“ statt unten in der Leiste (Maria, 26.12.2026)
  const primary =
    mode === 'email' ? (
      <Button
        label={known ? 'Anmeldecode per Mail' : 'Registrierungscode per Mail'}
        busy={busy}
        disabled={!isEmail(email)}
        onPress={async () => {
          setBusy(true);
          setError(undefined);
          const failure = await sendCode(address, true);
          setBusy(false);
          // Zweiter Versuch innerhalb einer Minute: Supabase sendet keinen neuen Code, der letzte gilt weiter.
          // Also trotzdem das Codefeld zeigen, sonst kommt niemand mit dem Code aus der ersten Mail weiter.
          if (failure && failure !== CODE_RATE_LIMIT) return setError(failure);
          if (failure) setError(t('Der Code aus der letzten E-Mail gilt noch. Einen neuen Code sendet das System frühestens in einer Minute.'));
          rememberPendingCode(address);
          setMode('code');
        }}
      />
    ) : mode === 'code' ? (
      <Button label="Anmelden" busy={busy} disabled={code.length < 6} onPress={() => run(() => verifyCode(address, code), clearPendingCode)} />
    ) : (
      <Button label="Anmelden" busy={busy} disabled={!passwordReady} onPress={form.submit} />
    );

  return (
    <SubScreen
      title="Schaufenster"
      navigation="back"
      onLeadingPress={back}
      header={header}
    >
      {/* Begrüßung auf der Einrichtungsseite (Maria, 26.12.2026: „eine freundliche Begrüßung mit dem Kater … ein
          Element, das nur an wenigen Stellen in der App auftaucht“) */}
      <KaterCard title="Schön, dass Du da bist!">In drei Minuten steht Dein Schaufenster: erst der Code per E-Mail, dann Name und Kiez.</KaterCard>
      <Explanation
        question="Was ist ein Schaufenster?"
        answer="Eine kleine Webseite für Deinen Laden, Verein oder Club im Kiez. Kostenlos, mit Posts und Terminen."
      />
      <LoginForm form={form}>
      <TextField
        label="E-Mail"
        nativeID="email"
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          // Andere Adresse nach dem Code: zurück zu „Code per E-Mail“, sonst gäbe es für sie keinen Weg zum Code
          if (mode === 'code') setMode('email');
        }}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        // „username“: So ordnen Passwort-Manager die Adresse dem Passwort zu
        autoComplete="username"
        textContentType="username"
        placeholder="hallo@kiezblick.de"
        onSubmitEditing={() => (mode === 'password' ? form.submit() : undefined)}
      />
      {mode === 'code' ? (
        // Eingefügter Code mit Leerzeichen oder Text drumherum: Es zählen nur die Ziffern. Kein maxLength,
        // das schneidet beim Einfügen ab, bevor gesäubert wird (01.12.2026).
        <TextField
          label="Code aus der E-Mail"
          nativeID="one-time-code"
          value={code}
          onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 8))}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
        />
      ) : null}
      {/* Eigenes Passwortfeld, immer im Formular, sichtbar nur auf dem Passwort-Weg; füllt ein Manager es aus, wechselt die Seite dorthin */}
      <Standby active={mode === 'password'}>
        <TextField
          label="Passwort"
          nativeID="password"
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            if (mode !== 'password' && v) setMode('password');
          }}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          focusable={mode === 'password'}
          onSubmitEditing={() => form.submit()}
          helperText="Mindestens 8 Zeichen. Ohne Konto legt KiezCoins eins an."
        />
      </Standby>
      </LoginForm>
      {/* Datenschutzhinweis bei der Erhebung (Art. 13 DSGVO): Mit der E-Mail entsteht schon das Konto (Rechtsprüfung 11.11.2026) */}
      <Text style={styles.meta}>Ohne Konto legt KiezCoins beim Anmelden eins an. Wie KiezCoins Deine Daten verarbeitet, steht in der Datenschutzerklärung.</Text>
      <Pressable accessibilityRole="link" onPress={() => router.push('/legal/datenschutz')} hitSlop={8}>
        <Text style={styles.link}>Datenschutz lesen</Text>
      </Pressable>
      {error ? <Notice variant="warning" message={error} /> : null}
      {primary}
      {mode === 'password' ? (
        <Button label="Doch lieber Code per E-Mail" variant="ghost" onPress={() => setMode('email')} />
      ) : (
        <Button label="Mit Passwort anmelden" variant="ghost" onPress={() => setMode('password')} />
      )}
      <QuestionHint
        question="Brauche ich die KiezCoins App?"
        answer="Du kannst Dein Schaufenster direkt hier pflegen. Andere Menschen finden Dich über Suchmaschinen."
      />
      <QuestionHint
        question="Ich will die App vielleicht doch nutzen – wie kann ich beitreten?"
        answer={t('Mit der Registrierung fürs Schaufenster entsteht automatisch ein Account – Deine Persona in {social}. Du kannst Dich mit denselben Zugangsdaten in der App einloggen und mit anderen Nutzer:innen interagieren.', { social: APP_NAME.social })}
      />
    </SubScreen>
  );
}

// ---------- Zustimmung ----------

function Consent({ header, onDone }: { header: React.ReactNode; onDone: () => void }) {
  const back = useBack();
  const router = useRouter();
  const { dispatch } = useStore();
  const [age, setAge] = useState(false);
  const [terms, setTerms] = useState(false);
  const [rules, setRules] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  return (
    <SubScreen
      title="Schaufenster"
      navigation="back"
      onLeadingPress={back}
      header={header}
      actions={
        <Button
          label="Zustimmen und weiter"
          disabled={!(age && terms && rules && privacy)}
          onPress={() => {
            const now = new Date().toISOString();
            // Wie im Onboarding (onboarding/features); das Profil speichert die Zeitstempel
            dispatch({ type: 'updateProfile', patch: { ageConfirmedAt: now, termsAcceptedAt: now, privacyAcceptedAt: now } });
            onDone();
          }}
        />
      }
    >
      <Notice message="Noch das Kleingedruckte." />
      <SwitchRow required label="Ich bin mindestens 18 Jahre alt" value={age} onValueChange={setAge} />
      <SwitchRow
        required
        label="Ich akzeptiere die Nutzungsbedingungen für die Testphase"
        description="Bedingungen lesen"
        onDescriptionPress={() => router.push('/legal/bedingungen')}
        value={terms}
        onValueChange={setTerms}
      />
      <SwitchRow
        required
        label="Ich halte mich an die Community-Regeln"
        description="Regeln lesen"
        onDescriptionPress={() => router.push('/legal/regeln')}
        value={rules}
        onValueChange={setRules}
      />
      <SwitchRow
        required
        label="Ich habe die Datenschutzerklärung gelesen"
        description="Datenschutz lesen"
        onDescriptionPress={() => router.push('/legal/datenschutz')}
        value={privacy}
        onValueChange={setPrivacy}
      />
    </SubScreen>
  );
}

// ---------- Eigene Schaufenster ----------

function Mine({ header, compactHeader }: { header: React.ReactNode; compactHeader: React.ReactNode }) {
  const back = useBack();
  const router = useRouter();
  const { signOut } = useAuth();
  const { currentUserId, groupApi, dispatch, profile } = useStore();
  const [list, setList] = useState<Showcase[] | undefined>(undefined);
  // Bei mehreren eigenen steht eins auf einmal hier: das in „Deine Schaufenster“ gewählte (rememberOwnShowcase).
  // Gewechselt wird über die Liste, nicht mehr hier (Daria, 02.12.2026).
  const [name, setName] = useState('');
  const [kiez, setKiez] = useState('');
  // Kiez freiwillig mit Hinweis (Maria, 26.12.2026): Posten aus dem eigenen Schaufenster geht auch ohne eigenen Kiez
  // (Migration 20261226000100), im Kiez-Feed erscheint ohne Kiez aber nichts. Die Kartensuche schlägt Stadtteil mit
  // Postleitzahl vor, wie er im Profil steht.
  const [kiezSuggestion, setKiezSuggestion] = useState<string | null>(null);
  useEffect(() => {
    const typed = kiez.trim();
    if (typed.length < 3) return setKiezSuggestion(null);
    let current = true;
    const timer = setTimeout(() => {
      suggestKiez(typed).then((found) => current && setKiezSuggestion(found));
    }, 800);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [kiez]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // Schaufenster, bei dem jemand auf das ausgegraute „Schaufenster im Web“ getippt hat
  const [webHint, setWebHint] = useState<string | null>(null);
  // Gruppe aus einem gescheiterten Versuch; ein zweiter Versuch legt keine weitere Gruppe an
  const groupRef = useRef<string | null>(null);

  const reload = useCallback(() => {
    // Liefert das Laden zurück, damit holdInView nach dem neuen Layout ausgleichen kann
    return currentUserId ? myShowcases(currentUserId).then(setList, () => setList([])) : undefined;
  }, [currentUserId]);
  // Ohne Rückgabe: useFocusEffect nimmt nur eine Aufräum-Funktion an, keine Promise
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  const openSettings = (s: Showcase, area: SettingsArea) =>
    router.push({ pathname: '/schaufenster/[id]/einstellungen', params: { id: s.id, bereich: area } });

  const create = async () => {
    setBusy(true);
    setFailed(null);
    try {
      // Deckname = Name des Schaufensters; auch im Store, sonst überschreibt das nächste Speichern des Profils ihn.
      // Zuerst, denn eine Gruppe anlegen geht nur mit Decknamen (create_group: „Leg zuerst Deinen Decknamen fest.“).
      const handle = await handleFromShowcase(currentUserId, name, kiez.trim() || undefined);
      if (!handle) throw new Error(t('Diesen Namen nutzt schon jemand bei KiezCoins. Probier einen anderen, zum Beispiel mit Deinem Kiez dahinter.'));
      // Eigener Kiez = Kiez des Schaufensters, wenn noch keiner festgelegt ist. Ohne eigenen Kiez lehnt die Datenbank
      // Posts ab (is_active_member), und dieser Weg überspringt das Onboarding (Prüfung 26.12.2026: erster Post scheiterte).
      dispatch({ type: 'updateProfile', patch: profile.kiez || !kiez.trim() ? { handle } : { handle, kiez: kiez.trim() } });
      // Jedes Schaufenster gehört zu einer Gruppe; die Person ist ihre Gründer:in. Die Gruppe ist das Team des
      // Schaufensters und steht von Anfang an unter den Gruppen (Daria, 2026-12-01)
      const groupId = groupRef.current ?? (await groupApi.create(name.trim(), { forShowcase: true }));
      groupRef.current = groupId;
      // Anmeldeweg für Geschäfte: öffentlich, bei Google auffindbar, Adresse, Mail und Telefon sichtbar (Maria, 26.12.2026)
      const id = await createShowcase(groupId, name.trim(), kiez.trim() || undefined, { forBusiness: true });
      groupRef.current = null;
      router.push({ pathname: '/schaufenster/[id]/bearbeiten', params: { id, von: 'schaufenster' } });
    } catch (error) {
      setFailed((error as Error).message);
    } finally {
      setBusy(false);
    }
  };


  // Nur wer die Seite direkt über kiezcoins.de/schaufenster öffnet (ohne Verlauf), braucht den Weg in die App und
  // das Abmelden, z. B. am Rechner im Laden. Aus der App heraus hätte „Abmelden“ die ganze App abgemeldet
  // (Daria, 2026-11-12: „Wieso Log Out?“).
  // Am Desktop stehen die beiden wie jede Aktion in einer Reihe an der linken Linie (ActionBar), beim Anlegen direkt
  // hinter dem Haupt-Button statt zwischen Formular und Knopf (Daria, 01.12.2026). Am Handy bleiben sie im Inhalt,
  // damit die feste Leiste unten nur den Haupt-Button trägt.
  const { desktop } = useDesktop();
  const links = router.canGoBack() ? null : (
    <>
      <Button label="Zur KiezCoins App" variant="ghost" onPress={() => router.push('/')} />
      <Button label="Abmelden" variant="ghost" onPress={() => signOut()} />
    </>
  );
  // Aus „Deine Schaufenster“: „Neues Schaufenster anlegen“ zeigt das Formular, auch wenn es schon eines gibt
  const neu = useLocalSearchParams<{ neu?: string }>().neu === '1';
  const footer = links ? <View style={[styles.footer, desktop && styles.footerDesk]}>{links}</View> : null;

  if (list === undefined) {
    return (
      <SubScreen title="Schaufenster" navigation="back" onLeadingPress={back} header={header}>
        <ActivityIndicator color={color.text.secondary} />
      </SubScreen>
    );
  }

  if (!list.length || neu) {
    return (
      <SubScreen
        title={neu ? 'Neues Schaufenster' : 'Schaufenster'}
        navigation="back"
        onLeadingPress={back}
        header={header}
        actions={
          <>
            <Button label="Schaufenster anlegen" busy={busy} disabled={!name.trim()} onPress={create} />
            {desktop ? links : null}
          </>
        }
      >
        {neu && list.length ? (
          // Einstieg von der Webseite mit Konto (Maria, 26.12.2026): „Du hast schon ein Schaufenster, bearbeite …“
          <>
            <KaterCard title="Schön, dass Du wieder da bist!">
              {list.length === 1
                ? t('Du hast schon ein Schaufenster: {name}. Hier geht es zum Bearbeiten, darunter kannst Du ein neues anlegen.', { name: list[0].name })
                : t('Du hast schon {n} Schaufenster. Hier geht es zum Bearbeiten, darunter kannst Du ein neues anlegen.', { n: list.length })}
            </KaterCard>
            <NavList>
              {list.map((s) => (
                <NavRow
                  key={s.id}
                  label={t('{name} bearbeiten', { name: s.name })}
                  onPress={() =>
                    s.founder
                      ? router.push({ pathname: '/schaufenster/[id]/bearbeiten', params: { id: s.id } })
                      : router.push({ pathname: '/schaufenster/[id]', params: { id: s.id } })
                  }
                />
              ))}
            </NavList>
          </>
        ) : null}
        <Notice message="Wie heißt Dein Laden, Verein oder Club?" />
        <TextField label="Name" required value={name} onChangeText={setName} maxLength={40} placeholder="Café Kiezblick" />
        <TextField
          label="Kiez"
          value={kiez}
          onChangeText={setKiez}
          maxLength={80}
          placeholder="Connewitz oder 04277"
          helperText={
            kiez.trim()
              ? 'Stadtteil oder Postleitzahl. Die Kartensuche ergänzt den Rest.'
              : 'Trag bitte Deinen Kiez ein, Postleitzahl oder Stadtteil, damit Deine Posts im Kiez zu sehen sind.'
          }
        />
        {kiezSuggestion && kiezSuggestion !== kiez.trim() ? (
          <Notice
            message={t('Meinst Du {kiez}?', { kiez: kiezSuggestion })}
            action={{ label: t('Übernehmen'), onPress: () => setKiez(kiezSuggestion) }}
          />
        ) : null}
        <Text style={styles.meta}>Bilder, Adresse, Öffnungszeiten und Links ergänzt Du im nächsten Schritt.</Text>
        {failed ? <Notice variant="warning" message={failed} /> : null}
        {desktop ? null : footer}
      </SubScreen>
    );
  }

  return (
    <SubScreen title="Schaufenster" navigation="back" onLeadingPress={back} header={compactHeader}>
      {[currentOwnShowcaseOf(list) ?? list[0]].map((s) => (
        <View key={s.id} style={styles.showcase}>
          {/* Der Name ist der eigentliche Titel: groß, in der Display-Schrift (Daria, 2026-11-11) */}
          <ShowcaseName name={s.name} />
          {/* Hinweis der Krabbe unter dem Namen, siehe ShowcaseHints */}
          <ShowcaseHints showcase={s} />
          {s.cover ? <Image source={s.cover} style={styles.cover} contentFit="cover" /> : null}
          {!s.switches.online ? <Notice variant="warning" message="Dieses Schaufenster ist offline." /> : null}
          {/* Reihenfolge (Daria, 2026-11-23): zuerst Posten, dann die Seite selbst mit „Inhalte bearbeiten“, die
              digitale Visitenkarte, darunter die Statistik (eingeklappt, seit 2026-11-28), die Druckbare Visitenkarte,
              Funktionen und Einstellungen. Abschnitte wie auf allen Einstellungsseiten (SettingsSections, 2026-12-02). */}
          <SettingsSections>
          {s.switches.posten ? (
            <FieldGroup heading label="Posten">
              {/* Beide Knöpfe legen etwas Neues an, beide tragen das Plus (Daria, 01.12.2026: „Logik :)))“) */}
              <View style={styles.list}>
                <Button label="Post erstellen" icon="plus" onPress={() => router.push({ pathname: '/schaufenster/[id]/post', params: { id: s.id } })} />
                <Button label="Termin erstellen" variant="secondary" icon="plus" onPress={() => router.push({ pathname: '/schaufenster/[id]/termin', params: { id: s.id } })} />
              </View>
            </FieldGroup>
          ) : null}
          <FieldGroup heading label="Deine Seite">
            {/* Zwei Ansichten: in der App wie ein KiezCoins-Mitglied, im Web wie jede Besucher:in unter kiezcoins.de/s/….
                Der Pfeil zeigt, wohin es geht: `chevron-right` bleibt in der
                App, `external` öffnet den Browser (2026-11-23). Die Webseite gibt es nur öffentlich und online. */}
            {/* Liste mit Trennlinien wie „So sehen Dich andere“ auf der Kontoseite statt einzelner Knöpfe (Daria, 2026-11-28) */}
            <NavList>
              {/* Nur Texte und Bilder; Einstellungen stehen unten (2026-11-23) */}
              {s.founder ? (
                <NavRow label="Inhalte bearbeiten" onPress={() => router.push({ pathname: '/schaufenster/[id]/bearbeiten', params: { id: s.id } })} />
              ) : null}
              <NavRow label="Schaufenster in der App" onPress={() => router.push({ pathname: '/schaufenster/[id]', params: { id: s.id } })} />
              <NavRow
                label="Schaufenster im Web"
                iconEnd="external"
                muted={!canShare(s)}
                // Mit ?als=team: Die Seite zeigt dem Team einen Hinweis und blendet auf der Digitalen Visitenkarte aus, was nur
                // für andere gedacht ist (Daria, 2026-11-23). Die Seite nimmt die Kennung gleich wieder aus der Adresse.
                onPress={() => (canShare(s) ? Linking.openURL(`${showcasePublicLink(s.slug)}?als=team`) : setWebHint(s.id))}
              />
            </NavList>
            {webHint === s.id ? (
              <Notice
                message={
                  s.switches.online
                    ? 'Im Web erscheint Dein Schaufenster erst, wenn unten unter „Funktionen“ die Sichtbarkeit „Demokratisch“ gewählt ist.'
                    : 'Solange Dein Schaufenster offline ist, gibt es keine Webseite dazu.'
                }
                onClose={() => setWebHint(null)}
              />
            ) : null}
          </FieldGroup>
          {/* Digitale Visitenkarte: dieselbe Komponente wie unter schaufenster/[id]/visitenkarte, mit Adresse, Mail und
              allen Knöpfen fürs Team (Daria, 2026-11-23: „Still not the same component“). Nur bei „Alle“ und online,
              sonst gibt es die Seite im Web nicht. */}
          {hasDigitalCard(s) ? (
            <FieldGroup heading label="Digitale Visitenkarte">
              <BusinessCard showcase={s} viewer="team" origin="manage" notice={<SeenBecause showcase={s} role={s.founder ? 'founder' : 'team'} />} />
            </FieldGroup>
          ) : null}
          {/* Eigene Karten im Team (Daria, 01.12.2026): verwalten hier, nicht in der Ansicht der Karte */}
          {canShare(s) && currentUserId ? <TeamCards showcaseId={s.id} userId={currentUserId} founder={!!s.founder} /> : null}
          {/* Statistik unter der Digitalen Visitenkarte (Daria, 2026-11-28), in beiden Looks gleich */}
          <ShowcaseSummary showcaseId={s.id} />
          {/* Druckbare Visitenkarte (2026-11-23): eigener Abschnitt und eigener Bildschirm, damit sie nicht mit dem
              Weitergeben der digitalen Karte verwechselt wird. Auch am Handy. Der QR-Code darauf führt zur digitalen
              Karte, deshalb wie sie nur bei „Alle“ und online. */}
          {hasDigitalCard(s) ? (
            <FieldGroup heading label="Druckbare Visitenkarte">
              <View style={styles.list}>
                <Explanation
                  question="Wozu die Druckbare Visitenkarte?"
                  answer="Zum Ausdrucken und Verteilen: eine Karte aus Papier im Format 85 × 55 mm. Der QR-Code darauf öffnet Eure Digitale Visitenkarte."
                />
                <NavList>
                  <NavRow label="Druckbare Visitenkarte (PDF)" onPress={() => router.push({ pathname: '/schaufenster/[id]/druck', params: { id: s.id } })} />
                </NavList>
              </View>
            </FieldGroup>
          ) : null}
          {s.founder ? (
            <>
              <ShowcaseFunctions showcase={s} onOpenInvite={() => openSettings(s, 'sichtbarkeit')} onChanged={reload} />
              <ShowcaseSettingsRows showcase={s} onOpen={(area) => openSettings(s, area)} onDeleted={reload} />
            </>
          ) : null}
          </SettingsSections>
        </View>
      ))}
      {footer}
    </SubScreen>
  );
}

const canShare = (s: Showcase) => s.visibility === 'public' && s.switches.online;

/**
 * Name des Schaufensters. Bei mehreren eigenen Schaufenstern steht er auch in „Auf dieser Seite“ über seinen
 * Abschnitten, sonst stünde dort dieselbe Folge zweimal (Daria, 01.12.2026).
 */
function ShowcaseName({ name }: { name: string }) {
  // Nur ein Schaufenster auf einmal, deshalb kein Eintrag im Inhaltsverzeichnis
  const ref = useSectionHeading(name, false, true);
  // Am Desktop ist der Name der Seitentitel und steht wie jeder Titel mit seinen Kleinbuchstaben auf Zeile 2
  // (Maria, 2026-12-21, UX_UI_Regeln „Ausrichten“). Dieselbe Rechnung wie im PageHead, nur im Rang `display`.
  const { wideNav } = useDesktop();
  return (
    <Text ref={ref} style={[styles.showcaseName, wideNav && { marginTop: -space[16] + xHeightTop(text.pageTitle) - xHeightTop(text.display) }]} accessibilityRole="header" noTranslate>
      {name}
    </Text>
  );
}

/** Geschlossene Hinweise bleiben zu, auf diesem Gerät (AsyncStorage) */
function useClosedHint(key: string): [boolean | undefined, () => void] {
  const [closed, setClosed] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    AsyncStorage.getItem(key).then(
      (v) => setClosed(v === '1'),
      () => setClosed(false),
    );
  }, [key]);
  const close = useCallback(() => {
    setClosed(true);
    AsyncStorage.setItem(key, '1').catch(() => {});
  }, [key]);
  return [closed, close];
}

/**
 * Hinweis der Krabbe oben (Daria, 2026-11-18): lässt sich schließen und bleibt zu. Erklärt, was hier passiert, je nach
 * Status, denn ohne „Für alle sichtbar“ oder offline erscheint im Web nichts. Der Satz nennt die Einstellung, damit klar
 * ist, dass „alle sehen es“ an ihr hängt (Daria, 2026-11-17). Geschlossen gilt je Status: Ändert sich die
 * Sichtbarkeit, erklärt die Krabbe die neue Lage wieder.
 */
function ShowcaseHints({ showcase: s }: { showcase: Showcase }) {
  const status = !s.switches.online ? 'offline' : s.visibility;
  const { allGroups } = useStore();
  const groupName = allGroups.find((g) => g.id === s.groupId)?.name ?? s.name;
  const [statusClosed, closeStatus] = useClosedHint(`schaufenster-hinweis-${s.id}-${status === 'invite' ? 'invited' : status}`);
  if (statusClosed !== false) return null;
  return (
    <Notice
      message={
        status === 'offline'
          ? 'Hier pflegst Du Deine Seite. Sie ist gerade offline, deshalb sieht nur Deine Gruppe, was Du postest.'
          : // Stufe mit ihrem Wort, Erklärung aus data/privacy.ts mit dem Namen der Gruppe (Daria, 07.12.2026)
            t('Hier pflegst Du Deine Seite. Sie steht auf „{level}“.', { level: t(LEVEL_WORD[status]) }) + ' ' + showcaseLevelText(status, groupName, t)
      }
      onClose={closeStatus}
    />
  );
}

const styles = themed(() => StyleSheet.create({
  header: { paddingTop: space[16], paddingBottom: space[8] },
  headline: { ...text.display, color: color.text.primary },
  // Abstände wie auf den anderen Seiten (Inhalt hat gap 16), Daria 2026-11-11
  showcase: { gap: space[16] },
  showcaseName: { ...text.display, color: color.text.primary, marginBottom: space[8] },
  meta: { ...text.caption, color: color.text.secondary },
  link: { ...text.caption, color: color.text.primary, textDecorationLine: 'underline' },
  cover: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md },
  list: { gap: space[8] },
  footer: { gap: space[8], marginTop: space[16] },
  // Wie ActionBar am Desktop: eine Reihe, Abstand wie dort; die Beschriftung des ersten Links steht auf der linken Linie
  footerDesk: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[12], marginTop: space[24], marginLeft: -space[12] },
}));
