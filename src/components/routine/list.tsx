import { memo, useContext, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { View } from 'react-native';

import { eventDate, type CalendarEvent } from '@kiezcoins/daten/data/calendar';
import { daySummary } from '../../data/daySummary';
import type { PastEntry } from '@kiezcoins/daten/data/pastDay';
import { useCardMotion } from '../../data/features';
import { allDoneLine, dayName } from '../../data/katerRoutine';
import { addDays, capitalize, dueAt, isOnce, isOverdue, kindOf, pausesLeft, loadPastDay, localDate, onlyOnStack, type Reminder, type ReminderEnd } from '@kiezcoins/daten/data/reminders';
import type { Stack } from '@kiezcoins/daten/data/stacks';
import { stackNameOf, stackShelf } from '@kiezcoins/daten/data/stackView';
import { localeTag, t } from '@kiezcoins/sprache/texts';
import { eventOver, isLater, isUrgent, restingOf, sortByUrgency, sortDay, type DayEntry } from '@kiezcoins/daten/data/urgency';
import { RoutineCalendarStages } from './calendar';
import { CalendarCard, EventCard, HandButton, SavedCard, TaskCard } from './cards';
import { BusyLines, GroupEntryCard, groupCardKey, type GroupEntryActions } from './groupCards';
import { answerOf, doneOn, entryKind, isUndatedEntry, occursOn, type BusySlot, type GroupEntry } from '@kiezcoins/daten/data/groupEntryDates';
import { PastDay } from './pastDay';
import { Motion, PageLock, Saved, noLock, useLater, useNow } from './shared';
import { DayHead, DayHeadExtra, DayStack } from './stack';
import { StackShelf, type StackActions } from './stacks';
import { stackStyles, styles } from './styles';
import { setComposeDay, setKaterLine, setRoutineDay, useRoutineDay } from '../../data/routineView';
import { useRouter } from 'expo-router';
import { color } from '@kiezcoins/ui/theme/tokens';
import { useDesktop } from '@kiezcoins/ui/theme/layout';
import { Text } from '@kiezcoins/ui/components/T';
import { useLook } from '@kiezcoins/ui/theme/look';

type DayCards = { tasks: Reminder[]; fixed: Reminder[]; events: CalendarEvent[]; optional: Reminder[]; saved: Saved[]; group: GroupEntry[]; busy: BusySlot[] };

/**
 * Gemeinsame Kalender in der Liste (Maria Arkadieff, 2026-12-28): Einträge der Gruppen und freigegebene Zeit anderer.
 * `canEdit` sagt je Gruppe, ob ich eintragen darf (Bearbeiten und Löschen im Menü der Karte).
 */
export type GroupDays = {
  entries: GroupEntry[];
  busy: BusySlot[];
  me?: string;
  canEdit: (groupId: string) => boolean;
  actions: GroupEntryActions;
};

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
  group,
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
  /** Stapel (Daria, 2026-11-30); `null`, wenn sie nicht geladen sind, dann gibt es keine */
  stacks?: Stack[] | null;
  /** „Auf einen Stapel legen“ im Kartenmenü */
  onStack?: (r: Reminder) => void;
  stackActions?: Omit<StackActions, 'cardOf'>;
  /** Gemeinsame Kalender; fehlt, solange es keine gibt */
  group?: GroupDays;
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
      if (!d) days.set(date, (d = { tasks: [], fixed: [], events: [], optional: [], saved: [], group: [], busy: [] }));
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
    // Gemeinsame Kalender: feste Tage an jedem ihrer Tage dieser Woche, einmalige an ihrem Tag, ohne Tag heute (bis
    // jemand es erledigt hat). Vergangene einmalige fallen weg wie eigene Termine von gestern.
    if (group) {
      const shownDays = Array.from({ length: 7 }, (_, i) => localDate(addDays(i, now)));
      if (pickedDay && !shownDays.includes(pickedDay)) shownDays.push(pickedDay);
      for (const e of group.entries) {
        if (isUndatedEntry(e)) {
          if (!doneOn(e, today)) at(today).group.push(e);
          continue;
        }
        for (const day of shownDays) if (day >= today && occursOn(e, day)) at(day).group.push(e);
      }
      for (const b of group.busy) if (b.day >= today && inRange(b.day)) at(b.day).busy.push(b);
    }
    at(today);
    // Im Kalender gewählter Tag bekommt einen Stapel, auch ohne Karten: Dort lässt sich gleich etwas anlegen
    if (pickedDay) at(pickedDay);
    return [...days.entries()].sort(([a], [b]) => a.localeCompare(b));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sorted, events, saved, today, lastDay, now, pickedDay, group]);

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
  // Pausentage: ein Vorrat für alle Habits der Woche (Maria, 2026-12-29)
  const pauses = pausesLeft(list);
  const taskCard = (r: Reminder, onShelf = false) => (
    <TaskCard key={`r:${r.id}`} reminder={r} {...stackProps(r, onShelf)} onDone={() => onDone(r)} onGiveUp={() => onEnd(r, 'given_up')} onCancel={() => onEnd(r, 'cancelled')} onEdit={() => onEdit(r)} onCopy={() => onCopy(r)} onDelete={() => onEnd(r, 'deleted')} onLater={() => snooze(r.id)} urgent={urgentOf(r)} onDragCancel={() => onEnd(r, 'cancelled', false)} onDragDelete={() => onEnd(r, 'deleted', false)} onErase={() => onErase(r)} onUndo={() => onUndo(r)} onSkip={onSkip && (() => onSkip(r))} pausesLeft={pauses} onUndoSkip={onUndoSkip && (() => onUndoSkip(r))} onPostpone={onPostpone && (() => onPostpone(r))} onUndoPostpone={onUndoPostpone && (() => onUndoPostpone(r))} />
  );
  const eventCard = (r: Reminder, bg: string, onShelf = false) => (
    <EventCard key={`r:${r.id}`} reminder={r} bg={bg} {...stackProps(r, onShelf)} onDone={() => onDone(r)} onEnd={() => onEnd(r, 'cancelled')} onEdit={() => onEdit(r)} onCopy={() => onCopy(r)} onDelete={() => onEnd(r, 'deleted')} onLater={() => snooze(r.id)} urgent={urgentOf(r)} onDragCancel={() => onEnd(r, 'cancelled', false)} onDragDelete={() => onEnd(r, 'deleted', false)} onErase={() => onErase(r)} onUndo={() => onUndo(r)} />
  );
  const groupCard = (g: GroupDays, e: GroupEntry, day: string) => (
    <GroupEntryCard key={groupCardKey(e.id)} entry={e} day={day} me={g.me} canEdit={g.canEdit(e.groupId)} actions={g.actions} />
  );
  const groupTimeOf = (e: GroupEntry, day: string) => {
    const time = e.atTime ?? e.untilTime;
    return time ? new Date(`${day}T${time}:00`).getTime() : null;
  };
  // Gruppentermin endet mit „bis“, sonst nach einer Stunde; eine Gruppenaufgabe mit „bis“ ist eine Frist
  const groupKindOf = (e: GroupEntry): DayEntry<ReactElement>['kind'] => (entryKind(e) === 'termin' ? 'termin' : e.untilTime ? 'frist' : 'vorhaben');
  const groupEndOf = (e: GroupEntry, day: string) => (e.atTime && e.untilTime ? new Date(`${day}T${e.untilTime}:00`).getTime() : null);
  // Erledigt oder „Kann nicht“: nach hinten wie Erledigtes
  const groupRestOf = (e: GroupEntry, day: string): DayEntry<ReactElement>['rest'] =>
    (entryKind(e) === 'aufgabe' && !e.people.length && doneOn(e, day)) || answerOf(e, group?.me) === 'no' ? 2 : 0;
  // Reihenfolge im Stapel nach Dringlichkeit (Maria, 2026-12-28), siehe `sortDay` und `dayTier`
  const cards: ReactElement[] = [];
  let summary = '';
  if (cardsOfDay) {
    const d = cardsOfDay;
    const restOf = (r: Reminder): DayEntry<ReactElement>['rest'] => (restingOf(r) ? 2 : isLater(r, now, later) ? 1 : 0);
    // Überfällige ohne Uhrzeit liegen mit dem Beginn ihres Tages vorn (Maria, 2026-12-22)
    const timeOf = (r: Reminder) => dueAt(r, now)?.getTime() ?? (r.onDate && isOverdue(r, now) ? new Date(`${r.onDate}T00:00:00`).getTime() : null);
    // Eigenes mit „bis“ ist eine Frist, mit Uhrzeit ein Vorhaben: Das bleibt vorn, bis Du es erledigst oder absagst
    const kindOf = (r: Reminder): DayEntry<ReactElement>['kind'] => (r.untilTime && !r.atTime ? 'frist' : 'vorhaben');
    const openAgenda = d.fixed.filter((r) => !restingOf(r));
    cards.push(
      ...sortDay<ReactElement>([
        ...d.fixed.map((r) => ({ item: eventCard(r, color.routine.fixed), at: timeOf(r), rest: restOf(r), kind: kindOf(r) })),
        ...d.events.map((e) => ({
          item: <CalendarCard key={`e:${e.id}`} event={e} />,
          at: e.allDay ? null : new Date(e.start).getTime(),
          rest: (eventOver(e, now) || e.status === 'cancelled' ? 2 : 0) as DayEntry<ReactElement>['rest'],
          kind: 'termin' as const,
          end: e.end ? new Date(e.end).getTime() : null,
        })),
        ...d.optional.map((r) => ({ item: eventCard(r, color.routine.saved), at: timeOf(r), rest: restOf(r), kind: kindOf(r) })),
        ...d.saved.map((e) => ({
          item: <SavedCard key={`s:${e.id}`} event={e} onChanged={onChanged} />,
          at: new Date(e.startsAt).getTime(),
          rest: (e.cancelled ? 2 : 0) as DayEntry<ReactElement>['rest'],
          kind: 'termin' as const,
          end: e.endsAt ? new Date(e.endsAt).getTime() : null,
        })),
        ...d.tasks.map((r) => ({ item: taskCard(r), at: timeOf(r), rest: restOf(r), kind: kindOf(r) })),
        ...(group ? d.group.map((e) => ({ item: groupCard(group, e, date), at: groupTimeOf(e, date), rest: groupRestOf(e, date), kind: groupKindOf(e), end: groupEndOf(e, date) })) : []),
      ], now),
    );
    // Pille oben (Daria, 2026-11-28): „Du hast Dir vorgenommen: … Du hast heute außerdem ganze 3 Termine. WTF.“
    // Heute spricht der Kater nach Tageszeit (Daria, 2026-11-30), die Uhrzeit läuft mit `now` jede Minute mit
    // Vergangener Tag: erst sprechen, wenn geladen ist, was geschafft wurde
    if (!isPast || pastOfDay) summary = daySummary(
      {
        day: dayName(date, now),
        today: isToday,
        time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
        tasks: [
          ...d.tasks.filter((r) => !restingOf(r)).map((r) => capitalize(r.want)),
          ...d.group.filter((e) => entryKind(e) === 'aufgabe' && !groupRestOf(e, date)).map((e) => capitalize(e.want)),
        ],
        dates:
          openAgenda.length +
          d.events.filter((e) => !eventOver(e, now) && e.status !== 'cancelled').length +
          d.optional.filter((r) => !restingOf(r)).length +
          d.saved.filter((e) => !e.cancelled).length +
          d.group.filter((e) => entryKind(e) === 'termin' && !groupRestOf(e, date)).length,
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
  const dayExtra = useContext(DayHeadExtra);
  const dayLabel = isToday || date === localDate(addDays(1, now)) ? `${dayName(date, now)}, ${shortDate(date)}` : dayName(date, now);

  return (
    <Motion.Provider value={motion}>
    <PageLock.Provider value={onDragLock ?? noLock}>
      {showCalendar ? <RoutineCalendarStages list={dayList} events={events.filter((e) => e.status !== 'cancelled')} saved={saved} /> : null}
      {cards.length || cardDays.length > 1 || pickedDay ? (
        <View style={stackStyles.dayWrap}>
          {/* Die Pfeile gehen Tag für Tag, auch über leere Tage (Daria, 2026-11-30: „an empty day still can be shown in the
              day Ansicht … the day still does exist“). Vorher sprangen sie nur zwischen Tagen mit Karten. */}
          <DayHead label={dayLabel} index={1} count={3} onDay={(_, dir) => {
            const next = shiftDay(date, dir);
            setRoutineDay(next === today ? null : next);
          }} />
          {/* „+ Erinnerung für heute“ über dem Stapel raus (Daria, 2026-11-28: „Raus“), neu anlegen über das Plus in der Leiste.
              „Nach Typ sortieren“ entfällt (Maria, 2026-12-21): Der Stapel liegt nach Dringlichkeit, siehe `sortDay`. */}
          {cards.length ? (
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
          {/* Wer an dem Tag keine Zeit hat (Maria, 2026-12-28), als ruhige Zeilen unter dem Stapel: Es ist nichts zu tun,
              also keine Karte, die man erst wegwischen müsste */}
          {cardsOfDay?.busy.length && !isPast ? <BusyLines slots={cardsOfDay.busy} now={isToday ? now : null} /> : null}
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
