import { useEffect, useRef, useState } from 'react';

import { estimateMinutes, type Point, type Travel, type TravelKind, type TravelMode, TRAVEL_MODES } from '@kiezcoins/daten/data/travel';
import { loadHome, loadTravelFor, saveTravel } from '@kiezcoins/daten/data/travelTimes';
import { placePoint } from '@kiezcoins/daten/data/placeSearch';
import { t } from '@kiezcoins/sprache/texts';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup, TextField } from '@kiezcoins/ui/components/Form';
import type { SaveState } from '@kiezcoins/ui/components/SaveMark';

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
 */
export function useTravel({ id, place, live, kind = 'reminder' }: { id?: string; place: string; live: boolean; kind?: TravelKind }) {
  const [mode, setMode] = useState<TravelMode | null>(null);
  const [minutes, setMinutes] = useState('');
  const [home, setHome] = useState<Point | null | undefined>(undefined);
  const [target, setTarget] = useState<Point | null>(null);
  const loaded = useRef(!id);

  useEffect(() => {
    let alive = true;
    loadHome().then((p) => alive && setHome(p), () => alive && setHome(null));
    if (id)
      loadTravelFor(kind, id).then((tr) => {
        if (!alive) return;
        loaded.current = true;
        if (!tr) return;
        setMode(tr.mode);
        if (!tr.estimated) setMinutes(String(tr.minutes));
      });
    return () => {
      alive = false;
    };
  }, [id, kind]);

  // Punkt des Orts erst nach einer Pause im Tippen und nur, wenn es ein Zuhause gibt
  useEffect(() => {
    if (!home || place.trim().length < 3) return setTarget(null);
    let alive = true;
    const timer = setTimeout(() => {
      placePoint(place).then((p) => alive && setTarget(p), () => alive && setTarget(null));
    }, 600);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [home, place]);

  const typed = typedMinutes(minutes);
  const estimateFor = (m: TravelMode | null) => (m && home && target ? estimateMinutes(home, target, m) : null);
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

  // Beim Bearbeiten: ein anderer Ort ersetzt die alte Schätzung, eigene Minuten bleiben
  const lastTarget = useRef<Point | null>(null);
  useEffect(() => {
    const before = lastTarget.current;
    lastTarget.current = target;
    if (!before || !target || !live || !id || !loaded.current || typed || !mode) return;
    void save(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return { mode, setMode, minutes, setMinutes, home, target, estimate, value, valueFor, save };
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
  const persist = (key: string, v: Travel | null) => id && track?.(key, travel.save(id, v));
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
        : home === null
          ? walk
            ? t('Um die Wahl zu behalten, trag die Minuten ein. Mit Deinem Zuhause im Konto schlägt der Kalender eine Wegzeit vor.')
            : t('Um die Wahl zu behalten, trag die Minuten ein. Mit Deinem Zuhause im Konto schlägt der Kalender eine Fahrzeit vor.')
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
