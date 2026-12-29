import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup } from '@kiezcoins/ui/components/Form';
import { DAYTIMES, type Daytime, type ReminderPlan } from '@kiezcoins/daten/data/reminders';
import { maxOf, planWithMax } from '@kiezcoins/daten/data/reminderPlan';
import { t } from '@kiezcoins/sprache/texts';
import type { SaveState } from '@kiezcoins/ui/components/SaveMark';

/** Höchstdauer zum Antippen, in Minuten */
const MAX_STEPS = [15, 30, 45, 60, 90, 120, 180];
/** Kürzere Dauer zum Antippen, in Minuten */
const MIN_STEPS = [5, 10, 15, 20, 25, 30, 45, 60, 75, 90, 120, 150];

export const NO_PLAN: ReminderPlan = { durationMin: null, durationMax: null, daytimes: [] };

/** „30 Min.“, „1 Std.“, „1,5 Std.“, „1 Std. 15 Min.“ */
export function durationLabel(minutes: number): string {
  if (minutes < 60) return t('{n} Min.', { n: String(minutes) });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return t('{n} Std.', { n: String(hours) });
  if (rest === 30) return t('{n} Std.', { n: `${hours},5` });
  return `${t('{n} Std.', { n: String(hours) })} ${t('{n} Min.', { n: String(rest) })}`;
}

export const DAYTIME_LABEL: Record<Daytime, string> = { morning: 'Morgens', midday: 'Mittags', evening: 'Abends' };

/**
 * Geschätzte Dauer und passende Tageszeit (Blatt I; Maria Arkadieff, 2026-12-29). Ein Tipp auf die Höchstdauer
 * genügt, die Mindestdauer steht dann schon da und lässt sich umstellen. Nochmal tippen nimmt die Dauer weg.
 */
export function DurationField({ plan, onChange, saveState }: { plan: ReminderPlan; onChange: (plan: ReminderPlan) => void; saveState?: SaveState }) {
  const max = maxOf(plan);
  const mins = max === null ? [] : [...new Set([...MIN_STEPS.filter((m) => m < max && m >= max / 3), ...(plan.durationMax ? [plan.durationMin as number] : [])])].sort((a, b) => a - b);
  return (
    <>
      <FieldGroup label="Geschätzte Dauer (optional)" saveState={saveState}>
        <ChipGroup>
          {MAX_STEPS.map((m) => (
            <Chip key={m} noTranslate label={durationLabel(m)} selected={max === m} onPress={() => onChange(planWithMax(plan, max === m ? null : m))} />
          ))}
        </ChipGroup>
      </FieldGroup>
      {max !== null && mins.length ? (
        <FieldGroup label="Mindestens">
          <ChipGroup>
            {mins.map((m) => (
              <Chip
                key={m}
                noTranslate
                label={durationLabel(m)}
                selected={plan.durationMax !== null && plan.durationMin === m}
                // Nochmal tippen: feste Dauer ohne Spanne
                onPress={() => onChange(plan.durationMax !== null && plan.durationMin === m ? { ...plan, durationMin: max, durationMax: null } : { ...plan, durationMin: m, durationMax: max })}
              />
            ))}
          </ChipGroup>
        </FieldGroup>
      ) : null}
    </>
  );
}

/** Passt am besten: mehrere Tageszeiten möglich, nochmal tippen nimmt sie weg */
export function DaytimeField({ plan, onChange, saveState }: { plan: ReminderPlan; onChange: (plan: ReminderPlan) => void; saveState?: SaveState }) {
  const toggle = (d: Daytime) =>
    onChange({ ...plan, daytimes: plan.daytimes.includes(d) ? plan.daytimes.filter((x) => x !== d) : DAYTIMES.filter((x) => x === d || plan.daytimes.includes(x)) });
  return (
    <FieldGroup label="Passt am besten (optional)" saveState={saveState}>
      <ChipGroup>
        {DAYTIMES.map((d) => (
          <Chip key={d} label={DAYTIME_LABEL[d]} selected={plan.daytimes.includes(d)} onPress={() => toggle(d)} />
        ))}
      </ChipGroup>
    </FieldGroup>
  );
}
