import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { AskedQuestion, CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, Notice, QuestionHint } from '@kiezcoins/ui/components/Content';
import { StatusRow, SwitchRow, TextField } from '@kiezcoins/ui/components/Form';
import { Text } from '@kiezcoins/ui/components/T';
import {
  connectCrosspost,
  CROSSPOST_PLATFORMS,
  disconnectCrosspost,
  expiresSoon,
  isLivePlatform,
  loadCrosspostAccounts,
  loadCrosspostSelection,
  loadTelegramChats,
  removeTelegramChat,
  saveCrosspostSelection,
  loginUrl,
  startLogin,
  startLoginWindow,
  type LoginPlatform,
  startTelegram,
  type TelegramChat,
  type TelegramWay,
  useCrosspostInterest,
  type CrosspostAccount,
  tokenOnly,
  type LivePlatform,
  viaLogin,
} from '../data/crosspost';
import { FULL_CROSSPOST_LOOK, loadCrosspostLook, saveCrosspostLook, type CrosspostLook } from '../data/crosspostLook';
import { useFeature } from '../data/unlock';
import { errorText } from '../data/remote';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, space, stroke, text } from '@kiezcoins/ui/theme/tokens';

const HOW_TO: Record<LivePlatform, string> = {
  bluesky:
    '1. In BlueSky: Einstellungen › Datenschutz und Sicherheit › App-Passwörter › App-Passwort hinzufügen. Name zum Beispiel „KiezCoins“.\n' +
    '2. Das angezeigte App-Passwort kopieren (vier Blöcke, z. B. abcd-efgh-ijkl-mnop). Das normale Passwort ist hier nicht nötig.\n' +
    '3. Handle und App-Passwort unten eintragen.',
  mastodon:
    '1. In Mastodon: Einstellungen › Entwicklung › Neue Anwendung. Name „KiezCoins“.\n' +
    '2. Bei den Befugnissen nur diese drei anhaken: profile, write:media und write:statuses. Alles andere abwählen, auch read und write.\n' +
    '3. Speichern, die Anwendung öffnen und „Dein Zugangs-Token“ kopieren. Client-Schlüssel und Client-Geheimnis sind nicht nötig.\n' +
    '4. Nach einer Änderung der Befugnisse das Zugangs-Token neu erzeugen.\n' +
    '5. Instanz und Zugangs-Token unten eintragen. Die Instanz ist der Teil Deiner Adresse nach dem zweiten @: Aus @kiezkatz@mastodon.social wird mastodon.social. Die Adresse steht auf Deinem Profil unter dem Namen.',
  instagram:
    'Der Zugangs-Token aus dem Meta-Dashboard läuft nicht ab.\n' +
    '1. In Instagram in den Einstellungen zu einem professionellen Konto wechseln (Business oder Creator).\n' +
    '2. Auf developers.facebook.com als Entwickler:in registrieren (Meta schickt dafür einen Code per SMS) und eine App anlegen mit dem Anwendungsfall „Messaging und Content auf Instagram verwalten“. Links im Menü „API setup with Unified login“ wählen und ein Business-Portfolio anlegen oder verknüpfen.\n' +
    '3. In der App unter App-Rollen › Rollen Dein Instagram-Konto als Instagram-Tester eintragen und die Einladung annehmen: Instagram im Browser › Einstellungen › Apps und Websites › Tester-Einladungen. Solange Deine App „In Entwicklung“ ist, postet sie nur auf Konten, die als Tester eingetragen sind.\n' +
    '4. Unter „API setup with Unified login“ im Abschnitt „1. Deine App konfigurieren“ eine Konfiguration aus der Vorlage erstellen.\n' +
    '5. Im Abschnitt „2. Zugriffstokens generieren“ auf „Konto hinzufügen“ tippen und mit Deinem Instagram-Konto anmelden. Meta verknüpft Dein Instagram-Konto dabei mit dem Meta-Konto, mit dem Du gerade bei developers.facebook.com angemeldet bist. Soll es zu einem anderen Meta-Konto gehören, melde Dich vorher mit diesem an. Danach steht Dein Konto in der Tabelle, darunter in Blau die Instagram-Konto-ID, eine lange Zahl.\n' +
    '6. Neben Deinem Konto auf „Token generieren“ tippen, im Fenster bestätigen und den Token kopieren. Den Token und die Instagram-Konto-ID unten eintragen.\n' +
    'Instagram erlaubt nur Posts mit Foto oder Video. Ein Video erscheint als Reel. Der Link steht als Text in der Bildunterschrift.\n' +
    'Verknüpfe Instagram mit Deiner Facebook-Seite und verbinde die Seite hier unter Facebook. Nur so kann das System Deine Posts auf Instagram für Dich löschen. Das Verknüpfen geht in der Instagram-App: Einstellungen › Profiltyp und Tools › Weitere › „Mit Facebook verknüpfen“.',
  facebook:
    'Facebook erlaubt das Weiterposten nur auf eine Seite, nicht auf Dein privates Profil.\n' +
    'Am Ende steht ein Seiten-Zugangs-Token, der nicht abläuft. Nach einem neuen Facebook-Passwort oder ohne Rolle auf der Seite ist der Token ungültig. Einen neuen Token gibt es mit den Schritten 4 bis 6.\n' +
    '1. Eine Facebook-Seite anlegen oder eine vorhandene nutzen (Facebook › Seiten › Neue Seite).\n' +
    '2. Auf developers.facebook.com mit Deinem Facebook-Konto als Entwickler:in registrieren. Meta schickt dafür einen Code per SMS an Deine Handynummer.\n' +
    '3. Eine App anlegen mit dem Anwendungsfall „Alles auf deiner Seite verwalten“. Beim Anwendungsfall auf „Anpassen“ tippen und die Rechte pages_manage_posts und pages_read_engagement hinzufügen. Für das Löschen auf Instagram dazu instagram_basic und instagram_manage_contents hinzufügen.\n' +
    '4. Den Graph API Explorer öffnen: developers.facebook.com/tools/explorer. Oben Deine App wählen, bei „User or Page“ den User Token lassen, unter Permissions die Rechte aus Schritt 3 hinzufügen und „Generate Access Token“ tippen. Im Fenster mit dem persönlichen Profil anmelden, die Seite wählen und bestätigen. Dieser Token gilt nur eine Stunde.\n' +
    '5. Den Token im Access Token Debugger verlängern: developers.facebook.com/tools/debug/accesstoken. Token einfügen, „Debug“ und unten „Extend Access Token“ tippen. Der neue Token gilt 60 Tage.\n' +
    '6. Zurück im Graph API Explorer den verlängerten Token oben ins Feld „Access Token“ einfügen und die Abfrage me/accounts senden. Bei Deiner Seite steht unter access_token der Seiten-Zugangs-Token. Den unten eintragen.\n' +
    'Mit Foto erscheint der Post als Foto, mit Video als Reel (bis 90 Sekunden, längere als Video), ohne beides als Text mit Link.',
  linkedin:
    'KiezCoins postet auf Dein persönliches LinkedIn-Profil, nicht auf eine Unternehmensseite.\n' +
    'Die Verbindung gilt 60 Tage. Danach kannst Du die Verbindung mit 2 Klicks erneuern: „Trennen oder neu verbinden“.\n' +
    '1. LinkedIn fragt gleich, ob KiezCoins für Dich posten darf. Tippe dort „Zulassen“.\n' +
    '2. Ich öffne für Dich LinkedIn.',
  telegram:
    'KiezCoins schickt jeden Weiterpost fertig mit Fotos oder Video, Text und Link in Deinen Chat mit dem KiezCoins-Bot. Von dort lässt sich der Weiterpost in Deine Gruppen weiterleiten, auch in mehrere auf einmal.\n' +
    'Ist der Bot in Deinem Kanal, postet KiezCoins dort direkt mit.\n' +
    '1. In Telegram gleich auf „Starten“ tippen. KiezCoins erkennt die Verbindung danach von selbst.\n' +
    '2. Ich öffne für Dich Telegram.',
};

/**
 * Facebook per Anmeldung bei Meta (Maria Arkadieff, 2026-12-21: „Ja, vereinfachen, unbedingt“), solange die Funktion
 * `weiterposten_meta_anmeldung` an ist. Ersetzt dann Anleitung, Einleitung und Abkürzung oben. Instagram ist hier
 * vorerst nicht dabei (2026-12-22): `meta-anmeldung` nutzt den alten Instagram-Login, den Meta neuen Apps nicht mehr
 * anbietet. Bis zum Umbau auf „Unified login“ verbindet Instagram nur mit dem Token aus der Anleitung.
 */
type MetaPlatform = 'facebook';
const isMeta = (p: LivePlatform): p is MetaPlatform => p === 'facebook';
const HOW_TO_LOGIN: Record<MetaPlatform, string> = {
  facebook:
    'Facebook erlaubt das Weiterposten nur auf eine Seite, nicht auf Dein privates Profil.\n' +
    '1. Facebook fragt gleich, auf welche Seiten KiezCoins zugreifen darf. Hake dort nur die Seite an, auf die KiezCoins posten soll, und bestätige.\n' +
    '2. Ist Instagram mit der Seite verknüpft, fragt Facebook danach auch nach Deinem Instagram-Konto. Hake das Instagram-Konto an. Nur so kann das System Weiterposts auf Instagram für Dich löschen.\n' +
    '3. Ich öffne für Dich Facebook.\n' +
    'Mit Foto erscheint der Post als Foto, mit Video als Reel (bis 90 Sekunden, längere als Video), ohne beides als Text mit Link.',
};
/**
 * Der letzte Schritt öffnet Facebook bzw. Instagram, damit alles, was dort zu tun ist, vorher dasteht und niemand
 * zwischen den Fenstern hin und her muss (Maria Arkadieff, 2026-12-21). Statt „Verstanden, weiter“ zwei Antworten,
 * öffnen im neuen Fenster oder die Adresse in der Sprechblase zum Selbst-Kopieren.
 */
const OPEN_STEP: Partial<Record<LivePlatform, number>> = { facebook: 2, linkedin: 1, telegram: 1 };
/** Dasselbe Muster für LinkedIn und Telegram (2026-12-23); Telegram mit App oder Browser (Maria Arkadieff, 2026-12-22) */
const WAITING_LOGIN: Partial<Record<LivePlatform, string>> = {
  facebook: 'KiezCoins wartet auf die Rückmeldung von Facebook.',
  linkedin: 'KiezCoins wartet auf die Rückmeldung von LinkedIn.',
  telegram: 'KiezCoins wartet auf „Starten“ in Telegram.',
};
const INTRO_LOGIN: Record<MetaPlatform, string> = {
  facebook: 'Das Verbinden hat 3 Schritte. Du brauchst dafür Dein Facebook-Konto und eine Facebook-Seite. Möchtest Du jetzt loslegen?',
};
const SHORTCUT_LOGIN: Record<MetaPlatform, string> = {
  facebook: 'Gleich mit Facebook verbinden',
};

/** Rückkehr von der Anmeldung ohne Verbindung: Titel und Text je Plattform und Ergebnis */
const LOGIN_FAILED: Record<LoginPlatform, [string, string]> = {
  linkedin: ['LinkedIn verbinden hat nicht geklappt', 'LinkedIn hat die Verbindung nicht bestätigt. Das liegt nicht an Dir. Schreib uns, wenn es beim zweiten Mal wieder passiert.'],
  instagram: ['Instagram verbinden hat nicht geklappt', 'Instagram hat die Verbindung nicht bestätigt. Prüfe, ob Dein Konto ein Business- oder Creator-Konto ist. Sonst schreib uns, wenn es beim zweiten Mal wieder passiert.'],
  facebook: ['Facebook verbinden hat nicht geklappt', 'Facebook hat die Verbindung nicht bestätigt. Das liegt nicht an Dir. Schreib uns, wenn es beim zweiten Mal wieder passiert.'],
};
const LOGIN_PLATFORMS: LoginPlatform[] = ['linkedin', 'instagram', 'facebook'];

/**
 * Erste Nachricht der Einrichtung: wie viele Schritte und was vorausgesetzt ist, dann die Frage (Daria, 2026-11-09).
 * Erst nach „Ja, los!“ folgen die Schritte und die Felder.
 */
const INTRO: Record<LivePlatform, string> = {
  bluesky: 'Das Verbinden hat 3 Schritte. Du brauchst dafür Dein BlueSky-Konto. Möchtest Du jetzt loslegen?',
  mastodon: 'Das Verbinden hat 5 Schritte. Du brauchst dafür Dein Mastodon-Konto. Möchtest Du jetzt loslegen?',
  instagram:
    'Das Verbinden hat 6 Schritte und dauert etwa 15 Minuten. Du brauchst dafür Dein Instagram-Konto, Deine Handynummer und am besten einen Computer. Möchtest Du jetzt loslegen?',
  facebook:
    'Das Verbinden hat 6 Schritte und dauert etwa 15 Minuten. Du brauchst dafür Dein Facebook-Konto, Deine Handynummer und am besten einen Computer. Möchtest Du jetzt loslegen?',
  linkedin: 'Das Verbinden hat 2 Schritte. Du brauchst dafür Dein LinkedIn-Konto. Möchtest Du jetzt loslegen?',
  telegram: 'Das Verbinden hat 2 Schritte. Du brauchst dafür Telegram auf diesem Gerät oder am Computer. Möchtest Du jetzt loslegen?',
};

/**
 * Abkürzung vor „Wie verbinde ich …?“ (Maria, 20.12.2026: „mindestens die Option ‚Ich habe ein App-Passwort von BlueSky‘,
 * natürlich angepasst an die Plattform“): Wer den Zugang schon hat, kommt mit einem Tipp zu den Feldern. Bei LinkedIn und
 * Telegram gibt es nichts mitzubringen, dort verbindet der Tipp gleich.
 */
const SHORTCUT: Record<LivePlatform, string> = {
  bluesky: 'Ich habe ein App-Passwort von BlueSky',
  mastodon: 'Ich habe ein Zugangs-Token von Mastodon',
  instagram: 'Ich habe ein Zugangs-Token von Instagram',
  facebook: 'Ich habe ein Seiten-Zugangs-Token von Facebook',
  linkedin: 'Gleich mit LinkedIn verbinden',
  telegram: 'Gleich mit Telegram verbinden',
};

/** Nach dem Öffnen von Telegram: alle 3 Sekunden nachsehen, ob „Starten“ getippt ist, höchstens 10 Minuten (Gültigkeit des Codes) */
const TELEGRAM_POLL_MS = 3000;
const TELEGRAM_POLL_MAX = 200;
/**
 * Rückmeldung, wenn nichts ankommt (Maria Arkadieff, 2026-12-22: „es wäre schön, Feedback zu bekommen, wenn es nicht
 * klappt“): nach 20 Sekunden ein Hinweis, nach 10 Minuten, dass der Code abgelaufen ist.
 */
const TELEGRAM_HINT_TRIES = 7;
const TELEGRAM_HINT = 'Noch keine Verbindung. Hat sich nichts geöffnet, fehlt hier vielleicht die Telegram-App: Nimm dann „In Telegram im Browser öffnen“. Danach in Telegram auf „Starten“ tippen.';
const TELEGRAM_EXPIRED = 'Telegram hat sich in 10 Minuten nicht gemeldet, der Link ist abgelaufen. Öffne Telegram unten noch einmal.';

/**
 * Weiterposten unter Dein Konto › Funktionen (Daria, 2026-11-09): je Plattform ein Schalter. An öffnet darunter die
 * Einrichtung, die Schritte stehen als Systemnachrichten, darunter die Felder. Bei einem verbundenen Konto schaltet der
 * Schalter nur das Weiterposten an und aus, das Konto bleibt verbunden; „Trennen“ steht daneben (Daria, 2026-11-09).
 * BlueSky mit Handle und App-Passwort, Mastodon mit Instanz und Zugangs-Token, Instagram mit Zugangs-Token,
 * Facebook mit dem Zugangs-Token einer Seite. X kommt später.
 */
/**
 * Schalter unter „Weiterposten“ für die Zählung unter Dein Konto › Funktionen (Daria, 2026-11-30: „Alle Funktionen
 * zählen“): je Plattform einer (an, wenn verbunden und gewählt), dazu „Mit Rahmen und Namen“ und, solange es dasteht,
 * „KiezCoins-Logo im Rahmen“. X ohne Schalter („Kommt bald“) zählt nicht. `null`, bis alles geladen ist.
 */
export function useCrosspostSwitchCount(): { on: number; all: number } | null {
  const canFrame = useFeature('weiterposten_rahmen');
  const canRemoveLogo = useFeature('weiterposten_ohne_logo');
  const [saved, setSaved] = useState<{ accounts: CrosspostAccount[]; selected: LivePlatform[]; look: CrosspostLook } | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([loadCrosspostAccounts(), loadCrosspostSelection(), loadCrosspostLook()]).then(([accounts, selected, look]) => {
        if (active) setSaved({ accounts, selected, look });
      });
      return () => {
        active = false;
      };
    }, []),
  );
  if (!saved) return null;
  const platforms = CROSSPOST_PLATFORMS.filter((p) => isLivePlatform(p.key)).map((p) => p.key as LivePlatform);
  const rows = platforms.map((p) => saved.accounts.some((a) => a.platform === p) && saved.selected.includes(p));
  if (canFrame) rows.push(saved.look.frame);
  if (canFrame && saved.look.frame && canRemoveLogo) rows.push(saved.look.watermark);
  return { on: rows.filter(Boolean).length, all: rows.length };
}

export function CrosspostSwitches() {
  const [accounts, setAccounts] = useState<CrosspostAccount[]>([]);
  const [counted, count] = useCrosspostInterest();
  // Plattformen, auf die weitergepostet wird; dieselbe Wahl wie beim Erstellen eines Posts
  const [selected, setSelected] = useState<LivePlatform[]>([]);

  // Mit oder ohne Rahmen, mit oder ohne Logo (Daria, 13.11.2026). Gilt seit 15.11.2026 auch fürs Teilen (ShareDialog). Zwei Funktionen (`weiterposten_rahmen`,
  // `weiterposten_ohne_logo`), im Moment für alle an. Die Edge Function prüft beides noch einmal.
  const canFrame = useFeature('weiterposten_rahmen');
  const canRemoveLogo = useFeature('weiterposten_ohne_logo');
  const [look, setLook] = useState<CrosspostLook>(FULL_CROSSPOST_LOOK);
  const changeLook = (next: CrosspostLook) => {
    setLook(next);
    saveCrosspostLook(next);
  };

  const reload = useCallback(() => {
    loadCrosspostAccounts().then(setAccounts);
    loadCrosspostSelection().then(setSelected);
    loadCrosspostLook().then(setLook);
  }, []);
  useEffect(reload, [reload]);
  // Rückkehr von der Anmeldung: ?linkedin=ok oder fehler (Daria, 2026-11-28), ebenso ?instagram= und ?facebook=
  // (Maria Arkadieff, 2026-12-21); Facebook auch keine-seite
  const returned = useLocalSearchParams<Partial<Record<LoginPlatform, string>>>();
  const back = LOGIN_PLATFORMS.find((p) => returned[p]);
  const result = back ? returned[back] : undefined;
  useEffect(() => {
    if (!back) return;
    if (result === 'ok') {
      // Frisch verbunden: Weiterposten gleich an, zur gespeicherten Auswahl dazu
      loadCrosspostAccounts().then(setAccounts);
      loadCrosspostSelection().then((saved) => {
        const next: LivePlatform[] = [...saved.filter((p) => p !== back), back];
        setSelected(next);
        saveCrosspostSelection(next);
      });
    } else if (result === 'keine-seite') {
      Alert.alert(t('Keine Facebook-Seite freigegeben'), t('KiezCoins postet nur auf eine Facebook-Seite. Lege eine an oder hake sie beim Verbinden an.'));
    } else if (result) {
      Alert.alert(t(LOGIN_FAILED[back][0]), t(LOGIN_FAILED[back][1]));
    }
  }, [back, result]);
  const enable = (platform: LivePlatform, on: boolean) => {
    const next = on ? [...selected.filter((p) => p !== platform), platform] : selected.filter((p) => p !== platform);
    setSelected(next);
    saveCrosspostSelection(next);
  };

  return (
    <View style={styles.list}>
      <QuestionHint question="Was postet KiezCoins für mich weiter?" answer="Deine öffentlichen Posts, mit Fotos oder Video und einem Link zu KiezCoins. Private Posts und Posts in Gruppen bleiben in der App." />
      {CROSSPOST_PLATFORMS.filter((p) => isLivePlatform(p.key)).map((p) => (
        <PlatformSwitch
          key={p.key}
          platform={p.key as LivePlatform}
          label={p.label}
          account={accounts.find((a) => a.platform === p.key)}
          enabled={selected.includes(p.key as LivePlatform)}
          onEnable={(on) => enable(p.key as LivePlatform, on)}
          onChange={reload}
        />
      ))}
      {canFrame ? (
        <View style={styles.look}>
          <SwitchRow
            label="Mit Rahmen und Namen"
            description="Weißer Rand mit Deinem Namen. Gilt auch, wenn Du ein Bild teilst."
            value={look.frame}
            onValueChange={(frame) => changeLook({ ...look, frame })}
          />
          {look.frame && canRemoveLogo ? (
            <SwitchRow
              label="KiezCoins-Logo im Rahmen"
              description="Das KiezCoins-Wasserzeichen wird auf Deinen Weiterposts in anderen sozialen Netzwerken angezeigt."
              value={look.watermark}
              onValueChange={(watermark) => changeLook({ ...look, watermark })}
            />
          ) : null}
        </View>
      ) : null}
      <View style={styles.row}>
        <View style={styles.texts}>
          <Text noTranslate style={styles.label}>X</Text>
          <Text style={styles.caption}>Kommt bald</Text>
        </View>
      </View>
      {counted ? (
        <Text style={styles.thanks}>Du hast angegeben, dass Du das Weiterposten auf X nutzen möchtest. Danke! Wir zählen Dich mit.</Text>
      ) : (
        <Button label="Ich würde diese Funktion für X nutzen" variant="secondary" onPress={count} />
      )}
    </View>
  );
}

function PlatformSwitch({
  platform,
  label,
  account,
  enabled,
  onEnable,
  onChange,
}: {
  platform: LivePlatform;
  label: string;
  account?: CrosspostAccount;
  /** Weiterposten auf diese Plattform an */
  enabled: boolean;
  onEnable: (on: boolean) => void;
  onChange: () => void;
}) {
  // Einstellungen offen: verbunden mit grünem Punkt und Trennen, sonst die Einrichtung (Daria, 2026-11-09)
  const [open, setOpen] = useState(false);
  // Verbundenes Konto neu verbinden: dieselbe Einrichtung, das neue Konto ersetzt das alte
  const [reconnect, setReconnect] = useState(false);
  // Wie viele Schritte schon zu sehen sind; 0: noch nicht losgelegt
  const [shown, setShown] = useState(0);
  const [first, setFirst] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // Facebook und Instagram per Anmeldung bei Meta statt mit Token (Maria Arkadieff, 2026-12-21)
  const metaLogin = useFeature('weiterposten_meta_anmeldung');
  const login = viaLogin(platform, metaLogin);
  const meta = metaLogin && isMeta(platform);
  // Schritt „Ich öffne für Dich …“: Facebook nur mit Anmeldung, LinkedIn und Telegram immer
  const openStep = platform === 'facebook' && !meta ? undefined : OPEN_STEP[platform];
  // Telegram ist offen, KiezCoins wartet auf „Starten“ (Daria, 2026-11-28)
  const [waiting, setWaiting] = useState(false);
  // Rückmeldung beim Warten auf Telegram: Hinweis nach 20 Sekunden, abgelaufen nach 10 Minuten (Maria Arkadieff, 2026-12-22)
  const [stalled, setStalled] = useState<'hint' | 'expired'>();
  // Antwort auf „Ich öffne für Dich …“ und die Adresse zum Selbst-Kopieren (Maria Arkadieff, 2026-12-21)
  const [choice, setChoice] = useState<'open' | 'show'>();
  const [address, setAddress] = useState<string>();
  useEffect(() => {
    if (!waiting) return;
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      if (tries > TELEGRAM_POLL_MAX) {
        setWaiting(false);
        if (platform === 'telegram') setStalled('expired');
        return;
      }
      if (tries === TELEGRAM_HINT_TRIES && platform === 'telegram') setStalled('hint');
      loadCrosspostAccounts().then((list) => {
        if (!list.some((a) => a.platform === platform)) return;
        setWaiting(false);
        setOpen(false);
        setReconnect(false);
        // Frisch verbunden: Weiterposten gleich an
        onEnable(true);
        onChange();
      });
    }, TELEGRAM_POLL_MS);
    return () => clearInterval(timer);
    // onEnable und onChange wechseln bei jedem Zeichnen; entscheidend ist nur das Warten
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, platform]);

  const showAddress = async () => {
    if (platform !== 'facebook' && platform !== 'linkedin') return;
    setBusy(true);
    setError(undefined);
    try {
      setAddress(await loginUrl(platform));
      setWaiting(true);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const connect = async (way: TelegramWay = 'app') => {
    setBusy(true);
    setError(undefined);
    setStalled(undefined);
    try {
      if (platform === 'telegram') {
        // Weiter geht es nach „Starten“ in Telegram; beim Neu-Verbinden ersetzt der neue Chat den alten.
        // Erneut öffnen beginnt das Warten von vorn, mit neuem Code.
        setWaiting(false);
        await startTelegram(way);
        setWaiting(true);
        return;
      }
      if (meta || platform === 'linkedin') {
        // Facebook und LinkedIn im neuen Fenster; dieses Fenster fragt nach, bis die Verbindung steht (wie bei Telegram)
        await startLoginWindow(platform);
        setWaiting(true);
        return;
      }
      if (viaLogin(platform, metaLogin)) {
        // Weiter geht es nach der Rückkehr von LinkedIn (?linkedin=ok)
        await startLogin(platform as LoginPlatform);
        return;
      }
      await connectCrosspost(
        platform,
        platform === 'bluesky'
          ? { handle: first, password: secret }
          : platform === 'mastodon'
            ? { instance: first.trim().replace(/^.*@/, ''), token: secret }
            : platform === 'instagram' && first.trim()
              ? { token: secret, account_id: first.trim() }
              : { token: secret },
      );
      setFirst('');
      setSecret('');
      setOpen(false);
      setReconnect(false);
      // Frisch verbunden: Weiterposten gleich an
      onEnable(true);
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Ein Knopf für beides: Neu verbinden öffnet die Einrichtung, Trennen löscht die Verbindung (Daria, 2026-11-09)
  const manage = () =>
    Alert.alert(t('{label} trennen oder neu verbinden?', { label }), 'Deine bisherigen Weiterposts bleiben dort stehen.', [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Neu verbinden', onPress: () => (setReconnect(true), setShown(0)) },
      {
        text: 'Trennen',
        style: 'destructive',
        onPress: () =>
          disconnectCrosspost(platform)
            .then(() => {
              setOpen(false);
              onChange();
            })
            .catch((e) => Alert.alert('Hat nicht geklappt', errorText(e))),
      },
    ]);

  // Erst übersetzen, dann in Nachrichten teilen: Übersetzt ist die ganze Anleitung
  const lines = t(meta ? HOW_TO_LOGIN[platform] : HOW_TO[platform]).split('\n');
  // Hinweise ohne Nummer klären den Umfang und stehen deshalb am Anfang, vor der Frage (Daria, 2026-11-09).
  // Jeder nummerierte Schritt ist eine eigene Nachricht.
  const isStep = (line: string) => /^\d+\./.test(line);
  const scope = lines.filter((line) => !isStep(line));
  const steps = lines.filter(isStep).map((line) => [line]);
  const started = shown > 0;
  // Die Einrichtung im Chat wartet erst auf den Tipp auf die Frage (Daria, 2026-11-11); geschlossen beginnt sie neu
  const setupOpen = open && (!account || reconnect);
  const [asked, setAsked] = useState(false);
  // Abkürzung gewählt: ohne Anleitung gleich zu den Feldern
  const [direct, setDirect] = useState(false);
  useEffect(() => {
    if (!setupOpen) {
      setAsked(false);
      setDirect(false);
      setChoice(undefined);
      setAddress(undefined);
      setStalled(undefined);
    }
  }, [setupOpen]);
  const done = shown >= steps.length;
  // Ohne verbundenes Konto ist der Schalter an, solange die Einrichtung offen ist (Maria, 20.12.2026: „es geht nicht, dass
  // man drauf klickt und der Switch geht nicht an“). Ob es wirkt, zeigt die Lampe unter dem Namen.
  const on = account ? enabled : open;
  const toggleSetup = () => (open ? (setOpen(false), setShown(0), setReconnect(false)) : setOpen(true));
  const takeShortcut = () => {
    setDirect(true);
    // Bei Telegram wählt die Person erst, ob App oder Browser (Maria Arkadieff, 2026-12-22)
    if (login && platform !== 'telegram') connect();
  };

  return (
    <View>
      {/* Ein Tipp auf den Namen öffnet die Einstellungen; der Schalter schaltet nur das Weiterposten (Daria, 2026-11-09) */}
      <SwitchRow
        label={label}
        noTranslate
        onLabelPress={toggleSetup}
        expanded={open}
        details={
          <>
            {/* Lampe (Maria, 20.12.2026): grün mit dem Konto; ohne Konto erst bei eingeschaltetem Schalter, aus mit
                „Noch nicht verbunden“ („Nicht verbunden erst zeigen, wenn Switch on“) */}
            {account ? (
              <StatusRow caption noTranslate label={account.handle} />
            ) : on ? (
              <StatusRow caption lit={false} label="Noch nicht verbunden" />
            ) : null}
            {account && expiresSoon(account) ? <Text style={styles.caption}>Läuft bald ab. Bitte neu verbinden.</Text> : null}
          </>
        }
        value={on}
        onValueChange={(v) => (account ? onEnable(v) : v !== open && toggleSetup())}
      />
      {account && open ? (
        // Status (der grüne Punkt steht seit 20.12.2026 als Lampe unter dem Namen), daneben ein Knopf für Trennen oder neu verbinden (Daria, 2026-11-09).
        // Ist die Einrichtung zum Neu-Verbinden offen, ist er lila und schließt sie wieder.
        <View style={styles.setup}>
          <StatusRow dot={false} label="Verbunden" action="Trennen oder neu verbinden" actionActive={reconnect} onAction={() => (reconnect ? (setReconnect(false), setShown(0)) : manage())} />
        </View>
      ) : null}
      {account && open && platform === 'telegram' && !reconnect ? <TelegramChats /> : null}
      {setupOpen ? (
        <View style={styles.setup}>
          {/* Wie im Chat: erst was weitergepostet wird, dann Umfang und Voraussetzungen mit Frage, dann „Ja, los!“,
              dann die Schritte. Davor die Frage, denn jede Erklärung beginnt mit einer Frage (Daria, 2026-11-11) */}
          {/* Zwei eigene Nachrichten zur Wahl, untereinander mit dem Abstand derselben Seite im Chat */}
          <View style={styles.steps}>
            {asked ? null : <AskedQuestion question={t(meta ? SHORTCUT_LOGIN[platform] : SHORTCUT[platform])} asked={direct} onAsk={takeShortcut} />}
            {direct ? null : <AskedQuestion question={t('Wie verbinde ich {label}?', { label })} asked={asked} onAsk={() => setAsked(true)} />}
          </View>
          {asked ? (
            <>
              <View style={styles.steps}>
                {scope.map((line) => (
                  <Notice key={line} message={line} />
                ))}
                <Notice message={meta ? INTRO_LOGIN[platform] : INTRO[platform]} />
              </View>
              <View style={styles.reply}>
                <ChatReply label="Ja, los!" sent={started} onPress={() => setShown(1)} />
              </View>
            </>
          ) : null}
          {started && !direct ? (
            <>
          {/* Schritt für Schritt: nach jedem Schritt „Verstanden, weiter“, erst nach dem letzten die Felder (Daria, 2026-11-09) */}
          {steps.slice(0, shown).map((group, i) => (
            <View key={group.join()} style={styles.afterReply}>
              <View style={styles.steps}>
                {group.map((line) => (
                  <Notice key={line} message={line} />
                ))}
              </View>
              {i === openStep ? (
                <>
                  <View style={[styles.replyInGroup, styles.steps]}>
                    {choice === 'show' ? null : (
                      <ChatReply
                        label={
                          platform === 'telegram'
                            ? 'Alles klar, öffne Telegram in der App'
                            : t('Alles klar, öffne die richtige {label}-Adresse für mich im neuen Fenster', { label })
                        }
                        sent={choice === 'open'}
                        onPress={() => {
                          setChoice('open');
                          setShown(i + 2);
                          connect('app');
                        }}
                      />
                    )}
                    {choice === 'open' ? null : (
                      <ChatReply
                        label={platform === 'telegram' ? 'Öffne Telegram im Browser, die App habe ich hier nicht' : 'Zeig mir die Adresse, ich kopiere sie selbst'}
                        sent={choice === 'show'}
                        onPress={() => {
                          setChoice('show');
                          setShown(i + 2);
                          if (platform === 'telegram') connect('web');
                          else showAddress();
                        }}
                      />
                    )}
                  </View>
                  {choice === 'show' && address ? (
                    <View style={[styles.afterReply, styles.steps]}>
                      <Notice message="Hier ist die Adresse. Sie gilt 10 Minuten." link={address} />
                    </View>
                  ) : null}
                </>
              ) : i < steps.length - 1 ? (
                <View style={styles.replyInGroup}>
                  <ChatReply label="Verstanden, weiter" sent={i < shown - 1} onPress={() => setShown(i + 2)} />
                </View>
              ) : null}
            </View>
          ))}
            </>
          ) : null}
          {(direct || (started && done)) && login ? (
            <>
              {error ? <Notice message={error} /> : null}
              {waiting ? <Notice message={WAITING_LOGIN[platform] ?? 'KiezCoins wartet auf „Starten“ in Telegram.'} /> : null}
              {stalled ? <Notice message={stalled === 'hint' ? TELEGRAM_HINT : TELEGRAM_EXPIRED} /> : null}
              {/* Nach „Ich öffne für Dich …“ öffnen die Antworten oben; die Knöpfe nur auf der Abkürzung, nach einem Fehler
                  oder wenn Telegram sich nicht meldet (der Hinweis nennt „In Telegram im Browser öffnen“) */}
              {openStep !== undefined && !direct && !error && !stalled ? null : platform === 'telegram' ? (
                <>
                  <Button busy={busy} label="In der Telegram-App öffnen" onPress={() => connect('app')} disabled={busy} />
                  <Button label="In Telegram im Browser öffnen" variant="secondary" onPress={() => connect('web')} disabled={busy} />
                </>
              ) : (
              <Button
                busy={busy}
                label={waiting ? t('{label} noch mal öffnen', { label }) : t('Mit {label} verbinden', { label })}
                onPress={() => connect()}
                disabled={busy}
              />
              )}
            </>
          ) : direct || (started && done) ? (
            <>
        {platform === 'instagram' ? (
        <TextField
          label="Instagram-Konto-ID"
          placeholder="17841400000000000"
          value={first}
          onChangeText={setFirst}
          helperText="Die lange blaue Zahl unter Deinem Kontonamen im Abschnitt „2. Zugriffstokens generieren“"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="number-pad"
        />
        ) : null}
        {tokenOnly(platform) ? null : (
        <TextField
          label={platform === 'bluesky' ? 'Handle' : 'Instanz'}
          placeholder={platform === 'bluesky' ? 'name.bsky.social' : 'mastodon.social'}
          value={first}
          onChangeText={setFirst}
          helperText={
            platform === 'bluesky'
              ? 'Steht in BlueSky auf Deinem Profil unter dem Namen. Ohne @, z. B. kiezkatz.bsky.social'
              : 'Teil Deiner Adresse nach dem zweiten @, ohne https://, z. B. mastodon.social'
          }
          autoCapitalize="none"
          autoCorrect={false}
        />
        )}
        <TextField
          label={platform === 'bluesky' ? 'App-Passwort' : 'Zugangs-Token'}
          helperText={
            platform === 'bluesky'
              ? 'Nicht Dein normales Passwort'
              : platform === 'mastodon'
                ? '„Dein Zugangs-Token“ aus der Anwendung'
                : platform === 'instagram'
                  ? 'Aus „Token generieren“ neben Deinem Konto bei Meta for Developers'
                  : 'Seiten-Zugangs-Token aus dem Graph API Explorer'
          }
          value={secret}
          onChangeText={setSecret}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          revealable
          error={error}
        />
        <Button
          busy={busy}
          label={busy ? 'Wird geprüft …' : 'Verbinden'}
          onPress={() => connect()}
          disabled={busy || (!tokenOnly(platform) && !first.trim()) || !secret.trim()}
        />
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Telegram verbunden (Daria, 2026-11-28): Kanäle und Gruppen, in die KiezCoins direkt mitpostet, je mit „Entfernen“.
 * Darunter, wie ein Kanal dazukommt und wie das Weiterleiten in Gruppen ohne Bots geht.
 */
function TelegramChats() {
  const [state, setState] = useState<{ bot: string; chats: TelegramChat[] }>();
  useEffect(() => {
    loadTelegramChats().then(setState);
  }, []);
  const bot = state?.bot ? `@${state.bot}` : t('den KiezCoins-Bot');
  const remove = (chat: TelegramChat) =>
    Alert.alert(t('Nicht mehr in „{title}“ posten?', { title: chat.title }), t('Der KiezCoins-Bot verlässt den Kanal oder die Gruppe.'), [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Entfernen',
        style: 'destructive',
        onPress: () =>
          removeTelegramChat(chat.chat_id)
            .then((chats) => setState((s) => ({ bot: s?.bot ?? '', chats })))
            .catch((e) => Alert.alert('Hat nicht geklappt', errorText(e))),
      },
    ]);
  return (
    <View style={styles.setup}>
      {state?.chats.length ? (
        <>
          <Text style={styles.caption}>KiezCoins postet direkt mit in</Text>
          {state.chats.map((chat) => (
            <StatusRow
              key={chat.chat_id}
              dot={false}
              noTranslate
              label={chat.title || (chat.username ? `@${chat.username}` : 'Telegram')}
              action="Entfernen"
              onAction={() => remove(chat)}
            />
          ))}
        </>
      ) : null}
      <QuestionHint
        question="Wie postet KiezCoins direkt in meinen Kanal?"
        answer={t(
          'Nimm {bot} in Deinem Kanal als Admin auf, mit dem Recht, Nachrichten zu posten. In einer Gruppe, die Bots erlaubt, reicht es, den Bot als Mitglied aufzunehmen. Das geht nur als Admin der Gruppe. Der Kanal erscheint danach hier.',
          { bot },
        )}
      />
      <QuestionHint
        question="Wie poste ich in Gruppen ohne Bots?"
        answer="Jeder Weiterpost liegt fertig in Deinem Chat mit dem KiezCoins-Bot. Nachricht lange drücken, Weiterleiten tippen und die Gruppen wählen, auch mehrere auf einmal. Mit „Absender ausblenden“ erscheint der Post als Deiner."
      />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  list: { gap: space[8] },
  // Rahmen und Logo gelten für alle Plattformen: abgesetzt unter den Plattformen
  look: { gap: space[8], paddingTop: space[8], borderTopWidth: stroke.thin, borderTopColor: color.line.hairline },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[4] },
  texts: { flex: 1, gap: space[2] },
  label: { ...text.body, color: color.text.primary },
  caption: { ...text.caption, color: color.text.secondary },
  setup: { gap: space[12], paddingTop: space[8], paddingBottom: space[16] },
  steps: { gap: CHAT_GAP_SAME },
  // Die Einrichtung hat 12 Abstand; Wechsel zwischen App und eigener Antwort wie im Chat
  reply: { marginTop: CHAT_GAP_CHANGE - space[12] },
  afterReply: { marginTop: CHAT_GAP_CHANGE - space[12] },
  replyInGroup: { marginTop: CHAT_GAP_CHANGE },
  thanks: { ...text.body, color: color.accent.confirmation, textAlign: 'center' },
}));
