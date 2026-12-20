/**
 * Funktionswahl am Konto (Maria Arkadieff, 20.12.2026: „Ja, bitte“). Was unter Dein Konto › Funktionen und in der
 * Einführung geschaltet wird, liegt in `profile_settings.funktionen` (Migration 20261220000100) und gilt so auf jedem
 * Gerät. Das Gerät behält eine Kopie, damit die App ohne Netz mit dem richtigen Stand startet.
 *
 * Am Gerät bleiben nur die Katerlaute: Ton ist eine Frage des Geräts.
 * Reine Logik ohne React Native, getestet in `tests/featuresAccount.test.ts`.
 */

export type FeatureState = Record<string, unknown>;

/** Teile der Funktionswahl, die nur auf dem Gerät liegen */
export const DEVICE_ONLY = ['katerSounds'] as const;

/** Obergrenze der Spalte in Bytes, dieselbe Zahl wie in der Migration */
export const ACCOUNT_MAX_BYTES = 8192;

const isDeviceOnly = (key: string) => (DEVICE_ONLY as readonly string[]).includes(key);

/** Was ans Konto geht: alles außer den Teilen, die am Gerät bleiben */
export function accountPart(state: FeatureState): FeatureState {
  return Object.fromEntries(Object.entries(state).filter(([key, value]) => !isDeviceOnly(key) && value !== undefined));
}

const isState = (value: unknown): value is FeatureState =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/**
 * Stand vom Gerät und vom Konto zusammenführen.
 * - Konto noch leer (`null`): Der Stand vom Gerät gilt und wird hochgeladen. So nimmt das erste Gerät, das nach dem
 *   Update öffnet, die bisherige Wahl mit.
 * - Konto hat einen Stand: Er gilt, die Katerlaute kommen vom Gerät.
 * - `changedKeys`: Was auf dem Gerät geändert wurde, bevor das Konto geantwortet hat (etwa ein Link mit `?modus=`),
 *   bleibt stehen und wird hochgeladen.
 */
export function combine(
  device: FeatureState,
  account: unknown,
  changedKeys: readonly string[] = [],
): { state: FeatureState; upload: boolean } {
  if (!isState(account)) return { state: device, upload: true };
  const deviceOnly = Object.fromEntries(Object.entries(device).filter(([key]) => isDeviceOnly(key)));
  const changed = Object.fromEntries(
    changedKeys.filter((key) => !isDeviceOnly(key) && key in device).map((key) => [key, device[key]]),
  );
  return {
    state: { ...accountPart(account), ...changed, ...deviceOnly },
    upload: changedKeys.some((key) => !isDeviceOnly(key)),
  };
}

/** Oberste Schlüssel, die sich zwischen zwei Ständen unterscheiden */
export function changedKeysOf(before: FeatureState, after: FeatureState): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
}
