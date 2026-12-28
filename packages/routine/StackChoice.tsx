import { createStack, STACK_NAME_MAX, type Stack } from '@kiezcoins/daten/data/stacks';
import type { SaveState } from '@kiezcoins/ui/components/SaveMark';
import { Chip, ChipGroup, TextField } from '@kiezcoins/ui/components/Form';

/** Stapel-Auswahl in Formular und Dialog: vorhandene Stapel als Chips und „Neuer Stapel“ mit Namensfeld. */

/** Gewählter Stapel: vorhandener (`id`), keiner (`null`) oder neu mit Namen (`creating`) */
export type StackPick = { id: string | null; creating: boolean; name: string };
export const noStack: StackPick = { id: null, creating: false, name: '' };
export const pickOf = (id: string | null | undefined): StackPick => ({ id: id ?? null, creating: false, name: '' });
/** Neu ohne Namen ist noch keine Wahl */
export const pickReady = (p: StackPick) => !p.creating || p.name.trim().length > 0;

/**
 * Macht aus der Wahl die id des Stapels und legt einen neuen dafür an. `null`: kein Stapel. `false`: Anlegen ging schief.
 */
export async function stackIdOf(p: StackPick): Promise<string | null | false> {
  if (!p.creating) return p.id;
  const made = await createStack(p.name);
  return made ? made.id : false;
}

/**
 * Chips der vorhandenen Stapel und „Neuer Stapel“. Ein Tipp auf den gewählten nimmt ihn weg, wie beim Lieblingstag
 * (Daria, 2026-11-16). „Neuer Stapel“ öffnet darunter das Feld für den Namen.
 */
export function StackChoice({
  stacks,
  value,
  onChange,
  autoFocus,
  nameLive,
}: {
  stacks: Stack[];
  value: StackPick;
  onChange: (p: StackPick) => void;
  autoFocus?: boolean;
  /** Beim Bearbeiten (live speichern): Verlassen des Namensfelds legt den Stapel an, daneben „✓ Gespeichert“ */
  nameLive?: { onBlur?: () => void; saveState?: SaveState };
}) {
  return (
    <>
      <ChipGroup>
        {stacks.map((s) => (
          <Chip
            key={s.id}
            label={s.name}
            noTranslate
            selected={!value.creating && value.id === s.id}
            onPress={() => onChange(!value.creating && value.id === s.id ? noStack : pickOf(s.id))}
          />
        ))}
        <Chip label="Neuer Stapel" selected={value.creating} onPress={() => onChange(value.creating ? noStack : { id: null, creating: true, name: '' })} />
      </ChipGroup>
      {value.creating ? (
        <TextField
          label="Name des Stapels"
          placeholder="z. B. Umzug"
          value={value.name}
          onChangeText={(name) => onChange({ ...value, name })}
          maxLength={STACK_NAME_MAX}
          autoFocus={autoFocus}
          {...nameLive}
        />
      ) : null}
    </>
  );
}
