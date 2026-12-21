import { FieldGroup } from '../Content';
import { Chip, ChipGroup } from '../Form';
import { type TimeKind } from './TimeChoice';

/** Wahl in Minuten vor der Uhrzeit; 0 heißt keine Mitteilung (Migration 20261221000100_push_erinnerungen) */
const CHOICES: { minutes: number; label: string }[] = [
  { minutes: 15, label: '15 Minuten' },
  { minutes: 60, label: '1 Stunde' },
  { minutes: 180, label: '3 Stunden' },
  { minutes: 1440, label: '1 Tag' },
  { minutes: 0, label: 'Gar nicht' },
];

/** Standard je Art (Maria, 2026-12-21): 1 Stunde vor einem Termin („um“, „von“), 3 Stunden vor einer Frist („bis“) */
export const defaultRemind = (kind: TimeKind) => (kind === 'until' ? 180 : 60);

/**
 * „Wie lange vorher erinnern?“ (Maria, 2026-12-21: je Termin wählbar, wie bei Google Kalender). Chips wie „Wie oft?“
 * und „Wie verbindlich?“ im selben Formular. `value` `null` folgt dem Standard der Art; wechselt die Art, wandert die
 * Markierung mit, bis jemand selbst wählt.
 */
export function RemindChoice({ kind, value, onChange }: { kind: TimeKind; value: number | null; onChange: (m: number) => void }) {
  const selected = value ?? defaultRemind(kind);
  return (
    <FieldGroup label="Wie lange vorher erinnern?">
      <ChipGroup>
        {CHOICES.map((c) => (
          <Chip key={c.minutes} label={c.label} selected={selected === c.minutes} onPress={() => onChange(c.minutes)} />
        ))}
      </ChipGroup>
    </FieldGroup>
  );
}
