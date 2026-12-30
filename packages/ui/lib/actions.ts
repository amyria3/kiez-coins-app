/**
 * Katalog der Handlungen (Daria, 01.12.2026: „Menüs wiederverwendbar und mit Enums steuern“). Jede Handlung, die in
 * einem Menü, als Pille oder als Knopf steht, ist hier einmal festgelegt: Kennung, Wort und Rolle. Welche Handlungen
 * ein Objekt zeigt und in welcher Reihenfolge, sagen die Funktionen darunter. Wie die Liste aussieht (Menü hinter drei
 * Punkten, Stift, Pillen, Knopfspalte), entscheidet das Bauteil, das sie zeigt (`components/ActionMenu.tsx`).
 *
 * Vorbild ist `data/cardActions.mjs` für die Digitale Visitenkarte. Reine Logik ohne React Native, getestet in
 * `tests/actions.test.ts`.
 */

/**
 * Rolle einer Handlung. Sie entscheidet die Darstellung, nicht der Wortlaut:
 * - `edit`: den Inhalt dieses Elements bearbeiten. Steht als Stift neben den drei Punkten, nie im Menü.
 * - `pass`: weitergeben (Teilen, Visitenkarte). Steht als Pille unter dem Namen, nie in „Verwalten“ (Daria, 01.12.2026).
 * - `manage`: Verwaltung und Einstellungen des Ganzen.
 * - `navigate`: woandershin springen.
 * - `create`: etwas Neues anlegen.
 * - `state`: den Zustand ändern (Später, Absagen, Ausblenden …).
 * - `destructive`, `report`: Löschen und Melden, in jedem Menü rot (Daria, 01.12.2026).
 */
export type ActionRole = 'edit' | 'pass' | 'manage' | 'navigate' | 'create' | 'state' | 'destructive' | 'report';

/** Farbe eines Eintrags: `danger` rot (`accent.error`), `signal` in der Signalfarbe, sonst Textfarbe */
export type ActionTone = 'default' | 'danger' | 'signal';

type ActionDef = { label: string; role: ActionRole; tone?: ActionTone };

/**
 * Alle Handlungen. Die Wörter sind deutsch wie überall, übersetzt wird beim Zeigen mit t(label, params).
 * `{group}` setzt den Gruppennamen ein.
 */
export const ACTIONS = {
  // Bearbeiten (Stift)
  edit: { label: 'Bearbeiten', role: 'edit' },
  editAll: { label: 'Alle Inhalte bearbeiten', role: 'edit' },
  // Weitergeben
  share: { label: 'Teilen', role: 'pass' },
  digitalCard: { label: 'Digitale Visitenkarte', role: 'pass' },
  // Verwalten
  settings: { label: 'Einstellungen', role: 'manage' },
  manageAll: { label: 'Alle verwalten', role: 'manage' },
  rename: { label: 'Umbenennen', role: 'manage' },
  ownCard: { label: 'Deine Visitenkarte', role: 'manage' },
  createOwnCard: { label: 'Eigene Visitenkarte anlegen', role: 'manage' },
  printCard: { label: 'Druckbare Visitenkarte', role: 'manage' },
  // Springen
  toGroup: { label: 'Zur Gruppe {group}', role: 'navigate' },
  toShowcase: { label: 'Zum Schaufenster', role: 'navigate' },
  // Anlegen
  copy: { label: 'Kopie erstellen', role: 'create' },
  addTask: { label: 'Aufgabe hinzufügen', role: 'create' },
  // Habit als Me-Challenge posten (Blatt H), legt einen Post an; Weitergeben ist es nicht; im Kalender öffnet es vorerst das Erstellen-Blatt von KiezCoins
  postPublic: { label: 'Öffentlich posten', role: 'create' },
  // Zustand
  // „Schließen“ in der Signalfarbe: beendet die Challenge mit Abrechnung (Post-Ansicht)
  close: { label: 'Schließen', role: 'state', tone: 'signal' },
  move: { label: 'Verschieben …', role: 'state' },
  // Mehrere Einträge auswählen (Kalender am Desktop, Entwurf 2026-12-30)
  limitLocal: { label: 'Auf 5 km begrenzen', role: 'state' },
  showEverywhere: { label: 'Auch in „Überall“ zeigen', role: 'state' },
  restore: { label: 'Wiederherstellen', role: 'state' },
  putOnStack: { label: 'Auf einen Stapel legen', role: 'state' },
  changeStack: { label: 'Stapel wechseln', role: 'state' },
  // Aufgabe ohne Datum vom Stapel in einen Tag holen (Blatt F: am Desktop per Ziehen, am Handy aus dem Menü)
  schedule: { label: 'Einplanen', role: 'state' },
  done: { label: 'Heute geschafft', role: 'state' },
  undo: { label: 'Haken zurücknehmen', role: 'state' },
  sick: { label: 'Ich bin heute krank', role: 'state' },
  // Maria, 2026-12-29, 11:00 und 11:05: neben krank auch Reise und Besuch, mit Enddatum, für alle Habits
  travel: { label: 'Ich bin auf Reise', role: 'state' },
  plans: { label: 'Ich habe Besuch und andere wichtige Pläne', role: 'state' },
  endBreak: { label: 'Pause beenden', role: 'state' },
  // Kurz „Pausentag“, gleich wie der Knopf in der Auswahl-Leiste, dort passt der längere Name nicht (2026-12-30)
  pauseDay: { label: 'Pausentag', role: 'state' },
  undoPause: { label: 'Pause zurücknehmen', role: 'state' },
  undoSkip: { label: 'Aussetzen zurücknehmen', role: 'state' },
  undoPostpone: { label: 'Zurück auf heute', role: 'state' },
  later: { label: 'Später', role: 'state' },
  // Vorschlag einer passenden Zeit (Blatt I): annehmen, selbst wählen, heute keinen, warum
  insertAt: { label: 'Um {time} einschieben', role: 'state' },
  otherTime: { label: 'Andere Zeit', role: 'state' },
  notToday: { label: 'Heute nicht', role: 'state' },
  uninsert: { label: 'Wieder ohne Uhrzeit', role: 'state' },
  whyTime: { label: 'Warum diese Zeit?', role: 'navigate' },
  tomorrow: { label: 'Auf morgen', role: 'state' },
  giveUp: { label: 'Aufgeben', role: 'state' },
  abort: { label: 'Das hier abbrechen', role: 'state' },
  cancel: { label: 'Absagen', role: 'state' },
  hide: { label: 'Ausblenden', role: 'state' },
  // Zerstörerisch und Melden, rot
  delete: { label: 'Löschen', role: 'destructive' },
  erase: { label: 'Endgültig löschen', role: 'destructive' },
  // Gemerkten Termin aus der Routine nehmen; der Termin im Schaufenster bleibt
  unsave: { label: 'Entfernen', role: 'destructive' },
  report: { label: 'Melden', role: 'report' },
} as const satisfies Record<string, ActionDef>;

export type ActionId = keyof typeof ACTIONS;

/** Farbe aus der Rolle: Löschen und Melden rot, sonst wie im Katalog angegeben */
export function actionTone(id: ActionId): ActionTone {
  const a: ActionDef = ACTIONS[id];
  if (a.role === 'destructive' || a.role === 'report') return 'danger';
  return a.tone ?? 'default';
}

export function actionRole(id: ActionId): ActionRole {
  return ACTIONS[id].role;
}

/**
 * Regel für Stift und drei Punkte (Daria, 01.12.2026): Bearbeiten steht als Stift, alles Weitere im Menü daneben,
 * „Bearbeiten“ dort nicht noch einmal. Gibt es nur Bearbeiten, steht nur der Stift.
 */
export function splitEdit<T extends { id: ActionId }>(items: T[]): { edit?: T; menu: T[] } {
  const edit = items.find((i) => actionRole(i.id) === 'edit');
  return { edit, menu: items.filter((i) => i !== edit) };
}

/** Nur die Kennungen, deren Bedingung stimmt, in der angegebenen Reihenfolge */
function when(list: (ActionId | false | undefined | null)[]): ActionId[] {
  return list.filter((id): id is ActionId => !!id);
}

// ── Welche Handlungen ein Objekt zeigt ────────────────────────────────────────────────────────────────────────────

/**
 * Menü in der Post-Ansicht. Eigene Challenge: Schließen, Verschieben, Umkreis, Löschen bzw. Wiederherstellen, Alle
 * verwalten. Fremde: nur Melden (Daria, 22.10.2026). „Bearbeiten“ ist der Stift daneben.
 */
export function postMenu(p: {
  isAuthor: boolean;
  canManage: boolean;
  canMove: boolean;
  /** Umkreis lässt sich ändern (nicht in einer Gruppe, nicht privat, nicht gelöscht) */
  canLimit: boolean;
  localOnly: boolean;
  deleted: boolean;
}): ActionId[] {
  if (!p.isAuthor) return ['report'];
  return when([
    p.canManage && 'close',
    p.canMove && 'move',
    p.canLimit && (p.localOnly ? 'showEverywhere' : 'limitLocal'),
    p.deleted ? 'restore' : 'delete',
    'manageAll',
  ]);
}

/** Kommentar: Löschen für die eigene, Melden für fremde (wer was darf, sagen die übergebenen Handlungen) */
export const COMMENT_MENU: ActionId[] = ['delete', 'report'];

/** Stapel in der Routine (Daria, 2026-11-30) */
export const STACK_MENU: ActionId[] = ['addTask', 'rename', 'delete'];

/**
 * Menü einer Aufgabe in der Routine: Bearbeiten, Kopie erstellen, Stapel, Haken bzw. Aussetzen zurücknehmen oder
 * Einplanen (nur ohne Datum), Später, Auf morgen, Aufgeben, Abbrechen, Löschen. Es steht nur, was zum Zustand passt: Später nur offen, Haken
 * zurücknehmen und Löschen nur erledigt (seit 2026-11-18), Aufgeben im Menü, sobald der Knopf „Aussetzen“ heißt oder
 * die Karte ruht (seit 2026-11-27). „Auf morgen“ direkt unter „Später“, nur wenn es geht (Daria, 2026-11-29).
 * Einmalig und erledigt: kommt nicht wieder, also Löschen statt Abbrechen oder Aufgeben (Daria, 2026-11-13).
 * „Endgültig löschen“ ganz unten, nach allem, was die Karte nur beendet.
 */
export function taskMenu(r: {
  once: boolean;
  stacked: boolean;
  doneToday: boolean;
  skippedToday: boolean;
  postponedToday: boolean;
  /** erledigt, ausgesetzt, verschoben oder Wochenziel erreicht */
  resting: boolean;
  canPostpone: boolean;
  /** Auf der Karte steht „Aussetzen“ statt „Aufgeben“ */
  skipShown: boolean;
  /** Ohne Datum (Irgendwann): lässt sich einplanen */
  undated?: boolean;
}): ActionId[] {
  const finished = r.resting && r.once;
  return when([
    'edit',
    'copy',
    r.undated && !r.resting && 'schedule',
    r.once && (r.stacked ? 'changeStack' : 'putOnStack'),
    r.doneToday && 'undo',
    r.skippedToday && 'undoSkip',
    r.postponedToday && 'undoPostpone',
    !r.resting && 'later',
    !r.resting && r.canPostpone && 'tomorrow',
    (r.resting || r.skipShown) && !finished && 'giveUp',
    !finished && 'abort',
    r.resting && 'delete',
    'erase',
  ]);
}

/**
 * Menü eines Habits beim Abhaken (Blatt H, Maria 2026-12-28): Heute geschafft, Ich bin heute krank, Pausentag,
 * Öffentlich posten. Eine Pause wird grau und zählt nicht als verpasst; heute lässt sie sich zurücknehmen. Bearbeiten
 * öffnet das Habit (Stift bzw. letzter Eintrag).
 */
export function habitMenu(r: { doneToday: boolean; pausedToday: boolean; onBreak?: boolean; canPause?: boolean }): ActionId[] {
  // `pausedToday`: Pausentag dieses Habits; `onBreak`: krank, Reise oder Besuch für alle Habits
  const open = !r.doneToday && !r.pausedToday && !r.onBreak;
  return when([
    open && 'done',
    r.doneToday && 'undo',
    open && 'sick',
    open && 'travel',
    open && 'plans',
    // Pausentag nur, solange der gemeinsame Vorrat der Woche reicht (Maria, 2026-12-29)
    open && r.canPause !== false && 'pauseDay',
    r.pausedToday && 'undoPause',
    r.onBreak && 'endBreak',
    'postPublic',
    'edit',
  ]);
}

/** Menü eines Termins in der Routine: wie die Aufgabe, mit „Absagen“ statt Abbrechen */
export function appointmentMenu(r: { stacked: boolean; doneToday: boolean }): ActionId[] {
  return when([
    'edit',
    'copy',
    r.stacked ? 'changeStack' : 'putOnStack',
    r.doneToday && 'undo',
    !r.doneToday && 'later',
    !r.doneToday && 'cancel',
    r.doneToday && 'delete',
    'erase',
  ]);
}

/** Termin aus dem eigenen Kalender: Absagen nur bei Buchungen aus Cal.com, die noch nicht vorbei sind (2026-11-25) */
export function calendarEventMenu(e: { cancellable: boolean }): ActionId[] {
  return when([e.cancellable && 'cancel', 'hide']);
}

/**
 * Eintrag eines gemeinsamen Kalenders (Maria, 2026-12-28): Bearbeiten und Löschen nur für die, die eintragen dürfen;
 * „Zur Gruppe“ für alle. Zusagen und Absagen stehen als Knöpfe auf der Karte.
 */
export function groupEntryMenu(e: { canEdit: boolean; done: boolean }): ActionId[] {
  return when([e.canEdit && 'edit', 'toGroup', e.done && 'undo', e.canEdit && 'delete']);
}

/**
 * Gemerkter Termin aus einem Schaufenster in der Routine (Maria, 2026-12-28, Knöpfe aller Karten: jede Karte hat •••):
 * zum Schaufenster springen, aus der Routine entfernen.
 */
export function savedEventMenu(): ActionId[] {
  return ['toShowcase', 'unsave'];
}

/**
 * Vorschlag einer passenden Zeit (Blatt I, „Vorschlag antippen · von selbst ändert sich nichts“): einschieben, andere
 * Zeit, heute nicht, warum. Erst Einschieben macht ihn zu einem gewöhnlichen Eintrag.
 */
// „Löschen“ zuletzt (Maria, 2026-12-30: Aufgaben eines gelöschten Stapels standen als Vorschläge im Tag, ohne Löschen)
export const SUGGESTION_MENU: ActionId[] = ['done', 'insertAt', 'otherTime', 'notToday', 'whyTime', 'delete'];

/** Termin im Schaufenster, fürs Team: Absagen, solange er weder abgesagt noch vorbei ist, dann Löschen */
export function showcaseEventMenu(e: { cancelled: boolean; past: boolean }): ActionId[] {
  return when([!e.cancelled && !e.past && 'cancel', 'delete']);
}

/**
 * Kopf des Schaufensters (Daria, 01.12.2026): Verwalten rechts oben (Stift für alle Inhalte, drei Punkte für den Rest),
 * Weitergeben als Pillen unter dem Namen, für alle gleich. Teilen steht nie in Verwalten.
 */
export function showcaseHead(s: { team: boolean; founder: boolean; inListedGroup: boolean; hasLink: boolean; hasCard: boolean }): {
  manage: ActionId[];
  pass: ActionId[];
} {
  return {
    manage: s.team ? when([s.inListedGroup && 'toGroup', s.founder && 'editAll', s.founder && 'settings']) : [],
    pass: when([s.hasLink && 'share', s.hasCard && 'digitalCard']),
  };
}

/** Kopf der Digitalen Visitenkarte im Team: Stift für alle Inhalte, im Menü eigene Karte, Druck, Einstellungen */
export function digitalCardHead(c: { founder: boolean; ownCard?: boolean }): ActionId[] {
  return when([
    c.founder && 'editAll',
    c.ownCard === undefined ? false : c.ownCard ? 'ownCard' : 'createOwnCard',
    'printCard',
    c.founder && 'settings',
  ]);
}
