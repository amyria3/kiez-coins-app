// Pille über dem Tagesstapel (Daria, 2026-11-28): „Du hast Dir vorgenommen: Tatum anrufen, Klavier spielen, 5 min
// Yoga und … Du hast heute außerdem ganze 3 Termine. WTF.“ Ohne Speicher und Netz, die Übersetzung kommt von außen
// (`tr`, in der App `t` aus texts.ts). Getestet in tests/daySummary.test.ts.
//
// Der Kater spricht wie ein Mensch, der die Lage sieht (Daria, 2026-11-30, kurz nach Mitternacht: „Du hast Dir
// morgen (ooh ist ja schon 00:26) ganz schön was vorgenommen. Go Tiger! Zuerst aber schlafen.“ Bei langen Listen
// nicht aufzählen): Bis drei Vorhaben nennt er sie, ab vier nur die Zahl. Heute hängt der Satz an der Tageszeit.

type Tr = (original: string, vars?: Record<string, string | number>) => string;

export type DaySummaryInput = {
  /** „Heute“, „Morgen“ oder „Mo, 30.11.“ */
  day: string;
  today: boolean;
  /** Uhrzeit „HH:MM“, nur für heute: Nachts, morgens, tagsüber und abends spricht der Kater anders */
  time?: string;
  /** Offene Vorhaben des Tags, schon mit großem Anfangsbuchstaben */
  tasks: string[];
  /** Termine des Tags: Erinnerungen mit Uhrzeit, verbundene Kalender, Vorgemerktes */
  dates: number;
  /**
   * Vergangener Tag (Daria, 2026-11-28: „If nothing is scheduled why is the circle yellow“): Was geschafft wurde und
   * was ausfiel. Ohne Angabe kein vergangener Tag.
   */
  past?: { done: string[]; missed: string[] };
};

/** Bis zu so vielen Vorhaben nennt der Kater sie beim Namen, darüber nur die Zahl */
export const NAMED_MAX = 3;

export type DayTime = 'night' | 'morning' | 'day' | 'evening';

/** Nacht 0 bis 5 Uhr, Morgen bis 11, Tag bis 18, Abend bis Mitternacht */
export function dayTime(time: string): DayTime {
  const h = Number(time.split(':')[0]);
  if (h < 5) return 'night';
  if (h < 11) return 'morning';
  if (h < 18) return 'day';
  return 'evening';
}

/** „A“, „A und B“, „A, B und C“ */
export function joinList(items: string[], tr: Tr): string {
  if (items.length < 2) return items.join('');
  return tr('{list} und {last}', { list: items.slice(0, -1).join(', '), last: items[items.length - 1] });
}

/** Akkusativ („Du hast einen Termin“) oder Nominativ („dazu ein Termin“) */
function datesText(n: number, tr: Tr, nominative = false): string {
  if (n === 1) return nominative ? tr('ein Termin') : tr('einen Termin');
  if (n === 2) return tr('zwei Termine');
  return tr('ganze {n} Termine', { n });
}

/** Heute, nach Tageszeit */
function todayLine(time: string, tasks: string[], dates: number, tr: Tr): string {
  const n = tasks.length;
  const many = n > NAMED_MAX;
  const list = joinList(tasks, tr);
  const what = datesText(dates, tr, true);
  const dazu = dates ? tr('Dazu {what}.', { what: datesText(dates, tr) }) : '';
  const wtf = dates >= 3 ? tr('WTF.') : '';
  const join = (...parts: string[]) => parts.filter(Boolean).join(' ');
  switch (dayTime(time)) {
    case 'night':
      // Nach Mitternacht ist das Vorgenommene schon für morgen, und zuerst wird geschlafen
      if (!n) return dates ? tr('Morgen (ooh, ist ja schon {time}) hast Du {what}. Zuerst aber schlafen.', { time, what: datesText(dates, tr) }) : '';
      if (many)
        return dates
          ? tr('Du hast Dir morgen (ooh, ist ja schon {time}) ganz schön was vorgenommen, dazu {what}. Go Tiger! Zuerst aber schlafen.', { time, what })
          : tr('Du hast Dir morgen (ooh, ist ja schon {time}) ganz schön was vorgenommen. Go Tiger! Zuerst aber schlafen.', { time });
      if (n === 1)
        return dates
          ? tr('Morgen (ooh, ist ja schon {time}) steht {list} an, dazu {what}. Zuerst aber schlafen.', { time, list, what })
          : tr('Morgen (ooh, ist ja schon {time}) steht {list} an. Zuerst aber schlafen.', { time, list });
      return dates
        ? tr('Morgen (ooh, ist ja schon {time}) stehen {list} an, dazu {what}. Zuerst aber schlafen.', { time, list, what })
        : tr('Morgen (ooh, ist ja schon {time}) stehen {list} an. Zuerst aber schlafen.', { time, list });
    case 'morning':
      if (!n) return dates ? join(tr('Du hast heute {what}.', { what: datesText(dates, tr) }), wtf) : '';
      if (many) return dates ? tr('Guten Morgen! {n} Vorhaben und {what}. Go Tiger!', { n, what }) : tr('Guten Morgen! {n} Vorhaben. Go Tiger!', { n });
      return join(tr('Heute auf dem Zettel: {list}.', { list }), dazu, wtf);
    case 'day':
      if (!n) return dates ? join(tr('Du hast heute {what}.', { what: datesText(dates, tr) }), wtf) : '';
      if (many) return dates ? tr('Noch {n} Vorhaben offen, dazu {what}. Du schaffst das.', { n, what }) : tr('Noch {n} Vorhaben offen. Du schaffst das.', { n });
      return join(tr('Noch offen: {list}.', { list }), dazu, wtf);
    case 'evening':
      if (!n) return dates ? join(tr('Du hast heute {what}.', { what: datesText(dates, tr) }), wtf) : '';
      if (many)
        return dates
          ? tr('Noch {n} Vorhaben offen, dazu {what}. Was heute nicht mehr klappt, darf auf morgen.', { n, what })
          : tr('Noch {n} Vorhaben offen. Was heute nicht mehr klappt, darf auf morgen.', { n });
      return join(tr('Für heute noch offen: {list}.', { list }), dazu, wtf, tr('Dann ist Feierabend.'));
  }
}

/** Leerer Text: Heute steht nichts Offenes an, die Liste wählt dann selbst (z. B. „alles erledigt“) */
export function daySummary({ day, today, time, tasks, dates, past }: DaySummaryInput, tr: Tr): string {
  const at = tr('Am {day}', { day });
  if (past) {
    const parts: string[] = [];
    if (past.done.length > NAMED_MAX) parts.push(tr('{day} hast Du {n} Vorhaben geschafft. Stark.', { day: at, n: past.done.length }));
    else if (past.done.length) parts.push(tr('{day} hast Du geschafft: {list}.', { day: at, list: joinList(past.done, tr) }));
    if (past.missed.length > NAMED_MAX) parts.push(tr('{n} sind ausgefallen.', { n: past.missed.length }));
    else if (past.missed.length) parts.push(tr('Ausgefallen: {list}.', { list: joinList(past.missed, tr) }));
    return parts.length ? parts.join(' ') : tr('{day} stand nichts an.', { day: at });
  }
  if (today && time) return todayLine(time, tasks, dates, tr);
  // dayName übersetzt schon, deshalb gegen die Übersetzung vergleichen
  const tomorrow = day === tr('Morgen');
  const parts: string[] = [];
  if (tasks.length > NAMED_MAX)
    parts.push(
      tomorrow
        ? tr('Für morgen hast Du Dir {n} Vorhaben vorgenommen.', { n: tasks.length })
        : tr('Für {day} hast Du Dir {n} Vorhaben vorgenommen.', { day, n: tasks.length }),
    );
  else if (tasks.length) parts.push(tr('Du hast Dir vorgenommen: {list}.', { list: joinList(tasks, tr) }));
  if (dates) {
    const what = datesText(dates, tr);
    if (tasks.length > NAMED_MAX) parts.push(tr('Dazu {what}.', { what }));
    else if (today) parts.push(tasks.length ? tr('Du hast heute außerdem {what}.', { what }) : tr('Du hast heute {what}.', { what }));
    else parts.push(tr('{day} hast Du {what}.', { day: tomorrow ? day : at, what }));
    if (dates >= 3) parts.push(tr('WTF.'));
  }
  if (!parts.length && !today) return tr('{day} steht noch nichts an.', { day: tomorrow ? day : at });
  return parts.join(' ');
}
