import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { FieldGroup, QuestionHint, SettingsSections } from '@kiezcoins/ui/components/Content';
import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import {
  PUSH_DEFAULTS,
  disablePush,
  enablePush,
  loadPushSettings,
  pushState,
  savePushSetting,
  type PushCategory,
  type PushSettings,
  type PushState,
} from '../../data/push';
import { useExtrasShown } from '../../data/features';
import { useRoutineEnabled } from '../../data/routine';
import { useStore } from '../../data/store';
import { errorText, isModerator } from '../../data/remote';
import { alertChoiceNotSaved } from '@kiezcoins/daten/lib/errors';
import { useFeature } from '../../data/unlock';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { themed, color, text } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Arten mit eigenem Schalter (Daria, 2026-11-16), passend zu den Ereignissen in Migration 20261116000300_push.
 * Reihenfolge (2026-12-23): oben, was sofort kommt, auch nachts (jemand schreibt Dir, Erinnerungen), darunter, was
 * nachts bis 8 Uhr wartet (Migration 20261223000300_push_nachtruhe), zuletzt Meldungen für die Moderation und Neues
 * von KiezCoins selbst. So stimmt die Liste mit „Was kommt nachts?“ überein.
 */
const CATEGORIES: { key: PushCategory; label: string; description: string }[] = [
  { key: 'messages', label: 'Nachrichten', description: 'Neue Nachrichten von Freund:innen' },
  // Maria, 2026-12-20 (Migration 20261220000200_push_kommentare)
  { key: 'comments', label: 'Kommentare', description: 'Kommentare zu Deinen Posts und Antworten auf Deine Kommentare' },
  { key: 'mentions', label: 'Erwähnungen', description: 'Jemand nennt Dich mit @ in einem Post oder Kommentar' },
  // Maria, 2026-12-21 (Migration 20261221000100_push_erinnerungen); nur mit Routine, sonst gibt es nichts zu erinnern.
  // Darin der Kater als Unter-Schalter (KATER)
  {
    key: 'reminders',
    label: 'Erinnerungen und Termine',
    description: 'Tagesplan um 8:00 und kurz vor Deinen Terminen und Fristen',
  },
  // Maria, 2026-12-22 (Migration 20261222000200_push_luecken): Likes zum selben Post höchstens alle 3 Stunden
  { key: 'likes', label: 'Likes und Lob', description: 'Jemandem gefällt Dein Post oder Kommentar, jemand zollt Dir Lob' },
  {
    key: 'challenges',
    label: 'Challenges und Rätsel',
    description: 'Angenommen, Mitmachen, Erledigt gemeldet, Bestätigt, Bezahlt, Dein Rätsel gelöst',
  },
  // Maria, 2026-12-22 (Migration 20261222000200_push_luecken): dieselbe Gruppe höchstens alle 30 Minuten
  { key: 'groups', label: 'Deine Gruppen', description: 'Neue Posts in Deinen Gruppen' },
  { key: 'friends', label: 'Freundschaften und Einladungen', description: 'Freundschaftsanfragen, angenommene Einladungen' },
  {
    key: 'showcase',
    label: 'Schaufenster',
    description: 'Neue Follower:innen, Anfragen und Fragen, neue Posts und Termine der Schaufenster, denen Du folgst, Absagen und Verschiebungen gemerkter Termine',
  },
  // Maria, 2026-12-22 (Migration 20261222000900_push_moderation_weiterposten): nur mit der Funktion Weiterposten
  { key: 'crosspost', label: 'Weiterposten', description: 'Ein Post oder Termin ist auf einer anderen Plattform nicht angekommen' },
  // Maria, 2026-12-22 (dieselbe Migration): nur für Moderator:innen
  { key: 'moderation', label: 'Meldungen', description: 'Neue Meldungen für die Moderation' },
  // Maria, 2026-12-23 (Migration 20261223000200_neuigkeiten)
  { key: 'news', label: 'Neue Funktionen', description: 'Wenn KiezCoins etwas Neues kann und ob Du dafür die App aktualisieren musst' },
];

/**
 * Unter-Schalter von „Erinnerungen und Termine“ (Maria, 2026-12-22/23, Migration 20261223000100_kater_schubser): Die
 * Schubser laufen über die Art `reminders`, wirken also nur, wenn Erinnerungen an sind (UX-Regel: hängt ein Schalter an
 * einem anderen, steht er darin). Name als Hauptwort wie die übrigen Zeilen.
 */
const KATER = {
  key: 'kater' as const,
  label: 'Schubser vom Kater',
  description: 'Wenn ein Wochenziel hinterherhinkt und abends, wenn heute noch etwas offen ist, höchstens zweimal am Tag',
};

/**
 * Unter-Schalter von „Erinnerungen und Termine“ (Maria, 2026-12-28: „Bauen wir das fertig“, Plan „Kalender gemeinsam
 * nutzen“; Migration 20261230003000_kalender_mitteilungen): Mitteilungen aus gemeinsamen Kalendern laufen über die Art
 * `reminders`. Daneben bleibt der Schalter je Kalender auf der Seite der Gruppe.
 */
const SHARED_CALENDARS = {
  key: 'sharedCalendars' as const,
  label: 'Gemeinsame Kalender',
  description: 'Wenn Dich jemand einträgt, ein Eintrag sich ändert oder ausfällt, und vor gemeinsamen Terminen',
};

const REMINDERS_ANSWER =
  'Um 8:00 kommt ein Tagesplan mit allem, was heute ansteht, aber nur an Tagen, an denen etwas ansteht. Dazu vor jedem Termin mit Uhrzeit und jeder Frist wie „bis 18:00“, solange sie nicht erledigt oder ausgesetzt ist: ab Werk 1 Stunde vor einem Termin und 3 Stunden vor einer Frist, bei jeder Erinnerung unter „Erinnerung vorher?“ änderbar. Steht am Termin, wie Du hinkommst, kommt sie Fahrzeit und 20 Minuten vorher, wenn das früher ist. „x-mal pro Woche“ steht im Tagesplan, wenn die Woche knapp wird oder Dein Lieblingstag ist. Gemerkte Termine aus Schaufenstern und Termine aus eingebundenen Kalendern zählen mit; unter Funktionen › Kalender lässt sich das je Kalender abschalten.';

const KATER_ANSWER =
  'Hinkt ein Wochenziel wie „3-mal pro Woche“ hinterher, meldet er sich höchstens einmal am Tag, zu der Uhrzeit, zu der Du es sonst abhakst. Zum selben Ding höchstens zweimal in der Woche, danach ist bis Montag Ruhe. Abends kommt ein kurzer Rückblick, wenn heute noch etwas offen ist. Zwischen 22 und 8 Uhr schweigt er, und hast Du die App drei Tage nicht geöffnet, auch.';

/** Was unter dem Hauptschalter steht, je nach Stand auf diesem Gerät */
const STATE_HINT: Record<PushState, string | null> = {
  on: null,
  off: null,
  denied: 'Dein Browser blockiert Mitteilungen für KiezCoins. Erlaube sie in den Einstellungen des Browsers oder des Handys.',
  install:
    'Auf dem iPhone kommen Push-Nachrichten nur in der Web-App auf dem Home-Bildschirm an. Öffne KiezCoins in Safari, tippe auf „Teilen“ › „Zum Home-Bildschirm“ und schalte sie dort ein.',
  unsupported: 'Dieser Browser kann keine Push-Nachrichten empfangen.',
};

/**
 * Route `account/notifications` (Dein Konto › Benachrichtigungen, Daria, 2026-11-16): Hauptschalter für Push auf
 * diesem Gerät und je Art ein Schalter. Der Hauptschalter meldet nur dieses Gerät an oder ab; `push` in
 * profile_settings bleibt dabei an (seit 2026-12-23) und wird nur beim Einschalten wieder gesetzt, falls er aus war.
 */
export default function Notifications() {
  useLook();
  const goBack = useGoBack();
  const { profile, dispatch, currentUserId, mode } = useStore();
  const [state, setState] = useState<PushState | null>(null);
  const [settings, setSettings] = useState<PushSettings>(PUSH_DEFAULTS);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const live = mode === 'live' && !!currentUserId;
  const routine = useRoutineEnabled();
  const crosspostAvailable = useFeature('weiterposten');
  const crosspostShown = useExtrasShown().weiterposten;
  const crosspost = crosspostAvailable && crosspostShown;
  const [moderator, setModerator] = useState(false);
  // Schalter nur, wo es etwas zu melden gibt: Erinnerungen mit Routine, Weiterposten mit der Funktion, Meldungen für die Moderation
  const shown: Partial<Record<PushCategory, boolean>> = {
    reminders: routine,
    crosspost,
    moderation: moderator,
  };
  const categories = CATEGORIES.filter((c) => shown[c.key] ?? true);

  useEffect(() => {
    pushState().then(setState, () => setState('unsupported'));
    if (live) loadPushSettings(currentUserId).then((s) => s && setSettings(s));
    if (live) isModerator().then(setModerator, () => setModerator(false));
  }, [live, currentUserId]);

  const master = profile.push && state === 'on';
  const canSwitch = state === 'on' || state === 'off';

  const toggleMaster = async (on: boolean) => {
    setBusy(true);
    setProblem(null);
    try {
      // Direkt aus dem Tippen: Safari fragt nur dann nach der Erlaubnis
      const next = on ? await enablePush() : await disablePush();
      setState(next);
      // Ausschalten meldet nur dieses Gerät ab (2026-12-23): Bis dahin setzte es auch den Schalter am Konto auf aus,
      // und dann kam auf keinem Gerät mehr etwas an, obwohl hier „Auf diesem Gerät“ steht.
      if (on && next === 'on' && !profile.push) dispatch({ type: 'updateProfile', patch: { push: true } });
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const toggleCategory = async (key: PushCategory, on: boolean) => {
    setSettings((s) => ({ ...s, [key]: on }));
    if (!live) return;
    const error = await savePushSetting(currentUserId, key, on);
    if (!error) return;
    setSettings((s) => ({ ...s, [key]: !on }));
    alertChoiceNotSaved(error);
  };

  const hint = state ? STATE_HINT[state] : null;
  return (
    <SubScreen title="Benachrichtigungen" navigation="back" onLeadingPress={goBack}>
      {/* Abschnitte wie auf „Funktionen“ (SettingsSections, Daria, 2026-12-02): Schalterzeilen ohne eigene Liste dazwischen */}
      <SettingsSections>
        <FieldGroup heading label="Auf diesem Gerät">
          <SwitchRow
            label="Push-Nachrichten"
            description={master ? 'Auf diesem Gerät eingeschaltet' : 'Auf diesem Gerät ausgeschaltet'}
            value={master}
            onValueChange={(on) => (canSwitch && !busy ? toggleMaster(on) : undefined)}
          />
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
          {problem ? <Text style={styles.error}>{problem}</Text> : null}
        </FieldGroup>
        {/* Untergeordnete Einstellungen verschwinden, wenn die übergeordnete aus ist (Maria, 2026-12-20:
            „wir folgen immer dem Muster, dass untergeordnete Einstellungen verschwinden, wenn übergeordnete aus sind“) */}
        {master ? (
          <FieldGroup heading label="Wofür?">
            {categories.map((c) => (
              <SwitchRow
                key={c.key}
                label={c.label}
                description={c.description}
                value={settings[c.key]}
                onValueChange={(on) => toggleCategory(c.key, on)}
              >
                {c.key === 'messages' ? (
                  <>
                    <SwitchRow
                      label="Textvorschau"
                      description={
                        settings.messagePreview
                          ? 'Die Mitteilung zeigt, was geschrieben wurde'
                          : 'Die Mitteilung nennt nur, wer Dir geschrieben hat'
                      }
                      value={settings.messagePreview}
                      onValueChange={(on) => toggleCategory('messagePreview', on)}
                    />
                    <SwitchRow
                      label="Profilbild"
                      description={
                        settings.messageAvatar
                          ? 'Am iPhone mit dem Profilbild der Person, die schreibt'
                          : 'Mit dem Symbol von KiezCoins'
                      }
                      value={settings.messageAvatar}
                      onValueChange={(on) => toggleCategory('messageAvatar', on)}
                    />
                  </>
                ) : c.key === 'reminders' ? (
                  <>
                    <QuestionHint question="Wann werde ich erinnert?" answer={REMINDERS_ANSWER} />
                    <SwitchRow
                      label={KATER.label}
                      description={KATER.description}
                      value={settings.kater}
                      onValueChange={(on) => toggleCategory(KATER.key, on)}
                    >
                      <QuestionHint question="Wann meldet sich der Kater?" answer={KATER_ANSWER} />
                    </SwitchRow>
                    <SwitchRow
                      label={SHARED_CALENDARS.label}
                      description={SHARED_CALENDARS.description}
                      value={settings.sharedCalendars}
                      onValueChange={(on) => toggleCategory(SHARED_CALENDARS.key, on)}
                    />
                  </>
                ) : undefined}
              </SwitchRow>
            ))}
          </FieldGroup>
        ) : null}
        {master ? (
          <QuestionHint
            question="Was bekomme ich nachts?"
            answer={
              moderator
                ? 'Nachrichten, Kommentare, Erwähnungen, Erinnerungen, Termine und Meldungen für die Moderation kommen sofort, auch nachts. Alles andere, etwa Likes, neue Posts in Gruppen und Schaufenstern oder neue Funktionen, wartet zwischen 22 und 8 Uhr und kommt um 8 Uhr gesammelt. Solange Du einen Chat offen hast, kommt keine Mitteilung zu Nachrichten, denn die siehst Du dort schon.'
                : 'Nachrichten, Kommentare, Erwähnungen, Erinnerungen und Termine kommen sofort, auch nachts. Alles andere, etwa Likes, neue Posts in Gruppen und Schaufenstern oder neue Funktionen, wartet zwischen 22 und 8 Uhr und kommt um 8 Uhr gesammelt. Solange Du einen Chat offen hast, kommt keine Mitteilung zu Nachrichten, denn die siehst Du dort schon.'
            }
          />
        ) : null}
        <QuestionHint
          question="Auf welchen Geräten bekomme ich Mitteilungen?"
          answer="Auf jedem Gerät, auf dem Du Push-Nachrichten hier eingeschaltet hast. Ausschalten gilt nur für das Gerät, auf dem Du es tust. Die Schalter unter „Wofür?“ erscheinen, sobald Push-Nachrichten auf diesem Gerät an sind, und gelten für alle Deine Geräte."
        />
      </SettingsSections>
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  hint: { ...text.hint, color: color.text.secondary },
  error: { ...text.hint, color: color.accent.error },
}));
