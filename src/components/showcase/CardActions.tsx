import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';

import { CARD_ACTION_LABELS, cardActionTemplate, cardFan, type CardOrigin, type CardViewer } from '../../data/cardActions.mjs';
import { visibleEmail } from '../../data/auth';
import { WEB_APP_URL } from '../../data/groups';
import { cardLinks, createCardShareToken, privateCardLinks, sendCardMail, sendPersonCardMail, type PersonMailResult, type Showcase } from '../../data/showcase';
import { countShowcaseVisit, sendContactToShowcase, type ContactResult } from '../../data/showcaseCard';
import { loadCardToPass } from '../../data/teamCards';
import { withDeviceParam } from '../../data/cardLink';
import { useStore } from '../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { letzteGrenzeText } from '@kiezcoins/daten/lib/grenze';
import { contactCardForViewer, showcaseVcard } from '../../data/vcard.mjs';
import { contactFileName, contactVcard } from '../../lib/contactCard';
import { saveVcard } from '../../lib/saveVcard';
import { copyText, shareLink } from '@kiezcoins/ui/lib/share';
import { shareVcard } from '../../lib/shareVcard';
import { themed, color, space, text, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { usePageGutter } from '@kiezcoins/ui/theme/layout';
import { TAB_BAR_HEIGHT, tabBarBottom, useTabBarWidth } from '../TabBar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fan, type FanPanel } from '@kiezcoins/ui/components/Fan';
import { Button } from '@kiezcoins/ui/components/Button';
import { Notice, QuestionHint } from '@kiezcoins/ui/components/Content';
import { CheckOption, EMAIL_FIELD, NAME_FIELD, PHONE_FIELD, TextField } from '@kiezcoins/ui/components/Form';
import { InviteQr } from '../InviteQr';
import { scrollIntoView } from '@kiezcoins/ui/components/Nudge';
import { CardMailButton, useRepeatCheck } from '../ShowcaseShare';
import { PlaceField } from './PlaceField';
import { Text } from '@kiezcoins/ui/components/T';

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

type Panel = 'saveContact' | 'message' | 'addContact' | 'qr' | 'mail' | 'mailSelf';

export type CardActionsProps = {
  showcase: Showcase;
  viewer: CardViewer;
  origin: CardOrigin;
  canBefriend?: boolean;
  following?: boolean;
  /** Folgen und Anfreunden laufen gerade */
  busy?: boolean;
  onFollow?: () => void;
  onBefriend?: () => void;
  onShowcase?: () => void;
};

/**
 * Fächer der Digitalen Visitenkarte am Handy in der App (Daria, 01.12.2026: „Ich sollte hier unten diesen einen Button
 * sehen, dann aber fächern alle anderen auf, und unter diesem fixiert ist die normale Nav der App“). Welche Knöpfe in
 * welcher Reihenfolge, sagt `cardFan` in data/cardActions.mjs. Zwei Teile teilen sich einen Stand:
 * - `useCardFan`: offen oder zu, welche Option aufgeklappt ist, „Link kopiert“.
 * - `CardFanBar`: der feste Knopf über der unteren Leiste und die aufgefächerten Optionen darüber (in `tabBar`).
 * - `CardFanInline`: Ist eine Option gewählt, fügt sich der Fan unter der Karte in die Seite ein: Kasten der Option
 *   mit ihrer Aufschrift, darunter der Hauptknopf; der feste Knopf ist so lange weg (Daria, 02.12.2026: „die Option
 *   selbst erscheint in einem anderen Layer, das ist doof“, „ursprünglich überlagert der Button den Screen, fügt sich
 *   dann aber auf Tap ein“). Vorher stand die Option im Inhalt und der feste Knopf lag über ihr.
 */
export type CardFanState = {
  open: boolean;
  setOpen: (open: boolean) => void;
  panel: Panel | null;
  setPanel: (panel: Panel | null) => void;
  copied: boolean;
  setCopied: (copied: boolean) => void;
};

/** Zustand des Fans; zu als Ausgangszustand, überall (Daria, 02.12.2026) */
export function useCardFan(): CardFanState {
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [copied, setCopied] = useState(false);
  return { open, setOpen, panel, setPanel, copied, setCopied };
}

/**
 * Fester Knopf über der unteren Leiste (Daria, 02.12.2026: „Button und Menu gleich hoch und gleich breit und ein
 * bisschen näher zusammen“): so hoch wie die Leiste und so breit wie sie gemessen ist, 8 darüber. Knopf und Leiste
 * stehen damit als ein Block. Die aufgefächerten Knöpfe haben dieselben Maße.
 */
const DOCK_GAP = space[8];
/** Platz unter dem Inhalt für den festen Knopf über der Leiste */
export const CARD_FAN_SPACE = TAB_BAR_HEIGHT + DOCK_GAP;

type FanProps = CardActionsProps & { fan: CardFanState };

/** Knöpfe des Fächers und was sie tun, für den festen Fan und den in der Seite gleich */
function useCardFanItems({ fan, showcase: s, viewer, origin, canBefriend, following, busy, onFollow, onBefriend, onShowcase }: FanProps) {
  const hasContactMail = isEmail(s.email ?? '') || !!s.contactMail;
  // Personenkarte (2026-12-01): ohne die Mails mit der Karte, die kennen die Person noch nicht. Ausnahme seit
  // 2026-12-03 (Daria): Die eigene Karte geht per Mail raus, mit Nachricht und Kopie an sich selbst (PersonMailForm).
  const blocked = (id: string) => !!s.person && (id === 'addContact' || id === 'mailSelf' || (id === 'mail' && viewer !== 'team'));
  const { main, items } = cardFan({ viewer, origin, hasContactMail, canBefriend, following, standalone: !!s.standalone });
  const list = items.filter((id) => !blocked(id));
  const cardName = s.person ? s.person.name : s.name;
  // Personenkarte nur per Link (Maria, 09.12.2026): Wer sie ansieht, gibt den Link weiter, mit dem er sie geöffnet hat
  const linksForShare = async () => {
    const links = viewer === 'team' ? privateCardLinks(s, await createCardShareToken(s)) : cardLinks(s);
    if (!links) throw new Error(t('Diese Digitale Visitenkarte lässt sich nur mit ihrem Link weitergeben.'));
    return links;
  };
  const label = (id: (typeof list)[number]) =>
    id === 'shareApps'
      ? t(CARD_ACTION_LABELS.shareApps)
      : id === 'mail' && s.person
        ? t(CARD_ACTION_LABELS.mailPerson)
        : t(cardActionTemplate(id, { viewer, origin, onRequest: s.frameOnly }), { name: s.name });
  // Ruhige Rückmeldung wie bei „Link kopieren“: Der Hauptknopf zeigt kurz „Link kopiert“ (2026-12-28)
  const showCopied = () => {
    fan.setCopied(true);
    setTimeout(() => fan.setCopied(false), 1500);
  };
  // Eigene Texte (aus der App oder der Datenbank) zeigen, Meldungen des Browsers oder des Netzes nicht
  const reason = (error: unknown, fallback: string) =>
    error instanceof Error && !(error instanceof TypeError) && !(typeof DOMException !== 'undefined' && error instanceof DOMException) ? error.message : fallback;
  const share = async () => {
    try {
      const current = await linksForShare();
      await shareLink({ title: t('Digitale Visitenkarte von {name}', { name: cardName }), text: t('Digitale Visitenkarte von {name}', { name: cardName }), url: current.link }, { onCopied: showCopied });
    } catch (error) {
      Alert.alert(t('Teilen nicht möglich'), reason(error, t('Der private Link konnte nicht erstellt werden.')));
    }
  };
  const run = (id: (typeof list)[number] | typeof main) => {
    switch (id) {
      case 'share':
        return share();
      case 'shareApps':
        // Apps erhalten eine echte Kontaktdatei. Bei Teamansicht prüft der Server beim Erstellen des Links, ob die
        // Person Eigentümer:in der Karte ist. Personenkarte: In der Datei steht nur der Link zur Digitalen Visitenkarte
        // (dauerhaft, 2 Stunden alles, Maria, 09.12.2026), den die eigene Karte neu bekommt und den Gäste schon haben.
        // Andere geben die Karte ohne ausgeblendete Angaben weiter, auch wenn sie selbst gerade alles sehen (Maria,
        // 09.12.2026: „das sollte die Karte OHNE die ausgeblendeten Daten weitergeben, also wie der abgelaufene Link“).
        return (async () => {
          try {
            const token = viewer === 'team' ? await createCardShareToken(s) : '';
            const card = viewer === 'team' ? contactCardForViewer(s, true) : await loadCardToPass(s);
            const safeLink = { ...card, cardKey: undefined, card_key: undefined, person: card.person ? { ...card.person, cardKey: token || card.person.cardKey } : undefined };
            const result = await shareVcard(
              showcaseVcard(safeLink),
              `${s.person ? `${s.person.slug}-` : ''}${cardName.replace(/[^a-zA-Z0-9._-]/g, '-')}.vcf`,
              t('Digitale Visitenkarte von {name}', { name: cardName }),
            );
            // Browser ohne Teilen-Menü für Dateien (Firefox, Chrome am Mac): Der Link zur Karte geht stattdessen in
            // die Zwischenablage, mit demselben Schlüssel wie in der Datei (Maria, 28.12.2026: „smoother machen“)
            if (result === 'unavailable' && Platform.OS === 'web') {
              const link = viewer === 'team' ? privateCardLinks(s, token).link : (await linksForShare()).link;
              if (await copyText(link)) showCopied();
              else Alert.alert(t('Teilen geht hier nicht'), t('Dein Browser kann weder teilen noch kopieren.'));
            }
          } catch (error) {
            Alert.alert(t('Teilen nicht möglich'), reason(error, t('Die Kontaktdatei konnte nicht geteilt werden.')));
          }
        })();
      case 'copyLink':
        linksForShare()
          .then((current) => copyText(current.link))
          .then((ok) => (ok ? showCopied() : Alert.alert(t('Link nicht kopiert'), t('Dein Browser lässt das Kopieren nicht zu.'))))
          .catch((error) => Alert.alert(t('Link nicht verfügbar'), reason(error, t('Der private Link konnte nicht erstellt werden.'))));
        return;
      case 'saveContact':
        // In der App öffnet die Kontaktdatei vom Server, mit der Kennung des Geräts (dieselben Angaben wie die Karte)
        if (Platform.OS !== 'web')
          return void linksForShare()
            .then(async (current) => Linking.openURL(await withDeviceParam(current.vcf, s.person?.cardKey ?? s.cardKey)))
            .catch(() => {});
        return fan.setPanel('saveContact');
      case 'follow':
        return onFollow?.();
      case 'befriend':
        return onBefriend?.();
      case 'showcase':
        return onShowcase?.();
      default:
        return fan.setPanel(id);
    }
  };
  return {
    label: fan.copied ? t('Link kopiert') : label(main),
    // Nur ein Knopf (Personenkarte für andere, Maria Arkadieff, 2026-12-09): Er öffnet seine Option selbst
    onToggle: () =>
      fan.copied ? undefined : !list.length ? (fan.panel ? fan.setPanel(null) : run(main)) : fan.panel ? (fan.setPanel(null), fan.setOpen(true)) : fan.setOpen(!fan.open),
    items: list.map((id) => ({
      key: id,
      label: label(id),
      busy: busy && (id === 'follow' || id === 'befriend'),
      onPress: () => {
        fan.setOpen(false);
        run(id);
      },
    })),
  };
}

export function CardFanBar(props: FanProps) {
  const { fan } = props;
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { label, onToggle, items } = useCardFanItems(props);
  const barWidth = useTabBarWidth();
  // Ausnahme zur Flex-Regel: Der Fan schwebt fest über der Nav, sein Container ist das Fenster selbst
  const { width } = useWindowDimensions();
  const bottom = tabBarBottom(insets.bottom) + TAB_BAR_HEIGHT + DOCK_GAP;
  // Ohne gemessene Leiste (z. B. bevor sie steht) über die Breite der Seite wie bisher
  const place = barWidth > 0 ? { left: 0, right: 0, alignItems: 'center' as const } : { left: gutter, right: gutter };
  // Mit gewählter Option steht der Fan in der Seite (CardFanInline)
  if (fan.panel) return null;
  return (
    <>
      {fan.open ? <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} accessibilityLabel={t('Optionen schließen')} onPress={() => fan.setOpen(false)} /> : null}
      <View style={[styles.fan, { bottom }, place]} pointerEvents="box-none">
        {/* Hauptknopf „Digitale Visitenkarte teilen“, die übrigen fahren dahinter hervor (Fan, Daria, 02.12.2026) */}
        {/* Mindestens so breit wie die Leiste. Braucht eine Beschriftung mehr, wird der Fan breiter, statt umzubrechen:
            Der Inhalt gibt zuletzt nach (Raumregel, 2026-12-02). */}
        <View style={barWidth > 0 ? { minWidth: barWidth, maxWidth: width - 2 * gutter } : styles.fanFull} pointerEvents="box-none">
          <Fan label={label} open={fan.open} onToggle={onToggle} items={items} height={TAB_BAR_HEIGHT} width="fill" />
        </View>
      </View>
    </>
  );
}

/**
 * Der Fan in der Seite. Mit gewählter Option immer (Kasten und Hauptknopf unter der Karte, die Seite rutscht hoch,
 * bis der Kasten beginnt). Mit `always` auch zu und aufgefächert, wo die Seite keinen festen Knopf über der Leiste
 * hat, z. B. unter „Schaufenster verwalten“ zwischen anderen Abschnitten (Daria, 02.12.2026: „Alte Buttons?“).
 */
export function CardFanInline({ always = false, ...props }: FanProps & { always?: boolean }) {
  const { fan } = props;
  const panel = useCardPanel(props);
  const { label, onToggle, items } = useCardFanItems(props);
  const ref = useRef<View>(null);
  useEffect(() => {
    if (!fan.panel) return;
    const timer = setTimeout(() => scrollIntoView(ref.current, 'start'), 80);
    return () => clearTimeout(timer);
  }, [fan.panel]);
  if (!panel && !always) return null;
  return (
    <View ref={ref} collapsable={false}>
      <Fan label={label} open={fan.open} panel={panel} onToggle={onToggle} items={items} />
    </View>
  );
}

/** Was die gewählte Option des Fächers aufklappt, als Kasten im Fan. Ohne gewählte Option `null`. */
function useCardPanel({ fan, showcase: s, viewer, origin }: Omit<FanProps, 'canBefriend' | 'following' | 'busy'>): FanPanel | null {
  const hasContactMail = isEmail(s.email ?? '') || !!s.contactMail;
  // Personenkarte: Die eigene bekommt einen neuen Link, Gäste sehen den, mit dem sie die Karte geöffnet haben
  const [codeLink, setCodeLink] = useState(viewer === 'team' && s.person ? '' : cardLinks(s)?.codeLink ?? '');
  useEffect(() => {
    let active = true;
    if (fan.panel !== 'qr' || viewer !== 'team') {
      if (fan.panel === 'qr') setCodeLink(cardLinks(s)?.codeLink ?? '');
      return () => { active = false; };
    }
    createCardShareToken(s).then((token) => {
      if (active) setCodeLink(privateCardLinks(s, token).codeLink);
    }).catch((error) => {
      if (active) Alert.alert(t('QR-Code nicht verfügbar'), error instanceof Error ? error.message : t('Der private Link konnte nicht erstellt werden.'));
    });
    return () => { active = false; };
  }, [fan.panel, viewer, s]);
  const close = () => fan.setPanel(null);
  const label = (id: Panel) => (id === 'mail' && s.person ? t(CARD_ACTION_LABELS.mailPerson) : t(cardActionTemplate(id, { viewer, origin, onRequest: s.frameOnly }), { name: s.name }));
  // Mail: Nach dem Senden klappt das Formular zu und die Bestätigung bleibt im Kasten stehen
  const [mailOpen, setMailOpen] = useState(true);
  useEffect(() => setMailOpen(true), [fan.panel]);
  const body = (() => {
    switch (fan.panel) {
      case 'qr':
        return (
          <View style={styles.inFan}>
            <Text style={styles.body}>
              {viewer === 'team' && hasContactMail
                ? t('Die andere Person scannt den QR-Code mit der Kamera. Sie speichert Eure Digitale Visitenkarte und kann Euch ihren Kontakt senden.')
                : t('Mit der Kamera scannen, um die Digitale Visitenkarte zu öffnen.')}
            </Text>
            {viewer === 'team' ? (
              <Notice message={t('Dieser QR-Code zeigt 2 Stunden lang alles, aber nur auf dem ersten Gerät, das ihn öffnet. Danach und auf jedem anderen Gerät zeigt er die Digitale Visitenkarte ohne ausgeblendete Angaben.')} />
            ) : null}
            {codeLink ? (
              <InviteQr value={codeLink} label={t('QR-Code zur Digitalen Visitenkarte')} />
            ) : viewer === 'team' ? (
              <ActivityIndicator color={color.text.secondary} />
            ) : (
              <Notice message={t('Diese Digitale Visitenkarte lässt sich nur mit ihrem Link weitergeben.')} />
            )}
            {/* Ohne „Schließen“: Das X oben im Kasten schließt (Daria, 02.12.2026) */}
          </View>
        );
      case 'addContact':
        return <ManualContact showcase={s} onCancel={close} />;
      case 'saveContact':
        return <SaveContact showcase={s} owner={viewer === 'team'} getPrivateKey={viewer === 'team' ? async () => createCardShareToken(s) : undefined} met={origin === 'card' && viewer !== 'team'} onCancel={close} />;
      case 'message':
        return <MessageForm showcase={s} met={origin === 'card'} onCancel={close} />;
      case 'mail':
      case 'mailSelf':
        if (s.person) return <PersonMailForm showcase={s} onCancel={close} />;
        return (
          <CardMailButton
            showcase={s}
            label={label(fan.panel)}
            intro={fan.panel === 'mail' ? 'Sendet Eure Digitale Visitenkarte per Mail an die Adresse, die Du einträgst. Auf diesem Handy wird kein Kontakt gespeichert.' : undefined}
            open={mailOpen}
            onOpenChange={setMailOpen}
            inBox
            onCancel={close}
            team={fan.panel === 'mail'}
            self={fan.panel === 'mailSelf'}
            getPrivateKey={viewer === 'team' ? async () => createCardShareToken(s) : undefined}
          />
        );
      default:
        return null;
    }
  })();
  if (!fan.panel || !body) return null;
  return { key: fan.panel, label: label(fan.panel), content: body, onClose: close };
}

const CONTACT_MESSAGES: Record<Exclude<ContactResult, 'ok' | 'card_failed' | 'rate_limit'>, string> = {
  email: 'Bitte prüfe die Mail-Adresse.',
  name: 'Bitte trage Deinen Namen ein.',
  phone: 'Bitte prüfe die Telefonnummer.',
  consent: 'Bitte bestätige die Einwilligung.',
  limit: 'Für heute ist die Höchstzahl an Nachrichten erreicht. Morgen kannst Du wieder senden.',
  no_contact: 'Dieses Schaufenster hat keine Kontakt-Mail.',
  off: 'Nachrichten über die Visitenkarte sind gerade abgeschaltet, weil wir etwas prüfen. Bald geht es wieder.',
  error: 'Die Nachricht wurde nicht gesendet. Das liegt bei uns, nicht an Dir.',
};

/**
 * „Nachricht oder Frage senden“ (Daria, 2026-11-24), ersetzt „Deinen Kontakt senden“ und „Kontakte tauschen“: Die
 * Nachricht geht mit Name und Mail-Adresse an die Kontakt-Mail des Schaufensters, „Antworten“ geht an die Person.
 * Die Person bekommt eine Kopie ihrer Nachricht mit der Digitalen Visitenkarte. Die Mail-Adresse ist Pflicht, sonst
 * kann das Schaufenster nicht antworten (Daria, 2026-11-24). Angemeldete finden Name und Mail aus dem Profil vor.
 * Nach dem QR-Code der Karte fragt das Formular zusätzlich nach dem Ort der Begegnung.
 */
function MessageForm({ showcase: s, met, onCancel }: { showcase: Showcase; met: boolean; onCancel: () => void }) {
  const router = useRouter();
  const { profile } = useStore();
  const [name, setName] = useState(profile.handle ?? '');
  const [email, setEmail] = useState(visibleEmail(profile.email));
  const [phone, setPhone] = useState('');
  const [place, setPlace] = useState('');
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const send = async () => {
    setBusy(true);
    setResult(null);
    const r = await sendContactToShowcase(s.slug, { name, email, phone, place, message, sendCard: true });
    setBusy(false);
    if (r === 'ok' || r === 'card_failed') {
      const done = t('{name} hat Deine Nachricht erhalten.', { name: s.name });
      setResult({
        ok: true,
        message:
          r === 'card_failed'
            ? `${done} ${t('Die Kopie konnte nicht gesendet werden.')}`
            : `${done} ${t('Eine Kopie mit der Digitalen Visitenkarte ist unterwegs an {to}.', { to: email.trim() })}`,
      });
      setPhone('');
      setPlace('');
      setMessage('');
      setConsent(false);
    } else {
      setResult({ ok: false, message: r === 'rate_limit' ? letzteGrenzeText({ selbst: t('Von Deinem Internetanschluss wurden gerade sehr viele Nachrichten gesendet.'), wieder: (n) => t('Du kannst {n, plural, one {in einer Minute} other {in # Minuten}} wieder Nachrichten senden.', { n }) }) : t(CONTACT_MESSAGES[r]) });
    }
  };

  return (
    <View style={styles.inFan}>
      <Text style={styles.body}>{t('{name} erhält Deine Nachricht per Mail und kann Dir antworten. Du erhältst eine Kopie mit der Digitalen Visitenkarte.', { name: s.name })}</Text>
      <TextField label="Name" value={name} onChangeText={setName} maxLength={80} autoFocus {...NAME_FIELD} />
      <TextField label="Mail-Adresse" value={email} onChangeText={setEmail} maxLength={254} {...EMAIL_FIELD} />
      <TextField label="Telefon" value={phone} onChangeText={setPhone} maxLength={30} helperText="Optional" {...PHONE_FIELD} />
      {met ? <PlaceField value={place} onChange={setPlace} /> : null}
      <TextField label="Nachricht oder Frage" value={message} onChangeText={setMessage} multiline maxLength={1000} />
      <CheckOption label={t('Ich willige ein, dass {name} meine Angaben erhält.', { name: s.name })} selected={consent} onPress={() => setConsent(!consent)} />
      <Pressable accessibilityRole="link" onPress={() => router.push('/legal/datenschutz')} hitSlop={8}>
        <Text style={styles.link}>{t('Datenschutz lesen')}</Text>
      </Pressable>
      <Button label="Nachricht senden" busy={busy} disabled={!name.trim() || !isEmail(email) || !message.trim() || !consent} onPress={send} />
      {/* Rückmeldung direkt unter dem Knopf (UX-Regeln) */}
      {result ? <Notice variant={result.ok ? undefined : 'warning'} message={result.message} onClose={() => setResult(null)} /> : null}
      <Button label="Abbrechen" variant="ghost" onPress={onCancel} />
      <QuestionHint
        question={t('Was passiert mit meinen Angaben?')}
        answer={t('KiezCoins sendet sie per Mail an {name} und speichert sie nicht.', { name: s.name })}
      />
    </View>
  );
}

const PERSON_MAIL_MESSAGES: Record<Exclude<PersonMailResult, 'ok' | 'copy_failed' | 'rate_limit'>, string> = {
  email: 'Bitte prüfe die Mail-Adresse.',
  auth: 'Melde Dich an, um die Mail zu senden.',
  limit: 'Für heute ist die Höchstzahl an Mails erreicht. Morgen kannst Du wieder senden.',
  not_found: 'Diese Karte gibt es nicht mehr. Lade die Seite neu.',
  off: 'Mails mit der Visitenkarte sind gerade abgeschaltet, weil wir etwas prüfen. Bald geht es wieder.',
  error: 'Die Mail wurde nicht gesendet. Das liegt bei uns, nicht an Dir.',
};

/**
 * „Per Mail senden“ auf der eigenen Visitenkarte (Daria, 2026-12-03: „Visitenkarte einer Person per Mail senden mit
 * einer kurzen Nachricht, wo man sich getroffen hat, und Kopie an meine Email als Erinnerung“). Dieselben Felder wie
 * „Nur per Mail senden“ beim Schaufenster (Name, Adresse, Ort, Nachricht), dazu die Kopie an sich selbst. Die Kopie ist
 * ein Häkchen, vorausgewählt: Sie ist der Sinn der Sache, aber wer die Karte zum zweiten Mal an dieselbe Person schickt,
 * braucht keine zweite Erinnerung. Ohne Mail im Konto fehlt das Häkchen. Die Mail enthält die ganze Karte, wie jede
 * Visitenkarten-Mail; wer sie über einen Teilen-Weg bekommt, sieht auch ausgeblendete Angaben (Regel-Doc K4).
 */
function PersonMailForm({ showcase, onCancel }: { showcase: Showcase; onCancel: () => void }) {
  const { profile } = useStore();
  const own = visibleEmail(profile.email);
  const [name, setName] = useState('');
  const [to, setTo] = useState('');
  const [place, setPlace] = useState('');
  const [message, setMessage] = useState('');
  const [copy, setCopy] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const send = async () => {
    setBusy(true);
    setResult(null);
    const withCopy = copy && !!own;
    let r: PersonMailResult;
    try {
      const token = await createCardShareToken(showcase);
      r = await sendPersonCardMail(token, to, { name, place, message }, withCopy);
    } catch {
      r = 'error';
    }
    setBusy(false);
    if (r === 'ok' || r === 'copy_failed') {
      const done = t('Deine Visitenkarte ist unterwegs an {to}.', { to: to.trim() });
      setResult({
        ok: true,
        message: r === 'copy_failed' ? `${done} ${t('Die Kopie an Dich wurde nicht gesendet.')}` : withCopy ? `${done} ${t('Eine Kopie geht an {own}.', { own })}` : done,
      });
      setName('');
      setTo('');
      setPlace('');
      setMessage('');
    } else {
      setResult({ ok: false, message: r === 'rate_limit' ? letzteGrenzeText({ selbst: t('Von Deinem Internetanschluss wurden gerade sehr viele Mails gesendet.'), wieder: (n) => t('Du kannst {n, plural, one {in einer Minute} other {in # Minuten}} wieder Mails senden.', { n }) }) : t(PERSON_MAIL_MESSAGES[r]) });
    }
  };

  return (
    <View style={styles.inFan}>
      <Text style={styles.body}>{t('Sendet Deine Digitale Visitenkarte per Mail. Antworten kommen direkt bei Dir an.')}</Text>
      <TextField label="Name" value={name} onChangeText={setName} maxLength={80} helperText="Optional" autoFocus {...NAME_FIELD} />
      <TextField label="Mail-Adresse" value={to} onChangeText={setTo} maxLength={254} {...EMAIL_FIELD} />
      <PlaceField value={place} onChange={setPlace} />
      <TextField label="Nachricht in der Mail" value={message} onChangeText={setMessage} multiline maxLength={1000} helperText="Optional" />
      {own ? <CheckOption label={t('Kopie an mich ({own})', { own })} selected={copy} onPress={() => setCopy(!copy)} /> : null}
      <Button label="Visitenkarte senden" busy={busy} disabled={!isEmail(to)} onPress={send} />
      {/* Rückmeldung direkt unter dem Knopf (UX-Regeln) */}
      {result ? <Notice variant={result.ok ? undefined : 'warning'} message={result.message} onClose={() => setResult(null)} /> : null}
      <Button label="Abbrechen" variant="ghost" onPress={onCancel} />
    </View>
  );
}

/**
 * „Kontakt speichern und per Mail schicken“ fürs Team (2026-11-23, bis dahin „Kontakt von Hand eintragen“): Die Person steht vor einem, hat aber kein Handy zur Hand.
 * Es entsteht eine vCard auf dem Gerät, auf Wunsch geht die Digitale Visitenkarte per Mail an die Person. KiezCoins speichert
 * den Kontakt nicht. Die vCard entsteht im Browser; in der Android-App öffnet der Knopf dieselbe Seite im Browser.
 * Wessen Kontakt gemeint ist, sagt ein Satz oben und die Frage unten (Daria, 2026-11-23: „wessen Kontakt?“).
 */
function ManualContact({ showcase, onCancel }: { showcase: Showcase; onCancel: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [place, setPlace] = useState('');
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const [sendCard, setSendCard] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const first = name.trim().split(/\s+/)[0] ?? '';
  // Ging die Karte schon an diese Adresse? Erst Hinweis, beim zweiten Tippen senden (Daria, 2026-11-23)
  const repeat = useRepeatCheck(showcase.slug);
  const again = sendCard && isEmail(email) ? repeat.shown(email) : null;
  const mailNow = sendCard && isEmail(email) && !again?.full;

  if (Platform.OS !== 'web') {
    return (
      <View style={styles.inFan}>
        <Button
          label="Im Browser öffnen"
          variant="secondary"
          iconEnd="external"
          onPress={() => Linking.openURL(`${WEB_APP_URL}/schaufenster/${showcase.id}/visitenkarte`).catch(() => {})}
        />
        <Button label="Abbrechen" variant="ghost" onPress={onCancel} />
      </View>
    );
  }

  const save = async () => {
    setResult(null);
    if (mailNow && !(await repeat.check(email))) return;
    setBusy(true);
    // Kontakt ins eigene Adressbuch: Datei herunterladen, iPhone und Android bieten „Neuer Kontakt“ an
    saveVcard(contactVcard({ name, email, place, note }), contactFileName(name));
    let message = t('Der Kontakt ist gespeichert.');
    let ok = true;
    if (mailNow) {
      // Name und Ort auch in die Mail: Anrede und Ort der Begegnung, wie bei „Nur per Mail schicken“ (2026-11-24)
      let r: Awaited<ReturnType<typeof sendCardMail>>;
      try {
        const token = await createCardShareToken(showcase);
        r = await sendCardMail(showcase.slug, email, undefined, { name, place, message }, undefined, token);
      } catch {
        r = 'error';
      }
      ok = r === 'ok';
      message = ok
        ? t('Der Kontakt ist gespeichert. Die Digitale Visitenkarte ist unterwegs an {to}.', { to: email.trim() })
        : t('Der Kontakt ist gespeichert. Die Digitale Visitenkarte konnte nicht gesendet werden.');
    }
    setBusy(false);
    setResult({ ok, message });
    if (ok) {
      repeat.clear();
      setName('');
      setEmail('');
      setPlace('');
      setMessage('');
      setNote('');
    }
  };

  return (
    <View style={styles.inFan}>
      <Text style={styles.body}>{t('Speichert den Kontakt der Person auf diesem Handy und sendet ihr Eure Digitale Visitenkarte per Mail. Gut, wenn jemand ohne Handy vor Dir steht.')}</Text>
      <TextField label="Name" value={name} onChangeText={setName} maxLength={80} autoFocus {...NAME_FIELD} />
      <TextField label="Mail-Adresse" value={email} onChangeText={setEmail} maxLength={254} {...EMAIL_FIELD} />
      <PlaceField value={place} onChange={setPlace} />
      {/* Nachricht in der Mail an die Person, die Notiz bleibt nur im eigenen Adressbuch (Daria, 2026-11-24) */}
      {mailNow ? <TextField label="Nachricht in der Mail" value={message} onChangeText={setMessage} multiline maxLength={1000} helperText="Optional" /> : null}
      <TextField label="Notiz für Dich" value={note} onChangeText={setNote} multiline maxLength={500} helperText="Optional" />
      {isEmail(email) ? (
        <CheckOption
          label={first ? t('Digitale Visitenkarte per Mail an {name} senden', { name: first }) : t('Digitale Visitenkarte per Mail senden')}
          selected={sendCard}
          onPress={() => setSendCard(!sendCard)}
        />
      ) : null}
      {/* Hinweis vor dem Knopf (UX-Regeln, Daria, 2026-11-24) */}
      {again ? <Notice message={again.message} onClose={repeat.clear} /> : null}
      <Button
        label={!mailNow ? 'Kontakt speichern' : again ? 'Speichern und trotzdem noch mal senden' : 'Speichern und Digitale Visitenkarte senden'}
        busy={busy}
        disabled={!name.trim() || (!!email.trim() && !isEmail(email))}
        onPress={save}
      />
      <Button label="Abbrechen" variant="ghost" onPress={onCancel} />
      <QuestionHint
        question={t('Wo landet der Kontakt, den ich hier eintrage?')}
        answer={t(
          'In Deinem Adressbuch: Dein Handy bietet an, die Person mit Name, Mail-Adresse, Treffpunkt und Notiz als neuen Kontakt anzulegen. KiezCoins speichert davon nichts. Die Mail-Adresse braucht KiezCoins nur, um ihr die Digitale Visitenkarte zu senden.',
        )}
      />
      {result ? <Notice variant={result.ok ? undefined : 'warning'} message={result.message} onClose={() => setResult(null)} /> : null}
    </View>
  );
}

/**
 * „In Kontakte speichern“ im Browser (2026-11-23): Notiz und, nach dem QR-Code der Karte, der Ort der Begegnung kommen
 * in die vCard des Schaufensters (data/vcard.mjs). Die Datei entsteht auf dem Gerät, KiezCoins speichert nichts davon.
 */
function SaveContact({ showcase: s, owner, getPrivateKey, met, onCancel }: { showcase: Showcase; owner: boolean; getPrivateKey?: () => Promise<string>; met: boolean; onCancel: () => void }) {
  const [place, setPlace] = useState('');
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      // Personenkarte: in der Datei nur der Link zur Digitalen Visitenkarte, sonst kein Link (09.12.2026)
      const token = getPrivateKey ? await getPrivateKey() : '';
      const card = contactCardForViewer(s, owner);
      const safeLink = { ...card, cardKey: undefined, card_key: undefined, person: card.person ? { ...card.person, cardKey: token || card.person.cardKey } : undefined };
      saveVcard(showcaseVcard(safeLink, { place, note }), s.person ? `${s.standalone ? 'karte' : s.slug}-${s.person.slug}.vcf` : `${s.slug}.vcf`);
      // Gezählt wird beim Schaufenster; eine Karte ohne Schaufenster zählt nichts
      if (!s.standalone) countShowcaseVisit(s.slug, 'save');
      setDone(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('Der Kontakt konnte nicht gespeichert werden.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.inFan}>
      <Text style={styles.body}>{t(met ? 'Ort und Notiz werden im Kontakt gespeichert.' : 'Die Notiz wird im Kontakt gespeichert.')}</Text>
      {met ? <PlaceField value={place} onChange={setPlace} autoFocus /> : null}
      <TextField label="Notiz für Dich" value={note} onChangeText={setNote} multiline maxLength={500} helperText="Optional" autoFocus={!met} />
      <Button label="Kontakt sichern" busy={busy} onPress={save} />
      <Button label="Abbrechen" variant="ghost" onPress={onCancel} />
      {error ? <Notice variant="warning" message={error} onClose={() => setError('')} /> : null}
      <Text style={styles.meta}>
        {t(met ? 'Das Datum wird automatisch ergänzt. Ort und Notiz stehen nur in Deinem Adressbuch.' : 'Das Datum wird automatisch ergänzt. Die Notiz steht nur in Deinem Adressbuch.')}
      </Text>
      {done ? <Notice message={t('Dein Handy bietet jetzt an, {name} als neuen Kontakt anzulegen.', { name: s.person ? s.person.name : s.name })} onClose={() => setDone(false)} /> : null}
    </View>
  );
}


const styles = themed(() => StyleSheet.create({
  // Fester Knopf über der unteren Leiste, die Einträge fächern nach oben auf
  fan: { position: 'absolute' },
  fanFull: { alignSelf: 'stretch' },
  fanPanel: { flex: 1 },
  // Fast deckend: Die Seite darunter darf nicht durch die Form scheinen
  backdrop: { backgroundColor: withAlpha(color.bg.screen, 0.96) },
  // Im Kasten des Fans: ohne eigenen Rahmen, der Kasten gibt Rand und Abstand
  inFan: { gap: space[16] },
  body: { ...text.body, color: color.text.primary },
  link: { ...text.caption, color: color.text.primary, textDecorationLine: 'underline' },
  meta: { ...text.caption, color: color.text.secondary },
}));
