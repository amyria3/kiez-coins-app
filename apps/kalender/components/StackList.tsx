import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';

import { capitalize, isOverdue } from '@kiezcoins/daten/data/reminderDates';
import type { Reminder } from '@kiezcoins/daten/data/reminders';
import { whenText } from '@kiezcoins/daten/data/reminderText';
import type { ShelfStack } from '@kiezcoins/daten/data/stackView';
import type { Stack } from '@kiezcoins/daten/data/stacks';
import { restingOf } from '@kiezcoins/daten/data/urgency';
import { t } from '@kiezcoins/sprache/texts';
import { ManageButton, type ActionItem } from '@kiezcoins/ui/components/ActionMenu';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Text } from '@kiezcoins/ui/components/T';
import { color, palette, size, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { Sign } from './DayList';

/** Ziehen einer Aufgabe ins Raster (Desktop): Lage des Zeigers im Fenster, `end` lässt sie dort los */
export type TaskDrag = (r: Reminder, at: { x: number; y: number }, phase: 'move' | 'end' | 'cancel') => void;

type RowActions = { onOpen: (r: Reminder) => void; onTick: (r: Reminder) => void; menuOf: (r: Reminder) => ActionItem[]; desktop: boolean; onDrag?: TaskDrag };

/**
 * Stapel (Blatt F, Maria 2026-12-28: „Stapel bleibt als eigene Ansicht“, Aufgaben nach Themen): je Stapel Name und
 * „3 offen“, rechts ••• (Aufgabe hinzufügen, Umbenennen, Löschen wie in KiezCoins), darunter die Aufgaben in der
 * Reihenfolge von KiezCoins (`stackShelf`). Bedienung wie im Tag: das Zeichen antippen hakt ab, der Titel öffnet,
 * Halten (am Desktop ••• beim Darüberfahren) öffnet das Menü der Karte aus KiezCoins. Erledigtes steht grau am Ende.
 */
export function StackList({ shelf, now, stackMenuOf, onAdd, aside = false, ...actions }: { shelf: ShelfStack[]; now: Date; stackMenuOf: (s: Stack) => ActionItem[]; onAdd?: (s: Stack) => void; aside?: boolean } & RowActions) {
  // Leer: der Weg zum ersten Stapel. „Neuer Stapel“ steht seit #1409 unter den Stapeln, nicht mehr oben rechts; in der
  // rechten Spalte neben 3 Tagen und Woche gibt es den Knopf nicht, dort führt der Satz zur Ansicht Stapel (2026-12-30)
  if (!shelf.length)
    return (
      <Text style={styles.empty}>
        {aside ? 'Noch kein Stapel. Unter „Stapel“ legst Du einen an, zum Beispiel für alles rund um einen Umzug.' : 'Noch kein Stapel. Mit „Neuer Stapel“ legst Du einen an, zum Beispiel für alles rund um einen Umzug.'}
      </Text>
    );
  return (
    <View style={styles.all}>
      {shelf.map(({ stack, cards, open }) => (
        <View key={stack.id}>
          <View style={styles.head}>
            <Text noTranslate numberOfLines={1} style={styles.name}>
              {stack.name}
            </Text>
            <Text style={styles.count}>{t('{n} offen', { n: open })}</Text>
            <View style={styles.grow} />
            {/* Plus links neben ••• legt eine Aufgabe auf diesen Stapel (Maria, 2026-12-30: „Aufgabe hinzufügen gern über
                Plus links von den drei Punkten“). Größe, Linie und Tippfläche wie die drei Punkte (`ManageButton`). */}
            {onAdd ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('Aufgabe zu „{name}“ hinzufügen', { name: stack.name })} hitSlop={8} onPress={() => onAdd(stack)} style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
                <Icon name="plus" color={color.text.secondary} size={size.icon} />
              </Pressable>
            ) : null}
            <ManageButton items={stackMenuOf(stack)} label="Mehr zu diesem Stapel" dots={color.text.secondary} />
          </View>
          <View style={styles.rows}>
            {cards.length ? (
              cards.map((r, i) => (
                <ManageButton key={r.id} items={actions.menuOf(r)} label="Mehr zu dieser Aufgabe" trigger={(openMenu) => <Row r={r} now={now} line={i > 0} openMenu={openMenu} {...actions} />} />
              ))
            ) : (
              <Text style={styles.emptyStack}>Noch nichts auf diesem Stapel.</Text>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Wie die Zeile im Tag (DayList): die Fläche zum Öffnen liegt als eigener Knopf hinter der Zeile, Zeichen und ••• darüber */
function Row({ r, now, line, openMenu, onOpen, onTick, desktop, onDrag }: { r: Reminder; now: Date; line: boolean; openMenu: () => void } & RowActions) {
  const [hover, setHover] = useState(false);
  const [hoverMore, setHoverMore] = useState(false);
  const [down, setDown] = useState(false);
  const quiet = restingOf(r);
  const termin = !!r.atTime && !r.untilTime;
  // Ziehen ins Raster (Desktop neben 3 Tagen und Woche): erst ab ein paar Punkten Weg, sonst bleibt es ein Klick
  const drag = Platform.OS === 'web' && desktop && onDrag && !quiet ? onDrag : undefined;
  // Ein Responder für die ganze Geste: Würde er bei jedem Neuzeichnen neu gebaut, verlöre er das Loslassen
  const dragNow = useRef({ drag, r });
  useEffect(() => {
    dragNow.current = { drag, r };
  });
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_e, g) => !!dragNow.current.drag && Math.hypot(g.dx, g.dy) > 4,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => dragNow.current.drag?.(dragNow.current.r, { x: g.moveX, y: g.moveY }, 'move'),
        onPanResponderRelease: (_e, g) => dragNow.current.drag?.(dragNow.current.r, { x: g.moveX, y: g.moveY }, 'end'),
        onPanResponderTerminate: (_e, g) => dragNow.current.drag?.(dragNow.current.r, { x: g.moveX, y: g.moveY }, 'cancel'),
      }),
    [],
  );
  const sub = quiet ? t('Erledigt') : isOverdue(r, now) ? `${t('Überfällig')} · ${whenText(r, now)}` : r.onDate ? whenText(r, now) : null;
  return (
    <View style={[styles.row, line && styles.rowLine, down && styles.pressed, drag && styles.grab]} {...(drag ? pan.panHandlers : {})}>
      <Pressable
        onPress={() => onOpen(r)}
        onLongPress={openMenu}
        delayLongPress={400}
        onPressIn={() => setDown(true)}
        onPressOut={() => setDown(false)}
        onHoverIn={desktop ? () => setHover(true) : undefined}
        onHoverOut={desktop ? () => setHover(false) : undefined}
        accessibilityRole="button"
        accessibilityLabel={capitalize(r.want)}
        style={StyleSheet.absoluteFill}
      />
      {/* Termine hakt man nicht ab (wie im Tag), Aufgaben schon: grün wie im Tag, noch einmal nimmt es zurück */}
      {termin ? (
        <View pointerEvents="none" style={styles.signCol}>
          <Sign sign="termin" quiet={quiet} />
        </View>
      ) : (
        <Pressable
          onPress={() => onTick(r)}
          hitSlop={12}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: r.doneToday }}
          accessibilityLabel={t(r.doneToday ? '{name}: erledigt, tippen nimmt es zurück' : '{name}: erledigt', { name: capitalize(r.want) })}
          style={styles.signCol}
        >
          {r.doneToday ? <View style={styles.doneDot} /> : <Sign sign="aufgabe" quiet={quiet} />}
        </Pressable>
      )}
      <View pointerEvents="none" style={styles.body}>
        <Text noTranslate style={[styles.title, quiet && styles.quiet]}>
          {capitalize(r.want)}
        </Text>
        {sub ? (
          <Text noTranslate style={styles.sub}>
            {sub}
          </Text>
        ) : null}
      </View>
      {desktop ? (
        <Pressable
          onPress={openMenu}
          hitSlop={8}
          onHoverIn={() => setHoverMore(true)}
          onHoverOut={() => setHoverMore(false)}
          accessibilityRole="button"
          accessibilityLabel={t('Mehr zu dieser Aufgabe')}
          style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [styles.more, !hover && !hoverMore && !focused && styles.moreHidden, pressed && styles.pressed]}
        >
          <Icon name="more" color={color.text.primary} size={size.icon} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[32] },
    head: { flexDirection: 'row', alignItems: 'center', gap: space[8], paddingBottom: space[8] },
    grow: { flex: 1 },
    name: { ...text.cardTitle, color: color.text.primary, flexShrink: 1 },
    count: { ...text.body, color: color.text.secondary },
    rows: { borderTopWidth: 1, borderTopColor: color.line.hairline, borderBottomWidth: 1, borderBottomColor: color.line.hairline },
    row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: space[12] },
    rowLine: { borderTopWidth: 1, borderTopColor: color.line.hairline },
    pressed: { opacity: 0.6 },
    // Wie ••• daneben (`dots` in ActionMenu)
    add: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
    grab: { cursor: 'grab' } as object,
    signCol: { width: 18, height: text.bodyLarge.lineHeight, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1, minWidth: 0, marginLeft: space[12], gap: space[4] },
    title: { ...text.bodyLarge, color: color.text.primary },
    quiet: { color: color.text.secondary },
    sub: { ...text.small, color: color.text.secondary },
    empty: { ...text.body, color: color.text.secondary, paddingVertical: space[16] },
    emptyStack: { ...text.small, color: color.text.secondary, paddingVertical: space[12] },
    // Abgehakt: grün wie das geschaffte Habit, rund wie die Aufgabe (wie `aufgabeDone` im Tag)
    doneDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.green },
    // Wie ••• in der Zeile des Tags (DayList)
    more: { width: 34, height: text.bodyLarge.lineHeight, marginLeft: space[8], alignItems: 'center', justifyContent: 'center' },
    moreHidden: { opacity: 0 },
  }),
);
