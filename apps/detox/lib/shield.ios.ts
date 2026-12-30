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

import { fromMinutes, isRunning, length, schedules, window, type DayTimes, type Plan } from './plans';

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

/** Sperrfläche je Sperrzeit: ihr Name, wann sie endet, „Schließen“ und, wenn gewählt, „Noch 5 Minuten“ */
function shieldFor(plan: Plan, day: DayTimes) {
  const w = window(plan, day);
  const subtitle =
    plan.mode === 'always'
      ? t('Diese App ist gesperrt.')
      : plan.mode === 'limit'
        ? t('Deine Zeit für heute ist um. Ab 0:00 geht es wieder.')
        : t('Gesperrt bis {bis}.', { bis: fromMinutes(w ? w.from + length(w) : 0) });
  const delay = plan.delayMinutes;
  const periodMs = (w ? length(w) : 1440) * 60_000;
  RNDA.updateShieldWithId(
    {
      title: plan.name,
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
 * Alle Sperrzeiten neu bei Apple anmelden. Läuft nach jedem Speichern und beim Öffnen. Laufende Sperren bleiben stehen:
 * Ausschalten lässt die Oberfläche erst nach dem Ende zu (lib/plans.ts `canSwitchOff`).
 */
export function applyPlans(plans: Plan[], day: DayTimes, warning: boolean) {
  if (accessStatus() !== 'approved') return;
  const now = new Date();
  RNDA.stopMonitoring(RNDA.getActivities().filter((a) => a !== AUFSCHUB));
  // Nach dem Aufschub: die App wieder sperren, die er freigegeben hat
  RNDA.configureActions({ activityName: AUFSCHUB, callbackName: 'intervalDidStart', actions: [{ type: 'clearWhitelistAndUpdateBlock' }] });
  for (const plan of plans) {
    const id = selectionId(plan.id);
    if (!selectionToken(plan.id)) continue;
    shieldFor(plan, day);
    if (isRunning(plan, now, day, limitReached(plan))) RNDA.blockSelection({ activitySelectionId: id }, 'detox');
    else RNDA.unblockSelection({ activitySelectionId: id }, 'detox');
    if (plan.mode === 'always') {
      // Im Notfall freigegeben: um 0:00 sperrt ein einmaliger Plan wieder, auch wenn Detox geschlossen bleibt (Prüfung 2026-12-30)
      if (plan.on && plan.releasedUntil && new Date(plan.releasedUntil) > now) {
        const end = new Date(plan.releasedUntil);
        const until = new Date(end.getTime() + 20 * 60_000);
        const name = `${plan.id}_wieder`;
        RNDA.configureActions({ activityName: name, callbackName: 'intervalDidStart', actions: [block(plan)] });
        RNDA.startMonitoring(
          name,
          {
            intervalStart: { year: end.getFullYear(), month: end.getMonth() + 1, day: end.getDate(), hour: end.getHours(), minute: end.getMinutes() },
            intervalEnd: { year: until.getFullYear(), month: until.getMonth() + 1, day: until.getDate(), hour: until.getHours(), minute: until.getMinutes() },
            repeats: false,
          },
          [],
        );
      }
      // Ausgeschaltet: gilt bis 0:00, dann gibt ein einmaliger Plan die Apps frei
      if (!plan.on && plan.offFrom && new Date(plan.offFrom) > now) {
        const end = new Date(plan.offFrom);
        const name = `${plan.id}_ende`;
        RNDA.configureActions({ activityName: name, callbackName: 'intervalDidStart', actions: [unblock(plan)] });
        RNDA.startMonitoring(
          name,
          {
            intervalStart: { year: end.getFullYear(), month: end.getMonth() + 1, day: end.getDate(), hour: 0, minute: 0 },
            intervalEnd: { year: end.getFullYear(), month: end.getMonth() + 1, day: end.getDate(), hour: 0, minute: 20 },
            repeats: false,
          },
          [],
        );
      }
      continue;
    }
    if (!plan.on) continue;
    const token = selectionToken(plan.id)!;
    for (const s of schedules(plan, day)) {
      if (plan.mode === 'limit') {
        RNDA.configureActions({ activityName: s.name, callbackName: 'intervalDidStart', actions: [unblock(plan)] });
        RNDA.configureActions({ activityName: s.name, callbackName: 'eventDidReachThreshold', eventName: 'dauer', actions: [block(plan)] });
        RNDA.configureActions({ activityName: s.name, callbackName: 'intervalDidEnd', actions: [unblock(plan)] });
      } else {
        RNDA.configureActions({ activityName: s.name, callbackName: 'intervalDidStart', actions: [block(plan)] });
        RNDA.configureActions({ activityName: s.name, callbackName: 'intervalDidEnd', actions: [unblock(plan)] });
        if (warning) {
          RNDA.configureActions({
            activityName: s.name,
            callbackName: 'intervalWillStartWarning',
            actions: [{ type: 'sendNotification', payload: { title: plan.name, body: t('In 5 Minuten beginnt Deine Sperrzeit.'), sound: 'default' } }],
          });
        }
      }
      RNDA.startMonitoring(
        s.name,
        { intervalStart: s.start, intervalEnd: s.end, repeats: true, ...(warning && plan.mode !== 'limit' ? { warningTime: { minute: 5 } } : {}) },
        plan.mode === 'limit' ? [{ eventName: 'dauer', familyActivitySelection: token, threshold: { minute: plan.limitMinutes ?? 30 } }] : [],
      );
    }
  }
}

/** Selbst entfernte Sperrzeit: Plan abmelden, Auswahl und Aktionen löschen (nur wenn sie nicht läuft) */
export function forgetPlan(plan: Plan, day: DayTimes) {
  for (const s of schedules(plan, day)) RNDA.cleanUpAfterActivity(s.name);
  RNDA.unblockSelection({ activitySelectionId: selectionId(plan.id) }, 'detox');
}

/** Tagesbeginn und Feierabend, die der Kalender in die App-Gruppe schreibt (Schlüssel `kalender_dein_tag`) */
export function readSharedDayTimes(): DayTimes | null {
  const v = RNDA.userDefaultsGet<DayTimes>('kalender_dein_tag');
  return v && typeof v.start === 'string' && typeof v.end === 'string' ? v : null;
}

export const selectionCount = (planId: string) => {
  const meta = selectionToken(planId) ? RNDA.activitySelectionMetadata({ activitySelectionId: selectionId(planId) }) : undefined;
  return meta ? meta.applicationCount + meta.categoryCount + meta.webDomainCount : 0;
};
