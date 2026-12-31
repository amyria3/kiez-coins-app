import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { estimateMinutes, type Point, type Travel, type TravelKind, type TravelMode, TRAVEL_MODES } from '@kiezcoins/daten/data/travel';
import { loadHome, loadPlaces, loadTravelFor, saveTravel } from '@kiezcoins/daten/data/travelTimes';
import { startFor, type TravelPlace } from '@kiezcoins/daten/data/travelStart';
import { placePoint } from '@kiezcoins/daten/data/placeSearch';
import { askForStart, kiezCenter, useStartArea } from '@kiezcoins/daten/data/startArea';
import { canAskHere, hereNow } from '@kiezcoins/daten/data/hereNow';
import { useAccount } from '@kiezcoins/daten/lib/account';
import { alertChoiceNotSaved } from '@kiezcoins/daten/lib/errors';
import { t } from '@kiezcoins/sprache/texts';
import { FieldGroup } from '@kiezcoins/ui/components/Content';
import { Chip, ChipGroup, TextField } from '@kiezcoins/ui/components/Form';
import type { SaveState } from '@kiezcoins/ui/components/SaveMark';
import { Text } from '@kiezcoins/ui/components/T';
import { color, text, themed } from '@kiezcoins/ui/theme/tokens';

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
  // Für welchen Ort die Suche fertig ist: so unterscheidet der Hinweis „sucht noch“ von „nicht gefunden“
  const [lookedUp, setLookedUp] = useState('');
  const [beforePoint, setBeforePoint] = useState<Point | null>(null);
  const loaded = useRef(!id);
  // Letzte Stufe: eingetragener Ort, sonst der Kiez aus dem Profil, solange der Schalter an ist (Maria, 2026-12-30)
  const { kiez } = useAccount();
  const { kiezOn, area, hereOn } = useStartArea();
  const [kiezPoint, setKiezPoint] = useState<Point | null>(null);
  const kiezName = kiez?.trim() ?? '';
  useEffect(() => {
    if (!kiezOn || !kiezName) return setKiezPoint(null);
    let alive = true;
    kiezCenter(kiezName).then((p) => alive && setKiezPoint(p));
    return () => {
      alive = false;
    };
  }, [kiezOn, kiezName]);
  const fallback = area ?? (kiezOn && kiezPoint ? { name: kiezName, point: kiezPoint } : null);

  // Standort jetzt, nur wenn eingeschaltet und der Termin in den nächsten 12 Stunden beginnt (wie „Von hier schätzen“);
  // gefragt wird erst, wenn ein Weg gewählt ist, und einmal je Formular
  const startsAtMs = startsAt?.getTime();
  const soon = startsAtMs !== undefined && startsAtMs > Date.now() && startsAtMs - Date.now() <= 12 * 3600 * 1000;
  const [herePoint, setHerePoint] = useState<Point | null>(null);
  const wantsHere = hereOn && soon && !!mode && canAskHere();
  useEffect(() => {
    if (!wantsHere || herePoint) return;
    let alive = true;
    hereNow().then((r) => alive && 'point' in r && setHerePoint(r.point), () => {});
    return () => {
      alive = false;
    };
  }, [wantsHere, herePoint]);
  const here = wantsHere ? herePoint : null;
  const stored = useRef<Travel | null>(null);

  // Zuhause und Orte bei jedem Zurückkommen neu, etwa aus „Deine Orte“: Das Formular behält dabei alles Eingetragene
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      loadHome().then((p) => alive && setHome(p), () => alive && setHome(null));
      loadPlaces().then((p) => alive && setPlaces(p));
      return () => {
        alive = false;
      };
    }, []),
  );

  useEffect(() => {
    let alive = true;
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
      ? startFor({ at: new Date(at), before: before && beforePoint ? { title: before.title, point: beforePoint, endsAt: before.endsAt } : null, places, home: home ?? null, here, area: fallback })
      : home
        ? { kind: 'home' as const, name: 'Zuhause', point: home }
        : fallback
          ? { kind: 'area' as const, ...fallback }
          : null;
  const from = start?.point ?? null;

  // Punkt des Orts erst nach einer Pause im Tippen und nur, wenn es einen Startpunkt gibt
  const canStart = !!home || places.length > 0 || !!beforePoint || !!fallback || !!here;
  useEffect(() => {
    if (!canStart || place.trim().length < 3) return setTarget(null);
    let alive = true;
    const done = (p: Point | null) => {
      if (!alive) return;
      setTarget(p);
      setLookedUp(place.trim());
    };
    const timer = setTimeout(() => {
      placePoint(place).then(done, () => done(null));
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

  const notFound = canStart && !target && place.trim().length >= 3 && lookedUp === place.trim();

  // Ohne eigene Orte fragt die Krabbe einmal nach dem Startpunkt (AskStart): mit Kiez erklärt sie ihn, sonst fragt sie
  const ownStart = !!home || places.length > 0;

  return { mode, setMode, minutes, setMinutes, home, places, start, ownStart, hasKiez: !!kiezName, target, notFound, estimate, value, valueFor, save };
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
  const router = useRouter();
  const { mode, setMode, minutes, setMinutes, estimate, start } = travel;
  // Scheitert es, sagt es die App (Maria, 30.12.2026)
  const persist = (key: string, v: Travel | null) => id && track?.(key, travel.save(id, v).catch(() => false).then(reported));
  const pick = (m: TravelMode) => {
    const next = mode === m ? null : m;
    setMode(next);
    persist('travelMode', travel.valueFor(next));
    if (next && !travel.ownStart && travel.home !== undefined) askForStart();
  };
  // Zu Fuß heißt es Wegzeit, wie „Losgehen“ im Tag (Kalender-Test 2026-12-30)
  const walk = mode === 'walk';
  const typed = typedMinutes(minutes);
  // Ohne Startpunkt fehlt die Schätzung: dann ein Weg zu „Deine Orte“, das Formular bleibt beim Zurückkommen, wie es war
  const noStart = !start && travel.home !== undefined && !travel.places.length;
  // Ab dem Kiez oder einem eingetragenen Ort: Der Weg zu „Deine Orte“ bleibt stehen, die Luftlinie zur Mitte eines
  // Stadtteils ist ungenau, besonders wenn der Termin selbst darin liegt
  const rough = start?.kind === 'area';
  /**
   * Die Schätzung steht ausdrücklich als solche da, mit dem Ort, von dem sie ausgeht (Maria Arkadieff, 2026-12-30:
   * „Falls die 15 min schon eine Schätzung sind, so schreiben“). OpenStreetMap liefert nur den Punkt des Orts, die
   * Minuten rechnet die App aus der Luftlinie. Ohne Minuten und ohne Schätzung speichert `travel_times` nichts
   * (minutes not null): das sagt der Hinweis.
   */
  const helper = !mode
    ? undefined
    : estimate && start
      ? rough
        ? `${estimateText(start, estimate)}\n${t('Aus der Luftlinie gerechnet.')}`
        : `${estimateText(start, estimate)}\n${t('Aus der Luftlinie gerechnet. Eigene Minuten ersetzen die Schätzung.')}`
      : typed
        ? undefined
        : noStart
          ? walk
            ? t('Um die Wahl zu behalten, trag die Minuten ein. Mit Deinen Orten im Konto schlägt der Kalender eine Wegzeit vor.')
            : t('Um die Wahl zu behalten, trag die Minuten ein. Mit Deinen Orten im Konto schlägt der Kalender eine Fahrzeit vor.')
          : !hasPlace
            ? walk
              ? t('Um die Wahl zu behalten, trag die Minuten ein. Mit einem Ort schlägt der Kalender eine Wegzeit vor.')
              : t('Um die Wahl zu behalten, trag die Minuten ein. Mit einem Ort schlägt der Kalender eine Fahrzeit vor.')
            : travel.notFound
              ? t('Den Ort findet der Kalender nicht auf der Karte. Um die Wahl zu behalten, trag die Minuten ein.')
              : undefined;
  // Wie „In den Einstellungen“ in der Frage nach Mitteilungen: die Worte selbst führen hin
  const helperNode =
    helper && ((noStart && !typed) || (rough && estimate)) ? (
      <Text noTranslate style={styles.helper}>
        {helper}{' '}
        <Text noTranslate accessibilityRole="link" onPress={() => router.push({ pathname: '/orte', params: { von: 'eintrag' } })} style={styles.link}>
          {rough ? t('Genauer wird es mit Deinen Orten.') : t('Zu Deinen Orten')}
        </Text>
      </Text>
    ) : undefined;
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
          // Ohne Schätzung kein Beispiel: Eine Zahl im Feld sah wie ein Wert aus (Maria Arkadieff, 2026-12-30)
          placeholder={estimate ? t('ca. {count}', { count: estimate }) : undefined}
          value={minutes}
          onChangeText={(v) => setMinutes(v.replace(/[^0-9]/g, '').slice(0, 3))}
          onBlur={() => persist('travelMinutes', travel.value)}
          saveState={mark?.('travelMinutes')}
          keyboardType="number-pad"
          maxLength={3}
          helperText={helperNode ? undefined : helper}
          helper={helperNode}
        />
      ) : null}
    </>
  );
}

/**
 * Wovon der Weg rechnet (Deine Orte, Maria Arkadieff, 2026-12-30): „Von zu Hause“, „Von der Arbeit“, beim Termin davor
 * „Nach „Zahnarzt““. Eigene Namen stehen in „…“, weil der Artikel fehlt. Dieselben Worte im Formular und im Termin.
 */
const PLACE_TEXT: Record<string, string> = { arbeit: 'Von der Arbeit', uni: 'Von der Uni', schule: 'Von der Schule', 'büro': 'Vom Büro', kita: 'Von der Kita' };
export function startText(start: TravelState['start']): string {
  if (!start || start.kind === 'home') return t('Von zu Hause');
  if (start.kind === 'before') return t('Nach „{name}“', { name: start.name });
  if (start.kind === 'area') return t('Ab {name}', { name: start.name });
  if (start.kind === 'here') return t('Von hier');
  const known = PLACE_TEXT[start.name.trim().toLowerCase()];
  return known ? t(known) : t('Von „{name}“', { name: start.name });
}

/**
 * „Geschätzt von zu Hause: ca. 15 Min.“, sonst „Geschätzt ab „Arbeit“: …“ (Ort oder Termin davor), wie Maria Arkadieff
 * es am 2026-12-30 für den Kiez bestätigt hat („Geschätzt ab Lindenau: ca. 15 Min.“)
 */
function estimateText(start: NonNullable<TravelState['start']>, count: number): string {
  if (start.kind === 'home') return t('Geschätzt von zu Hause: ca. {count} Min.', { count });
  if (start.kind === 'here') return t('Geschätzt von hier: ca. {count} Min.', { count });
  // Kiez und eingetragener Ort heißen so, wie die Person sie geschrieben hat, ohne Anführungszeichen
  if (start.kind === 'area') return t('Geschätzt ab {name}: ca. {count} Min.', { name: start.name, count });
  return t('Geschätzt ab „{name}“: ca. {count} Min.', { name: start.name, count });
}

const styles = themed(() =>
  StyleSheet.create({
    // Wie der Hinweis unter jedem Feld (`TextField`)
    helper: { ...text.caption, color: color.text.secondary },
    link: { textDecorationLine: 'underline', color: color.text.primary },
  }),
);
