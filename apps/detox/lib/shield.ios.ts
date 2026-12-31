/**
 * Sperren über Apples Bildschirmzeit (FamilyControls `.individual`, ManagedSettings, DeviceActivity) mit
 * `react-native-device-activity`. Die Bibliothek legt Zeitpläne und Aktionen in der App-Gruppe
 * `group.de.kiezcoins.detox` ab. Die Erweiterungen (ActivityMonitor, ShieldConfiguration, ShieldAction) lesen sie dort
 * und sperren auch, wenn Detox geschlossen ist.
 *
 * Je Sperrzeit eine Auswahl `plan_<id>` und eine Sperrfläche `plan_<id>`. Entschieden mit Maria Arkadieff (Doku
 * `kiez-coins/konzept/Apps_sperren.md`): laufende Sperre bleibt, Aufschub nach der Uhr einmal je Sperrzeit,
 * Vorwarnung 5 Minuten vor Beginn.
 */
import * as RNDA from 'react-native-device-activity';

import { t } from '@kiezcoins/sprache/texts';
import { KEY_DAY, KEY_VIEW, viewFor, type DetoxView } from '@kiezcoins/ui/lib/detoxKalender';

import { WARNING_LINES, shieldTexts, isRunning, lineIndex, nextStarts, warningHead, type Schedule, length, limitStartNotBefore, moments, reblockAt, releaseEnd, schedules, window, type DayTimes, type Plan } from './plans';

export type Access = 'approved' | 'denied' | 'notDetermined' | 'unavailable';

export const available = RNDA.isAvailable();

export function accessStatus(): Access {
  if (!available) return 'unavailable';
  const s = RNDA.getAuthorizationStatus();
  return s === RNDA.AuthorizationStatus.approved ? 'approved' : s === RNDA.AuthorizationStatus.denied ? 'denied' : 'notDetermined';
}

export async function requestAccess(): Promise<Access> {
  try {
    await RNDA.requestAuthorization('individual');
  } catch {
    // Abgelehnt oder abgebrochen: der Status sagt, was gilt
  }
  return accessStatus();
}

export const selectionId = (planId: string) => `plan_${planId}`;

/** Auswahl aus Apples App-Liste zur Sperrzeit merken, liefert die Anzahl für die Liste */
export function rememberSelection(planId: string, selection: string): number {
  RNDA.setFamilyActivitySelectionId({ id: selectionId(planId), familyActivitySelection: selection });
  const meta = RNDA.activitySelectionMetadata({ activitySelectionId: selectionId(planId) });
  return meta ? meta.applicationCount + meta.categoryCount + meta.webDomainCount : 0;
}

export const selectionToken = (planId: string) => RNDA.getFamilyActivitySelectionId(selectionId(planId)) ?? null;

/** Nutzungsdauer erreicht? Steht im Ereignisverlauf der Bibliothek, gilt bis Mitternacht. */
export function limitReached(plan: Plan): boolean {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return RNDA.getEvents().some((e) => e.activityName.startsWith(`${plan.id}_`) && e.callbackName === 'eventDidReachThreshold' && e.lastCalledAt >= today);
}

const INK = { red: 13, green: 14, blue: 25 };
const PAPER = { red: 237, green: 235, blue: 226 };
const AUFSCHUB = 'aufschub';

/**
 * Sperrfläche je Sperrzeit: App und Ende, Name der Sperrzeit und einer von Marias Sätzen, „Schließen“ und, wenn gewählt,
 * „Noch 5 Minuten“. Der Satz wechselt mit jedem neuen Planen (beim Öffnen von Detox).
 */
function shieldFor(plan: Plan, day: DayTimes) {
  const w = window(plan, day);
  const { title, subtitle } = shieldTexts(plan, day, t, lineIndex(plan, new Date()));
  const delay = plan.delayMinutes;
  const periodMs = (w ? length(w) : 1440) * 60_000;
  RNDA.updateShieldWithId(
    {
      title,
      subtitle,
      backgroundColor: PAPER,
      titleColor: INK,
      subtitleColor: INK,
      primaryButtonLabel: t('Schließen'),
      primaryButtonBackgroundColor: INK,
      primaryButtonLabelColor: PAPER,
      ...(delay ? { secondaryButtonLabel: delay === 1 ? t('Noch 1 Minute') : t('Noch {n} Minuten', { n: delay }) } : {}),
    },
    {
      primary: { behavior: 'close' },
      ...(delay
        ? {
            secondary: {
              behavior: 'close',
              // Einmal je Sperrzeit: ein zweites Tippen in derselben Sperrzeit bewirkt nichts
              actions: [
                { type: 'addCurrentToWhitelist', skipIfAlreadyTriggeredWithinMS: periodMs },
                { type: 'startMonitoring', activityName: AUFSCHUB, deviceActivityEvents: [], intervalStartDelayMs: delay * 60_000, intervalEndDelayMs: (delay + 16) * 60_000, skipIfAlreadyTriggeredWithinMS: periodMs },
              ],
            },
          }
        : {}),
    },
    selectionId(plan.id),
  );
}

const block = (plan: Plan) => ({ type: 'blockSelection' as const, familyActivitySelectionId: selectionId(plan.id), shieldId: selectionId(plan.id) });
const unblock = (plan: Plan) => ({ type: 'unblockSelection' as const, familyActivitySelectionId: selectionId(plan.id) });

/**
 * Sperren, solange die Freigabe im Notfall nicht abgelaufen ist, nicht. Apple ruft `intervalDidStart` auch, wenn Detox
 * einen Zeitplan mitten in seinem Fenster neu anmeldet (bei jedem Öffnen): ohne diese Schranke wäre eine Freigabe
 * gleich wieder gesperrt (Betriebsprüfung 2026-12-30).
 */
const blockUnlessReleased = (plan: Plan, now: Date) => {
  const until = releaseEnd(plan, now);
  return until ? { ...block(plan), neverTriggerBefore: until } : block(plan);
};

/** Freigeben, dann die Apps anderer Sperrzeiten, die zu diesen Zeitpunkten laufen, gleich wieder sperren */
const unblockKeeping = (plan: Plan, at: Date[], plans: Plan[], day: DayTimes, now: Date) => [
  unblock(plan),
  ...reblockAt(at, plan, plans, day, now).map(({ id, notBefore }) => {
    const again = block(plans.find((o) => o.id === id)!);
    return notBefore ? { ...again, neverTriggerBefore: notBefore } : again;
  }),
];

/**
 * Alle Sperrzeiten neu bei Apple anmelden. Läuft nach jedem Speichern und beim Öffnen. Laufende Sperren bleiben stehen:
 * Ausschalten lässt die Oberfläche erst nach dem Ende zu (lib/plans.ts `canSwitchOff`).
 */
export function applyPlans(plans: Plan[], day: DayTimes, warning: boolean) {
  if (accessStatus() !== 'approved') return;
  const now = new Date();
  shareWithCalendar(plans, day, now);
  RNDA.stopMonitoring(RNDA.getActivities().filter((a) => a !== AUFSCHUB));
  // Nach dem Aufschub: die App wieder sperren, die er freigegeben hat
  RNDA.configureActions({ activityName: AUFSCHUB, callbackName: 'intervalDidStart', actions: [{ type: 'clearWhitelistAndUpdateBlock' }] });
  const ready = plans.filter((p) => !!selectionToken(p.id));
  for (const plan of ready) shieldFor(plan, day);
  // Erst freigeben, dann sperren: Apple führt alle gesperrten Apps in einer Liste, eine App aus zwei Sperrzeiten bliebe
  // sonst frei, wenn die freigegebene nach der laufenden käme
  const running = new Set(ready.filter((p) => isRunning(p, now, day, limitReached(p))).map((p) => p.id));
  for (const plan of ready) if (!running.has(plan.id)) RNDA.unblockSelection({ activitySelectionId: selectionId(plan.id) }, 'detox');
  for (const plan of ready) if (running.has(plan.id)) RNDA.blockSelection({ activitySelectionId: selectionId(plan.id) }, 'detox');
  for (const plan of ready) {
    if (plan.mode === 'always') {
      // Im Notfall freigegeben: um 0:00 sperrt ein einmaliger Plan wieder, auch wenn Detox geschlossen bleibt (Prüfung 2026-12-30)
      const until = releaseEnd(plan, now);
      if (plan.on && until) {
        const end = until;
        const after = new Date(end.getTime() + 20 * 60_000);
        const name = `${plan.id}_wieder`;
        RNDA.configureActions({ activityName: name, callbackName: 'intervalDidStart', actions: [block(plan)] });
        start(name, {
          intervalStart: { year: end.getFullYear(), month: end.getMonth() + 1, day: end.getDate(), hour: end.getHours(), minute: end.getMinutes() },
          intervalEnd: { year: after.getFullYear(), month: after.getMonth() + 1, day: after.getDate(), hour: after.getHours(), minute: after.getMinutes() },
          repeats: false,
        });
      }
      // Ausgeschaltet: gilt bis 0:00, dann gibt ein einmaliger Plan die Apps frei
      if (!plan.on && plan.offFrom && new Date(plan.offFrom) > now) {
        const end = new Date(plan.offFrom);
        const name = `${plan.id}_ende`;
        RNDA.configureActions({ activityName: name, callbackName: 'intervalDidStart', actions: unblockKeeping(plan, [end], ready, day, now) });
        start(name, {
          intervalStart: { year: end.getFullYear(), month: end.getMonth() + 1, day: end.getDate(), hour: 0, minute: 0 },
          intervalEnd: { year: end.getFullYear(), month: end.getMonth() + 1, day: end.getDate(), hour: 0, minute: 20 },
          repeats: false,
        });
      }
      continue;
    }
    if (!plan.on) continue;
    const token = selectionToken(plan.id)!;
    for (const s of schedules(plan, day)) {
      if (plan.mode === 'limit') {
        // Freigeben zu Tagesbeginn erst ab dem nächsten 0:00: Beim Neuanmelden mitten am Tag ruft Apple `intervalDidStart`
        // gleich, und eine erreichte Nutzungsdauer wäre sonst schon beim Öffnen von Detox wieder frei (2026-12-30)
        const dayStart = limitStartNotBefore(now);
        RNDA.configureActions({ activityName: s.name, callbackName: 'intervalDidStart', actions: unblockKeeping(plan, moments(s, 'start', now), ready, day, now).map((a, i) => (i === 0 ? { ...a, neverTriggerBefore: dayStart } : a)) });
        RNDA.configureActions({ activityName: s.name, callbackName: 'eventDidReachThreshold', eventName: 'dauer', actions: [blockUnlessReleased(plan, now)] });
        RNDA.configureActions({ activityName: s.name, callbackName: 'intervalDidEnd', actions: unblockKeeping(plan, moments(s, 'end', now), ready, day, now) });
      } else {
        RNDA.configureActions({ activityName: s.name, callbackName: 'intervalDidStart', actions: [blockUnlessReleased(plan, now)] });
        RNDA.configureActions({ activityName: s.name, callbackName: 'intervalDidEnd', actions: unblockKeeping(plan, moments(s, 'end', now), ready, day, now) });
        if (warning) {
          RNDA.configureActions({ activityName: s.name, callbackName: 'intervalWillStartWarning', actions: warningActions(plan, s, day, now) });
        }
      }
      start(
        s.name,
        { intervalStart: s.start, intervalEnd: s.end, repeats: true, ...(warning && plan.mode !== 'limit' ? { warningTime: { minute: 5 } } : {}) },
        // Mit der Nutzung vor dem Neuanmelden: sonst zählte die Nutzungsdauer nach jedem Öffnen von Detox von vorn (2026-12-30)
        plan.mode === 'limit' ? [{ eventName: 'dauer', familyActivitySelection: token, threshold: { minute: plan.limitMinutes ?? 30 }, includesPastActivity: true }] : [],
      );
    }
  }
}

// Beginne, für die Detox die Vorwarnung vorab plant: acht Wochen täglich, bei einzelnen Wochentagen ein gutes Jahr
const WARNINGS_AHEAD = 56;
const SLACK_MS = 30 * 60_000;

/**
 * Vorwarnung 5 Minuten vor dem Beginn, mit Anzahl der Apps, Ende und einem von Marias Sätzen im Wechsel. Je Beginn eine
 * Mitteilung, die nur zu diesem Beginn feuert: frühestens kurz davor (`neverTriggerBefore`) und nicht mehr, wenn die
 * Vorwarnung schon nach diesem Zeitpunkt kam (`skipIfAlreadyTriggeredBetween`). Nach dem letzten geplanten
 * Beginn gilt der Satz des nächsten, bis Detox wieder geöffnet wird und neu plant.
 */
function warningActions(plan: Plan, s: Schedule, day: DayTimes, now: Date) {
  const meta = selectionToken(plan.id) ? RNDA.activitySelectionMetadata({ activitySelectionId: selectionId(plan.id) }) : undefined;
  const head = warningHead(plan, day, { apps: meta?.applicationCount ?? plan.appCount, categories: meta?.categoryCount ?? 0, sites: meta?.webDomainCount ?? 0 }, t);
  const note = (start: Date) => ({ type: 'sendNotification' as const, payload: { title: plan.name, body: `${head} ${t(WARNING_LINES[lineIndex(plan, start)])}`, sound: 'default' as const } });
  const starts = nextStarts(s, now, WARNINGS_AHEAD);
  const each = starts.map((start) => {
    const from = new Date(start.getTime() - 5 * 60_000 - SLACK_MS);
    return { ...note(start), neverTriggerBefore: from, skipIfAlreadyTriggeredBetween: { fromDate: from } };
  });
  const last = starts[starts.length - 1];
  const after = new Date(last.getTime() + (s.start.weekday ? 7 : 1) * 86_400_000);
  return [...each, { ...note(after), neverTriggerBefore: new Date(last.getTime() + SLACK_MS) }];
}

/** Anmelden bei Apple. Ein abgelehnter Plan (etwa zu kurz) darf die übrigen nicht aufhalten. */
function start(name: string, schedule: Parameters<typeof RNDA.startMonitoring>[1], events: Parameters<typeof RNDA.startMonitoring>[2] = []) {
  Promise.resolve(RNDA.startMonitoring(name, schedule, events)).catch(() => {});
}

/** Selbst entfernte Sperrzeit: Plan abmelden, Auswahl und Aktionen löschen (nur wenn sie nicht läuft) */
export function forgetPlan(plan: Plan, day: DayTimes) {
  for (const s of schedules(plan, day)) RNDA.cleanUpAfterActivity(s.name);
  RNDA.unblockSelection({ activitySelectionId: selectionId(plan.id) }, 'detox');
}

/** Tagesbeginn und Feierabend, die der Kalender in die App-Gruppe schreibt (Schlüssel `kalender_dein_tag`) */
export function readSharedDayTimes(): DayTimes | null {
  const v = RNDA.userDefaultsGet<DayTimes>(KEY_DAY);
  return v && typeof v.start === 'string' && typeof v.end === 'string' ? v : null;
}

export const selectionCount = (planId: string) => {
  const meta = selectionToken(planId) ? RNDA.activitySelectionMetadata({ activitySelectionId: selectionId(planId) }) : undefined;
  return meta ? meta.applicationCount + meta.categoryCount + meta.webDomainCount : 0;
};

/**
 * Sperrzeiten für den Kalender in die App-Gruppe (Schlüssel `detox_fuer_kalender`): Namen, Art, Anzahl der Apps, Namen
 * der Zeitpläne und Freigaben im Notfall. Daraus zeigt der Kalender „3 Apps“ in „Dein Tag“ und gehaltene Sperrzeiten
 * als geschafft (Maria Arkadieff, 2026-12-29). Bei jedem Neuanmelden geschrieben.
 */
function shareWithCalendar(plans: Plan[], day: DayTimes, now: Date) {
  try {
    const previous = RNDA.userDefaultsGet<DetoxView>(KEY_VIEW) ?? null;
    const view = viewFor(plans, (p) => schedules(p as Plan, day).map((s) => s.name), (p) => selectionCount(p.id), previous, now);
    RNDA.userDefaultsSet(KEY_VIEW, view);
  } catch {
    // Ohne App-Gruppe sieht der Kalender nichts von Detox
  }
}
