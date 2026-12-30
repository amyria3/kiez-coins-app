import { useEffect, useRef, useState } from 'react';

import { estimateMinutes, type Point, type Travel, type TravelKind, type TravelMode, TRAVEL_MODES } from '@kiezcoins/daten/data/travel';
import { loadHome, loadPlaces, loadTravelFor, saveTravel } from '@kiezcoins/daten/data/travelTimes';
import { startFor, type TravelPlace } from '@kiezcoins/daten/data/travelStart';
import { placePoint } from '@kiezcoins/daten/data/placeSearch';
import { alertChoiceNotSaved } from '@kiezcoins/daten/lib/errors';
import { t } from '@kiezcoins/sprache/texts';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup, TextField } from '@kiezcoins/ui/components/Form';
import type { SaveState } from '@kiezcoins/ui/components/SaveMark';

/** Gibt das Ergebnis weiter und meldet, wenn die Wegzeit nicht gespeichert ist */
export const reported = (ok: boolean): boolean => {
  if (!ok) alertChoiceNotSaved();
  return ok;
};

const LABEL: Record<TravelMode, string> = { bike: 'Fahrrad', transit: 'Öffentliche', car: 'Auto', walk: 'Zu Fuß' };

/** Eigene Eingabe in Minuten, 1 bis 600 wie in `travel_times`; sonst `null` */
const typedMinutes = (v: string): number | null => {
  const n = Number(v.trim());
  return Number.isInteger(n) && n >= 1 && n <= 600 ? n : null;
};

export type TravelState = ReturnType<typeof useTravel>;

/**
 * Fahrzeit eines eigenen Termins (Blatt G „Wie kommst Du hin?“). Nur für die Person selbst (Tabelle `travel_times`,
 * RLS). Ohne eigene Minuten gilt die Schätzung aus der Luftlinie Zuhause → Ort, gespeichert als geschätzt und überall
 * mit „ca.“ gezeigt; ohne Zuhause oder Ort gibt es keine Schätzung (Entscheidung 2026-12-29). Fehlt die Tabelle, bleibt
 * das Feld leer und Speichern schlägt still fehl, der Termin selbst ist davon nicht berührt.
 * `id`: beim Bearbeiten; dann speichert jede Änderung sofort. Beim Anlegen speichert `save(id)` nach dem Termin.
 * `kind`: auch an geöffneten Terminen verbundener Kalender (`calendar`, Blatt G „Nur für Dich“).
 * `startsAt` und `before`: Beginn und Termin davor. Damit rechnet die Schätzung vom Ort, an dem die Person vorher ist
 * (Deine Orte, Maria Arkadieff, 2026-12-30): Termin davor, Ort für diese Zeit, sonst Zuhause (`startFor`).
 */
export function useTravel({
  id,
  place,
  live,
  kind = 'reminder',
  startsAt,
  before,
}: {
  id?: string;
  place: string;
  live: boolean;
  kind?: TravelKind;
  startsAt?: Date;
  before?: { title: string; place: string; endsAt: Date } | null;
}) {
  const [mode, setMode] = useState<TravelMode | null>(null);
  const [minutes, setMinutes] = useState('');
  const [home, setHome] = useState<Point | null | undefined>(undefined);
  const [places, setPlaces] = useState<TravelPlace[]>([]);
  const [target, setTarget] = useState<Point | null>(null);
  const [beforePoint, setBeforePoint] = useState<Point | null>(null);
  const loaded = useRef(!id);
  const stored = useRef<Travel | null>(null);

  useEffect(() => {
    let alive = true;
    loadHome().then((p) => alive && setHome(p), () => alive && setHome(null));
    loadPlaces().then((p) => alive && setPlaces(p));
    if (id)
      loadTravelFor(kind, id).then((tr) => {
        if (!alive) return;
        loaded.current = true;
        stored.current = tr;
        if (!tr) return;
        setMode(tr.mode);
        if (!tr.estimated) setMinutes(String(tr.minutes));
      });
    return () => {
      alive = false;
    };
  }, [id, kind]);

  // Ort des Termins davor, nur wenn es ihn gibt
  const beforePlace = before?.place.trim() ?? '';
  useEffect(() => {
    if (beforePlace.length < 3) return setBeforePoint(null);
    let alive = true;
    placePoint(beforePlace).then((p) => alive && setBeforePoint(p), () => alive && setBeforePoint(null));
    return () => {
      alive = false;
    };
  }, [beforePlace]);

  const at = startsAt?.getTime();
  const start =
    at !== undefined
      ? startFor({ at: new Date(at), before: before && beforePoint ? { title: before.title, point: beforePoint, endsAt: before.endsAt } : null, places, home: home ?? null })
      : home
        ? { kind: 'home' as const, name: 'Zuhause', point: home }
        : null;
  const from = start?.point ?? null;

  // Punkt des Orts erst nach einer Pause im Tippen und nur, wenn es einen Startpunkt gibt
  const canStart = !!home || places.length > 0 || !!beforePoint;
  useEffect(() => {
    if (!canStart || place.trim().length < 3) return setTarget(null);
    let alive = true;
    const timer = setTimeout(() => {
      placePoint(place).then((p) => alive && setTarget(p), () => alive && setTarget(null));
    }, 600);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [canStart, place]);

  const typed = typedMinutes(minutes);
  const estimateFor = (m: TravelMode | null) => (m && from && target ? estimateMinutes(from, target, m) : null);
  const estimate = estimateFor(mode);
  /** Was gespeichert wird: eigene Minuten, sonst die Schätzung, ohne beides nichts */
  const valueFor = (m: TravelMode | null): Travel | null => {
    if (!m) return null;
    if (typed) return { mode: m, minutes: typed, estimated: false };
    const est = estimateFor(m);
    return est ? { mode: m, minutes: est, estimated: true } : null;
  };
  const value = valueFor(mode);

  const save = (entryId: string, v: Travel | null = value) => saveTravel(kind, entryId, v, place);

  // Beim Bearbeiten: ein anderer Ort oder ein anderer Startpunkt ersetzt die alte Schätzung, eigene Minuten bleiben
  const pointKey = (p: Point | null) => (p ? `${p.latitude},${p.longitude}` : '');
  const routeKey = target && from ? `${pointKey(from)}>${pointKey(target)}` : '';
  const lastRoute = useRef('');
  useEffect(() => {
    const earlier = lastRoute.current;
    lastRoute.current = routeKey;
    if (!routeKey || !live || !id || !loaded.current || typed || !mode) return;
    // Beim ersten Mal nur, wenn die gespeicherte Schätzung von der neuen abweicht
    if (!earlier && stored.current?.estimated && stored.current.minutes === value?.minutes) return;
    void save(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  return { mode, setMode, minutes, setMinutes, home, places, start, target, estimate, value, valueFor, save };
}

/** „Wie kommst Du hin?“ und „Fahrzeit“; Chips wie die übrigen Wahlen im Formular, nochmal tippen nimmt die Wahl weg */
export function TravelFields({
  travel,
  id,
  hasPlace,
  track,
  mark,
  label = 'Wie kommst Du hin? (nur für Dich)',
}: {
  travel: TravelState;
  id?: string;
  hasPlace: boolean;
  /** Live speichern: Arbeit mit Häkchen „Gespeichert“ verbinden */
  track?: (key: string, work: Promise<boolean>) => void;
  mark?: (key: string) => SaveState;
  /** Unter der Überschrift „Nur für Dich“ ohne den Zusatz */
  label?: string;
}) {
  const { mode, setMode, minutes, setMinutes, home, estimate } = travel;
  // Scheitert es, sagt es die App (Maria, 30.12.2026)
  const persist = (key: string, v: Travel | null) => id && track?.(key, travel.save(id, v).catch(() => false).then(reported));
  const pick = (m: TravelMode) => {
    const next = mode === m ? null : m;
    setMode(next);
    persist('travelMode', travel.valueFor(next));
  };
  // Zu Fuß heißt es Wegzeit, wie „Losgehen“ im Tag (Kalender-Test 2026-12-30)
  const walk = mode === 'walk';
  // Ohne Minuten und ohne Schätzung speichert `travel_times` nichts (minutes not null): das sagt der Hinweis
  const helper = !mode
    ? undefined
    : estimate
      ? t('Leer lassen für die Schätzung aus der Luftlinie.')
      : typedMinutes(minutes)
        ? undefined
        : home === null && !travel.places.length
          ? walk
            ? t('Um die Wahl zu behalten, trag die Minuten ein. Mit Deinen Orten im Konto schlägt der Kalender eine Wegzeit vor.')
            : t('Um die Wahl zu behalten, trag die Minuten ein. Mit Deinen Orten im Konto schlägt der Kalender eine Fahrzeit vor.')
          : !hasPlace
            ? walk
              ? t('Um die Wahl zu behalten, trag die Minuten ein. Mit einem Ort schlägt der Kalender eine Wegzeit vor.')
              : t('Um die Wahl zu behalten, trag die Minuten ein. Mit einem Ort schlägt der Kalender eine Fahrzeit vor.')
            : undefined;
  return (
    <>
      <FieldGroup label={label} saveState={mark?.('travelMode')}>
        <ChipGroup>
          {TRAVEL_MODES.map((m) => (
            <Chip key={m} label={LABEL[m]} selected={mode === m} onPress={() => pick(m)} />
          ))}
        </ChipGroup>
      </FieldGroup>
      {mode ? (
        <TextField
          label={walk ? 'Wegzeit in Minuten' : 'Fahrzeit in Minuten'}
          placeholder={estimate ? t('ca. {count}', { count: estimate }) : t('z. B. 15')}
          value={minutes}
          onChangeText={(v) => setMinutes(v.replace(/[^0-9]/g, '').slice(0, 3))}
          onBlur={() => persist('travelMinutes', travel.value)}
          saveState={mark?.('travelMinutes')}
          keyboardType="number-pad"
          maxLength={3}
          helperText={helper}
        />
      ) : null}
    </>
  );
}
