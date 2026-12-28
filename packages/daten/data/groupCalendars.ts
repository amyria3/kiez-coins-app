/** Was die Kalenderwahl von einer Gruppe braucht (in KiezCoins `Group` aus src/data/types.ts) */
export type CalendarGroup = {
  id: string;
  name: string;
  founderId: string;
  calendarOn?: boolean;
  calendarEditors?: 'founder' | 'team' | 'group';
  members: { userId: string }[];
};

/**
 * Gemeinsame Kalender, in denen ich eintragen darf (Maria, 2026-12-28): Kalender an, ich bin Mitglied und die Gruppe
 * lässt alle eintragen oder ich bin die Gründer:in. Die Datenbank prüft dasselbe (`can_edit_group_calendar`); die
 * Einzelrechte „team“ kennt nur sie, deshalb zählt hier bei „team“ nur die Gründer:in.
 */
export function canEditCalendar(group: CalendarGroup, me: string | null | undefined): boolean {
  // Ohne Spalte (Datenbank noch ohne Kalender) ist nichts wählbar
  if (!me || !group.calendarOn) return false;
  if (!group.members.some((m) => m.userId === me)) return false;
  return (group.calendarEditors ?? 'group') === 'group' || group.founderId === me;
}

export function editableCalendars(groups: CalendarGroup[], me: string | null | undefined): CalendarGroup[] {
  return groups.filter((g) => canEditCalendar(g, me));
}
