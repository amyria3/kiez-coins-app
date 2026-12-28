import { SwitchRow } from '@kiezcoins/ui/components/Form';

/**
 * Schalter „Teilen erlauben“ (Daria, 15.11.2026 als „Sehr privat“; Maria Arkadieff, 2026-12-09: umbenannt, damit bei
 * jedem Schalter zur Sichtbarkeit AN = erlaubt gilt). Steht dort, wo man den Post einstellt (Titel, Text), beim
 * Erstellen und beim Bearbeiten. Aus: Niemand kann den Post teilen, und Links zu den Fotos funktionieren nicht mehr.
 * `value` bleibt „sehr privat“ (Spalte `very_private`), der Schalter zeigt das Gegenteil. Neue Posts starten an.
 * Die Vorschau zeigt bei aus die Marke `VeryPrivateBadge` (Badges.tsx).
 */
export function VeryPrivateSwitch({ value, onChange }: { value: boolean; onChange: (veryPrivate: boolean) => void }) {
  return (
    <SwitchRow
      label="Teilen erlauben"
      description={
        value
          ? 'Niemand kann diesen Post teilen. Schon versendete Links zu den Fotos funktionieren nicht mehr.'
          : 'Der Post lässt sich teilen. Schaltest Du das aus, funktionieren schon versendete Links zu den Fotos nicht mehr.'
      }
      value={!value}
      onValueChange={(on) => onChange(!on)}
    />
  );
}
