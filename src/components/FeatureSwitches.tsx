import type { ReactNode } from 'react';

import {
  MODES,
  setModeHidden,
  setPostsShown,
  setCardMotion,
  setFaceShown,
  setKaterSound,
  setRoutineShown,
  setRoutineStandard,
  setStandardMode,
  useExtrasShown,
  useModes,
  usePostsShown,
  useCardMotion,
  useFaceShown,
  useKaterSounds,
  useRoutineShown,
  type KaterSounds,
  type Mode,
  type PostFeed,
} from '../data/features';
import { useCrosspostAvailable, useCrosspostEnabled } from '../data/crosspost';
import { useCalendarAvailable, useCalendarOn, useRoutineAvailable, useRoutineIsStandard } from '../data/routine';
import { useShowcaseEnabled } from '../data/showcase';
import { useStore } from '../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { useFeature } from '../data/unlock';
import { PrivateSignalProvider } from '@kiezcoins/ui/theme/signal';
import { color, text } from '@kiezcoins/ui/theme/tokens';
import { FieldGroup, SettingsSections } from '@kiezcoins/ui/components/Content';
import { MODE_OF_TAB, Segments, TAB_OF_MODE, TabsNavigation } from './FeedHeader';
import { ME_TABS } from './feed/feedConstants';
import { useCalendarSwitchCount } from '@kiezcoins/routine/CalendarSettings';
import { useCrosspostSwitchCount } from './CrosspostSwitches';
import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { Text } from '@kiezcoins/ui/components/T';

/**
 * Modi Privat, Gruppe, Kiez (Onboarding und Dein Konto › Funktionen, Daria, 27.10.2026): Der Schalter (vorher ein Auge,
 * Daria, 08.11.2026) blendet einen Modus aus; der letzte sichtbare bleibt an. Darüber der Standard (ganz oben, Daria, 09.11.2026), der im Umschalter oben vorausgewählt ist,
 * als derselbe waagerechte Umschalter wie im Feed.
 * Ganz unten Bilder und Textposts je für Kiez und Überall (Daria, 09.11.2026). Ein Schalter lässt sich nur bedienen,
 * wenn sein Modus sichtbar ist, sonst ist er ausgegraut.
 * Routine (Erinnerungen) steht als erster Punkt unter „Feeds & Modi“ und lässt sich als Standard wählen; dann öffnet
 * die App beim Start die Routine (Daria, 2026-11-10). Überschriften im Stil `heading` (Daria, 2026-11-10).
 */

type StandardKey = Mode | 'routine';

/** Modi mit Schalter: alle außer dem Kiez, der immer an ist (Maria Arkadieff, 2026-12-20) */
const SWITCHED_MODES = MODES.filter((m) => m.key !== 'kiez');

const POST_SWITCHES: { feed: PostFeed; label: string }[] = [
  { feed: 'kiez', label: 'Bilder und Textposts im Kiez-Feed anzeigen' },
  { feed: 'everywhere', label: 'Bilder und Textposts im „Überall“-Feed anzeigen' },
];
/**
 * „Gesicht zeigen“ (Maria Arkadieff, 2026-12-22), gleiche Beschreibung im Onboarding (AreaSwitches). Aus, bis die Person
 * es einschaltet; der Schalter ist ihre Einwilligung („Nur einschalten mit ausdrücklicher Erlaubnis“).
 */
export const FACE_SWITCH = {
  label: 'Gesicht zeigen',
  description: 'Im Gespräch mit Cat The Käptn wertet eine KI auf Deinem Gerät Deinen Gesichtsausdruck aus und schickt nur den erkannten Ausdruck ohne Namen und Konto an Anthropic. Das Cat The Käptn Modell errät daraus, wie es Dir möglicherweise geht. Bilder verlassen Dein Gerät nicht. Mit dem Einschalten willigst Du ein.',
};

/** Katerlaute (Daria, 2026-11-30): bei Erinnerungen an, beim Hallo-Sagen aus */
const KATER_SOUND_SWITCHES: { key: keyof KaterSounds; label: string; hint: string }[] = [
  { key: 'reminders', label: 'Bei Erinnerungen', hint: 'Der Kater miaut, wenn er Dich im Feed erinnert, knurrt, wenn es eilt, und trillert, wenn Du alles für heute geschafft hast.' },
  { key: 'hello', label: 'Beim Hallo-Sagen', hint: 'Der Kater gurrt, wenn Du ihn antippst oder Hallo sagst.' },
];

/**
 * Zählung „5 von 12 an“ unter Dein Konto › Funktionen (Daria, 2026-11-30: „Alle Funktionen zählen“): jeder Schalter,
 * der auf der Seite steht. Hier Feeds & Modi und Arten von Content, dazu Weiterposten und Kalender, wenn die Seite sie
 * zeigt. Ein ausgegrauter Schalter zählt als aus. `null`, bis Weiterposten und Kalender geladen sind.
 */
export function useFunctionCount(): { on: number; all: number } | null {
  const modes = useModes();
  const postsShown = usePostsShown();
  const routineAvailable = useRoutineAvailable();
  const routineShown = useRoutineShown();
  const cardMotion = useCardMotion();
  const katerSounds = useKaterSounds();
  const faceUnlocked = useFeature('gesicht');
  const talkUnlocked = useFeature('kater_ki');
  const faceAvailable = faceUnlocked && talkUnlocked;
  const faceShown = useFaceShown();
  const showcaseAvailable = useShowcaseEnabled();
  const extras = useExtrasShown();
  const crosspostAvailable = useCrosspostAvailable();
  const crosspostOn = useCrosspostEnabled();
  const calendarAvailable = useCalendarAvailable();
  const calendarOn = useCalendarOn();
  const crosspost = useCrosspostSwitchCount();
  const calendar = useCalendarSwitchCount();
  if ((crosspostOn && !crosspost) || (calendarOn && !calendar)) return null;
  // Je Abschnitt zählt der Schalter für die ganze Funktion mit (Daria, 01.12.2026), aus zählt nur er
  const section = (available: boolean, on: boolean, inner: { on: number; all: number } | null) =>
    !available ? null : on && inner ? { on: inner.on + 1, all: inner.all + 1 } : { on: 0, all: 1 };
  const rows = [
    ...(showcaseAvailable ? [extras.schaufenster] : []),
    ...(routineAvailable ? (routineShown ? [true, cardMotion] : [false]) : []),
    ...(faceAvailable ? [faceShown] : []),
    ...SWITCHED_MODES.map((m) => modes.isVisible(m.key)),
    ...POST_SWITCHES.filter((p) => modes.isVisible(p.feed)).map((p) => postsShown[p.feed]),
    ...KATER_SOUND_SWITCHES.filter((k) => k.key !== 'reminders' || (routineAvailable && routineShown)).map((k) => katerSounds[k.key]),
  ];
  const sections = [section(crosspostAvailable, crosspostOn, crosspost), section(calendarAvailable, calendarOn, calendar)];
  return sections.reduce<{ on: number; all: number }>(
    (sum, s) => (s ? { on: sum.on + s.on, all: sum.all + s.all } : sum),
    { on: rows.filter(Boolean).length, all: rows.length },
  );
}

/** `children`: weitere Abschnitte im selben Abstand, z. B. Weiterposten unter Dein Konto › Funktionen */
export function FeatureSwitches({ children }: { children?: ReactNode } = {}) {
  const { currentUserId } = useStore();
  const modes = useModes();
  const postsShown = usePostsShown();
  const lastVisible = modes.visible.length === 1;
  const routineAvailable = useRoutineAvailable();
  const routineShown = useRoutineShown();
  const cardMotion = useCardMotion();
  const routineStandard = useRoutineIsStandard();
  const katerSounds = useKaterSounds();
  const faceUnlocked = useFeature('gesicht');
  const talkUnlocked = useFeature('kater_ki');
  const faceAvailable = faceUnlocked && talkUnlocked;
  const faceShown = useFaceShown();
  // Derselbe Umschalter wie oben im Feed (Daria, 2026-11-17): „Me & Myself“ links als eigene Spur, darin Privat und
  // Routine; daneben Gruppen, Kiez, Überall mit denselben Namen. Hat „Me & Myself“ beides, wählt darunter derselbe
  // zweite Umschalter wie im Feed „Meine Struktur“ (Routine) oder „Mein Feed“ (Privat).
  const routineLead = routineAvailable && routineShown;
  const privateOn = modes.isVisible('private');
  const meOn = routineLead || privateOn;
  const meBoth = routineLead && privateOn;
  const meActive = meOn && (routineStandard || modes.standard === 'private');
  const others = modes.visible.filter((m) => m !== 'private');
  const shown = (meOn ? 1 : 0) + others.length;

  const toggle = (mode: Mode) => {
    if (currentUserId) setModeHidden(currentUserId, mode, modes.isVisible(mode));
  };
  const choose = (key: StandardKey) => {
    if (!currentUserId) return;
    if (key === 'routine') setRoutineStandard(currentUserId);
    else setStandardMode(currentUserId, key);
  };
  // Wie im Feed: „Me & Myself“ öffnet zuerst den privaten Feed, ohne ihn die Routine
  const chooseMe = () => {
    if (!meActive) choose(privateOn ? 'private' : 'routine');
  };

  return (
    <SettingsSections>
      {shown > 1 ? (
        <FieldGroup heading label="Standard">
          <Text style={[text.caption, { color: color.text.secondary }]}>
            {routineStandard ? 'Die App öffnet mit Deiner Routine.' : 'Dieser Modus ist oben im Umschalter vorausgewählt.'}
          </Text>
          <TabsNavigation
            selectedKey={TAB_OF_MODE[modes.standard]}
            onChange={(tab) => {
              const mode = MODE_OF_TAB[tab];
              if (mode) choose(mode);
            }}
            visible={meOn ? others : modes.visible}
            accent
            lead={meOn ? { label: t('Me & Myself'), active: meActive, private: true, onPress: chooseMe } : undefined}
          />
          {meActive && meBoth ? (
            <PrivateSignalProvider value>
              <Segments
                accent
                tabs={ME_TABS}
                selectedKey={routineStandard ? 'structure' : 'private'}
                onChange={(key) => choose(key === 'structure' ? 'routine' : 'private')}
              />
            </PrivateSignalProvider>
          ) : null}
        </FieldGroup>
      ) : null}
      <FieldGroup heading label="Feeds & Modi anzeigen oder ausblenden">
        {/* Routine als erster Punkt (Daria, 2026-11-10); Feature `routine` */}
        {routineAvailable ? (
          // Routine als Ganzes, darin Erinnerungen und Kalender (Daria, 2026-11-13)
          <SwitchRow
            label="Routine"
            description="Erinnerungen, Termine und der Kater, der Dich erinnert."
            dimmed={!routineShown}
            value={routineShown}
            onValueChange={(v) => currentUserId && setRoutineShown(currentUserId, v)}
          />
        ) : null}
        {/* Bewegte Karten als ein Paket (Daria, 2026-11-13). Gehört zur Routine und verschwindet, wenn sie aus ist, statt grau
            und gesperrt „an“ zu zeigen (Maria, 20.12.2026: „Wieso ist das ausgegraut?“; untergeordnete Schalter verschwinden) */}
        {routineAvailable && routineShown ? (
          <SwitchRow
            label="Bewegte Karten"
            description="Karten liegen schräg, Dringendes wackelt. Halten und ziehen: rechts erledigt, links abbrechen, oben später."
            dimmed={!cardMotion}
            value={cardMotion}
            onValueChange={(v) => currentUserId && setCardMotion(currentUserId, v)}
          />
        ) : null}
        {SWITCHED_MODES.map((m) => {
          const visible = modes.isVisible(m.key);
          const locked = visible && lastVisible;
          return (
            <SwitchRow key={m.key} label={m.label} description={m.description} dimmed={!visible} locked={locked} value={visible} onValueChange={() => toggle(m.key)} />
          );
        })}
      </FieldGroup>
      <FieldGroup heading label="Arten von Posts anzeigen oder ausblenden">
        {/* Nur für sichtbare Feeds; ist der Feed aus, verschwindet der Schalter, statt grau „an“ zu zeigen (Maria, 20.12.2026) */}
        {POST_SWITCHES.filter((p) => modes.isVisible(p.feed)).map((p) => {
          return (
            <SwitchRow
              key={p.feed}
              label={p.label}
              description="Posts ohne Challenge. Du kannst Bilder und Texte trotzdem posten."
              dimmed={!postsShown[p.feed]}
              value={postsShown[p.feed]}
              onValueChange={(v) => currentUserId && setPostsShown(currentUserId, p.feed, v)}
            />
          );
        })}
      </FieldGroup>
      {/* „Gesicht zeigen“ gehört zum Gespräch mit dem Kater und erscheint nur, wenn es das gibt (Maria Arkadieff, 2026-12-22) */}
      {faceAvailable ? (
        <FieldGroup heading label="Gespräch mit dem Kater">
          <SwitchRow
            label={FACE_SWITCH.label}
            description={FACE_SWITCH.description}
            dimmed={!faceShown}
            value={faceShown}
            onValueChange={(v) => currentUserId && setFaceShown(currentUserId, v)}
          />
        </FieldGroup>
      ) : null}
      {/* Katerlaute (Daria, 2026-11-30): Stummschalter hat Vorrang, laufende Musik läuft weiter (lib/katerSound.ts) */}
      <FieldGroup heading label="Katerlaute">
        {/* Erinnerungen gibt es nur mit sichtbarer Routine; ohne sie verschwindet der Schalter wie „Bewegte Karten“ (Maria, 20.12.2026) */}
        {KATER_SOUND_SWITCHES.filter((k) => k.key !== 'reminders' || (routineAvailable && routineShown)).map((k) => {
          return (
            <SwitchRow
              key={k.key}
              label={k.label}
              description={k.hint}
              toggleLabel={`Katerlaute: ${k.label}`}
              dimmed={!katerSounds[k.key]}
              value={katerSounds[k.key]}
              onValueChange={(v) => currentUserId && setKaterSound(currentUserId, k.key, v)}
            />
          );
        })}
      </FieldGroup>
      {children}
    </SettingsSections>
  );
}
