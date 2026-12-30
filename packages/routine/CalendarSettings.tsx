import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, Linking, Platform, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as Clipboard from 'expo-clipboard';

import { Button } from '@kiezcoins/ui/components/Button';
import { Notice, QuestionHint } from '@kiezcoins/ui/components/Content';
import { Chip, StatusRow, SwitchRow, TextField } from '@kiezcoins/ui/components/Form';
import { useSaveMarks } from '@kiezcoins/ui/components/SaveMark';
import { SetupSteps } from '@kiezcoins/ui/components/SetupSteps';
import { Text } from '@kiezcoins/ui/components/T';
import {
  addLinkedCalendar,
  calendarUrl,
  chooseDeviceCalendars,
  chosenDeviceCalendars,
  deviceCalendars,
  deviceCalendarsSupported,
  feedExported,
  feedLinks,
  loadLinkedCalendars,
  rememberShownBeforeGroupOff,
  removeLinkedCalendar,
  setFeedExported,
  setLinkedCalendarNotify,
  setLinkedCalendarShown,
  shownBeforeGroupOff,
  updateLinkedCalendar,
  type DeviceCalendar,
  type LinkedCalendar,
} from '@kiezcoins/daten/data/calendar';
import { showHiddenEvents, useHiddenEvents } from '@kiezcoins/daten/data/hiddenEvents';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';

/**
 * Anleitung zum Abonnieren (Daria, 2026-11-10): erst die Frage (2026-11-11), dann Anzahl der Schritte und
 * Voraussetzungen, dann Schritt für Schritt, wie beim Weiterposten.
 */
const SUBSCRIBE_QUESTION = 'Wie kommen meine Termine in meinen Kalender?';
const SUBSCRIBE_INTRO =
  'Das Abonnieren umfasst 3 Schritte und setzt voraus, dass Du in Deinem Kalender angemeldet bist, zum Beispiel bei Apple, Google oder Outlook. Möchtest Du jetzt loslegen?';
const SUBSCRIBE_STEPS = [
  '1. Tippe oben auf Deinen Kalender: Apple, Google oder Outlook. Er öffnet sich mit dem Abo, Du bestätigst nur noch. Fehlt Dein Kalender in der Liste, kopiere den Abo-Link.',
  '2. Öffne Deinen Kalender und such das Abonnieren per Link. Google Kalender: Im Browser links bei „Weitere Kalender“ auf + und „Per URL“. Outlook: „Kalender hinzufügen“ › „Aus dem Internet abonnieren“.',
  '3. Füge den Abo-Link ein und bestätige. Deine Termine erscheinen, sobald Dein Kalender den Link abruft. Apple braucht dafür Minuten, Google und Outlook bis zu einen Tag.',
];

/**
 * Ein Knopf je Kalender statt eines webcal-Knopfs für alle (Daria, 2026-11-12): webcal:// öffnet nur auf iPhone und
 * Mac etwas. Unter Android und Windows passierte beim Tippen nichts, ohne Rückmeldung. Google und Outlook nehmen
 * Abos über eigene Adressen im Browser an. Der Kalender des Geräts steht vorn.
 */
type Provider = 'apple' | 'google' | 'outlook';
const PROVIDER_LABEL: Record<Provider, string> = {
  apple: 'Apple Kalender',
  google: 'Google Kalender',
  outlook: 'Outlook',
};
const PROVIDER_ORDER: Provider[] = Platform.OS === 'ios' ? ['apple', 'google', 'outlook'] : ['google', 'apple', 'outlook'];
function subscribeUrl(provider: Provider, feed: { https: string; webcal: string }) {
  if (provider === 'apple') return feed.webcal;
  // Erst die Kontoauswahl von Google, sonst abonniert das gerade aktive Konto (Daria, 2026-11-13)
  if (provider === 'google')
    return `https://accounts.google.com/AccountChooser?continue=${encodeURIComponent(`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(feed.webcal)}`)}`;
  return `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(feed.https)}&name=KiezCoins`;
}
/** Rückmeldung nach dem Tippen auf einen Kalender: Was jetzt dort zu tun ist und wann die Termine kommen */
const OPENED_HINT: Record<Provider, string> = {
  apple: 'Bestätige das Abo in der Kalender-App. Deine Termine erscheinen nach wenigen Minuten. Öffnet sich nichts, kopiere den Abo-Link oben mit „Link kopieren“.',
  google:
    'Wähle Dein Google-Konto und bestätige im Google Kalender mit „Hinzufügen“. Google ruft den Link nur alle paar Stunden ab. Deine Termine erscheinen spätestens nach einem Tag. Öffnet sich auf dem Handy nur die App, öffne den Link am Computer im Browser.',
  outlook: 'Melde Dich bei Outlook an und bestätige mit „Importieren“. Outlook ruft den Link alle paar Stunden ab. Deine Termine erscheinen spätestens nach einem Tag.',
};

/** Dienste mit fester Zeile, wie die Plattformen beim Weiterposten (Daria, 2026-11-13) */
type Source = 'google' | 'icloud' | 'outlook';
const SOURCES: { key: Source; label: string; placeholder: string; howTo: string }[] = [
  {
    key: 'google',
    label: 'Google',
    placeholder: 'https://calendar.google.com/…/basic.ics',
    howTo: 'Im Browser: Google Kalender › Einstellungen › Deinen Kalender wählen › „Privatadresse im iCal-Format“ kopieren.',
  },
  {
    key: 'icloud',
    label: 'iCloud',
    placeholder: 'webcal://p…-caldav.icloud.com/…',
    howTo: 'In der Kalender-App beim Kalender auf (i) tippen, „Öffentlicher Kalender“ einschalten, dann „Link teilen“ und kopieren.',
  },
  {
    key: 'outlook',
    label: 'Outlook',
    placeholder: 'https://outlook.live.com/owa/calendar/…/calendar.ics',
    howTo: 'Im Browser: Outlook › Einstellungen › Kalender › Freigegebene Kalender › „Kalender veröffentlichen“, dann den ICS-Link kopieren.',
  },
];

/** Dienst einer iCal-Adresse; `null` für andere Kalender */
function sourceOf(url: string): Source | null {
  const host = hostOf(url).toLowerCase();
  if (host.includes('google')) return 'google';
  if (host.includes('icloud') || host.includes('apple')) return 'icloud';
  if (host.includes('outlook') || host.includes('live.com') || host.includes('office')) return 'outlook';
  return null;
}
const hostOf = (url: string) => url.trim().replace(/^[a-z]+:\/\//i, '').split('/')[0];
const SAVE_FAILED = 'Nicht gespeichert. Das liegt bei uns, nicht an Dir.';

/**
 * Kalender unter Dein Konto › Funktionen, nach dem Muster vom Weiterposten (Daria, 2026-11-13): je Funktion ein
 * Schalter. „Termine aus KiezCoins exportieren“ und feste Zeilen „Termine aus Google/iCloud/Outlook anzeigen“, dazu
 * weitere verbundene Kalender und in der Android- und iPhone-App die Kalender des Handys. Ohne Verbindung öffnet der Schalter darunter die
 * Einrichtung; verbunden schaltet er nur an und aus. Ein Tipp auf den Namen öffnet die Einstellungen; dort steht das
 * Zurücksetzen (Link kopieren und neuer Link, Trennen) als eigener Knopf. Scheitert das Speichern, springt der
 * Schalter zurück und eine Meldung erscheint.
 * Mehrere Kalender je Dienst, jeder mit eigenem Namen (Daria, 2026-11-14): Die Kalender eines Dienstes stehen
 * untereinander, darunter „Weiteren …-Kalender verbinden“. Beim Verbinden steht ein Name dabei (leer: der Dienst, beim
 * zweiten „Google 2“), in den Einstellungen eines Kalenders lässt er sich ändern. Dieselbe Adresse zweimal geht nicht.
 * Gruppen (Daria, 2026-11-14): oben ein Schalter für alle Kalender eines Dienstes, darunter je Kalender eine Zeile mit
 * Name, Zustand, „Trennen“ und eigenem Schalter fürs Anzeigen. Ein Tipp auf den Namen öffnet das Umbenennen. Routine als Ganzes schaltet der Schalter „Routine“ oben unter Funktionen.
 */
/**
 * Schalter unter „Kalender“ für die Zählung unter Dein Konto › Funktionen (Daria, 2026-11-30: „Alle Funktionen
 * zählen“): Export, je Dienst und „andere Kalender“ der Schalter der Gruppe (an, wenn einer ihrer Kalender angezeigt
 * wird), dazu die Kalender des Handys, sobald der Zugriff erlaubt ist. Die einzelnen Kalender in einer aufgeklappten
 * Gruppe zählen nicht extra, ihr Schalter steht schon für sie. `null`, bis alles geladen ist.
 */
export function useCalendarSwitchCount(): { on: number; all: number } | null {
  const [saved, setSaved] = useState<{ exported: boolean; linked: LinkedCalendar[]; device: DeviceCalendar[]; chosen: string[] } | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([
        feedExported(),
        loadLinkedCalendars().then((l) => l ?? []),
        deviceCalendarsSupported ? deviceCalendars(false).then((d) => d ?? []) : Promise.resolve([]),
        deviceCalendarsSupported ? chosenDeviceCalendars() : Promise.resolve([]),
      ]).then(([exported, linked, device, chosen]) => {
        if (active) setSaved({ exported, linked, device, chosen });
      });
      return () => {
        active = false;
      };
    }, []),
  );
  if (!saved) return null;
  const groupOn = (source: Source | null) => saved.linked.some((c) => sourceOf(c.url) === source && c.shown);
  const rows = [
    saved.exported,
    ...SOURCES.map((s) => groupOn(s.key)),
    ...saved.device.map((c) => saved.chosen.includes(c.id)),
    groupOn(null),
  ];
  return { on: rows.filter(Boolean).length, all: rows.length };
}

/**
 * `importOnly`: nur die Kalender zum Einbinden, ohne Export und ohne Erklärung oben. Für den Schritt
 * „Kalender verbinden“ im Onboarding des Kalenders (Blatt M, 2026-12-28: „wie in den Settings das Format mit den Switches“).
 */
export function CalendarSettings({ importOnly = false }: { importOnly?: boolean } = {}) {
  const [feed, setFeed] = useState<{ https: string; webcal: string } | null | undefined>(undefined);
  const [exported, setExported] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);
  // Aufgeklappte Gruppen (Daria, 2026-11-14): Ein Tipp auf „Termine aus Google anzeigen“ klappt die einzelnen
  // Kalender auf und zu, wie ein Tipp auf einen Namen dessen Einstellungen. Zu Beginn zugeklappt.
  const [expanded, setExpanded] = useState<string[]>([]);
  const toggleGroup = (key: string) => setExpanded((e) => (e.includes(key) ? e.filter((k) => k !== key) : [...e, key]));
  const [linked, setLinked] = useState<LinkedCalendar[] | null>([]);
  // Offene Zeile: id eines verbundenen Kalenders, ein Dienst ohne Verbindung oder „other“ für einen anderen Kalender
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  // Name eines verbundenen Kalenders beim Umbenennen
  const [rename, setRename] = useState('');
  // iCal-Adresse eines verbundenen Kalenders beim Aktualisieren (Daria, 2026-11-14)
  const [editUrl, setEditUrl] = useState('');
  const [editFailed, setEditFailed] = useState<'fail' | 'dup' | null>(null);
  const [busy, setBusy] = useState(false);
  const [addFailed, setAddFailed] = useState<'fail' | 'dup' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [device, setDevice] = useState<DeviceCalendar[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  // Zuletzt gewählter Kalender fürs Abo und ob er sich öffnen ließ
  const [opened, setOpened] = useState<{ provider: Provider; failed: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  // Einzeln ausgeblendete Termine aus Routine (Daria, 2026-11-14)
  const hiddenEvents = useHiddenEvents();

  const reload = useCallback(() => {
    feedLinks().then(setFeed, () => setFeed(null));
    feedExported().then(setExported);
    loadLinkedCalendars().then(setLinked, () => setLinked(null));
  }, []);
  useFocusEffect(reload);

  useEffect(() => {
    if (!deviceCalendarsSupported) return;
    deviceCalendars(false).then(setDevice);
    chosenDeviceCalendars().then(setChosen);
  }, []);

  const exportSwitch = (on: boolean) => {
    setError(null);
    setExported(on);
    // Frisch eingeschaltet: Einstellungen gleich offen, wie beim Verbinden einer Plattform
    setExportOpen(on);
    setFeedExported(on).then((ok) => {
      if (ok) return;
      setExported(!on);
      setError(SAVE_FAILED);
    });
  };

  const renew = () =>
    Alert.alert(t('Neuen Link erstellen?'), t('Der alte Link funktioniert danach nicht mehr. Abonniere den neuen in Deinem Kalender.'), [
      { text: t('Abbrechen'), style: 'cancel' },
      { text: t('Neuer Link'), style: 'destructive', onPress: () => feedLinks(true).then(setFeed) },
    ]);

  const copyLink = async () => {
    if (!feed) return;
    await Clipboard.setStringAsync(feed.https);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const subscribe = (provider: Provider) => {
    if (!feed) return;
    Linking.openURL(subscribeUrl(provider, feed)).then(
      () => setOpened({ provider, failed: false }),
      () => setOpened({ provider, failed: true }),
    );
  };

  const showLinked = (c: LinkedCalendar, shown: boolean) => {
    setError(null);
    setLinked((list) => list && list.map((x) => (x.id === c.id ? { ...x, shown } : x)));
    setLinkedCalendarShown(c.id, shown).then((ok) => {
      if (ok) return;
      setError(SAVE_FAILED);
      loadLinkedCalendars().then(setLinked);
    });
  };

  // Mitteilungen je Kalender (Maria, 2026-12-21: „vielleicht wollen die ja nur meine nutzen“), ab Werk an
  const notifyLinked = (c: LinkedCalendar, notify: boolean) => {
    setLinked((list) => list && list.map((x) => (x.id === c.id ? { ...x, notify } : x)));
    setError(null);
    setLinkedCalendarNotify(c.id, notify).then((ok) => {
      if (ok) return;
      setError(SAVE_FAILED);
      loadLinkedCalendars().then(setLinked);
    });
  };

  const disconnect = (c: LinkedCalendar) =>
    Alert.alert(t('„{name}“ trennen?', { name: c.name }), t('Termine aus „{name}“ erscheinen dann nicht mehr in Routine.', { name: c.name }), [
      { text: t('Abbrechen'), style: 'cancel' },
      {
        text: t('Trennen'),
        style: 'destructive',
        onPress: () => removeLinkedCalendar(c.id).then(() => (setOpenKey(null), loadLinkedCalendars().then(setLinked))),
      },
    ]);

  // Einrichtung öffnen oder schließen; Felder beginnen jedes Mal leer
  const toggleOpen = (key: string, open: boolean) => {
    setOpenKey(open ? key : null);
    setUrl('');
    setName('');
    setAddFailed(null);
  };

  // Einstellungen eines verbundenen Kalenders; das Namensfeld beginnt mit seinem Namen
  const openLinked = (c: LinkedCalendar) => {
    setOpenKey((k) => (k === c.id ? null : c.id));
    setRename(c.name);
    setEditUrl(c.url);
    setEditFailed(null);
  };

  /** Freier Name: der Dienst selbst oder mit Zahl („Google 2“) */
  const nameFor = (label: string) => {
    const taken = new Set((linked ?? []).map((c) => c.name));
    if (!taken.has(label)) return label;
    let n = 2;
    while (taken.has(`${label} ${n}`)) n++;
    return `${label} ${n}`;
  };

  const add = async (fallbackName: string) => {
    if ((linked ?? []).some((c) => calendarUrl(c.url) === calendarUrl(url))) return setAddFailed('dup');
    setBusy(true);
    setAddFailed(null);
    const ok = await addLinkedCalendar(name.trim() || fallbackName, url);
    setBusy(false);
    if (!ok) return setAddFailed('fail');
    toggleOpen('', false);
    loadLinkedCalendars().then(setLinked);
  };

  /**
   * Live speichern (UX_UI_Regeln › „So speichern Formulare“, Maria Arkadieff, 2026-12-21): Name und Adresse speichern
   * beim Verlassen des Felds, ohne Knopf. Gespeichert wird jeweils der gültige Stand beider Felder; eine ungültige
   * Adresse bleibt beim alten Wert und zeigt ihren Fehler am Feld. Dieselbe Adresse wie ein anderer Kalender geht nicht.
   */
  const saveMarks = useSaveMarks();
  const saveLinked = (c: LinkedCalendar, field: 'name' | 'url') => {
    const nextName = (rename.trim() || c.name).slice(0, 40);
    const urlOk = /^(https|webcal):\/\/\S+$/i.test(editUrl.trim());
    const nextUrl = urlOk ? calendarUrl(editUrl) : c.url;
    if (nextName === c.name && nextUrl === c.url) return;
    if (field === 'url' && !urlOk) return;
    if ((linked ?? []).some((x) => x.id !== c.id && calendarUrl(x.url) === nextUrl)) return setEditFailed('dup');
    setEditFailed(null);
    const work = updateLinkedCalendar(c.id, nextName, nextUrl).then((ok) => {
      if (!ok) setEditFailed('fail');
      else loadLinkedCalendars().then(setLinked);
      return ok;
    });
    saveMarks.track(`${c.id}-${field}`, work);
  };

  const toggleDevice = (id: string, on: boolean) => {
    const next = on ? [...chosen.filter((x) => x !== id), id] : chosen.filter((x) => x !== id);
    setChosen(next);
    chooseDeviceCalendars(next);
  };

  const urlOk = !url.trim() || /^(https|webcal):\/\/\S+$/i.test(url.trim());

  /** Einrichtung wie bei BlueSky: Adresse, Hinweis, wo sie steht, Name und „Verbinden“. Ohne Namen gilt `fallbackName`. */
  const setupFields = (fallbackName: string, question: string, placeholder: string, howTo: string) => (
    <View style={styles.setup}>
      <QuestionHint question={question} answer={howTo} />
      <TextField
        label="iCal-Adresse"
        placeholder={placeholder}
        value={url}
        onChangeText={setUrl}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        error={urlOk ? undefined : 'Die Adresse beginnt mit https:// oder webcal://'}
      />
      <TextField label="Name" placeholder={fallbackName} value={name} onChangeText={setName} maxLength={40} />
      <Button label="Verbinden" busy={busy} disabled={busy || !url.trim() || !urlOk} onPress={() => add(fallbackName)} />
      {addFailed ? (
        <Notice variant="warning" message={addFailed === 'dup' ? 'Dieser Kalender ist schon verbunden.' : 'Das hat nicht geklappt. Prüfe bitte die Adresse.'} />
      ) : null}
    </View>
  );

  /** Alle Kalender einer Gruppe an oder aus; beim Einschalten gehen die vorher eingeschalteten wieder an */
  const showGroup = async (group: string, mine: LinkedCalendar[], on: boolean) => {
    setError(null);
    let ids: string[] = [];
    if (on) {
      const before = (await shownBeforeGroupOff(group)).filter((id) => mine.some((c) => c.id === id));
      ids = before.length ? before : mine.map((c) => c.id);
    } else rememberShownBeforeGroupOff(group, mine.filter((c) => c.shown).map((c) => c.id));
    const inGroup = new Set(mine.map((c) => c.id));
    setLinked((l) => l && l.map((x) => (inGroup.has(x.id) ? { ...x, shown: ids.includes(x.id) } : x)));
    const results = await Promise.all(mine.filter((c) => c.shown !== ids.includes(c.id)).map((c) => setLinkedCalendarShown(c.id, ids.includes(c.id))));
    if (results.every(Boolean)) return;
    setError(SAVE_FAILED);
    loadLinkedCalendars().then(setLinked);
  };

  /** Zeile eines verbundenen Kalenders unter seiner Gruppe: Name und Zustand, „Trennen“, Schalter fürs Anzeigen */
  const linkedRow = (c: LinkedCalendar) => {
    const open = openKey === c.id;
    const editUrlOk = /^(https|webcal):\/\/\S+$/i.test(editUrl.trim());
    return (
      <View key={c.id}>
        <SwitchRow
          label={c.name}
          indent
          onLabelPress={() => openLinked(c)}
          expanded={open}
          details={<StatusRow caption label={c.shown ? 'Verbunden' : 'Verbunden, ausgeblendet'} />}
          trailing={<Chip label="Trennen" onPress={() => disconnect(c)} />}
          value={c.shown}
          onValueChange={(v) => showLinked(c, v)}
        />
        {open ? (
          <View style={[styles.setup, styles.sub]}>
            {/* Schalter dort, wo er wirkt; nur, solange der Kalender eingeblendet ist */}
            {c.shown ? (
              <SwitchRow
                label="Mitteilungen von KiezCoins"
                description="1 Stunde vor jedem Termin und im Tagesplan um 8:00 Uhr. Schalte sie aus, wenn Dein Kalender schon selbst erinnert."
                value={c.notify}
                onValueChange={(v) => notifyLinked(c, v)}
              />
            ) : null}
            <TextField
              label="Name"
              placeholder={c.name}
              value={rename}
              onChangeText={setRename}
              onBlur={() => saveLinked(c, 'name')}
              saveState={saveMarks.mark(`${c.id}-name`)}
              maxLength={40}
            />
            {/* Link aktualisieren (Daria, 2026-11-14), z. B. nach einer neuen geheimen Adresse bei Google */}
            <TextField
              label="iCal-Adresse"
              placeholder={c.url}
              value={editUrl}
              onChangeText={(v) => (setEditUrl(v), setEditFailed(null))}
              onBlur={() => saveLinked(c, 'url')}
              saveState={saveMarks.mark(`${c.id}-url`)}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              error={!editUrl.trim() || editUrlOk ? undefined : 'Die Adresse beginnt mit https:// oder webcal://'}
            />
            {editFailed ? (
              <Notice variant="warning" message={editFailed === 'dup' ? 'Dieser Kalender ist schon verbunden.' : 'Das hat nicht geklappt. Prüfe bitte die Adresse.'} />
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };

  /**
   * Gruppe eines Dienstes: ohne Verbindung öffnet der Schalter die Einrichtung. Verbunden schaltet er alle Kalender der
   * Gruppe; ein Tipp auf den Namen klappt die einzelnen Kalender und „Weiteren … verbinden“ auf und zu.
   */
  const group = (key: string, label: string, emptyCaption: string, addLabel: string, mine: LinkedCalendar[], setup: () => ReactNode) => {
    const open = openKey === key;
    const anyShown = mine.some((c) => c.shown);
    const unfolded = expanded.includes(key);
    return (
      <View key={key}>
        {mine.length ? (
          <SettingRow
            label={label}
            caption={anyShown ? t('{n} verbunden', { n: String(mine.length) }) : 'Aus. Die Kalender bleiben verbunden.'}
            lamp
            value={anyShown}
            open={unfolded}
            onPressLabel={() => toggleGroup(key)}
            onToggle={(v) => showGroup(key, mine, v)}
          />
        ) : (
          <SettingRow
            label={label}
            caption={emptyCaption}
            // Lampe erst bei eingeschaltetem Schalter (Maria, 20.12.2026); aus zeigt „Andere“ nur, wie es geht
            lamp={open ? false : undefined}
            value={open}
            open={open}
            onPressLabel={() => toggleOpen(key, !open)}
            onToggle={(v) => toggleOpen(key, v)}
          />
        )}
        {unfolded ? mine.map(linkedRow) : null}
        {/* Zeitraum der importierten Termine (Daria, 2026-11-14), unter Google, da dort die meisten Kalender hängen */}
        {key === 'google' && mine.length && unfolded ? (
          <View style={styles.sub}>
            <QuestionHint
              question="Welche Termine werden eingeblendet?"
              answer="Die Termine der nächsten 60 Tage aus allen eingeschalteten Kalendern. Die Karten zeigen nur die der nächsten 7 Tage."
            />
          </View>
        ) : null}
        {mine.length && unfolded ? <Button label={addLabel} variant="ghost" onPress={() => toggleOpen(key, !open)} /> : null}
        {open ? setup() : null}
      </View>
    );
  };

  const list = linked ?? [];
  // Kalender ohne bekannten Dienst stehen unter „Termine aus anderen Kalendern anzeigen“
  const others = list.filter((c) => !sourceOf(c.url));

  return (
    <View style={styles.list}>
      {importOnly ? null : <QuestionHint
        question="Was kann der Kalender?"
        answer="Deine Termine aus KiezCoins erscheinen in Deinem Kalender. Termine aus Deinen Kalendern erscheinen in Routine. Jede Richtung und jeder Kalender hat einen eigenen Schalter."
      />}
      {error ? <Notice variant="warning" message={error} onClose={() => setError(null)} /> : null}

      {/* Export */}
      {importOnly ? null : <SettingRow
        label="Termine aus KiezCoins exportieren"
        caption={exported ? 'Dein Kalender zeigt Deine Termine aus KiezCoins.' : 'Aus. Das Abo bleibt, Dein Kalender zeigt keine Termine aus KiezCoins.'}
        value={exported}
        open={exportOpen}
        onPressLabel={() => setExportOpen((o) => !o)}
        onToggle={exportSwitch}
      />}
      {exportOpen && !importOnly ? (
        <View style={styles.setup}>
          {feed === undefined ? null : feed === null ? (
            <Notice variant="warning" message="Der Link lädt nicht. Das liegt bei uns, nicht an Dir." />
          ) : (
            <>
              {/* Kopieren neben dem Zustand, der neue Link steht als Zurücksetzen unten (Daria, 2026-11-13) */}
              <StatusRow label="Abo-Link aktiv" action={copied ? 'Kopiert' : 'Link kopieren'} onAction={copyLink} />
              <Text style={styles.lead}>Wähle Deinen Kalender:</Text>
              {PROVIDER_ORDER.map((p, i) => (
                // Google und Outlook öffnen eine Website, daher der Web-Pfeil; Apple öffnet die Kalender-App (Daria, 2026-11-23)
                <Button
                  key={p}
                  label={PROVIDER_LABEL[p]}
                  variant={i === 0 ? 'primary' : 'secondary'}
                  iconEnd={p === 'apple' ? undefined : 'external'}
                  onPress={() => subscribe(p)}
                />
              ))}
              {opened ? (
                <Notice
                  variant={opened.failed ? 'warning' : 'info'}
                  message={opened.failed ? 'Dein Gerät hat keine App für diesen Kalender. Kopiere den Abo-Link und füge ihn in Deinem Kalender ein.' : OPENED_HINT[opened.provider]}
                  onClose={() => setOpened(null)}
                />
              ) : null}
              <SetupSteps question={SUBSCRIBE_QUESTION} intro={SUBSCRIBE_INTRO} steps={SUBSCRIBE_STEPS} />
              <QuestionHint
                question="Was erscheint in meinem Kalender?"
                answer="Termine, Aufgaben mit Datum, Erinnerungen an festen Wochentagen und die Einträge Deiner Gruppen. Erinnerungen mit „x-mal pro Woche“ haben keine feste Zeit und bleiben in Routine. Halte den Link geheim: Wer ihn hat, sieht Deine Termine."
              />
              <Button label="Neuen Link erstellen" variant="ghost" onPress={renew} />
            </>
          )}
        </View>
      ) : null}

      {linked === null ? <Notice variant="warning" message="Deine Kalender laden nicht. Das liegt bei uns, nicht an Dir." /> : null}

      {/* Je Dienst eine Gruppe mit Schalter für alle, darunter die einzelnen Kalender */}
      {SOURCES.map((src) =>
        group(
          src.key,
          t('Termine aus {name} anzeigen', { name: src.label }),
          '',
          t('Weiteren {name}-Kalender verbinden', { name: src.label }),
          list.filter((c) => sourceOf(c.url) === src.key),
          () => setupFields(nameFor(src.label), t('Wo finde ich die iCal-Adresse von {name}?', { name: src.label }), src.placeholder, src.howTo),
        ),
      )}

      {/* Kalender auf dem Handy (Android- und iPhone-App), je einer mit eigenem Schalter */}
      {deviceCalendarsSupported ? (
        device === null ? (
          <View style={styles.setup}>
            <Text style={styles.lead}>Routine kann Termine aus den Kalendern auf Deinem Handy zeigen. Sie verlassen Dein Handy nicht.</Text>
            <Button label="Zugriff erlauben" variant="secondary" onPress={() => deviceCalendars(true).then(setDevice)} />
          </View>
        ) : (
          device.map((c) => (
            <SettingRow
              key={c.id}
              label={t('Termine aus {name} anzeigen', { name: c.title })}
              caption="Auf diesem Handy"
              value={chosen.includes(c.id)}
              onToggle={(v) => toggleDevice(c.id, v)}
            />
          ))
        )
      ) : null}

      {/* Andere Kalender, z. B. von einem Verein oder einer Schule */}
      {group(
        'other',
        others.length ? 'Termine aus anderen Kalendern anzeigen' : 'Termine aus einem anderen Kalender anzeigen',
        'Mit iCal-Adresse',
        'Weiteren Kalender verbinden',
        others,
        () =>
          setupFields(
            nameFor(t('Kalender')),
            t('Wo finde ich die iCal-Adresse?'),
            'https://…/kalender.ics',
            'In den Einstellungen Deines Kalenders, oft unter „Teilen“, „Veröffentlichen“ oder „iCal“.',
          ),
      )}

      {hiddenEvents.size ? (
        <Button
          label={hiddenEvents.size === 1 ? 'Ausgeblendeten Termin wieder zeigen' : t('{n} ausgeblendete Termine wieder zeigen', { n: String(hiddenEvents.size) })}
          variant="ghost"
          onPress={showHiddenEvents}
        />
      ) : null}
    </View>
  );
}

/** Schalterzeile mit Zustand darunter; ein Tipp auf den Namen öffnet die Einstellungen (SwitchRow mit `onLabelPress`). */
function SettingRow({
  label,
  caption,
  value,
  open,
  onPressLabel,
  onToggle,
  lamp,
}: {
  label: string;
  caption: string;
  value: boolean;
  /** Lampe vor der Beschreibung: an, wenn verbunden, aus, wenn nicht (Maria, 20.12.2026); ohne Angabe keine */
  lamp?: boolean;
  open?: boolean;
  onPressLabel?: () => void;
  onToggle: (v: boolean) => void;
}) {
  // Texte mit Platzhalter kommen schon übersetzt an; die Suche nach ihnen findet nichts und lässt sie stehen
  return (
    <SwitchRow
      label={label}
      description={lamp === undefined && caption ? caption : undefined}
      details={lamp === undefined ? undefined : <StatusRow caption lit={lamp} label={lamp ? caption : 'Noch nicht verbunden'} />}
      onLabelPress={onPressLabel}
      expanded={open}
      value={value}
      onValueChange={onToggle}
    />
  );
}

const styles = themed(() => StyleSheet.create({
  list: { gap: space[8] },
  // Einzelne Kalender unter dem Schalter ihrer Gruppe, eingerückt
  sub: { paddingLeft: space[16] },
  caption: { ...text.caption, color: color.text.secondary },
  lead: { ...text.body, color: color.text.secondary },
  setup: { gap: space[12], paddingTop: space[8], paddingBottom: space[16] },
}));
