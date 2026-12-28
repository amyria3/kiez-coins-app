import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import {
  BOOKING_PATTERN,
  loadBookingUrl,
  loadContactVeiled,
  loadFriendRequestsSwitch,
  loadPaymentLinks,
  loadShowcaseFunctions,
  setBookingUrl,
  setContactVeiled,
  setFriendRequestsSwitch,
  setPaymentLinks,
  setShowcaseCard,
  setShowcaseFunction,
  loadOutsideFollowers,
  setShowcaseVisibility,
  VISIBILITY_LABELS,
  type Showcase,
  type ShowcaseFunctions as Functions,
  type PaymentLink,
  type Visibility,
} from '../../data/showcase';
import { paymentLinkProblem } from '../../data/paymentLinks.mjs';
import { searchWarning, SHOWCASE_LEVEL_TEXT, type PrivateField } from '../../data/privacy';
import { t } from '@kiezcoins/sprache/texts';
import { useFeature } from '../../data/unlock';
import { themed, space } from '@kiezcoins/ui/theme/tokens';
import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, Notice, QuestionHint } from '@kiezcoins/ui/components/Content';
import { ChoiceRow, RadioGroup, RadioOption, SwitchRow, TextField } from '@kiezcoins/ui/components/Form';
import { holdInView } from '@kiezcoins/ui/components/Nudge';
import { SetupSteps } from '@kiezcoins/ui/components/SetupSteps';
import { PaymentLinksEditor, type PaymentDraft } from './PaymentLinksEditor';
import { rememberContactVeiled } from './useContactVeiled';

/**
 * Einrichtung der Online-Buchung als Anleitung wie beim Weiterposten (Daria, 2026-11-24: „inkonsistent zu unserem
 * Layout für Features, und das letztere war besser“): Frage, Umfang mit „Ja, los!“, Schritte mit „Verstanden, weiter“,
 * zuletzt Feld und Knopf. Vorher standen Feld und Knopf oben und die Erklärung zugeklappt darunter, also in der
 * umgekehrten Reihenfolge der Arbeit. Den Link hat man erst nach den Schritten.
 */
const BOOKING_QUESTION = 'Wie richte ich die Online-Buchung ein?';
const BOOKING_INTRO =
  'Das geht in 2 Schritten. Du brauchst dafür ein kostenloses Konto bei Cal.com oder einem anderen Buchungsdienst. Möchtest Du jetzt loslegen?';
const BOOKING_STEPS = [
  '1. Lege auf cal.com/signup ein kostenloses Konto an. Dort legst Du fest, wann man bei Dir Termine buchen kann.',
  '2. Kopiere den Link zu Deiner Buchungsseite, zum Beispiel https://cal.com/kiezblick, und trage ihn unten ein.',
];

/**
 * Zahlungslinks unter „Funktionen“ wie die Online-Buchung (Daria, 2026-11-24: Der Zahlungslink soll bei den Funktionen
 * auftauchen). Vorher standen die Felder unter „Inhalte bearbeiten“ ganz unten, dort hat sie niemand gefunden.
 */
const PAYMENT_QUESTION = 'Wie bekomme ich einen Zahlungslink?';
const PAYMENT_INTRO =
  'Das geht in 2 Schritten. Du brauchst dafür ein Konto bei Stripe, SumUp oder PayPal. Möchtest Du jetzt loslegen?';
const PAYMENT_STEPS = [
  '1. Erstelle bei Stripe, SumUp oder PayPal einen Zahlungslink, zum Beispiel für einen Gutschein, einen Kurs oder eine Spende.',
  '2. Kopiere den Link und trage ihn unten mit Titel und Betrag ein. Das Geld geht direkt an Dich, die Gebühr je Zahlung berechnet der Anbieter.',
];

const toDrafts = (links: PaymentLink[]): PaymentDraft[] => links.map((p) => ({ title: p.title, amount: p.amount ?? '', url: p.url }));
/** Gleicher Inhalt wie gespeichert? Leere Zeilen zählen nicht */
const sameLinks = (drafts: PaymentDraft[], saved: PaymentLink[]) =>
  JSON.stringify(drafts.filter((d) => d.title.trim() || d.url.trim() || d.amount.trim()).map((d) => [d.title.trim(), d.amount.trim(), d.url.trim()])) ===
  JSON.stringify(saved.map((p) => [p.title, p.amount ?? '', p.url]));

/** Kostenloses Unternehmensprofil bei Google anlegen (Google Business Profile) */
const GOOGLE_PROFILE_URL = 'https://business.google.com/create';
/** Auf diesem Gerät gemerkt: Online-Buchung bewusst ausgeschaltet, solange kein Link gespeichert ist */

/**
 * „Funktionen“ auf der Seite „Schaufenster“ (Daria, 2026-11-23): alles, was sich an- und ausschalten lässt, als
 * Schalter, der sofort speichert. Regel (UX/UI-Regeln › Schalter): Was es nur mit eingeschaltetem Schalter gibt, steht
 * darunter und erscheint erst, wenn er an ist (SwitchRow `children`).
 * - „Für alle sichtbar, auch im Web“ (visibility): an zeigt darunter „Bei Google und anderen Suchmaschinen finden lassen“ und „Kalender-Abo“, die
 *   nur mit einer Seite im Web wirken; aus zeigt den Weg zur Einladung.
 * - „Online-Buchung“: an zeigt das Feld für den Buchungslink mit Frage. Ohne Link ist der Schalter an (nichts ist von
 *   Anfang an aus); bewusst ausgeschaltet merkt sich das Gerät, mit Link entfernt Ausschalten den Link.
 * - „Bezahlen“ (2026-11-24): wie die Online-Buchung. An zeigt die Zahlungslinks mit Frage und Anleitung; ohne Link ist
 *   der Schalter erst an, wenn die Einrichtung offen ist. Ausschalten entfernt alle Links, die Felder bleiben bis zum
 *   Verlassen der Seite stehen. Nur mit Funktion `schaufenster_bezahlen`.
 * - „Freundschaftsanfragen über das Schaufenster“.
 * Liefert die Datenbank einen Wert nicht, fehlt der jeweilige Schalter.
 */
/** Stufen in der Reihenfolge der Auswahl (Daria, 02.12.2026, S4) */
const LEVELS: Visibility[] = ['public', 'invite', 'hidden'];
/** Was die gewählte Stufe heißt, unter der Auswahl */
const LEVEL_TEXT = SHOWCASE_LEVEL_TEXT;

export function ShowcaseFunctions({ showcase: s, onOpenInvite, onChanged }: { showcase: Showcase; onOpenInvite: () => void; onChanged: () => unknown }) {
  const [visibility, setVisibility] = useState<Visibility>(s.visibility);
  const [fn, setFn] = useState<Functions | null | undefined>(undefined);
  const [friends, setFriends] = useState<boolean | undefined>(undefined);
  // Buchungslink: gespeichert (null = keiner), Entwurf im Feld, Einrichtung offen
  const [booking, setBooking] = useState<string | null | undefined>(undefined);
  const [draft, setDraft] = useState('');
  const [bookingSetup, setBookingSetup] = useState(false);
  const [savingBooking, setSavingBooking] = useState(false);
  // Zahlungslinks: gespeichert (undefined = Spalte fehlt), Entwürfe in den Feldern, Einrichtung offen
  const paymentsAllowed = useFeature('schaufenster_bezahlen');
  const [payments, setPayments] = useState<PaymentLink[] | undefined>(undefined);
  const [paymentDrafts, setPaymentDrafts] = useState<PaymentDraft[]>([]);
  const [paymentSetup, setPaymentSetup] = useState(false);
  const [savingPayments, setSavingPayments] = useState(false);
  const [failed, setFailed] = useState(false);
  // Adresse, Mail und Telefon verschwommen (Migration 20261227000100); undefined ohne Spalte: dann kein Schalter
  const [veiled, setVeiled] = useState<boolean | undefined>(undefined);
  // Digitale Visitenkarte an (Migration 20261201001000); undefined ohne Wert: dann kein Schalter
  const [card, setCard] = useState<boolean | undefined>(s.switches.karte);
  const visibilityRow = useRef<View>(null);
  const online = s.switches.online;

  useEffect(() => setVisibility(s.visibility), [s.visibility]);
  useEffect(() => setCard(s.switches.karte), [s.switches.karte]);
  useFocusEffect(
    useCallback(() => {
      loadShowcaseFunctions(s.id).then(setFn, () => setFn(null));
      loadFriendRequestsSwitch(s.id).then(setFriends, () => setFriends(undefined));
      loadContactVeiled(s.id).then(setVeiled, () => setVeiled(undefined));
      loadBookingUrl(s.id).then(
        (url) => {
          setBooking(url);
          setDraft(url ?? '');
        },
        () => setBooking(undefined),
      );
      loadPaymentLinks(s.id).then(
        (links) => {
          setPayments(links);
          setPaymentDrafts(links?.length ? toDrafts(links) : [{ title: '', amount: '', url: '' }]);
        },
        () => setPayments(undefined),
      );
      // Wer die Seite verlässt, ohne den Link zu speichern, findet den Schalter wieder aus (wie beim Weiterposten)
      setBookingSetup(false);
      setPaymentSetup(false);
    }, [s.id]),
  );

  /** Sofort speichern, bei einem Fehler zurückdrehen und Bescheid sagen */
  const attempt = async (apply: () => void, undo: () => void, save: () => Promise<boolean>) => {
    setFailed(false);
    apply();
    if (!(await save())) {
      undo();
      setFailed(true);
      return false;
    }
    return true;
  };
  // Stufe wechseln (Daria, 02.12.2026, S4). Weg von „Demokratisch“ fragt die Seite erst, ob die bisherigen
  // Follower:innen mitkommen (X2), aber nur, wenn es welche außerhalb der Gruppe gibt.
  const [pending, setPending] = useState<{ next: Visibility; count: number } | null>(null);
  const [levelError, setLevelError] = useState<string | null>(null);
  const [confirmPublic, setConfirmPublic] = useState(false);
  const applyVisibility = async (next: Visibility, keep: boolean) => {
    const before = visibility;
    setPending(null);
    setLevelError(null);
    setVisibility(next);
    try {
      await setShowcaseVisibility(s, next, keep);
    } catch (error) {
      setVisibility(before);
      setLevelError((error as Error).message);
      return;
    }
    // Danach erscheinen oder verschwinden Abschnitte; die Zeile bleibt unter dem Finger (Daria, 2026-11-25)
    holdInView(visibilityRow.current, onChanged);
  };
  const changeVisibility = async (next: Visibility) => {
    if (visibility === 'public') {
      const count = await loadOutsideFollowers(s.id);
      if (count > 0) return setPending({ next, count });
    }
    applyVisibility(next, true);
  };
  const sensitiveFields = [
    ['address', s.address],
    ['email', s.email],
    ['phone', s.phone],
  ] as const;
  // Angaben, die mit „Demokratisch“ ins Web kämen: vorhanden und nicht ausgeblendet (Satz aus data/privacy.ts)
  const publicContact: PrivateField[] = sensitiveFields
    .filter(([field, value]) => !!value?.trim() && (!s.cardReady || !s.cardOnly.includes(field)))
    .map(([field]) => field);
  const hasPublicContactToReview = publicContact.length > 0;
  const chooseVisibility = (next: Visibility) => {
    if (next === visibility) return;
    if (next === 'public' && hasPublicContactToReview) {
      setConfirmPublic(true);
      return;
    }
    changeVisibility(next);
  };
  const toggle = (key: keyof Functions, on: boolean) =>
    fn && attempt(() => setFn({ ...fn, [key]: on }), () => setFn((cur) => (cur ? { ...cur, [key]: !on } : cur)), () => setShowcaseFunction(s.id, key, on));
  // Karte an oder aus: danach lädt die Seite neu, damit die Abschnitte zur Visitenkarte erscheinen oder verschwinden
  const toggleCard = async (on: boolean) => {
    if (await attempt(() => setCard(on), () => setCard(!on), () => setShowcaseCard(s.id, on))) onChanged();
  };
  const toggleFriends = (on: boolean) => attempt(() => setFriends(on), () => setFriends(!on), () => setFriendRequestsSwitch(s.id, on));
  const toggleVeiled = async (on: boolean) => {
    if (await attempt(() => setVeiled(on), () => setVeiled(!on), () => setContactVeiled(s.id, on))) rememberContactVeiled(s.id, on);
  };
  // Ein Schalter mit Einrichtung ist erst an, wenn sie fertig ist (Daria, 2026-11-24, wie beim Weiterposten).
  // Einschalten öffnet die Einrichtung, Ausschalten schließt sie.
  const toggleBooking = async (on: boolean) => {
    setBookingSetup(on);
    // Ausschalten mit Link entfernt den Link; der Entwurf im Feld bleibt, falls sie gleich wieder einschaltet
    if (!on && booking) await attempt(() => setBooking(null), () => setBooking(booking), () => setBookingUrl(s.id, null));
  };
  const saveBooking = async () => {
    setSavingBooking(true);
    const url = draft.trim();
    await attempt(() => setBooking(url || null), () => setBooking(booking), () => setBookingUrl(s.id, url || null));
    setSavingBooking(false);
  };

  const togglePayments = async (on: boolean) => {
    setPaymentSetup(on);
    if (!on && payments?.length) await attempt(() => setPayments([]), () => setPayments(payments), () => setPaymentLinks(s.id, []));
  };
  const savePayments = async () => {
    setSavingPayments(true);
    const next = paymentDrafts
      .filter((d) => d.title.trim() && d.url.trim())
      .map((d) => ({ title: d.title.trim(), url: d.url.trim(), ...(d.amount.trim() ? { amount: d.amount.trim() } : {}) }));
    if (await attempt(() => setPayments(next), () => setPayments(payments), () => setPaymentLinks(s.id, next))) {
      setPaymentDrafts(next.length ? toDrafts(next) : [{ title: '', amount: '', url: '' }]);
    }
    setSavingPayments(false);
  };
  const paymentsOk = paymentDrafts.every((d) => paymentLinkProblem(d) === null);
  const paymentsOn = !!payments?.length || paymentSetup;
  const paymentsChanged = payments !== undefined && !sameLinks(paymentDrafts, payments);
  const paymentFields = (
    <>
      <PaymentLinksEditor value={paymentDrafts} onChange={setPaymentDrafts} />
      {paymentsChanged ? <Button label="Zahlungslinks speichern" busy={savingPayments} disabled={!paymentsOk} onPress={savePayments} /> : null}
    </>
  );

  const draftOk = !draft.trim() || BOOKING_PATTERN.test(draft.trim());
  const bookingOn = !!booking || bookingSetup;
  const bookingField = (
    <>
      <TextField
        label="Buchungslink"
        value={draft}
        onChangeText={setDraft}
        maxLength={300}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        placeholder="https://cal.com/kiezblick"
        error={draftOk ? undefined : 'Der Link beginnt mit https://'}
      />
      {draft.trim() !== (booking ?? '') ? (
        <Button label="Buchungslink speichern" busy={savingBooking} disabled={!draftOk} onPress={saveBooking} />
      ) : null}
    </>
  );

  // Was nur bei „Demokratisch“ gilt, hängt unter dieser Stufe (RadioOption `children`)
  const publicRows = fn ? (
    <>
      <SwitchRow
        label="Bei Google und anderen Suchmaschinen finden lassen"
        description={
          !online
            ? 'Geht nur, solange Dein Schaufenster online ist.'
            : fn.searchListing
              ? 'Google und andere Suchmaschinen nehmen Deine Seite auf.'
              : 'Suchmaschinen nehmen Deine Seite nicht auf. Wer den Link hat, sieht sie trotzdem.'
        }
        value={fn.searchListing}
        onValueChange={(on) => toggle('searchListing', on)}
        disabled={!online}
      >
        <QuestionHint
          question="Wie finden mich andere Menschen bei Google Maps?"
          answer="Google liest Deine Seite im Web: Name, Adresse, Karte, Öffnungszeiten und Termine. Für Google Maps legst Du kostenlos ein Unternehmensprofil an und trägst dort den Link zu Deiner Seite als Website ein. Google prüft den Eintrag, das dauert einige Tage."
          then={<Button label="Bei Google Maps eintragen" variant="secondary" iconEnd="external" onPress={() => Linking.openURL(GOOGLE_PROFILE_URL)} />}
        />
      </SwitchRow>
      <SwitchRow
        label="Kalender-Abo"
        description={
          !online
            ? 'Geht nur, solange Dein Schaufenster online ist.'
            : fn.calendarFeed
              ? 'Deine Kundschaft abonniert Deine Termine. Neue erscheinen von selbst in ihrem Kalender.'
              : 'Auf Deiner Seite gibt es kein Kalender-Abo.'
        }
        value={fn.calendarFeed}
        onValueChange={(on) => toggle('calendarFeed', on)}
        disabled={!online}
      >
        <QuestionHint
          question="Wie funktioniert das Kalender-Abo?"
          answer="Auf Deiner Seite im Web steht bei den Terminen „Kalender abonnieren“. Wer abonniert, bekommt jeden neuen Termin von selbst in den eigenen Kalender. Schaltest Du das Abo aus, verschwindet der Knopf, und auch bestehende Abos bekommen keine neuen Termine mehr."
        />
      </SwitchRow>
      {/* Digitale Visitenkarte an oder aus (Daria, 2026-12-01: „Nicht jede Gruppe braucht eine digitale
          Visitenkarte“). Wie Google und Kalender-Abo nur bei „Demokratisch“, sonst gibt es keine Karte. */}
      {card !== undefined ? <ShowcaseCardSwitch isPublic online={online} value={card} onValueChange={toggleCard} /> : null}
    </>
  ) : null;

  // Abschnitt aus Blöcken (FieldGroup `blocks`, Daria, 02.12.2026): jede Einstellung mit allem, was an ihr hängt,
  // zwischen den Blöcken eine Linie
  return (
    <View style={styles.list}>
      <FieldGroup heading blocks label="Funktionen">
        <View ref={visibilityRow} collapsable={false} style={styles.list}>
          {/* Stufen als Radiobutton-Gruppe mit Erklärsatz (Daria, 02.12.2026: „eher Radiobuttongruppe“) statt Dropdown
              mit Beschreibung darunter */}
          <ChoiceRow
            label="Sichtbarkeit"
            choice={
              <RadioGroup>
                {LEVELS.map((v) => (
                  <RadioOption key={v} label={VISIBILITY_LABELS[v]} description={LEVEL_TEXT[v]} selected={v === visibility} onPress={() => chooseVisibility(v)}>
                    {pending ? null : v === 'public' ? publicRows : <Button label="Menschen einladen" variant="secondary" icon="friends" onPress={onOpenInvite} />}
                  </RadioOption>
                ))}
              </RadioGroup>
            }
          />
          {/* X2 (Daria, 02.12.2026): beim Wechsel weg von „Demokratisch“ die Frage, ob die bisherigen Follower:innen mitkommen.
              Die Frage nennt die neue Stufe, weil die Auswahl darüber bis zur Antwort die alte zeigt (02.12.2026). */}
          {pending ? (
            <View style={styles.list}>
              <Notice
                message={t('Wechsel auf „{level}“: Bisherige Follower:innen mitnehmen? {n} folgen Euch, ohne in der Gruppe zu sein. Nimmst Du sie mit, folgen sie weiter und sehen alles wie bisher. Sonst folgen sie nicht mehr und können neu anfragen.', { n: pending.count, level: VISIBILITY_LABELS[pending.next] })}
              />
              <Button label="Mitnehmen" onPress={() => applyVisibility(pending.next, true)} />
              <Button label="Nicht mitnehmen" variant="secondary" onPress={() => applyVisibility(pending.next, false)} />
              <Button label="Abbrechen" variant="ghost" onPress={() => setPending(null)} />
            </View>
          ) : null}
          {confirmPublic ? (
            <View style={styles.list}>
              <Notice
                variant="warning"
                message={t('Mit „Demokratisch“ wird Dein Schaufenster öffentlich.') + ' ' + searchWarning(publicContact, 'web', t, s.slug)}
              />
              <Button
                label="Schaufenster mit diesen Angaben veröffentlichen"
                onPress={() => {
                  setConfirmPublic(false);
                  changeVisibility('public');
                }}
              />
              <Button label="Abbrechen" variant="secondary" onPress={() => setConfirmPublic(false)} />
            </View>
          ) : null}
          {levelError ? <Notice variant="warning" message={levelError} onClose={() => setLevelError(null)} /> : null}
        </View>

        {booking !== undefined ? (
          <SwitchRow
            label="Online-Buchung"
            // Lampe, weil es erst einer Einrichtung bedarf (Maria, 20.12.2026); ohne Link erst bei eingeschaltetem Schalter
            lamp={booking ? { lit: true, label: 'Eingerichtet' } : bookingOn ? { lit: false, label: 'Noch nicht eingerichtet' } : undefined}
            description={
              !bookingOn
                ? 'Auf Deiner Seite gibt es keinen Knopf zum Buchen.'
                : booking
                  ? 'Auf Deiner Seite steht „Termin buchen“.'
                  : 'Trage Deinen Buchungslink ein. Danach steht auf Deiner Seite „Termin buchen“.'
            }
            value={bookingOn}
            onValueChange={toggleBooking}
          >
            {booking ? (
              // Eingerichtet: Feld mit dem gespeicherten Link, Speichern erst nach einer Änderung
              bookingField
            ) : (
              <SetupSteps question={BOOKING_QUESTION} intro={BOOKING_INTRO} steps={BOOKING_STEPS}>
                {bookingField}
              </SetupSteps>
            )}
          </SwitchRow>
        ) : null}

        {payments !== undefined && paymentsAllowed ? (
          <SwitchRow
            label="Bezahlen"
            lamp={payments.length ? { lit: true, label: 'Eingerichtet' } : paymentsOn ? { lit: false, label: 'Noch nicht eingerichtet' } : undefined}
            description={
              !paymentsOn
                ? 'Auf Deiner Seite gibt es keinen Knopf zum Bezahlen.'
                : payments.length
                  ? 'Auf Deiner Seite steht bei jedem Zahlungslink „Bezahlen“.'
                  : 'Trage Deinen Zahlungslink ein. Danach steht auf Deiner Seite „Bezahlen“.'
            }
            value={paymentsOn}
            onValueChange={togglePayments}
          >
            {payments.length ? (
              paymentFields
            ) : (
              <SetupSteps question={PAYMENT_QUESTION} intro={PAYMENT_INTRO} steps={PAYMENT_STEPS}>
                {paymentFields}
              </SetupSteps>
            )}
          </SwitchRow>
        ) : null}

        {friends !== undefined ? (
          <SwitchRow
            label="Freundschaftsanfragen über das Schaufenster"
            description={
              friends
                ? 'Wer Deine Seite oder Digitale Visitenkarte öffnet, kann Dir mit einem Fingertipp eine Freundschaftsanfrage senden.'
                : 'Auf Deiner Seite erscheint kein Knopf zum Anfreunden.'
            }
            value={friends}
            onValueChange={toggleFriends}
          >
            <QuestionHint
              question="Was passiert bei einer Freundschaftsanfrage?"
              answer="Die Anfrage kommt in der App bei Dir an. Du entscheidest, ob Du sie annimmst. Erst dann seid Ihr in KiezCoins befreundet."
            />
          </SwitchRow>
        ) : null}

        {/* Maria Arkadieff, 26.12.2026: „Wir müssen die Möglichkeit geben, diesen Schutz auszuschalten und das für
            Kleinstbetriebe per default ausmachen“. Der Anmeldeweg für Geschäfte legt das Schaufenster mit „aus“ an. */}
        {veiled !== undefined ? (
          <SwitchRow
            label="Adresse, Mail und Telefon verschwommen zeigen"
            description={
              veiled
                ? 'Auf Deiner Seite und Deiner Digitalen Visitenkarte stehen sie verschwommen da. Ein Tipp zeigt und kopiert sie. So lesen Programme, die Kontaktdaten sammeln, sie nicht so leicht mit.'
                : 'Adresse, Mail und Telefon stehen gut lesbar da, wie bei einem Laden üblich.'
            }
            value={veiled}
            onValueChange={toggleVeiled}
          />
        ) : null}
      </FieldGroup>
      {failed ? <Notice variant="warning" message="Nicht gespeichert. Das liegt bei uns, nicht an Dir." onClose={() => setFailed(false)} /> : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  list: { gap: space[12] },
}));

/**
 * Schalter „Digitale Visitenkarte“ (Migration 20261201001000). Eine Stelle für Schaufenster › Funktionen und die
 * Gruppeneinstellungen (Daria, 2026-12-02: „dass ich die, die schon da sind, schalten kann“). Eine Karte gibt es nur mit
 * „Für alle sichtbar, auch im Web“ und online; sonst steht der Schalter ausgegraut mit dem Grund da.
 */
export function ShowcaseCardSwitch({ isPublic, online, value, onValueChange }: { isPublic: boolean; online: boolean; value: boolean; onValueChange: (on: boolean) => void }) {
  return (
    <SwitchRow
      label="Digitale Visitenkarte"
      description={
        !isPublic
          ? 'Geht nur, wenn Dein Schaufenster für alle sichtbar ist, auch im Web.'
          : !online
            ? 'Geht nur, solange Dein Schaufenster online ist.'
            : value
              ? 'Im Kopf Deines Schaufensters steht „Digitale Visitenkarte“. Die Karte gibt es in der App und im Web, auch für Dein Team.'
              : 'Keine Digitale Visitenkarte, weder in der App noch im Web. Links und QR-Codes zur Karte führen auf Deine Seite und gelten wieder, sobald Du sie einschaltest.'
      }
      value={isPublic && value}
      onValueChange={onValueChange}
      disabled={!isPublic || !online}
    />
  );
}
