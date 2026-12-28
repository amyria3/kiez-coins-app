import { useEffect, useState, type ReactNode } from 'react';

import type { Coords } from '@kiezcoins/daten/data/location';
import { showcaseOfGroup } from '../../data/showcase';
import { useStore } from '../../data/store';
import type { Challenge } from '../../data/types';
import { CurrentPlaceField } from '../CurrentPlaceField';

/**
 * Ist die Gruppe öffentlich? Gruppen werden über ihr Schaufenster öffentlich: Sichtbarkeit „Alle“ und online.
 * Ohne Schaufenster, im Demo-Modus oder bei einem Fehler: nicht öffentlich.
 */
export function usePublicGroup(groupId: string | undefined): boolean {
  const { mode } = useStore();
  const [isPublic, setIsPublic] = useState(false);
  useEffect(() => {
    if (!groupId || mode !== 'live') return setIsPublic(false);
    let alive = true;
    showcaseOfGroup(groupId).then(
      (s) => {
        if (alive) setIsPublic(!!s && s.visibility === 'public' && s.switches.online);
      },
      () => alive && setIsPublic(false),
    );
    return () => {
      alive = false;
    };
  }, [groupId, mode]);
  return isPublic;
}

/**
 * Ort für Posts in öffentlichen Gruppen (Daria, 2026-11-12: „Bitte auch für öffentliche Gruppen Location teilen
 * erlauben“). Freiwillig, mit „Aktuellen Standort verwenden“ wie im Kiez. In anderen Gruppen gibt es kein Feld,
 * der Ort eines Entwurfs bleibt aber erhalten.
 */
export function useGroupPlace(
  groupId: string | undefined,
  draft?: Challenge,
): { location: string; coords?: Coords; field: ReactNode } {
  const isPublic = usePublicGroup(groupId);
  const [location, setLocation] = useState(draft?.location ?? '');
  const [coords, setCoords] = useState<Coords | undefined>(draft?.coords);
  const field = isPublic ? (
    <CurrentPlaceField
      variant="button"
      label="Ort"
      helperText="Optional. Vorschlag auf Grundlage Deines Standorts, ohne Hausnummer."
      value={location}
      maxLength={120}
      onChangeText={(value) => {
        setLocation(value);
        // Von Hand geändert: Der Punkt passt nicht mehr sicher dazu
        setCoords(undefined);
      }}
      onPlace={(place, found) => {
        setLocation(place);
        setCoords(found);
      }}
    />
  ) : null;

  return { location, coords, field };
}
