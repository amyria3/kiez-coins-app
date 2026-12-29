import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { loadLinkedCalendars, setLinkedCalendarShown, type LinkedCalendar } from '@kiezcoins/daten/data/calendar';
import type { OwnSource } from '@kiezcoins/daten/data/calendarSources';
import { loadSharedCalendars, setCalendarPrefs, type SharedCalendar } from '@kiezcoins/daten/data/groupCalendar';
import { setCalendarShown, useHiddenCalendars } from '@kiezcoins/daten/data/shownCalendars';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { Toggle } from '@kiezcoins/ui/components/Form';
import { Text } from '@kiezcoins/ui/components/T';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { color, font, radius, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { Sign } from './DayList';

/** „Kalender teilen“ legt im Kalender selbst einen gemeinsamen Kalender an (Seite `teilen`, Blatt E) */
export const shareCalendar = () => router.push('/teilen');

/** Gruppen in KiezCoins Network: dort werden sie gegründet, verlassen und eingestellt */
const NETWORK_GROUPS = 'https://app.kiezcoins.de/network/groups';

const OWN: { source: OwnSource; label: string; sign: 'termin' | 'aufgabe' | 'saved' }[] = [
  { source: 'termine', label: 'Meine Termine', sign: 'termin' },
  { source: 'aufgaben', label: 'Aufgaben', sign: 'aufgabe' },
  { source: 'gemerkt', label: 'Gemerkt', sign: 'saved' },
];

/**
 * „Deine Kalender“ (Blatt F): eigene Einträge, verbundene und gemeinsame Kalender je mit Schalter. Am Desktop in der
 * linken Spalte (`compact`), am Handy als eigene Seite. Eigene Arten merkt das Gerät, verbundene und gemeinsame
 * Kalender schalten im Konto wie in KiezCoins. `onChange` lädt danach den Kalender neu.
 */
export function CalendarSources({ me, compact, rail, onChange }: { me: string; compact?: boolean; rail?: boolean; onChange?: () => void }) {
  const hidden = useHiddenCalendars();
  const [linked, setLinked] = useState<LinkedCalendar[]>([]);
  const [shared, setShared] = useState<SharedCalendar[]>([]);
  const load = useCallback(() => {
    loadLinkedCalendars().then((l) => setLinked(l ?? []));
    loadSharedCalendars(me).then(setShared);
  }, [me]);
  useFocusEffect(load);
  useEffect(load, [load]);

  const flipLinked = (c: LinkedCalendar, shown: boolean) => {
    setLinked((all) => all.map((x) => (x.id === c.id ? { ...x, shown } : x)));
    void setLinkedCalendarShown(c.id, shown).then((ok) => (ok ? onChange?.() : load()));
  };
  const flipShared = (g: SharedCalendar, shown: boolean) => {
    setShared((all) => all.map((x) => (x.id === g.id ? { ...x, shown } : x)));
    void setCalendarPrefs(g.id, { shown, notify: g.notify }).then((ok) => (ok ? onChange?.() : load()));
  };

  // Raster (Maria, 2026-12-29: „kein sauberes Grid“): Zeichen und Profilkreise stehen in einer Spalte so breit wie der
  // breiteste Stapel, damit alle Namen an einer Kante beginnen
  const lead = { width: Math.max(SIGN_COLUMN, ...shared.map((g) => facesWidth(g.people.length, !!compact))) };
  // Eingefahren (`rail`): Zeilen bleiben, wo sie sind; nur Überschriften, Namen und Schalter treten zurück. Das Zeichen
  // allein schaltet dann, ausgeschaltete Kalender stehen blass.
  const gone = rail ? styles.gone : undefined;
  const network = shared.filter((g) => g.createdIn === 'network');
  const groupRows = (list: SharedCalendar[]) => (
    <View style={!compact && list.length ? styles.sharedList : undefined}>
      {list.map((g) => (
        <Row
          key={g.id}
          compact={compact}
          rail={rail}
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
  return (
    <View style={compact ? styles.compact : styles.page}>
      <View>
        <Text style={[styles.heading, compact && styles.headingCompact, gone]}>Nur für Dich</Text>
        {OWN.map((o) => (
          <Row
            key={o.source}
            compact={compact}
            rail={rail}
            lead={<Sign sign={o.sign} quiet={false} />}
            leadStyle={lead}
            label={o.label}
            value={!hidden.has(o.source)}
            onChange={(v) => {
              setCalendarShown(o.source, v);
              onChange?.();
            }}
          />
        ))}
        {linked.map((c) => (
          <Row key={c.id} compact={compact} rail={rail} lead={<Sign sign="linked" quiet={false} />} leadStyle={lead} label={c.name} own value={c.shown} onChange={(v) => flipLinked(c, v)} />
        ))}
      </View>
      <View>
        <Text style={[styles.heading, compact && styles.headingCompact, gone]}>Gemeinsam</Text>
        {compact ? null : <Text style={styles.explain}>Gemeinsame Kalender, die Du hier im Kalender angelegt hast. Alle darin sehen ihn und tragen ein.</Text>}
        {groupRows(shared.filter((g) => g.createdIn === 'calendar'))}
        {compact ? (
          // „+“ in der Spalte der Zeichen, der Text an der Kante der Namen (Blatt F, Desktop)
          <Pressable style={({ pressed }) => [styles.share, pressed && styles.pressed]} accessibilityRole="button" onPress={shareCalendar}>
            <View style={[styles.lead, lead]}>
              <Text style={styles.shareLink}>+</Text>
            </View>
            <Text style={[styles.shareLink, gone]}>Kalender teilen</Text>
          </Pressable>
        ) : null}
      </View>
      {network.length ? (
        <View>
          {/* Herkunft wie „In KiezCoins einrichten ↗“ in den Einstellungen: grau, Pfeil nach draußen am Ende der Zeile */}
          <Pressable
            style={({ pressed }) => [styles.headingRow, compact && styles.headingCompact, gone, pressed && styles.pressed]}
            accessibilityRole="link"
            onPress={() => void Linking.openURL(NETWORK_GROUPS)}
          >
            <Text style={[styles.heading, styles.headingFlat]}>Aus KiezCoins Network</Text>
            <Icon name="external" size={compact ? 14 : 18} color={color.text.secondary} />
          </Pressable>
          {compact ? null : <Text style={styles.explain}>Gruppen, die Du in KiezCoins Network gegründet hast oder denen Du dort beigetreten bist. Bearbeiten lassen sie sich dort.</Text>}
          {groupRows(network)}
        </View>
      ) : null}
    </View>
  );
}

function Row({
  lead,
  label,
  note,
  own,
  value,
  onChange,
  compact,
  lined,
  onOpen,
  leadStyle,
  rail,
}: {
  lead: ReactNode;
  /** Breite der Spalte für Zeichen und Profilkreise, für alle Zeilen gleich */
  leadStyle?: { width: number };
  label: string;
  note?: string;
  /** Name, den jemand selbst vergeben hat: nicht übersetzen */
  own?: boolean;
  value: boolean;
  onChange: (v: boolean) => void;
  compact?: boolean;
  lined?: boolean;
  /** Gemeinsamer Kalender: Name antippen öffnet seine Seite (Blatt E „Familie“), der Schalter bleibt der Schalter */
  onOpen?: () => void;
  /** Seitenleiste eingefahren: nur das Zeichen steht und schaltet, blass wenn aus */
  rail?: boolean;
}) {
  if (rail)
    return (
      <View style={[styles.row, compact && styles.rowCompact]}>
        <Pressable
          style={({ pressed }) => [styles.lead, leadStyle, !value && styles.off, pressed && styles.pressed]}
          onPress={() => onChange(!value)}
          accessibilityRole="switch"
          accessibilityLabel={label}
          accessibilityState={{ checked: value }}
        >
          {lead}
        </Pressable>
        <View style={[styles.texts, styles.gone]} importantForAccessibility="no-hide-descendants">
          <Text noTranslate={own} numberOfLines={1} style={compact ? styles.labelCompact : styles.label}>
            {label}
          </Text>
        </View>
        <View style={styles.gone} importantForAccessibility="no-hide-descendants">
          <Toggle label={label} value={value} onValueChange={() => {}} small={compact} />
        </View>
      </View>
    );
  return (
    <View style={[styles.row, compact && styles.rowCompact, lined && styles.rowLined]}>
      <Pressable style={({ pressed }) => [styles.open, compact && styles.openCompact, pressed && !!onOpen && styles.pressed]} onPress={onOpen} disabled={!onOpen} accessibilityRole={onOpen ? 'button' : undefined}>
        <View style={[styles.lead, leadStyle]}>{lead}</View>
        <View style={styles.texts}>
          <Text noTranslate={own} numberOfLines={1} style={compact ? styles.labelCompact : styles.label}>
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
    gone: { opacity: 0, pointerEvents: 'none' },
    off: { opacity: 0.3 },
  }),
);
