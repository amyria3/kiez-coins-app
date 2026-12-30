import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Easing, PanResponder, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { capitalize, isOverdue } from '@kiezcoins/daten/data/reminderDates';
import type { Reminder } from '@kiezcoins/daten/data/reminders';
import { whenText } from '@kiezcoins/daten/data/reminderText';
import type { ShelfStack } from '@kiezcoins/daten/data/stackView';
import type { Stack } from '@kiezcoins/daten/data/stacks';
import { restingOf } from '@kiezcoins/daten/data/urgency';
import { t } from '@kiezcoins/sprache/texts';
import { ManageButton, type ActionItem } from '@kiezcoins/ui/components/ActionMenu';
import { splitEdit } from '@kiezcoins/ui/lib/actions';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Pill } from '@kiezcoins/ui/components/Pill';
import { Tap } from '@kiezcoins/ui/components/Tap';
import { useHoldMenu } from '@kiezcoins/ui/lib/holdMenu';
import { Text } from '@kiezcoins/ui/components/T';
import { useLiftDrag } from '@kiezcoins/ui/lib/liftDrag';
import { useReduceMotion } from '@kiezcoins/ui/lib/reduceMotion';
import { color, size, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { useSwipeOn } from '../lib/swipeSetting';
import { HotSign, LIFTED, TickPopScope, useTickOpen, useTickPop } from './TickPop';
import { Sign, SwipeFields } from './DayList';
import { LeftLine, ROW_INSET, PickBox, PickSpace, pickClick, useKeyFocus, type Selection } from './Pick';

/** Ziehen einer Aufgabe ins Raster (Desktop): Lage des Zeigers im Fenster, `end` lässt sie dort los */
export type TaskDrag = (r: Reminder, at: { x: number; y: number }, phase: 'move' | 'end' | 'cancel') => void;

/**
 * Nach links wischen löscht eine Aufgabe vom Stapel (Maria, 2026-12-30: „mit einer Bewegung nach links Sachen aus dem
 * Stapel löschen“). Ohne Rückfrage wie das Ziehen der Karten in KiezCoins (Daria, 2026-11-13: die Karte hat schon
 * gezeigt, was passiert); an ihrer Stelle steht „Gelöscht“ mit „Rückgängig“, bis die Ansicht neu lädt.
 * `remove` und `restore` melden, ob es gespeichert ist; `settle` lädt neu, wenn man den Stapel verlässt.
 */
export type SwipeDelete = {
  remove: (r: Reminder) => Promise<boolean>;
  restore: (r: Reminder) => Promise<boolean>;
  /** Stapel samt Aufgaben (Maria, 2026-12-30): alle Aufgaben wischen nacheinander nach links, dann geht der Stapel */
  removeStack: (s: Stack, ids: string[]) => Promise<boolean>;
  restoreStack: (s: Stack, ids: string[]) => Promise<boolean>;
  settle: () => void;
};

/** Löschen eines Stapels: jede Aufgabe beginnt so viel später als die vorige, jede gleitet so lange (schnell, Maria) */
const LEAVE_STEP_MS = 70;
const LEAVE_MS = 180;

type RowActions = { onOpen: (r: Reminder) => void; onTick: (r: Reminder) => void; menuOf: (r: Reminder) => ActionItem[]; desktop: boolean; onDrag?: TaskDrag };
/** Auswählen an einer Zeile (Pick.tsx): `column` reserviert die Spalte des Kästchens vorn, auch an nicht wählbaren Zeilen */
type RowPick = { column?: boolean; selected?: boolean; pick?: (how: 'toggle' | 'range') => void; picking?: boolean; edit?: ActionItem };

/**
 * Stapel (Blatt F, Maria 2026-12-28: „Stapel bleibt als eigene Ansicht“, Aufgaben nach Themen): je Stapel Name und
 * „3 offen“, rechts ••• (Aufgabe hinzufügen, Umbenennen, Löschen wie in KiezCoins), darunter die Aufgaben in der
 * Reihenfolge von KiezCoins (`stackShelf`). Bedienung wie im Tag: das Zeichen antippen hakt ab, der Titel öffnet,
 * Halten (am Desktop ••• beim Darüberfahren) öffnet das Menü der Karte aus KiezCoins. Erledigtes steht grau am Ende.
 */
type ShelfProps = { shelf: ShelfStack[]; now: Date; stackMenuOf: (s: Stack, onDelete?: () => void) => ActionItem[]; onAdd?: (s: Stack) => void; aside?: boolean; swipeDelete?: SwipeDelete; pick?: Selection } & RowActions;

export function StackList(props: ShelfProps) {
  return (
    <TickPopScope>
      <Shelf {...props} />
    </TickPopScope>
  );
}

function Shelf({ shelf, now, stackMenuOf, onAdd, aside = false, swipeDelete, pick, ...actions }: ShelfProps) {
  // Zeile mit offenem Kasten zum Abhaken: sie und ihr Stapel liegen über den folgenden
  const tickOpen = useTickOpen();
  // Gelöscht, aber noch zurückzuholen: steht an ihrem Platz, bis die Liste neu lädt
  const [gone, setGone] = useState<Record<string, true>>({});
  const swipeOn = useSwipeOn();
  const del = !actions.desktop && !aside && swipeOn ? swipeDelete : undefined;
  // Gelöschte Stapel mit den Aufgaben, die mitgingen; `leaving`: der Stapel, dessen Aufgaben gerade hinausgleiten
  const [goneStacks, setGoneStacks] = useState<Record<string, string[]>>({});
  const [leaving, setLeaving] = useState<string | null>(null);
  const reduce = useReduceMotion();
  const settle = useRef(swipeDelete?.settle);
  const anyGone = Object.keys(gone).length + Object.keys(goneStacks).length > 0;
  useEffect(() => {
    settle.current = swipeDelete?.settle;
  });
  // Wer den Stapel verlässt, sieht im Tag nicht mehr, was hier gelöscht ist
  useEffect(() => (anyGone ? () => settle.current?.() : undefined), [anyGone]);
  const remove = del
    ? (r: Reminder) => {
        setGone((g) => ({ ...g, [r.id]: true }));
        void del.remove(r).then((ok) => {
          if (ok) return;
          setGone(({ [r.id]: _, ...g }) => g);
          Alert.alert(t('Hat nicht geklappt'), t('Das ist nicht gespeichert, der Eintrag ist noch da.'));
        });
      }
    : undefined;
  const restore = (r: Reminder) =>
    void del?.restore(r).then((ok) => {
      if (!ok) return Alert.alert(t('Hat nicht geklappt'), t('Die Aufgabe ist noch gelöscht.'));
      setGone(({ [r.id]: _, ...g }) => g);
    });
  const removeStack = swipeDelete
    ? (stack: Stack, cards: Reminder[]) => {
        const ids = cards.filter((r) => !gone[r.id]).map((r) => r.id);
        const done = () => {
          setLeaving(null);
          setGoneStacks((g) => ({ ...g, [stack.id]: ids }));
        };
        // Bewegung reduzieren: sofort weg, nichts gleitet
        if (reduce || !ids.length) done();
        else {
          setLeaving(stack.id);
          setTimeout(done, (ids.length - 1) * LEAVE_STEP_MS + LEAVE_MS + 40);
        }
        void swipeDelete.removeStack(stack, ids).then((ok) => {
          if (ok) return;
          setLeaving(null);
          setGoneStacks(({ [stack.id]: _, ...g }) => g);
          Alert.alert(t('Hat nicht geklappt'), t('Der Stapel ist noch da.'));
        });
      }
    : undefined;
  const restoreStack = (stack: Stack) =>
    void swipeDelete?.restoreStack(stack, goneStacks[stack.id] ?? []).then((ok) => {
      if (!ok) return Alert.alert(t('Hat nicht geklappt'), t('Der Stapel ist noch gelöscht.'));
      setGoneStacks(({ [stack.id]: _, ...g }) => g);
    });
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
      {shelf.map(({ stack, cards, open }) =>
        goneStacks[stack.id] ? (
          <GoneStack key={stack.id} stack={stack} onUndo={() => restoreStack(stack)} />
        ) : (
        <View key={stack.id} style={cards.some((c) => c.id === tickOpen) ? LIFTED : undefined}>
          <View style={styles.head}>
            <Text noTranslate numberOfLines={1} style={styles.name}>
              {stack.name}
            </Text>
            <Text style={styles.count}>{t('{n} offen', { n: open - cards.filter((r) => (gone[r.id] || pick?.left.get(r.id) === 'deleted') && !restingOf(r)).length })}</Text>
            <View style={styles.grow} />
            {/* Plus links neben ••• legt eine Aufgabe auf diesen Stapel (Maria, 2026-12-30: „Aufgabe hinzufügen gern über
                Plus links von den drei Punkten“). Größe, Linie und Tippfläche wie die drei Punkte (`ManageButton`). */}
            {/* Plus und ••• ohne Abstand nebeneinander wie Stift und ••• in der Zeile darunter: gleiche Spalten
                (Maria Arkadieff, 2026-12-30, Bild mit Linie vom Stift zum Plus) */}
            <View style={styles.headActs}>
              {onAdd ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t('Aufgabe zu „{name}“ hinzufügen', { name: stack.name })} hitSlop={8} onPress={() => onAdd(stack)} style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
                  <Icon name="plus" color={color.text.secondary} size={size.icon} />
                </Pressable>
              ) : null}
              <ManageButton items={stackMenuOf(stack, removeStack && (() => removeStack(stack, cards)))} label="Mehr zu diesem Stapel" dots={color.text.secondary} />
            </View>
          </View>
          <View style={styles.rows}>
            {cards.length ? (
              cards.map((r, i) => {
                const how = pick?.left.get(r.id);
                if (how) return <LeftLine key={r.id} how={how} name={capitalize(r.want)} line={i > 0} indent onUndo={() => pick!.restore({ key: r.id, id: r.id })} />;
                const item = { key: r.id, id: r.id };
                const can = actions.desktop && !!pick?.can(item);
                // Am Desktop steht „Bearbeiten“ als Stift neben ••• wie im Tag (`splitEdit`), nicht noch einmal im Menü
                const { edit, menu } = actions.desktop ? splitEdit(actions.menuOf(r)) : { edit: undefined, menu: actions.menuOf(r) };
                return gone[r.id] ? (
                  <Gone key={r.id} r={r} line={i > 0} onUndo={() => restore(r)} />
                ) : (
                  <ManageButton
                    key={r.id}
                    items={menu}
                    style={tickOpen === r.id ? LIFTED : undefined}
                    label="Mehr zu dieser Aufgabe"
                    trigger={(openMenu) => (
                      <Row
                        r={r}
                        now={now}
                        line={i > 0}
                        openMenu={openMenu}
                        onRemove={remove && (() => remove(r))}
                        leaving={leaving === stack.id ? cards.filter((c) => !gone[c.id]).indexOf(r) * LEAVE_STEP_MS : undefined}
                        column={!!pick && actions.desktop}
                        selected={can && pick!.keys.has(r.id)}
                        pick={can ? (how) => pick!.pick(item, how) : undefined}
                        picking={!!pick?.keys.size}
                        edit={edit}
                        menu={menu}
                        {...actions}
                      />
                    )}
                  />
                );
              })
            ) : (
              <Text style={styles.emptyStack}>Noch nichts auf diesem Stapel.</Text>
            )}
          </View>
        </View>
        ),
      )}
    </View>
  );
}

/** An der Stelle des gelöschten Stapels: sein Name durchgestrichen im Kopf, rechts „Rückgängig“ wie bei der Aufgabe */
function GoneStack({ stack, onUndo }: { stack: Stack; onUndo: () => void }) {
  return (
    <View style={styles.head}>
      <View style={styles.goneName} accessible accessibilityLiveRegion="polite" accessibilityLabel={t('Stapel „{name}“ gelöscht', { name: stack.name })}>
        <Text noTranslate numberOfLines={1} style={[styles.name, styles.quiet, styles.struck]}>
          {stack.name}
        </Text>
      </View>
      <Pill label="Rückgängig" small onPress={onUndo} />
    </View>
  );
}

/** Wie die Zeile im Tag (DayList): die Fläche zum Öffnen liegt als eigener Knopf hinter der Zeile, Zeichen und ••• darüber */
/** An der Stelle der gelöschten Aufgabe, so hoch wie eine Zeile: der Titel leise, rechts „Rückgängig“ wie „Bin dabei“ im Tag */
function Gone({ r, line, onUndo }: { r: Reminder; line: boolean; onUndo: () => void }) {
  return (
    <View style={[styles.row, styles.goneRow, line && styles.rowLine]}>
      <View style={styles.signCol} />
      {/* Durchgestrichen wie Abgesagtes im Tag; Vorleseprogramme hören „… gelöscht“ */}
      <View style={styles.body} accessible accessibilityLiveRegion="polite" accessibilityLabel={t('„{name}“ gelöscht', { name: capitalize(r.want) })}>
        <Text noTranslate numberOfLines={1} style={[styles.title, styles.quiet, styles.struck]}>
          {capitalize(r.want)}
        </Text>
      </View>
      <View style={styles.trail}>
        <Pill label="Rückgängig" small onPress={onUndo} />
      </View>
    </View>
  );
}

function Row({ r, now, line, openMenu, menu, onOpen, onTick, desktop, onDrag, onRemove, leaving, column, selected, pick, picking, edit }: { r: Reminder; now: Date; line: boolean; openMenu: () => void; menu: ActionItem[]; onRemove?: () => void; leaving?: number } & RowActions & RowPick) {
  const [hoverSign, setHoverSign] = useState(false);
  const [hover, setHover] = useState(false);
  const [hoverMore, setHoverMore] = useState(false);
  const [hoverPick, setHoverPick] = useState(false);
  const [hoverEdit, setHoverEdit] = useState(false);
  const keyFocus = useKeyFocus();
  const shown = hover || hoverMore || hoverPick || hoverEdit;
  const [down, setDown] = useState(false);
  const quiet = restingOf(r);
  const termin = !!r.atTime && !r.untilTime;
  // Abhaken wie im Tag: „Heute geschafft“ und „Auf morgen“, wenn das ••• es anbietet
  const tick = useTickPop({ id: r.id, done: r.doneToday, onTick: termin ? undefined : () => onTick(r), menu, second: 'tomorrow' });
  // Ziehen ins Raster (Desktop neben 3 Tagen und Woche): erst ab ein paar Punkten Weg, sonst bleibt es ein Klick
  const drag = Platform.OS === 'web' && desktop && onDrag && !quiet ? onDrag : undefined;
  const hold = useHoldMenu(openMenu);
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
  // Am Handy nach links: vom Stapel löschen (Maria, 2026-12-30). Fläche dahinter wie im Tag (`SwipeFields`)
  const reduce = useReduceMotion();
  const swipe = useLiftDrag({ left: onRemove }, { hold: false, reduce });
  const actions = onRemove ? [{ name: 'swipeLeft', label: t('Löschen') }] : undefined;
  // Der Stapel wird gelöscht: diese Zeile gleitet nach `leaving` Millisekunden nach links hinaus, wie gewischt
  const { width } = useWindowDimensions();
  const leaveX = useRef(new Animated.Value(0)).current;
  const out = leaving !== undefined;
  useEffect(() => {
    if (leaving === undefined) return;
    Animated.timing(leaveX, { toValue: -width, duration: LEAVE_MS, delay: leaving, easing: Easing.in(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [leaving, leaveX, width]);
  const shift = out ? leaveX : swipe.on ? swipe.pos.x : null;
  const sub = quiet ? t('Erledigt') : isOverdue(r, now) ? `${t('Überfällig')} · ${whenText(r, now)}` : r.onDate ? whenText(r, now) : null;
  const body = (
    <Animated.View
      style={[
        styles.row,
        line && styles.rowLine,
        selected && styles.selected,
        down && !swipe.swiping && styles.pressed,
        drag && styles.grab,
        (swipe.swiping || out) && styles.swiping,
        shift && { transform: [{ translateX: shift }] },
      ]}
      {...(drag ? pan.panHandlers : swipe.on ? swipe.handlers : {})}
      onTouchEnd={swipe.on ? swipe.touchEnd : undefined}
      onTouchCancel={swipe.on ? swipe.touchEnd : undefined}
    >
      <Tap
        onPress={(e) => {
          if (desktop && pickClick(e, !!picking, pick)) return;
          swipe.press(() => onOpen(r))();
        }}
        onLongPress={hold.onLongPress}
        delayLongPress={400}
        onPressIn={(e) => {
          setDown(true);
          swipe.pressIn(e);
        }}
        onPressOut={(e) => {
          setDown(false);
          swipe.pressOut(e);
          hold.onPressOut?.(e);
        }}
        accessibilityActions={actions}
        onAccessibilityAction={actions ? () => onRemove?.() : undefined}
        onHoverIn={desktop ? () => setHover(true) : undefined}
        onHoverOut={desktop ? () => setHover(false) : undefined}
        accessibilityRole="button"
        accessibilityLabel={capitalize(r.want)}
        onFocus={keyFocus.onFocus}
        onBlur={keyFocus.onBlur}
        style={[StyleSheet.absoluteFill, keyFocus.ring]}
      />
      {column ? desktop && pick ? <PickBox shown={shown || !!picking || !!selected} selected={!!selected} name={capitalize(r.want)} pick={pick} onHover={setHoverPick} /> : <PickSpace /> : null}
      {/* Termine hakt man nicht ab (wie im Tag), Aufgaben schon: grün wie im Tag, noch einmal nimmt es zurück */}
      {termin ? (
        <View pointerEvents="none" style={styles.signCol}>
          <Sign sign="termin" quiet={quiet} />
        </View>
      ) : (
        <Tap
          {...tick.sign(desktop, setHoverSign)}
          hitSlop={12}
          accessibilityLabel={t(r.doneToday ? '{name}: erledigt, tippen nimmt es zurück' : '{name}: erledigt', { name: capitalize(r.want) })}
          style={styles.signCol}
        >
          {(hoverSign || tick.open) && !r.doneToday ? <HotSign /> : <Sign sign={r.doneToday ? 'aufgabeDone' : 'aufgabe'} quiet={quiet && !r.doneToday} />}
        </Tap>
      )}
      {tick.node}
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
      {desktop && edit ? (
        <Pressable
          // Wie ein Klick auf den Eintrag (Regel Stift neben •••, Maria Arkadieff, 2026-12-30)
          onPress={() => onOpen(r)}
          hitSlop={8}
          onHoverIn={() => setHoverEdit(true)}
          onHoverOut={() => setHoverEdit(false)}
          accessibilityRole="button"
          accessibilityLabel={t('{name} bearbeiten', { name: capitalize(r.want) })}
          style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [styles.more, !shown && !focused && styles.moreHidden, pressed && styles.pressed]}
        >
          <Icon name="pencil" color={color.text.primary} size={size.icon} />
        </Pressable>
      ) : null}
      {desktop ? (
        <Pressable
          onPress={openMenu}
          hitSlop={8}
          onHoverIn={() => setHoverMore(true)}
          onHoverOut={() => setHoverMore(false)}
          accessibilityRole="button"
          accessibilityLabel={t('Mehr zu dieser Aufgabe')}
          style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [styles.more, edit && styles.moreAfterEdit, !shown && !focused && styles.moreHidden, pressed && styles.pressed]}
        >
          <Icon name="more" color={color.text.primary} size={size.icon} />
        </Pressable>
      ) : null}
    </Animated.View>
  );
  if (out)
    return (
      <SwipeFields drag={{ pos: { x: leaveX }, swiping: true }} left={t('Löschen')}>
        {body}
      </SwipeFields>
    );
  if (!onRemove) return body;
  return (
    <SwipeFields drag={swipe} left={t('Löschen')}>
      {body}
    </SwipeFields>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[32] },
    head: { flexDirection: 'row', alignItems: 'center', gap: space[8], paddingBottom: space[8], paddingHorizontal: ROW_INSET },
    grow: { flex: 1 },
    name: { ...text.cardTitle, color: color.text.primary, flexShrink: 1 },
    count: { ...text.body, color: color.text.secondary },
    rows: { borderTopWidth: 1, borderTopColor: color.line.hairline, borderBottomWidth: 1, borderBottomColor: color.line.hairline },
    row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: space[12], paddingHorizontal: ROW_INSET },
    rowLine: { borderTopWidth: 1, borderTopColor: color.line.hairline },
    pressed: { opacity: 0.6 },
    // Wie ••• daneben (`dots` in ActionMenu)
    headActs: { flexDirection: 'row', alignItems: 'center' },
    add: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
    // Gewischt deckt die Zeile die Fläche dahinter ab, die sie freigibt (wie im Tag)
    swiping: { backgroundColor: color.bg.screen },
    goneRow: { alignItems: 'center' },
    goneName: { flex: 1, minWidth: 0 },
    // Die Pille ist etwas höher als die Zeile Text: ragt in den Rand, damit die Zeile so hoch bleibt wie vorher
    trail: { marginLeft: space[12], marginVertical: -space[4] },
    struck: { textDecorationLine: 'line-through' },
    grab: { cursor: 'grab' } as object,
    signCol: { width: 18, height: text.bodyLarge.lineHeight, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1, minWidth: 0, marginLeft: space[12], gap: space[4] },
    title: { ...text.bodyLarge, color: color.text.primary },
    quiet: { color: color.text.secondary },
    sub: { ...text.small, color: color.text.secondary },
    empty: { ...text.body, color: color.text.secondary, paddingVertical: space[16] },
    emptyStack: { ...text.small, color: color.text.secondary, paddingVertical: space[12], paddingHorizontal: ROW_INSET },
    // Wie ••• in der Zeile des Tags (DayList)
    more: { width: 34, height: text.bodyLarge.lineHeight, marginLeft: space[8], alignItems: 'center', justifyContent: 'center' },
    moreHidden: { opacity: 0 },
    moreAfterEdit: { marginLeft: 0 },
    // Spalte des Kästchens vorn, sobald Auswählen geht (wie im Tag); ausgewählt Textmarker, 8 über die Kanten
    selected: { backgroundColor: color.selection.fill },
  }),
);
