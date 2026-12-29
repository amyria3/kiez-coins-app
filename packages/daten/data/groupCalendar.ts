import { supabase } from '@kiezcoins/daten/lib/supabase';
import { localDate, addDays } from '@kiezcoins/daten/data/reminderDates';
import { mergeBusy, type BusySlot, type GroupAnswer, type GroupEntry, type ShareLevel } from './groupEntryDates';
import type { CalendarGroup } from './groupCalendars';
export * from './groupEntryDates';

/**
 * Gemeinsame Kalender (Maria Arkadieff, 2026-12-28: „Bauen wir das fertig“; Plan „Kalender gemeinsam nutzen“,
 * Mockup /mnt/project-files/kalender-teilen/2026-12-28_E-gemeinsam-nutzen.png). Ein gemeinsamer Kalender ist eine
 * Gruppe. Gelesen wird über die Zugriffsregeln der Tabellen (nur Mitglieder), geschrieben nur über die Funktionen der
 * Datenbank (Migration 20261228000200_gemeinsame_kalender): Dort stehen die Regeln einmal für beide Apps und die KI.
 * Eigene Erinnerungen (`reminders`) bleiben davon unberührt.
 */

type EntryRow = {
  id: string;
  group_id: string;
  created_by: string | null;
  created_at: string;
  want: string;
  description: string | null;
  weekdays: number[] | null;
  on_date: string | null;
  at_time: string | null;
  until_time: string | null;
  place: string | null;
  phone: string | null;
  link: string | null;
  remind_before: number | null;
  groups: { name: string } | null;
  creator: { handle: string | null } | null;
  group_entry_people: { user_id: string; answer: GroupAnswer; profiles: { handle: string | null } | null }[];
  group_entry_done: { day: string; profiles: { handle: string | null } | null }[];
};

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : undefined);

/**
 * Einträge aller gemeinsamen Kalender, die ich zeige (Schalter „Im Kalender zeigen“). Einmalige ab gestern, feste Tage
 * und solche ohne Tag immer. `null` bei einem Fehler, `[]` ohne Migration.
 */
export async function loadGroupEntries(): Promise<GroupEntry[] | null> {
  const since = localDate(addDays(-1));
  const [{ data, error }, prefs] = await Promise.all([
    supabase
      .from('group_entries')
      .select(
        'id, group_id, created_by, created_at, want, description, weekdays, on_date, at_time, until_time, place, phone, link, remind_before, groups(name), creator:profiles!group_entries_created_by_fkey(handle), group_entry_people(user_id, answer, profiles(handle)), group_entry_done(day, profiles(handle))',
      )
      .or(`on_date.is.null,on_date.gte.${since}`)
      .order('on_date', { nullsFirst: true })
      .order('at_time', { nullsFirst: true }),
    loadCalendarPrefs(),
  ]);
  if (error) return null;
  const hidden = new Set([...prefs.entries()].filter(([, p]) => !p.shown).map(([g]) => g));
  return ((data ?? []) as unknown as EntryRow[])
    .filter((r) => !hidden.has(r.group_id))
    .map((r) => ({
      id: r.id,
      groupId: r.group_id,
      groupName: r.groups?.name ?? '',
      createdBy: r.created_by ?? undefined,
      createdByName: r.creator?.handle ?? undefined,
      createdAt: r.created_at,
      want: r.want,
      description: r.description ?? undefined,
      weekdays: r.weekdays?.length ? r.weekdays : undefined,
      onDate: r.on_date ?? undefined,
      atTime: hhmm(r.at_time),
      untilTime: hhmm(r.until_time),
      place: r.place ?? undefined,
      phone: r.phone ?? undefined,
      link: r.link ?? undefined,
      remindBefore: r.remind_before ?? undefined,
      people: r.group_entry_people.map((p) => ({ userId: p.user_id, name: p.profiles?.handle ?? '', answer: p.answer })),
      done: r.group_entry_done.map((d) => ({ day: d.day, name: d.profiles?.handle ?? undefined })),
    }));
}

/** Was beim Anlegen und Bearbeiten gespeichert wird, dieselben Felder wie bei eigenen Erinnerungen */
export type GroupEntryInput = {
  want: string;
  description?: string;
  weekdays?: number[];
  onDate?: string;
  atTime?: string;
  untilTime?: string;
  place?: string;
  phone?: string;
  link?: string;
  remindBefore?: number | null;
};

/** Anlegen (`id` leer) oder ändern. `people`: wer dabei ist; `undefined` lässt sie, wie sie sind. Wirft mit Grund. */
export async function saveGroupEntry(id: string | null, groupId: string, input: GroupEntryInput, people?: string[]): Promise<string> {
  const { data, error } = await supabase.rpc('save_group_entry', {
    p_id: id,
    p_group: groupId,
    p_entry: {
      want: input.want.trim(),
      description: input.description?.trim() || null,
      weekdays: input.weekdays?.length ? input.weekdays : null,
      on_date: input.onDate ?? null,
      at_time: input.atTime ?? null,
      until_time: input.untilTime ?? null,
      place: input.place?.trim() || null,
      phone: input.phone?.trim() || null,
      link: input.link?.trim() || null,
      remind_before: input.remindBefore ?? null,
    },
    p_people: people ?? null,
  });
  if (error) throw error;
  return data as string;
}

export async function deleteGroupEntry(id: string): Promise<void> {
  const { error } = await supabase.rpc('delete_group_entry', { p_id: id });
  if (error) throw error;
}

/** „Bin dabei“ (`yes`) oder „Kann nicht“ (`no`) */
export async function answerGroupEntry(id: string, answer: 'yes' | 'no'): Promise<void> {
  const { error } = await supabase.rpc('answer_group_entry', { p_id: id, p_answer: answer });
  if (error) throw error;
}

/** Erledigt für alle in der Gruppe, an diesem Tag; `done` false nimmt den Haken zurück */
export async function setGroupEntryDone(id: string, day: string, done: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_group_entry_done', { p_id: id, p_day: day, p_done: done });
  if (error) throw error;
}

// ---------- Freigabe und Schalter ----------

/** Was die Gruppe von meinem eigenen Kalender sieht */
export async function shareMyCalendar(groupId: string, level: ShareLevel): Promise<void> {
  const { error } = await supabase.rpc('share_my_calendar', { p_group: groupId, p_level: level === 'none' ? null : level });
  if (error) throw error;
}

/** Freigaben aller Mitglieder einer Gruppe: Person → Stufe. Wer fehlt, zeigt nichts. */
export async function loadShares(groupId: string): Promise<Map<string, ShareLevel>> {
  const { data, error } = await supabase.from('calendar_shares').select('user_id, level').eq('group_id', groupId);
  if (error) return new Map();
  return new Map(((data ?? []) as { user_id: string; level: ShareLevel }[]).map((r) => [r.user_id, r.level]));
}

export type CalendarPrefs = { shown: boolean; notify: boolean };

/** Meine Schalter je gemeinsamem Kalender; ohne Zeile gilt beides an */
export async function loadCalendarPrefs(): Promise<Map<string, CalendarPrefs>> {
  const { data, error } = await supabase.from('group_calendar_prefs').select('group_id, shown, notify');
  if (error) return new Map();
  return new Map(((data ?? []) as { group_id: string; shown: boolean; notify: boolean }[]).map((r) => [r.group_id, { shown: r.shown, notify: r.notify }]));
}

export async function setCalendarPrefs(groupId: string, prefs: CalendarPrefs): Promise<boolean> {
  const { error } = await supabase.from('group_calendar_prefs').upsert({ group_id: groupId, shown: prefs.shown, notify: prefs.notify });
  return !error;
}

/**
 * Zeit, in der andere keine Zeit haben, aus den Kalendern, die sie meinen Gruppen freigeben. Bei „Nur, wann Du Zeit
 * hast“ gibt die Datenbank keinen Titel heraus (`calendar_busy`). Leer bei einem Fehler.
 */
export async function loadBusy(days = 7): Promise<BusySlot[]> {
  const { data, error } = await supabase.rpc('calendar_busy', { p_from: localDate(), p_to: localDate(addDays(days - 1)) });
  if (error) return [];
  return mergeBusy(
    ((data ?? []) as { group_id: string; user_id: string; name: string | null; day: string; starts: string; ends: string; title: string | null }[]).map((r) => ({
      groupId: r.group_id,
      userId: r.user_id,
      name: r.name ?? '',
      day: r.day,
      starts: r.starts.slice(0, 5),
      ends: r.ends.slice(0, 5),
      title: r.title ?? undefined,
    })),
  );
}

/** Gemeinsamer Kalender in „Deine Kalender“ (Blatt F): Gruppe, ihre Leute und mein Schalter „zeigen“ */
/** `createdIn`: wo die Gruppe gegründet wurde, im Kalender („Kalender teilen“) oder in KiezCoins Network */
export type SharedCalendar = { id: string; name: string; people: { userId: string; handle: string }[]; shown: boolean; notify: boolean; createdIn: 'calendar' | 'network' };

type SharedRow = { id: string; name: string; created_in?: string | null; group_members: { user_id: string; profiles: { handle: string | null } | null }[] };

/** Gruppen mit eingeschaltetem Kalender, in denen ich bin. `[]` bei einem Fehler. */
export async function loadSharedCalendars(me: string): Promise<SharedCalendar[]> {
  const [{ data, error }, prefs] = await Promise.all([
    supabase.from('groups').select('id, name, created_in, group_members(user_id, profiles(handle))').eq('calendar_on', true).order('created_at'),
    loadCalendarPrefs(),
  ]);
  if (error || !data) return [];
  return (data as unknown as SharedRow[])
    .filter((g) => g.group_members.some((m) => m.user_id === me))
    .map((g) => ({
      id: g.id,
      name: g.name,
      people: g.group_members.map((m) => ({ userId: m.user_id, handle: m.profiles?.handle ?? '' })),
      shown: prefs.get(g.id)?.shown ?? true,
      notify: prefs.get(g.id)?.notify ?? true,
      createdIn: g.created_in === 'calendar' ? 'calendar' : 'network',
    }));
}

type GroupRow = SharedRow & { founder_id: string; calendar_editors: CalendarGroup['calendarEditors'] | null };

/**
 * Gemeinsame Kalender für das Formular im Kalender (Blatt E „Neuer Termin · Kalender und Wer“): Gruppen mit
 * eingeschaltetem Kalender, in denen ich bin, mit Mitgliedern, dazu ihre Namen für „Wer ist dabei“. KiezCoins hat das
 * schon im Speicher. Leer bei einem Fehler: Dann bietet das Formular nur eigene Termine an.
 */
export async function loadCalendarGroups(me: string): Promise<{ groups: CalendarGroup[]; users: { id: string; name: string }[] }> {
  const { data, error } = await supabase
    .from('groups')
    .select('id, name, founder_id, calendar_editors, group_members(user_id, profiles(handle))')
    .eq('calendar_on', true)
    .order('created_at');
  if (error || !data) return { groups: [], users: [] };
  const mine = (data as unknown as GroupRow[]).filter((g) => g.group_members.some((m) => m.user_id === me));
  const users = new Map<string, string>();
  for (const g of mine) for (const m of g.group_members) users.set(m.user_id, m.profiles?.handle ?? '');
  return {
    groups: mine.map((g) => ({
      id: g.id,
      name: g.name,
      founderId: g.founder_id,
      calendarOn: true,
      calendarEditors: g.calendar_editors ?? 'group',
      members: g.group_members.map((m) => ({ userId: m.user_id })),
    })),
    users: [...users].map(([id, name]) => ({ id, name })),
  };
}

/** Gruppe eines gemeinsamen Kalenders mit allem, was ihre Seite im Kalender zeigt (Blatt E „Familie“) */
export type CalendarGroupPage = CalendarGroup & {
  inviteCode: string;
  members: { userId: string; name: string; founder: boolean }[];
};

type PageRow = {
  id: string;
  name: string;
  founder_id: string;
  calendar_on: boolean | null;
  calendar_editors: CalendarGroup['calendarEditors'] | null;
  invite_code: string;
  group_members: { user_id: string; role: string; profiles: { handle: string | null } | null }[];
};

/** Eine Gruppe, in der ich bin; `null`, wenn es sie nicht (mehr) gibt oder ich nicht dabei bin */
export async function loadCalendarGroupPage(id: string, me: string): Promise<CalendarGroupPage | null> {
  const { data, error } = await supabase
    .from('groups')
    .select('id, name, founder_id, calendar_on, calendar_editors, invite_code, group_members(user_id, role, profiles(handle))')
    .eq('id', id)
    .maybeSingle();
  const g = data as unknown as PageRow | null;
  if (error || !g || !g.group_members.some((m) => m.user_id === me)) return null;
  return {
    id: g.id,
    name: g.name,
    founderId: g.founder_id,
    calendarOn: g.calendar_on ?? undefined,
    calendarEditors: g.calendar_editors ?? 'group',
    inviteCode: g.invite_code,
    members: g.group_members.map((m) => ({ userId: m.user_id, name: m.profiles?.handle ?? '', founder: m.role === 'founder' || m.user_id === g.founder_id })),
  };
}

/** Gemeinsamer Kalender an oder aus, wer eintragen darf (nur die Gründer:in; Migration 20261228000200) */
export async function setGroupCalendar(groupId: string, on: boolean, editors?: 'founder' | 'group'): Promise<void> {
  const { error } = await supabase.rpc('set_group_calendar', { p_group: groupId, p_on: on, p_editors: editors ?? null });
  if (error) throw error;
}

/** Eigener Deckname aus `profiles`, null ohne (Konten mit E-Mail aus dem Kalender haben anfangs keinen) */
export async function loadOwnHandle(userId: string): Promise<string | null> {
  const { data } = await supabase.from('profiles').select('handle').eq('id', userId).maybeSingle();
  return (data as { handle: string | null } | null)?.handle?.trim() || null;
}

/**
 * „Kalender teilen“ im Kalender (Blatt E): eine Gruppe gründen wie in KiezCoins (`create_group`, verlangt einen
 * Decknamen) und ihren Kalender gleich einschalten; eintragen dürfen alle, wie der Standard der Datenbank.
 * Gibt die id der Gruppe zurück.
 */
export async function createSharedCalendar(name: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_group', { p_name: name.trim(), p_created_in: 'calendar' });
  if (error) throw error;
  const id = data as string;
  await setGroupCalendar(id, true);
  return id;
}
