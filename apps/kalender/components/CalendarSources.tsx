import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { loadLinkedCalendars, setLinkedCalendarShown, type LinkedCalendar } from '@kiezcoins/daten/data/calendar';
import type { OwnSource } from '@kiezcoins/daten/data/calendarSources';
import { loadSavedEvents } from '@kiezcoins/daten/data/savedEvents';
import { loadSharedCalendars, setCalendarPrefs, type SharedCalendar } from '@kiezcoins/daten/data/groupCalendar';
import { alertChoiceNotSaved } from '@kiezcoins/daten/lib/errors';
import { setCalendarShown, useHiddenCalendars } from '@kiezcoins/daten/data/shownCalendars';
import { t } from '@kiezcoins/sprache/texts';
import { APP_NAME } from '@kiezcoins/sprache/appNames';
import { Button } from '@kiezcoins/ui/components/Button';
import { Toggle } from '@kiezcoins/ui/components/Form';
import { Text } from '@kiezcoins/ui/components/T';
import { FieldGroup, SettingsSections } from '@kiezcoins/ui/components/Content';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { NavRow } from '@kiezcoins/ui/components/Rows';
import { color, font, radius, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { Sign } from './DayList';

/** „Kalender teilen“ legt im Kalender selbst einen gemeinsamen Kalender an (Seite `teilen`, Blatt E) */
export const shareCalendar = () => router.push('/teilen');
/** „Mit Passcode beitreten“: Seite `beitreten` ohne Code (2026-12-30) */
export const joinCalendar = () => router.push('/beitreten');

/** Gruppen in KiezCoins Social: dort werden sie gegründet, verlassen und eingestellt */
const NETWORK_GROUPS = 'https://app.kiezcoins.de/network/groups';

const OWN: { source: OwnSource; label: string; sign: 'termin' | 'aufgabe' | 'saved' }[] = [
  { source: 'termine', label: 'Meine Termine', sign: 'termin' },
  { source: 'aufgaben', label: 'Aufgaben', sign: 'aufgabe' },
  // Maria Arkadieff, 2026-12-30: „Gemerkte Events aus KiezCoins“ statt „Gemerkt“ (englisch kam „Noted“ heraus)
  { source: 'gemerkt', label: 'Gemerkte Events aus {social}', sign: 'saved' },
];

/**
 * „Deine Kalender“ (Blatt F): eigene Einträge, verbundene und gemeinsame Kalender je mit Schalter. Am Desktop in der
 * linken Spalte (`compact`), am Handy als eigene Seite. Eigene Arten merkt das Gerät, verbundene und gemeinsame
 * Kalender schalten im Konto wie in KiezCoins. `onChange` lädt danach den Kalender neu.
 */
export function CalendarSources({ me, compact, onChange }: { me: string; compact?: boolean; onChange?: () => void }) {
  const hidden = useHiddenCalendars();
  const [linked, setLinked] = useState<LinkedCalendar[]>([]);
  const [shared, setShared] = useState<SharedCalendar[]>([]);
  // Gemerktes aus KiezCoins Social: Die Zeile steht nur, wenn etwas gemerkt ist oder ihr Schalter aus ist
  const [anySaved, setAnySaved] = useState(false);
  const load = useCallback(() => {
    loadLinkedCalendars().then((l) => setLinked(l ?? []));
    loadSharedCalendars(me).then(setShared);
    loadSavedEvents(me).then((l) => setAnySaved(l.length > 0));
  }, [me]);
  useFocusEffect(load);
  useEffect(load, [load]);

  // Nicht gespeichert: gespeicherten Stand neu laden und sagen, dass es nicht geklappt hat (Maria Arkadieff, 2026-12-30)
  const saved = (ok: boolean) => {
    if (ok) return onChange?.();
    load();
    alertChoiceNotSaved();
  };
  const flipLinked = (c: LinkedCalendar, shown: boolean) => {
    setLinked((all) => all.map((x) => (x.id === c.id ? { ...x, shown } : x)));
    void setLinkedCalendarShown(c.id, shown).then(saved);
  };
  const flipShared = (g: SharedCalendar, shown: boolean) => {
    setShared((all) => all.map((x) => (x.id === g.id ? { ...x, shown } : x)));
    void setCalendarPrefs(g.id, { shown, notify: g.notify }).then(saved);
  };

  // Raster (Maria, 2026-12-29: „kein sauberes Grid“): Zeichen und Profilkreise stehen in einer Spalte so breit wie der
  // breiteste Stapel, damit alle Namen an einer Kante beginnen
  const lead = { width: Math.max(SIGN_COLUMN, ...shared.map((g) => facesWidth(g.people.length, !!compact))) };
  const network = shared.filter((g) => g.createdIn === 'network');
  const groupRows = (list: SharedCalendar[]) => (
    <View style={!compact && list.length ? styles.sharedList : undefined}>
      {list.map((g) => (
        <Row
          key={g.id}
          compact={compact}
          lined={!compact}
          lead={<Faces people={g.people} small={compact} />}
          leadStyle={lead}
          label={g.name}
          own
          note={compact ? undefined : g.people.length === 1 ? t('1 Person') : t('{count} Personen', { count: g.people.length })}
          value={g.shown}
          onChange={(v) => flipShared(g, v)}
          onOpen={() => router.push(`/gruppe?id=${g.id}`)}
        />
      ))}
    </View>
  );
  // Am Handy eine Einstellungsseite: Abschnitte mit der Überschrift aus dem Designsystem (`FieldGroup heading`, wie in
  // „Dein Konto“; Maria, 2026-12-29: „hatten wir nicht andere Überschriften-Stile … aus dem Design-System?“). In der
  // schmalen Spalte am Desktop bleibt die kleine graue Überschrift aus Blatt F.
  const part = (label: string, children: ReactNode, end?: ReactNode) =>
    compact ? (
      <View>
        {end ? (
          <View style={[styles.headingRow, styles.headingCompact]}>
            <Text style={[styles.heading, styles.headingFlat]}>{label}</Text>
            {end}
          </View>
        ) : (
          <Text style={[styles.heading, styles.headingCompact]}>{label}</Text>
        )}
        {children}
      </View>
    ) : (
      <FieldGroup heading label={label}>
        {children}
      </FieldGroup>
    );
  const sections = (
    <>
      {part(
        'Nur für Dich',
        <>
          {OWN.filter((o) => o.source !== 'gemerkt' || anySaved || hidden.has(o.source)).map((o) => (
            <Row
              key={o.source}
              compact={compact}
              lead={<Sign sign={o.sign} quiet={false} />}
              leadStyle={lead}
              label={t(o.label, { social: APP_NAME.social })}
              translated
              value={!hidden.has(o.source)}
              onChange={(v) => {
                setCalendarShown(o.source, v);
                onChange?.();
              }}
            />
          ))}
          {linked.map((c) => (
            <Row key={c.id} compact={compact} lead={<Sign sign="linked" quiet={false} />} leadStyle={lead} label={c.name} own value={c.shown} onChange={(v) => flipLinked(c, v)} />
          ))}
        </>,
      )}
      {part(
        'Geteilte Kalender',
        <>
          {/* Beitreten mit Passcode (2026-12-30): Ein Weg im Text ist immer ein Link (design/UX_UI_Regeln.md) */}
          {compact ? null : (
            <Text style={styles.explain}>
              {t('Kalender, die Du mit „Kalender teilen“ angelegt hast oder in die Dich jemand eingeladen hat. Alle darin sehen sie und tragen ein.')}{' '}
              <Text style={styles.inlineLink} accessibilityRole="link" onPress={joinCalendar}>
                {t('Mit Passcode beitreten')}
              </Text>
            </Text>
          )}
          {groupRows(shared.filter((g) => g.createdIn === 'calendar'))}
          {compact ? (
            // „+“ in der Spalte der Zeichen, der Text an der Kante der Namen (Blatt F, Desktop)
            <Pressable style={({ pressed }) => [styles.share, pressed && styles.pressed]} accessibilityRole="button" onPress={shareCalendar}>
              <View style={[styles.lead, lead]}>
                <Text style={styles.shareLink}>+</Text>
              </View>
              <Text style={styles.shareLink}>Kalender teilen</Text>
            </Pressable>
          ) : null}
          {compact ? (
            <Pressable style={({ pressed }) => [styles.share, pressed && styles.pressed]} accessibilityRole="link" onPress={joinCalendar}>
              <View style={[styles.lead, lead]} />
              <Text style={styles.shareLink}>Mit Passcode beitreten</Text>
            </Pressable>
          ) : null}
        </>,
      )}
      {network.length
        ? part(
            t('Gruppen aus {social}', { social: APP_NAME.social }),
            <>
              {groupRows(network)}
              {/* Herkunft wie „In KiezCoins Social einstellen ↗“ bei den Mitteilungen */}
              {compact ? null : <NavRow label="Gruppen bearbeiten" value={t('In {social}', { social: APP_NAME.social })} iconEnd="external" onPress={openNetwork} />}
            </>,
            // Am Desktop: Pfeil nach draußen am Ende der Überschrift
            <IconButton icon="external" iconSize={14} iconColor={color.text.secondary} accessibilityLabel={t('Gruppen in {social} bearbeiten', { social: APP_NAME.social })} onPress={openNetwork} style={styles.headingIcon} />,
          )
        : null}
    </>
  );
  return compact ? <View style={styles.compact}>{sections}</View> : <SettingsSections>{sections}</SettingsSections>;
}

const openNetwork = () => void Linking.openURL(NETWORK_GROUPS);

function Row({
  lead,
  label,
  note,
  own,
  translated,
  value,
  onChange,
  compact,
  lined,
  onOpen,
  leadStyle,
}: {
  lead: ReactNode;
  /** Breite der Spalte für Zeichen und Profilkreise, für alle Zeilen gleich */
  leadStyle?: { width: number };
  label: string;
  note?: string;
  /** Name, den jemand selbst vergeben hat: nicht übersetzen, eine Zeile */
  own?: boolean;
  /** Schon übersetzt (Text mit Platzhalter); bricht um wie jeder Text */
  translated?: boolean;
  value: boolean;
  onChange: (v: boolean) => void;
  compact?: boolean;
  lined?: boolean;
  /** Gemeinsamer Kalender: Name antippen öffnet seine Seite (Blatt E „Familie“), der Schalter bleibt der Schalter */
  onOpen?: () => void;
}) {
  return (
    <View style={[styles.row, compact && styles.rowCompact, lined && styles.rowLined]}>
      <Pressable style={({ pressed }) => [styles.open, compact && styles.openCompact, pressed && !!onOpen && styles.pressed]} onPress={onOpen} disabled={!onOpen} accessibilityRole={onOpen ? 'button' : undefined}>
        <View style={[styles.lead, leadStyle]}>{lead}</View>
        <View style={styles.texts}>
          <Text noTranslate={own} translated={translated} numberOfLines={own ? 1 : undefined} style={compact ? styles.labelCompact : styles.label}>
            {label}
          </Text>
          {note ? <Text style={styles.note}>{note}</Text> : null}
        </View>
      </Pressable>
      <Toggle label={label} value={value} onValueChange={onChange} small={compact} />
    </View>
  );
}

const SIGN_COLUMN = 14;
const faceSize = (small: boolean) => (small ? 18 : 24);
/** Breite eines Stapels aus `count` Profilkreisen (höchstens vier, überlappend) */
const facesWidth = (count: number, small: boolean) => {
  const d = faceSize(small);
  const n = Math.min(4, Math.max(1, count));
  return d + (n - 1) * (d - Math.round(d * 0.3));
};

/** Initialen der Leute einer Gruppe, überlappend wie im Entwurf; höchstens vier */
export function Faces({ people, small }: { people: SharedCalendar['people']; small?: boolean }) {
  const d = faceSize(!!small);
  return (
    <View style={styles.faces}>
      {people.slice(0, 4).map((p, i) => (
        <View key={p.userId} style={[styles.face, { width: d, height: d }, i > 0 && { marginLeft: -Math.round(d * 0.3) }]}>
          <Text noTranslate style={[styles.initial, { fontSize: Math.round(d * 0.42) }]}>
            {(p.handle.replace(/^@/, '')[0] ?? '·').toUpperCase()}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Knopf „Kalender teilen“ unten auf der Seite (am Desktop steht er als Zeile in der Spalte) */
export function ShareButton() {
  return <Button label="Kalender teilen" icon="plus" variant="secondary" onPress={shareCalendar} />;
}

const styles = themed(() =>
  StyleSheet.create({
    page: { gap: space[32] },
    compact: { gap: space[24] },
    heading: { ...text.caption, color: color.text.secondary, marginBottom: space[8] },
    headingCompact: { marginBottom: space[4] },
    headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[8], marginBottom: space[8] },
    headingFlat: { marginBottom: 0 },
    // Tippfläche 44 ragt in die Zeile, das Zeichen steht bündig rechts über den Schaltern
    headingIcon: { marginVertical: -space[16], marginRight: -space[12] },
    explain: { ...text.body, color: color.text.primary, marginBottom: space[8] },
    row: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[8] },
    rowCompact: { paddingVertical: space[4], gap: space[8] },
    sharedList: { borderBottomWidth: 1, borderBottomColor: color.line.hairline },
    rowLined: { borderTopWidth: 1, borderTopColor: color.line.hairline, paddingVertical: space[12] },
    lead: { minWidth: SIGN_COLUMN, alignItems: 'flex-start' },
    texts: { flex: 1, minWidth: 0 },
    // Lead und Name als eine Fläche zum Antippen, in denselben Abständen wie die Zeile
    open: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space[12] },
    openCompact: { gap: space[8] },
    pressed: { opacity: 0.6 },
    label: { ...text.body, color: color.text.primary },
    labelCompact: { ...text.caption, color: color.text.primary },
    note: { ...text.caption, color: color.text.secondary },
    faces: { flexDirection: 'row' },
    face: {
      borderRadius: radius.full,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: color.text.primary,
      backgroundColor: color.bg.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    initial: { fontFamily: font.meta, color: color.text.primary },
    share: { flexDirection: 'row', alignItems: 'center', gap: space[8], paddingVertical: space[8] },
    shareLink: { ...text.caption, color: color.text.secondary },
    inlineLink: { textDecorationLine: 'underline' },
  }),
);
