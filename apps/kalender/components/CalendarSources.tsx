import { useCallback, useEffect, useState, type ReactNode } from 'react';
<<<<<<< HEAD
import { Pressable, StyleSheet, View } from 'react-native';
=======
import { Linking, Pressable, StyleSheet, View } from 'react-native';
>>>>>>> origin/main
import { router, useFocusEffect } from 'expo-router';

import { loadLinkedCalendars, setLinkedCalendarShown, type LinkedCalendar } from '@kiezcoins/daten/data/calendar';
import type { OwnSource } from '@kiezcoins/daten/data/calendarSources';
import { loadSharedCalendars, setCalendarPrefs, type SharedCalendar } from '@kiezcoins/daten/data/groupCalendar';
import { setCalendarShown, useHiddenCalendars } from '@kiezcoins/daten/data/shownCalendars';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { Toggle } from '@kiezcoins/ui/components/Form';
import { Text } from '@kiezcoins/ui/components/T';
import { color, font, radius, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { Sign } from './DayList';

/** „Kalender teilen“ legt im Kalender selbst einen gemeinsamen Kalender an (Seite `teilen`, Blatt E) */
export const shareCalendar = () => router.push('/teilen');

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
export function CalendarSources({ me, compact, onChange }: { me: string; compact?: boolean; onChange?: () => void }) {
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

  return (
    <View style={compact ? styles.compact : styles.page}>
      <View>
        <Text style={[styles.heading, compact && styles.headingCompact]}>Nur für Dich</Text>
        {OWN.map((o) => (
          <Row
            key={o.source}
            compact={compact}
            lead={<Sign sign={o.sign} quiet={false} />}
            label={o.label}
            value={!hidden.has(o.source)}
            onChange={(v) => {
              setCalendarShown(o.source, v);
              onChange?.();
            }}
          />
        ))}
        {linked.map((c) => (
          <Row key={c.id} compact={compact} lead={<Sign sign="linked" quiet={false} />} label={c.name} own value={c.shown} onChange={(v) => flipLinked(c, v)} />
        ))}
      </View>
      <View>
        <Text style={[styles.heading, compact && styles.headingCompact]}>Gemeinsam</Text>
        {compact ? null : <Text style={styles.explain}>Ein gemeinsamer Kalender gehört einer Gruppe. Alle darin sehen ihn und tragen ein.</Text>}
        <View style={!compact && shared.length ? styles.sharedList : undefined}>
          {shared.map((g) => (
            <Row
              key={g.id}
              compact={compact}
              lined={!compact}
              lead={<Faces people={g.people} small={compact} />}
              label={g.name}
              own
              note={compact ? undefined : g.people.length === 1 ? t('1 Person') : t('{count} Personen', { count: g.people.length })}
              value={g.shown}
              onChange={(v) => flipShared(g, v)}
              onOpen={() => router.push(`/gruppe?id=${g.id}`)}
            />
          ))}
        </View>
        {compact ? (
          <Text style={styles.shareLink} accessibilityRole="button" onPress={shareCalendar}>
            + {t('Kalender teilen')}
          </Text>
        ) : null}
      </View>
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
}: {
  lead: ReactNode;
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
}) {
  return (
    <View style={[styles.row, compact && styles.rowCompact, lined && styles.rowLined]}>
      <Pressable style={({ pressed }) => [styles.open, compact && styles.openCompact, pressed && !!onOpen && styles.pressed]} onPress={onOpen} disabled={!onOpen} accessibilityRole={onOpen ? 'button' : undefined}>
        <View style={styles.lead}>{lead}</View>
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

/** Initialen der Leute einer Gruppe, überlappend wie im Entwurf; höchstens vier */
export function Faces({ people, small }: { people: SharedCalendar['people']; small?: boolean }) {
  const d = small ? 18 : 24;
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
    explain: { ...text.body, color: color.text.primary, marginBottom: space[8] },
    row: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[8] },
    rowCompact: { paddingVertical: space[4], gap: space[8] },
    sharedList: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line.hairline },
    rowLined: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line.hairline, paddingVertical: space[12] },
    lead: { minWidth: 14, alignItems: 'flex-start' },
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
    shareLink: { ...text.caption, color: color.text.secondary, paddingVertical: space[8] },
  }),
);
