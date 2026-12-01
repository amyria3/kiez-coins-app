import { memo, useContext, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { View } from 'react-native';

import { eventDate, type CalendarEvent } from '../../data/calendar';
import { daySummary } from '../../data/daySummary';
import type { PastEntry } from '../../data/pastDay';
import { useCardMotion } from '../../data/features';
import { allDoneLine, dayName } from '../../data/katerRoutine';
import { addDays, capitalize, isOnce, kindOf, loadPastDay, localDate, onlyOnStack, type Reminder, type ReminderEnd } from '../../data/reminders';
import type { Stack } from '../../data/stacks';
import { stackNameOf, stackShelf } from '../../data/stackView';
import { localeTag, t } from '../../data/texts';
import { eventOver, isUrgent, restingOf, sortAgenda, sortByUrgency } from '../../data/urgency';
import { RoutineCalendarStages } from './calendar';
import { CalendarCard, EventCard, HandButton, SavedCard, TaskCard } from './cards';
import { PastDay } from './pastDay';
import { Motion, PageLock, Saved, noLock, useLater, useNow } from './shared';
import { DayHead, DayHeadExtra, DayStack, SortButton } from './stack';
import { StackShelf, type StackActions } from './stacks';
import { stackStyles, styles } from './styles';
import { setComposeDay, setKaterLine, setRoutineDay, useRoutineDay } from '../../data/routineView';
import { useRouter } from 'expo-router';
import { color } from '../../theme/tokens';
import { useDesktop } from '../../theme/layout';
import { Text } from '../T';
import { useLook } from '../../theme/look';

type DayCards = { tasks: Reminder[]; fixed: Reminder[]; events: CalendarEvent[]; optional: Reminder[]; saved: Saved[] };

/** „Sa., 28.11.“ */
const shortDate = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(localeTag(), { weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(y, m - 1, d));
};

/**
 * `memo`: Die Seite rendert neu, wenn eine Karte angehoben wird (Scrollen sperren). Die Karten sollen dabei nicht
 * neu rendern (Daria, 2026-11-13: „die App flackert“).
 */
export const RoutineList = memo(function RoutineList({
  list,
  events,
  saved,
  onDone,
  onEnd,
  onErase,
  onEdit,
  onCopy,
  onUndo,
  onSkip,
  onUndoSkip,
  onPostpone,
  onUndoPostpone,
  onChanged,
  onDragLock,
  showCalendar = true,
  stacks,
  onStack,
  stackActions,
}: {
  list: Reminder[];
  events: CalendarEvent[];
  saved: Saved[];
  onDone: (r: Reminder) => void;
  /** Aufgeben oder abbrechen, mit Rückfrage (Daria, 2026-11-13) */
  /** `confirm` false beim Ziehen: Die Karte hat die Bedeutung schon gezeigt (Daria, 2026-11-13) */
  onEnd: (r: Reminder, how: ReminderEnd, confirm?: boolean) => void;
  /** Endgültig löschen, mit Rückfrage (Daria, 2026-11-30) */
  onErase: (r: Reminder) => void;
  /** Bearbeiten über das Menü: „•••“ oder Tippen auf die Karte (Daria, 2026-11-13) */
  onEdit: (r: Reminder) => void;
  /** Kopie über „Neue Erinnerung“, vorausgefüllt (Daria, 2026-11-13) */
  onCopy: (r: Reminder) => void;
  /** Haken von heute zurücknehmen (Daria, 2026-11-18) */
  onUndo: (r: Reminder) => void;
  /** Einmal aussetzen und zurücknehmen, ohne Rückfrage (Daria, 2026-11-27, „Skip one“) */
  onSkip?: (r: Reminder) => void;
  onUndoSkip?: (r: Reminder) => void;
  /** Auf morgen schieben und zurückholen, ohne Rückfrage (Daria, 2026-11-29) */
  onPostpone?: (r: Reminder) => void;
  onUndoPostpone?: (r: Reminder) => void;
  onChanged: () => void;
  /** Karte angehoben: Seite nicht scrollen (Daria, 2026-11-13) */
  onDragLock?: (on: boolean) => void;
  /** Kalender in der Liste; im Feed liegt er hinter den Umschaltern (Daria, 2026-11-14) */
  showCalendar?: boolean;
  /** Stapel (Daria, 2026-11-30); `null` ohne Migration, dann gibt es keine */
  stacks?: Stack[] | null;
  /** „Auf einen Stapel legen“ im Kartenmenü */
  onStack?: (r: Reminder) => void;
  stackActions?: Omit<StackActions, 'cardOf'>;
}) {
  useLook();
  const motion = useCardMotion();
  const now = useNow();
  const { later, snooze } = useLater();
  // Ohne Datum auf einem Stapel liegt nur dort, nicht im Tag (Daria, 2026-11-30)
  const dayList = useMemo(() => list.filter((r) => !onlyOnStack(r)), [list]);
  // Sortiert nach Dringlichkeit (Daria, 2026-11-13): fällige nach Uhrzeit, dann ohne Uhrzeit, dann „später“, Erledigte zuletzt
  const sorted = sortByUrgency(dayList, now, later);
  const urgentOf = (r: Reminder) => isUrgent(r, now, later);

  // Ein Tag = ein Stapel (Daria, 2026-11-28), heute und die nächsten 6 Tage. Wiederkehrende Aufgaben liegen heute,
  // alles mit Datum an seinem Tag; Überfälliges liegt heute. Vergangene Kalendertermine fallen weg.
  const today = localDate(now);
  const lastDay = localDate(addDays(6, now));
  // Gewählter Tag, geteilt mit dem Kalender (Daria, 2026-11-28: „Click auf den Tag öffnet den Tag“)
  const pickedDay = useRoutineDay();
  const router = useRouter();
  const { wideNav } = useDesktop();
  const dayOf = (date?: string) => (!date || date < today ? today : date);
  // Der gewählte Tag zeigt seine Karten auch jenseits der Woche
  const inRange = (date: string) => date <= lastDay || date === pickedDay;
  const cardDays = useMemo(() => {
    const days = new Map<string, DayCards>();
    const at = (date: string) => {
      let d = days.get(date);
      if (!d) days.set(date, (d = { tasks: [], fixed: [], events: [], optional: [], saved: [] }));
      return d;
    };
    for (const r of sorted) {
      const date = dayOf(r.onDate);
      if (!inRange(date)) continue;
      const termin = kindOf(r) === 'termin';
      if (!termin) at(date).tasks.push(r);
      else if (r.required === false) at(date).optional.push(r);
      else at(date).fixed.push(r);
    }
    for (const e of events) {
      const date = eventDate(e);
      if (date < today || !inRange(date) || eventOver(e, now)) continue;
      at(date).events.push(e);
    }
    for (const e of saved) {
      const date = dayOf(localDate(new Date(e.startsAt)));
      if (inRange(date)) at(date).saved.push(e);
    }
    at(today);
    // Im Kalender gewählter Tag bekommt einen Stapel, auch ohne Karten: Dort lässt sich gleich etwas anlegen
    if (pickedDay) at(pickedDay);
    return [...days.entries()].sort(([a], [b]) => a.localeCompare(b));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sorted, events, saved, today, lastDay, now, pickedDay]);

  const index = Math.max(0, cardDays.findIndex(([d]) => d === (pickedDay ?? today)));
  const [date, cardsOfDay] = cardDays[index] ?? [today, undefined];
  // Richtung für das Hereinfliegen: späterer Tag von rechts, früherer von links
  const shownBefore = useRef(date);
  const enter: -1 | 0 | 1 = date === shownBefore.current ? 0 : date > shownBefore.current ? 1 : -1;
  useEffect(() => {
    shownBefore.current = date;
  }, [date]);
  const isToday = date === today;
  const isPast = date < today;
  // Vergangener Tag (Daria, 2026-11-29: „Wieso sehe ich vergangene Tage nicht?“): Statt des leeren Stapels steht da,
  // was anstand und was daraus wurde (`PastDay`). Der Kater sagt dazu, was geschafft wurde und was ausfiel.
  const [past, setPast] = useState<{ day: string; entries: PastEntry[] } | null>(null);
  useEffect(() => {
    if (!isPast) return;
    let live = true;
    loadPastDay(date).then(
      (entries) => live && setPast({ day: date, entries: entries ?? [] }),
      () => live && setPast({ day: date, entries: [] }),
    );
    return () => {
      live = false;
    };
  }, [date, isPast]);
  const pastEntries = isPast && past?.day === date ? past.entries : undefined;
  const pastOfDay = pastEntries && {
    done: pastEntries.filter((e) => e.state === 'done').map((e) => capitalize(e.want)),
    missed: pastEntries.filter((e) => e.state === 'missed').map((e) => capitalize(e.want)),
  };

  // Im Tag steht der Name des Stapels in der Kopfzeile, auf dem Stapel selbst nicht (`onShelf`)
  const stackProps = (r: Reminder, onShelf: boolean) => ({
    stack: onShelf ? undefined : stackNameOf(r, stacks),
    onStack: stacks && onStack && isOnce(r) ? () => onStack(r) : undefined,
  });
  const taskCard = (r: Reminder, onShelf = false) => (
    <TaskCard key={`r:${r.id}`} reminder={r} {...stackProps(r, onShelf)} onDone={() => onDone(r)} onGiveUp={() => onEnd(r, 'given_up')} onCancel={() => onEnd(r, 'cancelled')} onEdit={() => onEdit(r)} onCopy={() => onCopy(r)} onDelete={() => onEnd(r, 'deleted')} onLater={() => snooze(r.id)} urgent={urgentOf(r)} onDragCancel={() => onEnd(r, 'cancelled', false)} onDragDelete={() => onEnd(r, 'deleted', false)} onErase={() => onErase(r)} onUndo={() => onUndo(r)} onSkip={onSkip && (() => onSkip(r))} onUndoSkip={onUndoSkip && (() => onUndoSkip(r))} onPostpone={onPostpone && (() => onPostpone(r))} onUndoPostpone={onUndoPostpone && (() => onUndoPostpone(r))} />
  );
  const eventCard = (r: Reminder, bg: string, onShelf = false) => (
    <EventCard key={`r:${r.id}`} reminder={r} bg={bg} {...stackProps(r, onShelf)} onDone={() => onDone(r)} onEnd={() => onEnd(r, 'cancelled')} onEdit={() => onEdit(r)} onCopy={() => onCopy(r)} onDelete={() => onEnd(r, 'deleted')} onLater={() => snooze(r.id)} urgent={urgentOf(r)} onDragCancel={() => onEnd(r, 'cancelled', false)} onDragDelete={() => onEnd(r, 'deleted', false)} onErase={() => onErase(r)} onUndo={() => onUndo(r)} />
  );
  // Reihenfolge im Stapel: offene Termine nach Uhrzeit, offene Aufgaben, Vorgemerktes, zuletzt Erledigtes
  const cards: ReactElement[] = [];
  // Nach Typ (Daria, 2026-11-28: „Termine auf dem einen Stapel, Erinnerungen am anderen, gespeicherte Ereignisse
  // woanders“): dieselben Karten in drei Stapeln untereinander
  const groups: { key: string; name: string; dot: string; cards: ReactElement[] }[] = [];
  let summary = '';
  if (cardsOfDay) {
    const d = cardsOfDay;
    const agenda = sortAgenda(d.fixed, d.events, now, later);
    const openAgenda = agenda.filter((i) => i.kind === 'event' || !restingOf(i.reminder));
    const doneAgenda = agenda.filter((i) => i.kind === 'reminder' && restingOf(i.reminder));
    const agendaCard = (i: (typeof agenda)[number]) =>
      i.kind === 'event' ? <CalendarCard key={`e:${i.event.id}`} event={i.event} /> : eventCard(i.reminder, color.routine.fixed);
    cards.push(
      ...openAgenda.map(agendaCard),
      ...d.tasks.filter((r) => !restingOf(r)).map((r) => taskCard(r)),
      ...d.optional.map((r) => eventCard(r, color.routine.saved)),
      ...d.saved.map((e) => <SavedCard key={`s:${e.id}`} event={e} onChanged={onChanged} />),
      ...d.tasks.filter(restingOf).map((r) => taskCard(r)),
      ...doneAgenda.map(agendaCard),
    );
    groups.push(
      { key: 'termine', name: 'Termine', dot: color.routine.fixed, cards: [...openAgenda.map(agendaCard), ...d.optional.map((r) => eventCard(r, color.routine.saved)), ...doneAgenda.map(agendaCard)] },
      { key: 'erinnerungen', name: 'Erinnerungen', dot: color.routine.task, cards: [...d.tasks.filter((r) => !restingOf(r)).map((r) => taskCard(r)), ...d.tasks.filter(restingOf).map((r) => taskCard(r))] },
      { key: 'gespeichert', name: 'Gespeichert', dot: color.routine.showcase, cards: d.saved.map((e) => <SavedCard key={`s:${e.id}`} event={e} onChanged={onChanged} />) },
    );
    // Pille oben (Daria, 2026-11-28): „Du hast Dir vorgenommen: … Du hast heute außerdem ganze 3 Termine. WTF.“
    // Heute spricht der Kater nach Tageszeit (Daria, 2026-11-30), die Uhrzeit läuft mit `now` jede Minute mit
    // Vergangener Tag: erst sprechen, wenn geladen ist, was geschafft wurde
    if (!isPast || pastOfDay) summary = daySummary(
      {
        day: dayName(date, now),
        today: isToday,
        time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
        tasks: d.tasks.filter((r) => !restingOf(r)).map((r) => capitalize(r.want)),
        dates: openAgenda.length + d.optional.filter((r) => !restingOf(r)).length + d.saved.filter((e) => !e.cancelled).length,
        past: pastOfDay,
      },
      t,
    );
  }
  // Heute nichts Offenes, aber Routinen da: alles erledigt (Daria, 2026-11-15)
  const katerText = summary || (isToday && dayList.length ? allDoneLine() : '');
  // Der Kater spricht in der ersten Stufe über dem Kalender (Daria, 2026-11-28), nicht mehr hier in der Liste
  useEffect(() => {
    setKaterLine(katerText);
  }, [katerText]);
  const [byType, setByType] = useState(false);
  const dayExtra = useContext(DayHeadExtra);
  const shownGroups = groups.filter((g) => g.cards.length);
  // Der Knopf lohnt sich erst, wenn mehr als eine Art Karten am Tag liegt
  const canSort = shownGroups.length > 1;
  const split = byType && canSort;
  const dayLabel = isToday || date === localDate(addDays(1, now)) ? `${dayName(date, now)}, ${shortDate(date)}` : dayName(date, now);

  return (
    <Motion.Provider value={motion}>
    <PageLock.Provider value={onDragLock ?? noLock}>
      {showCalendar ? <RoutineCalendarStages list={dayList} events={events} saved={saved} /> : null}
      {cards.length || cardDays.length > 1 || pickedDay ? (
        <View style={stackStyles.dayWrap}>
          {/* Die Pfeile gehen Tag für Tag, auch über leere Tage (Daria, 2026-11-30: „an empty day still can be shown in the
              day Ansicht … the day still does exist“). Vorher sprangen sie nur zwischen Tagen mit Karten. */}
          <DayHead label={dayLabel} index={1} count={3} onDay={(_, dir) => {
            const next = shiftDay(date, dir);
            setRoutineDay(next === today ? null : next);
          }} />
          {/* „+ Erinnerung für heute“ über dem Stapel raus (Daria, 2026-11-28: „Raus“), neu anlegen über das Plus in der Leiste */}
          {canSort ? <SortButton on={split} onPress={() => setByType(!split)} /> : null}
          {cards.length && split ? (
            shownGroups.map((g) => (
              <View key={g.key} style={stackStyles.group}>
                <View style={stackStyles.groupHead}>
                  <View style={[stackStyles.groupDot, { backgroundColor: g.dot }]} />
                  <Text style={stackStyles.groupName}>{t(g.name)}</Text>
                  <Text noTranslate style={stackStyles.count}>
                    {g.cards.length}
                  </Text>
                </View>
                <DayStack key={`${date}-${g.key}`} cards={g.cards} enter={enter} />
              </View>
            ))
          ) : cards.length ? (
            <DayStack key={date} cards={cards} enter={enter} />
          ) : isPast ? (
            // Erst zeigen, wenn geladen ist: Ein kurzes „nichts“ vor dem Rückblick wäre falsch
            pastEntries ? <PastDay key={date} entries={pastEntries} /> : null
          ) : (
            // Leerer Tag bleibt ein Tag (Daria, 2026-11-30: „the day still does exist“): ruhig, mit einem Weg, etwas
            // anzulegen. Am Desktop schiebt sich „Neue Erinnerung“ in die rechte Spalte, am Handy öffnet das Formular.
            <View style={stackStyles.empty}>
              <Text style={styles.dayBar}>{t('Noch nichts an diesem Tag.')}</Text>
              <HandButton
                label="Etwas anlegen"
                icon="plus"
                tone={color.text.primary}
                onPress={() => (wideNav ? setComposeDay(date) : router.push({ pathname: '/routine/new', params: { tag: date } }))}
              />
            </View>
          )}
        </View>
      ) : dayExtra ? (
        // Ohne Tageskopf steht „Tag | Monat“ trotzdem an seiner Stelle rechts
        <View style={stackStyles.headWide}>
          <View style={stackStyles.flex} />
          {dayExtra}
        </View>
      ) : null}
      {/* Deine Stapel unter dem Tag (Daria, 2026-11-30), nur mit Migration */}
      {stacks && stackActions ? (
        <StackShelf
          shelf={stackShelf(list, stacks, now)}
          actions={{
            ...stackActions,
            cardOf: (r) => (kindOf(r) === 'termin' ? eventCard(r, r.required === false ? color.routine.saved : color.routine.fixed, true) : taskCard(r, true)),
          }}
        />
      ) : null}
    </PageLock.Provider>
    </Motion.Provider>
  );
});


/** Tag `day` (JJJJ-MM-TT) um `n` Tage verschoben */
function shiftDay(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return localDate(new Date(y, m - 1, d + n));
}
