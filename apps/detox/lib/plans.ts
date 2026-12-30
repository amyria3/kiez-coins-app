/**
 * Sperrzeiten von KiezCoins Digital Detox als reine Logik, ohne React Native (getestet in tests/detoxPlaene.test.ts).
 * Entschieden mit Maria Arkadieff (Doku `kiez-coins/konzept/Apps_sperren.md`):
 * - Ein Formular für alle Arten zu sperren (2026-12-30, „Ja, so“): bis Feierabend, ab Feierabend, zu festen Zeiten,
 *   immer, nach Nutzungsdauer.
 * - Eine laufende Sperre lässt sich nicht ausschalten (2026-12-29). „Immer“ ausschalten wirkt erst ab dem nächsten 0:00.
 * - Aufschub nach der Uhr, höchstens 5 Minuten, einmal je Sperrzeit (2026-12-29).
 */

export type LockMode = 'untilEvening' | 'fromEvening' | 'times' | 'always' | 'limit';

/** Wochentage wie `Date.getDay()`: 0 Sonntag bis 6 Samstag */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type Plan = {
  id: string;
  /** „Ich will …“, eigener Name der Sperrzeit */
  name: string;
  mode: LockMode;
  /** Nur bei `times`: Beginn und Ende als „HH:MM“. Gleiche Zeiten heißen ganzer Tag. */
  from?: string;
  to?: string;
  days: Weekday[];
  /** Nur bei `limit`: Minuten am Tag für alle gewählten Apps zusammen */
  limitMinutes?: number;
  /** Aufschub auf Apples Sperrfläche: 0, 1 oder 5 Minuten */
  delayMinutes: 0 | 1 | 5;
  /** Anzahl der gewählten Apps, Kategorien und Webseiten (für die Liste) */
  appCount: number;
  on: boolean;
  /** Nur bei `always`: ausgeschaltet, gilt aber bis zu diesem Zeitpunkt (ISO) weiter */
  offFrom?: string;
  /** Im absoluten Notfall freigegeben bis zum Ende der laufenden Sperre (ISO) */
  releasedUntil?: string;
};

/** Tagesbeginn und Feierabend aus „Dein Tag“ im Kalender */
export type DayTimes = { start: string; end: string };

/** Wie der Kalender ohne gespeicherten Tag (packages/daten DAY_TIMES), sonst sperrt Detox ab 18:00, wo der Kalender 21:00 zeigt (Prüfung 2026-12-30) */
export const DEFAULT_DAY_TIMES: DayTimes = { start: '08:00', end: '21:00' };
export const ALL_DAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
export const WORK_DAYS: Weekday[] = [1, 2, 3, 4, 5];
export const LIMITS = [15, 30, 60, 120] as const;
/** Apples kürzester Zeitplan (DeviceActivity) */
export const MIN_MINUTES = 15;
/** Apple überwacht höchstens 20 Zeitpläne gleichzeitig; zwei bleiben für Aufschub und „immer“ frei */
export const MAX_SCHEDULES = 18;

export const toMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};
export const fromMinutes = (total: number) => {
  const m = ((total % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
};

/** Beginn und Ende in Minuten ab 0:00. Ende kleiner oder gleich Beginn: über Mitternacht bzw. ganzer Tag. */
export function window(plan: Plan, day: DayTimes): { from: number; to: number } | null {
  if (plan.mode === 'untilEvening') return { from: toMinutes(day.start), to: toMinutes(day.end) };
  if (plan.mode === 'fromEvening') return { from: toMinutes(day.end), to: toMinutes(day.start) };
  if (plan.mode === 'times' && plan.from && plan.to) return { from: toMinutes(plan.from), to: toMinutes(plan.to) };
  return null;
}

/** Länge der Sperrzeit in Minuten (ganzer Tag: 1440) */
export function length(w: { from: number; to: number }) {
  const d = (w.to - w.from + 1440) % 1440;
  return d === 0 ? 1440 : d;
}

/** Läuft die Sperrzeit gerade? Bei `limit` weiß das nur das Gerät (`limitReached`). */
export function isRunning(plan: Plan, now: Date, day: DayTimes, limitReached = false): boolean {
  if (plan.releasedUntil && now < new Date(plan.releasedUntil)) return false;
  if (plan.mode === 'always') return plan.on || (!!plan.offFrom && now < new Date(plan.offFrom));
  if (!plan.on) return false;
  if (plan.mode === 'limit') return limitReached && plan.days.includes(now.getDay() as Weekday);
  const w = window(plan, day);
  if (!w) return false;
  const minute = now.getHours() * 60 + now.getMinutes();
  const today = now.getDay() as Weekday;
  const yesterday = ((today + 6) % 7) as Weekday;
  const len = length(w);
  // Heute begonnen
  if (plan.days.includes(today) && minute >= w.from && minute < w.from + len) return true;
  // Gestern begonnen, läuft über Mitternacht
  return plan.days.includes(yesterday) && w.from + len > 1440 && minute < w.from + len - 1440;
}

/**
 * Ende der laufenden Sperre: bis dahin gilt eine Freigabe im Notfall. „Immer“ und Nutzungsdauer: bis 0:00. Zeiten:
 * das Ende des Fensters, in dem `now` liegt.
 */
export function periodEnd(plan: Plan, now: Date, day: DayTimes): Date {
  const w = window(plan, day);
  if (!w) return nextMidnight(now);
  const minute = now.getHours() * 60 + now.getMinutes();
  const end = w.from + length(w);
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  // Fenster von gestern, das über Mitternacht läuft, oder das von heute
  const base = minute < w.from && end > 1440 && minute < end - 1440 ? -1440 : 0;
  return new Date(start.getTime() + (base + end) * 60_000);
}

/** Nächster Tag 0:00: ab dann gilt ein ausgeschaltetes „immer“ nicht mehr */
export function nextMidnight(now: Date) {
  const d = new Date(now);
  d.setHours(24, 0, 0, 0);
  return d;
}

/** Wochentage kurz, in der Reihenfolge Mo bis So */
export const DAY_NAMES: Record<Weekday, string> = { 1: 'Mo', 2: 'Di', 3: 'Mi', 4: 'Do', 5: 'Fr', 6: 'Sa', 0: 'So' };

/** „täglich“, „Mo–Fr“, „Sa, So“ oder „Mo, Mi, Fr“. Übersetzt wird mit `t`. */
export function describeDays(days: Weekday[], t: (key: string) => string): string {
  const order = ALL_DAYS.filter((d) => days.includes(d));
  if (order.length === 7) return t('täglich');
  if (order.length === 0) return '';
  const idx = order.map((d) => ALL_DAYS.indexOf(d));
  const contiguous = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  if (contiguous && order.length >= 3) return `${t(DAY_NAMES[order[0]])}–${t(DAY_NAMES[order[order.length - 1]])}`;
  return order.map((d) => t(DAY_NAMES[d])).join(', ');
}

type Translate = (key: string, params?: Record<string, string | number>) => string;

/** Unterzeile in „Deine Sperrzeiten“: „Mo–Fr, Tagesbeginn bis Feierabend · 3 Apps“ (Maria, 2026-12-30) */
export function describe(plan: Plan, t: Translate, now = new Date()): string {
  const apps = plan.appCount === 1 ? t('1 App') : t('{n} Apps', { n: plan.appCount });
  const days = describeDays(plan.days, t);
  let when: string;
  switch (plan.mode) {
    case 'untilEvening':
      when = `${days}, ${t('Tagesbeginn bis Feierabend')}`;
      break;
    case 'fromEvening':
      when = `${days}, ${t('Feierabend bis Tagesbeginn')}`;
      break;
    case 'times': {
      const whole = plan.from === plan.to;
      when = `${days}, ${whole ? t('ganzer Tag') : t('{von} bis {bis}', { von: fromMinutes(toMinutes(plan.from!)), bis: fromMinutes(toMinutes(plan.to!)) })}`;
      break;
    }
    case 'always':
      // Ausgeschaltet und schon frei (im Notfall freigegeben oder nach 0:00): „aus“, nicht mehr „aus ab 0:00“ (Simulator, 2026-12-30)
      when = plan.on ? t('immer') : isRunning(plan, now, DEFAULT_DAY_TIMES) ? t('aus ab 0:00') : t('aus');
      break;
    case 'limit': {
      const limit = limitLabel(plan.limitMinutes ?? 30, t);
      when = plan.days.length === 7 ? t('höchstens {dauer} am Tag', { dauer: limit }) : `${days}, ${t('höchstens {dauer} am Tag', { dauer: limit })}`;
      break;
    }
  }
  return `${when} · ${apps}`;
}

export function limitLabel(minutes: number, t: Translate) {
  if (minutes < 60) return t('{n} Minuten', { n: minutes });
  return minutes === 60 ? t('1 Stunde') : t('{n} Stunden', { n: minutes / 60 });
}

/** Was vor dem Speichern noch fehlt, als Text, oder `null` */
export function problem(plan: Plan, day: DayTimes, t: Translate, others: Plan[] = []): string | null {
  if (!plan.name.trim()) return t('Gib der Sperrzeit einen Namen.');
  if (plan.appCount === 0) return t('Wähle mindestens eine App.');
  if (plan.mode !== 'always' && plan.days.length === 0) return t('Wähle mindestens einen Tag.');
  const w = window(plan, day);
  if (w && length(w) < MIN_MINUTES) return t('Eine Sperrzeit dauert mindestens {n} Minuten. Kürzere Zeiten kann das iPhone nicht sperren.', { n: MIN_MINUTES });
  const used = others.filter((o) => o.id !== plan.id && o.on).reduce((sum, o) => sum + schedules(o, day).length, 0);
  if (used + schedules(plan, day).length > MAX_SCHEDULES) return t('Das iPhone überwacht höchstens {n} Zeitpläne. Lege weniger Tage fest oder fasse Sperrzeiten zusammen.', { n: MAX_SCHEDULES });
  return null;
}

/** Zeitplan für Apples DeviceActivity. `weekday` wie bei Apple: 1 Sonntag bis 7 Samstag. */
export type Schedule = {
  name: string;
  start: { hour: number; minute: number; weekday?: number };
  end: { hour: number; minute: number; weekday?: number };
};

const apple = (d: Weekday) => d + 1;
const hm = (m: number) => ({ hour: Math.floor((m % 1440) / 60), minute: m % 60 });

/**
 * Zeitpläne einer Sperrzeit. Gilt sie an allen Tagen, reicht ein täglicher Plan. Sonst einer je Wochentag, mit dem Ende
 * am Folgetag, wenn sie über Mitternacht läuft. Ein ganzer Tag endet um 23:59, weil Apple gleiche Zeiten ablehnt.
 * `limit` zählt von 0:00 bis 23:59, `always` braucht keinen Plan.
 */
export function schedules(plan: Plan, day: DayTimes): Schedule[] {
  if (plan.mode === 'always') return [];
  const w = plan.mode === 'limit' ? { from: 0, to: 0 } : window(plan, day);
  if (!w) return [];
  const len = length(w);
  const endMinute = len === 1440 ? w.from + 1439 : w.from + len;
  const overnight = endMinute >= 1440;
  if (plan.days.length === 7) {
    return [{ name: `${plan.id}_taeglich`, start: hm(w.from), end: hm(endMinute) }];
  }
  return ALL_DAYS.filter((d) => plan.days.includes(d)).map((d) => ({
    name: `${plan.id}_${apple(d)}`,
    start: { ...hm(w.from), weekday: apple(d) },
    end: { ...hm(endMinute), weekday: overnight ? apple(((d + 1) % 7) as Weekday) : apple(d) },
  }));
}

/** Die Zeitpunkte der nächsten 7 Tage ab `now`, an denen ein Zeitplan beginnt oder endet (ein täglicher: an jedem Tag) */
export function moments(s: Schedule, edge: 'start' | 'end', now: Date): Date[] {
  const at = s[edge];
  const days = at.weekday ? [at.weekday - 1] : [0, 1, 2, 3, 4, 5, 6];
  return days.map((d) => {
    const x = new Date(now);
    x.setHours(0, 0, 0, 0);
    x.setDate(x.getDate() + ((d - x.getDay() + 7) % 7));
    x.setHours(at.hour, at.minute, 0, 0);
    return x;
  });
}

/**
 * Andere Sperrzeiten, die zu all diesen Zeitpunkten sperren. Apple führt alle gesperrten Apps in einer Liste: Gibt das
 * Ende einer Sperrzeit ihre Apps frei, wären Apps, die auch eine andere laufende Sperrzeit gewählt hat, zu früh frei
 * (etwa Instagram in „bis Feierabend“ und in „ab Feierabend“). Diese sperrt das Ende deshalb gleich wieder. Ohne
 * Nutzungsdauer: ob sie erreicht ist, weiß nur das Gerät. Freigaben im Notfall berücksichtigt erst lib/shield.ios.ts.
 */
export function stillRunningAt(at: Date[], self: Plan, plans: Plan[], day: DayTimes): Plan[] {
  return plans.filter(
    (o) => o.id !== self.id && o.on && o.mode !== 'limit' && at.length > 0 && at.every((m) => isRunning({ ...o, releasedUntil: undefined }, m, day)),
  );
}

/** Im Notfall freigegeben bis … (noch nicht vorbei), sonst `undefined` */
export function releaseEnd(plan: Plan, now: Date): Date | undefined {
  return plan.releasedUntil && new Date(plan.releasedUntil) > now ? new Date(plan.releasedUntil) : undefined;
}

/**
 * Was das Ende (oder bei Nutzungsdauer der Tagesbeginn) von `self` zu diesen Zeitpunkten wieder sperrt: je andere
 * laufende Sperrzeit ihre id und, wenn sie im Notfall freigegeben ist, ab wann erst (`notBefore`).
 */
export function reblockAt(at: Date[], self: Plan, plans: Plan[], day: DayTimes, now: Date): { id: string; notBefore?: Date }[] {
  return stillRunningAt(at, self, plans, day).map((o) => ({ id: o.id, notBefore: releaseEnd(o, now) }));
}

/**
 * Ab wann der Tagesbeginn einer Nutzungsdauer freigeben darf: kurz vor dem nächsten 0:00. Apple ruft `intervalDidStart`
 * auch beim Neuanmelden mitten am Tag (jedes Öffnen von Detox); eine erreichte Dauer bliebe sonst nicht gesperrt.
 */
export const limitStartNotBefore = (now: Date) => new Date(nextMidnight(now).getTime() - 60_000);

/** Darf der Schalter gerade auf „aus“? Nein, solange die Sperre läuft (Maria, 2026-12-29). */
export const canSwitchOff = (plan: Plan, now: Date, day: DayTimes, limitReached = false) => !isRunning(plan, now, day, limitReached);

/** Neue Sperrzeit mit den Werten, mit denen das Formular öffnet */
export function newPlan(id: string): Plan {
  return { id, name: '', mode: 'untilEvening', days: [...WORK_DAYS], delayMinutes: 5, appCount: 0, on: true, from: '22:00', to: '07:00', limitMinutes: 30 };
}

/** Werte eines Links aus dem Kalender (`kiezcoinsdetox:///sperrzeit?art=…`), alle als Text */
export type PlanLink = { art?: string; name?: string; von?: string; bis?: string; tage?: string };

const LINK_TIME = /^([01]?\d|2[0-3]):[0-5]\d$/;
const linkTime = (v?: string) => (v && LINK_TIME.test(v.trim()) ? v.trim().padStart(5, '0') : undefined);

/**
 * Sperrzeit aus einem Link des Kalenders (Maria Arkadieff, 2026-12-28: „Der Kalender öffnet Digital Detox mit
 * vorbelegten Zeiten“). „Bis/Ab Feierabend“ aus „Dein Tag“ öffnet eine vorhandene Sperrzeit dieser Art zum Ändern,
 * sonst eine neue. Ein Termin bringt Name, Beginn, Ende und Tage mit. Unbekannte Werte fallen weg.
 */
export function planFromLink(link: PlanLink, id: string, existing: Plan[]): { plan: Plan; editing: boolean } {
  const mode = link.art === 'untilEvening' || link.art === 'fromEvening' || link.art === 'times' ? link.art : undefined;
  if (mode === 'untilEvening' || mode === 'fromEvening') {
    const found = existing.find((p) => p.mode === mode);
    if (found) return { plan: found, editing: true };
  }
  const plan = newPlan(id);
  if (mode) plan.mode = mode;
  const name = link.name?.trim();
  if (name) plan.name = name.slice(0, 80);
  if (mode === 'times') {
    const from = linkTime(link.von);
    const to = linkTime(link.bis);
    if (from) plan.from = from;
    if (to) plan.to = to;
  }
  const days = (link.tage ?? '')
    .split(',')
    .map((d) => Number(d))
    .filter((d): d is Weekday => Number.isInteger(d) && d >= 0 && d <= 6);
  if (days.length) plan.days = [...new Set(days)].sort((a, b) => a - b);
  return { plan, editing: false };
}

/**
 * Sätze nach der Vorwarnung, im Wechsel, nie zweimal hintereinander derselbe (Maria Arkadieff, 2026-12-30, wörtlich).
 * App-Namen kennt nur Apples Sperrfläche: Die Vorwarnung kommt aus der Erweiterung „Activity Monitor“, die nur
 * verschlüsselte Kennungen sieht (Apple, `Application.localizedDisplayName`). Darum nennt sie die Anzahl.
 */
export const WARNING_LINES = ['Einatmen auf eins, ausatmen auf zwei, drei, vier. Und nochmal.', 'Denk daran: Babysteps.', 'Denk daran: Was wir eigentlich wollen, ist Nähe. Nur das.'];

export type SelectionCounts = { apps: number; categories: number; sites: number };

/** „3 Apps“, „1 App und 2 Kategorien“, „2 Apps, 1 Kategorie und 1 Webseite“ */
export function describeSelection(c: SelectionCounts, t: Translate): string {
  const parts = [
    c.apps ? (c.apps === 1 ? t('1 App') : t('{n} Apps', { n: c.apps })) : '',
    c.categories ? (c.categories === 1 ? t('1 Kategorie') : t('{n} Kategorien', { n: c.categories })) : '',
    c.sites ? (c.sites === 1 ? t('1 Webseite') : t('{n} Webseiten', { n: c.sites })) : '',
  ].filter(Boolean);
  if (parts.length < 2) return parts[0] ?? '';
  return t('{list} und {last}', { list: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] });
}

/** Erster Satz der Vorwarnung: „In 5 Minuten beginnt Deine Sperrzeit für 3 Apps, bis 22:00.“ */
export function warningHead(plan: Plan, day: DayTimes, counts: SelectionCounts, t: Translate): string {
  const w = window(plan, day);
  const what = describeSelection(counts, t);
  const until = w ? fromMinutes(w.to) : undefined;
  if (what && until) return t('In 5 Minuten beginnt Deine Sperrzeit für {what}, bis {until}.', { what, until });
  if (until) return t('In 5 Minuten beginnt Deine Sperrzeit, bis {until}.', { until });
  return t('In 5 Minuten beginnt Deine Sperrzeit.');
}

// Montag, 2026-01-05, 0:00 Ortszeit: Zählbeginn für die Reihenfolge der Sätze
const LINE_EPOCH = new Date(2026, 0, 5);
const DAY_MS = 86_400_000;

/**
 * Welcher Satz zu einem Beginn gehört: die laufende Nummer dieses Beginns unter allen Beginnen der Sperrzeit, modulo 3.
 * Zwei aufeinanderfolgende Beginne haben aufeinanderfolgende Nummern, also nie denselben Satz, auch über das
 * Wochenende und nach erneutem Anmelden (die Nummer hängt nur vom Tag ab).
 */
export function lineIndex(plan: Plan, start: Date): number {
  const days = plan.days.length === 7 || plan.days.length === 0 ? ALL_DAYS : ALL_DAYS.filter((d) => plan.days.includes(d));
  const date = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const daysSince = Math.round((date.getTime() - LINE_EPOCH.getTime()) / DAY_MS);
  const weeks = Math.floor(daysSince / 7);
  // Montag zuerst: 1 … 6, 0
  const order = (d: number) => (d + 6) % 7;
  const before = days.filter((d) => order(d) < order(date.getDay())).length;
  const n = weeks * days.length + before;
  return ((n % WARNING_LINES.length) + WARNING_LINES.length) % WARNING_LINES.length;
}

/**
 * Die nächsten Beginne eines Zeitplans, ab jetzt, höchstens `count`. Die Vorwarnung plant Detox vorab: Je Beginn ein
 * Satz, damit der Wechsel auch bei täglich wiederkehrenden Zeiten klappt, ohne dass Detox geöffnet wird.
 */
export function nextStarts(s: Schedule, now: Date, count: number): Date[] {
  const first = moments(s, 'start', now).map((d) => (d.getTime() - 5 * 60_000 < now.getTime() ? new Date(d.getTime() + 7 * DAY_MS) : d));
  const step = s.start.weekday ? 7 : 1;
  const base = s.start.weekday ? first : [first.sort((a, b) => a.getTime() - b.getTime())[0]];
  const out: Date[] = [];
  for (let k = 0; out.length < count; k++) {
    for (const b of base) {
      const d = new Date(b);
      d.setDate(d.getDate() + k * step);
      out.push(d);
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime()).slice(0, count);
}

/** Platzhalter, den Apples Sperrfläche durch den Namen der gesperrten App oder Webseite ersetzt */
export const APP_NAME = '{applicationOrDomainDisplayName}';

/**
 * Texte der Sperrfläche (Entwurf, Maria Arkadieff, 2026-12-28 „sieht gut aus“): oben der Name der App und bis wann,
 * darunter der Name der Sperrzeit und einer der drei Sätze (Wahl des Koordinators 2026-12-30). Den App-Namen setzt
 * erst die Sperrfläche ein, nur sie kennt ihn.
 */
export function shieldTexts(plan: Plan, day: DayTimes, t: Translate, line: number): { title: string; subtitle: string } {
  const w = window(plan, day);
  const title =
    plan.mode === 'always'
      ? t('{app} ist gesperrt', { app: APP_NAME })
      : plan.mode === 'limit'
        ? t('Deine Zeit für {app} ist für heute um', { app: APP_NAME })
        : t('{app} ist bis {bis} gesperrt', { app: APP_NAME, bis: fromMinutes(w ? w.from + length(w) : 0) });
  const lines = [plan.name.trim(), plan.mode === 'limit' ? t('Ab 0:00 geht es wieder.') : '', t(WARNING_LINES[line % WARNING_LINES.length])].filter(Boolean);
  return { title, subtitle: lines.join('\n') };
}
