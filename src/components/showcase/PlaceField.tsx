import { CurrentPlaceField } from '../CurrentPlaceField';

/** „Wo habt Ihr Euch getroffen?“ mit „Aktuellen Ort einsetzen“ (Daria, 2026-11-23) */
export function PlaceField({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <CurrentPlaceField
      variant="link"
      label="Wo habt Ihr Euch getroffen?"
      value={value}
      onChangeText={onChange}
      onPlace={(place) => onChange(place)}
      maxLength={120}
      helperText="Optional"
      placeholder="z. B. Flohmarkt am Kanal"
      autoFocus={autoFocus}
    />
  );
}
