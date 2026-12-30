/**
 * Bildschirmzeit gibt es nur auf dem iPhone (lib/shield.ios.ts). Im Browser zeigt Detox nur die Seiten, etwa für
 * Bildschirmfotos und die Vorschau. Gesperrt wird dort nichts.
 */
import type { DayTimes, Plan } from './plans';

export type Access = 'approved' | 'denied' | 'notDetermined' | 'unavailable';

export const available = false;
export const accessStatus = (): Access => 'unavailable';
export const requestAccess = async (): Promise<Access> => 'unavailable';
export const applyPlans = (_plans: Plan[], _day: DayTimes, _warning: boolean) => {};
export const limitReached = (_plan: Plan) => false;
export const selectionCount = (_planId: string) => 0;
export const readSharedDayTimes = (): DayTimes | null => null;
export const selectionId = (planId: string) => `plan_${planId}`;
export const rememberSelection = (_planId: string, _selection: string) => 0;
export const selectionToken = (_planId: string): string | null => null;
export const forgetPlan = (_plan: Plan, _day: DayTimes) => {};
