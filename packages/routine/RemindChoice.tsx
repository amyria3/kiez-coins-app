import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup } from '@kiezcoins/ui/components/Form';
import type { SaveState } from '@kiezcoins/ui/components/SaveMark';
import { type TimeKind } from './TimeChoice';

/** Wahl in Minuten vor der Uhrzeit; 0 heißt keine Mitteilung (Migration 20261221000100_push_erinnerungen) */
const CHOICES: { minutes: number; label: string }[] = [
  { minutes: 15, label: '15 Minuten davor' },
  { minutes: 60, label: '1 Stunde davor' },
  { minutes: 180, label: '3 Stunden davor' },
  { minutes: 1440, label: '1 Tag davor' },
  { minutes: 0, label: 'Keine' },
];

/** Standard je Art (Maria, 2026-12-21): 1 Stunde vor einem Termin („um“, „von“), 3 Stunden vor einer Frist („bis“) */
export const defaultRemind = (kind: TimeKind) => (kind === 'until' ? 180 : 60);

/**
 * „Erinnerung vorher?“ (Maria, 2026-12-21: je Termin wählbar, wie bei Google Kalender; Wortlaut von ihr). Chips wie „Wie oft?“
 * und „Wie verbindlich?“ im selben Formular. `value` `null` folgt dem Standard der Art; wechselt die Art, wandert die
 * Markierung mit, bis jemand selbst wählt.
 */
export function RemindChoice({ kind, value, onChange, saveState }: { kind: TimeKind; value: number | null; onChange: (m: number) => void; saveState?: SaveState }) {
  const selected = value ?? defaultRemind(kind);
  return (
    <FieldGroup label="Erinnerung vorher?" saveState={saveState}>
      <ChipGroup>
        {CHOICES.map((c) => (
          <Chip key={c.minutes} label={c.label} selected={selected === c.minutes} onPress={() => onChange(c.minutes)} />
        ))}
      </ChipGroup>
    </FieldGroup>
  );
}
