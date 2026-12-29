import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import {
  ACTIONS,
  COMMENT_MENU,
  STACK_MENU,
  actionRole,
  actionTone,
  appointmentMenu,
  calendarEventMenu,
  savedEventMenu,
  digitalCardHead,
  habitMenu,
  postMenu,
  showcaseEventMenu,
  showcaseHead,
  splitEdit,
  taskMenu,
  type ActionId,
} from '../packages/ui/lib/actions';

const task = (over: Partial<Parameters<typeof taskMenu>[0]> = {}) =>
  taskMenu({ once: false, stacked: false, doneToday: false, skippedToday: false, postponedToday: false, resting: false, canPostpone: true, skipShown: false, ...over });
const post = (over: Partial<Parameters<typeof postMenu>[0]> = {}) =>
  postMenu({ isAuthor: true, canManage: true, canMove: true, canLimit: true, localOnly: false, deleted: false, ...over });

/** Alle Menüs, die die App zeigt, in möglichst vielen Zuständen */
const menus: ActionId[][] = [
  post(),
  post({ isAuthor: false }),
  post({ deleted: true, localOnly: true }),
  COMMENT_MENU,
  STACK_MENU,
  task(),
  task({ resting: true, doneToday: true, once: true }),
  task({ skipShown: true, stacked: true, once: true }),
  appointmentMenu({ stacked: false, doneToday: false }),
  appointmentMenu({ stacked: true, doneToday: true }),
  calendarEventMenu({ cancellable: true }),
  showcaseEventMenu({ cancelled: false, past: false }),
  showcaseHead({ team: true, founder: true, inListedGroup: true, hasLink: true, hasCard: true }).manage,
  digitalCardHead({ founder: true, ownCard: true }),
  habitMenu({ doneToday: false, pausedToday: false }),
  habitMenu({ doneToday: true, pausedToday: false }),
  habitMenu({ doneToday: false, pausedToday: true }),
  habitMenu({ doneToday: false, pausedToday: false, onBreak: true }),
];

describe('Regeln für alle Menüs', () => {
  it('Löschen und Melden stehen rot, „Schließen“ in der Signalfarbe, der Rest in Textfarbe (Daria, 01.12.2026)', () => {
    assert.equal(actionTone('delete'), 'danger');
    assert.equal(actionTone('erase'), 'danger');
    assert.equal(actionTone('report'), 'danger');
    assert.equal(actionTone('close'), 'signal');
    assert.equal(actionTone('later'), 'default');
    for (const id of Object.keys(ACTIONS) as ActionId[]) {
      const danger = actionRole(id) === 'destructive' || actionRole(id) === 'report';
      assert.equal(actionTone(id) === 'danger', danger, id);
    }
  });

  it('Weitergeben steht in keinem Menü, nur als Pille (Daria, 01.12.2026: „zwei verschiedene Tätigkeiten“)', () => {
    for (const menu of menus) for (const id of menu) assert.notEqual(actionRole(id), 'pass', id);
  });

  it('kein Eintrag doppelt in einem Menü', () => {
    for (const menu of menus) assert.equal(new Set(menu).size, menu.length, menu.join(', '));
  });

  it('jedes Wort gehört zu genau einer Handlung, außer bewusst gleichen', () => {
    const seen = new Map<string, string>();
    for (const [id, a] of Object.entries(ACTIONS)) {
      assert.ok(!seen.has(a.label), `„${a.label}“ bei ${seen.get(a.label)} und ${id}`);
      seen.set(a.label, id);
    }
  });
});

describe('Stift und drei Punkte', () => {
  const item = (id: ActionId) => ({ id });
  it('Bearbeiten wird der Stift und steht nicht noch im Menü, erkannt an der Rolle', () => {
    const { edit, menu } = splitEdit([item('edit'), item('copy'), item('delete')]);
    assert.equal(edit?.id, 'edit');
    assert.deepEqual(menu.map((i) => i.id), ['copy', 'delete']);
    assert.equal(splitEdit([item('editAll'), item('settings')]).edit?.id, 'editAll');
  });
  it('nur Bearbeiten: nur der Stift, kein Menü', () => {
    const { edit, menu } = splitEdit([item('edit')]);
    assert.ok(edit);
    assert.equal(menu.length, 0);
  });
  it('ohne Bearbeiten: kein Stift', () => {
    assert.equal(splitEdit([item('rename'), item('delete')]).edit, undefined);
  });
});

describe('Post-Ansicht', () => {
  it('eigene Challenge in der Reihenfolge Schließen, Verschieben, Umkreis, Löschen, Alle verwalten', () => {
    assert.deepEqual(post(), ['close', 'move', 'limitLocal', 'delete', 'manageAll']);
  });
  it('fremde nur Melden', () => {
    assert.deepEqual(post({ isAuthor: false }), ['report']);
  });
  it('gelöscht: Wiederherstellen statt Löschen, Umkreis je nach Stand', () => {
    assert.deepEqual(post({ deleted: true, canManage: false, canMove: false, canLimit: false }), ['restore', 'manageAll']);
    assert.ok(post({ localOnly: true }).includes('showEverywhere'));
  });
});

describe('Routine', () => {
  it('offene Aufgabe: Später und Auf morgen, Abbrechen, kein Löschen', () => {
    assert.deepEqual(task(), ['edit', 'copy', 'later', 'tomorrow', 'abort', 'erase']);
  });
  it('„Auf morgen“ nur, wenn es geht', () => {
    assert.ok(!task({ canPostpone: false }).includes('tomorrow'));
  });
  it('einmalig und erledigt: Löschen statt Abbrechen oder Aufgeben (Daria, 2026-11-13)', () => {
    const m = task({ once: true, resting: true, doneToday: true });
    assert.deepEqual(m, ['edit', 'copy', 'putOnStack', 'undo', 'delete', 'erase']);
  });
  it('Aufgeben im Menü, sobald der Knopf „Aussetzen“ heißt (2026-11-27)', () => {
    assert.ok(task({ skipShown: true }).includes('giveUp'));
    assert.ok(!task().includes('giveUp'));
  });
  it('Stapel wechseln nur bei Aufgaben, die schon auf einem liegen', () => {
    assert.ok(task({ once: true, stacked: true }).includes('changeStack'));
    assert.ok(task({ once: true }).includes('putOnStack'));
    assert.ok(!task({ once: false }).some((id) => id === 'putOnStack' || id === 'changeStack'));
  });
  it('„Endgültig löschen“ immer ganz unten', () => {
    for (const m of [task(), task({ resting: true }), appointmentMenu({ stacked: false, doneToday: true })]) assert.equal(m.at(-1), 'erase');
  });
  it('Termin: Absagen offen, Löschen erledigt', () => {
    assert.deepEqual(appointmentMenu({ stacked: false, doneToday: false }), ['edit', 'copy', 'putOnStack', 'later', 'cancel', 'erase']);
    assert.deepEqual(appointmentMenu({ stacked: true, doneToday: true }), ['edit', 'copy', 'changeStack', 'undo', 'delete', 'erase']);
  });
  it('Kalendertermin: Absagen nur bei Buchungen, Ausblenden immer', () => {
    assert.deepEqual(calendarEventMenu({ cancellable: false }), ['hide']);
    assert.deepEqual(calendarEventMenu({ cancellable: true }), ['cancel', 'hide']);
  });
});

describe('Schaufenster', () => {
  it('Gäste sehen kein Verwalten, aber dieselben Pillen zum Weitergeben', () => {
    const guest = showcaseHead({ team: false, founder: false, inListedGroup: true, hasLink: true, hasCard: true });
    assert.deepEqual(guest.manage, []);
    assert.deepEqual(guest.pass, ['share', 'digitalCard']);
  });
  it('Team: Zur Gruppe; Gründer:in zusätzlich Inhalte und Einstellungen', () => {
    assert.deepEqual(showcaseHead({ team: true, founder: false, inListedGroup: true, hasLink: false, hasCard: false }).manage, ['toGroup']);
    assert.deepEqual(showcaseHead({ team: true, founder: true, inListedGroup: false, hasLink: false, hasCard: false }).manage, ['editAll', 'settings']);
  });
  it('Termin: Absagen nur, solange er weder abgesagt noch vorbei ist', () => {
    assert.deepEqual(showcaseEventMenu({ cancelled: true, past: false }), ['delete']);
    assert.deepEqual(showcaseEventMenu({ cancelled: false, past: true }), ['delete']);
  });
  it('Gemerkter Termin: zum Schaufenster, Entfernen rot', () => {
    assert.deepEqual(savedEventMenu(), ['toShowcase', 'unsave']);
    assert.equal(actionTone('unsave'), 'danger');
  });
  it('Visitenkarte: eigene Karte erst, wenn bekannt ist, ob es sie gibt', () => {
    assert.deepEqual(digitalCardHead({ founder: false }), ['printCard']);
    assert.deepEqual(digitalCardHead({ founder: true, ownCard: false }), ['editAll', 'createOwnCard', 'printCard', 'settings']);
  });
});

describe('Habit beim Abhaken (Blatt H, 2026-12-28)', () => {
  it('offen: geschafft, krank, Pausentag, Bearbeiten in dieser Reihenfolge', () => {
    assert.deepEqual(habitMenu({ doneToday: false, pausedToday: false }), ['done', 'sick', 'travel', 'plans', 'pauseDay', 'postPublic', 'edit']);
    assert.deepEqual(habitMenu({ doneToday: false, pausedToday: false, canPause: false }), ['done', 'sick', 'travel', 'plans', 'postPublic', 'edit']);
    assert.deepEqual(habitMenu({ doneToday: false, pausedToday: false, onBreak: true }), ['endBreak', 'postPublic', 'edit']);
  });
  it('geschafft oder pausiert: nur zurücknehmen und Bearbeiten', () => {
    assert.deepEqual(habitMenu({ doneToday: true, pausedToday: false }), ['undo', 'postPublic', 'edit']);
    assert.deepEqual(habitMenu({ doneToday: false, pausedToday: true }), ['undoPause', 'postPublic', 'edit']);
  });
});

describe('Einplanen (Blatt F)', () => {
  it('nur bei Aufgaben ohne Datum, die offen sind, vor „Stapel wechseln“', () => {
    const m = task({ once: true, stacked: true, undated: true });
    assert.ok(m.indexOf('schedule') >= 0 && m.indexOf('schedule') < m.indexOf('changeStack'));
    assert.ok(!task({ once: true, stacked: true }).includes('schedule'));
    assert.ok(!task({ once: true, stacked: true, undated: true, doneToday: true, resting: true }).includes('schedule'));
  });
});
