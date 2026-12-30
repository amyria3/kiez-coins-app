import { useState } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { canAskHere, hereNow } from '@kiezcoins/daten/data/hereNow';
import { estimateMinutes, leaveAt, type Point, type Travel } from '@kiezcoins/daten/data/travel';
import type { TravelState } from '@kiezcoins/routine/TravelFields';
import { t } from '@kiezcoins/sprache/texts';
import { Text } from '@kiezcoins/ui/components/T';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { setOffText } from './DayList';
import { detail, Section } from './DetailSection';

/** So lange vor Beginn gibt es „Von hier schätzen“: Der Weg von hier zählt nur, wenn der Termin bald beginnt */
const SOON_HOURS = 12;

/**
 * „Losfahren“ im geöffneten Termin (Maria Arkadieff, 2026-12-29: in einem Termin, der bald beginnt, mit einem einzigen
 * Antippen sehen, wie lange der Weg vom aktuellen Standort dauert, direkt im Termin und ohne Google Maps). Steht unter
 * „Nur für Dich“ und vergleicht zwei Zeilen: von zu Hause (die gespeicherte Fahrzeit) und von hier. Der Standort wird
 * nur beim Antippen gefragt, bleibt auf dem Gerät und wird nicht gespeichert; die Schätzung ist dieselbe Luftlinie wie
 * vom Zuhause (`estimateMinutes`). Ohne Standort im Gerät (Kalender-Build fürs iPhone bis zum nächsten Build) fehlt
 * der Knopf.
 */
export function TravelFromHere({ travel, start, startsAt }: { travel: TravelState; start: string; startsAt: Date }) {
  const [here, setHere] = useState<{ point: Point; at: number } | null>(null);
  const [state, setState] = useState<'idle' | 'asking' | 'denied' | 'unavailable' | 'noMode'>('idle');
  const { mode, value, target } = travel;
  const now = Date.now();
  const soon = startsAt.getTime() > now && startsAt.getTime() - now <= SOON_HOURS * 3600 * 1000;
  const canHere = soon && !!target && canAskHere();
  if (!value && !canHere) return null;

  const ask = async () => {
    if (!mode) return setState('noMode');
    setState('asking');
    const res = await hereNow();
    if ('point' in res) {
      setHere({ point: res.point, at: Date.now() });
      setState('idle');
    } else setState(res.error);
  };

  const fromHere: Travel | null = here && mode && target ? { mode, minutes: estimateMinutes(here.point, target, mode), estimated: true } : null;
  const line = (from: string, w: Travel) => [from, w.estimated ? t('ca. {count} Min.', { count: w.minutes }) : t('{count} Min.', { count: w.minutes }), leaveText(start, startsAt, w.minutes)].join(' · ');
  const note =
    state === 'noMode'
      ? t('Wähl oben, wie Du hinkommst.')
      : state === 'denied'
        ? Platform.OS === 'web'
          ? t('Um den Weg von hier schätzen zu können, braucht die App Deinen Standort. Du kannst ihn in den Einstellungen Deines Browsers freigeben.')
          : t('Um den Weg von hier schätzen zu können, braucht die App Deinen Standort. Du kannst ihn in den Einstellungen Deines Handys freigeben.')
        : state === 'unavailable'
          ? t('Das System konnte Deinen Standort gerade nicht ermitteln.')
          : null;

  return (
    <Section label={value ? setOffText(value) : t('Losfahren')}>
      {value ? (
        <Text noTranslate style={detail.value}>
          {line(startText(travel.start), value)}
        </Text>
      ) : null}
      {fromHere ? (
        <Text noTranslate style={detail.value}>
          {line(t('Von hier'), fromHere)}
        </Text>
      ) : canHere ? (
        // Wie „In Karten öffnen“ unter dem Ort: unterstrichene Zeile, die etwas tut
        <Text
          accessibilityRole="button"
          onPress={state === 'asking' ? undefined : () => void ask()}
          style={[detail.link, styles.action, state === 'asking' && detail.pressed]}
        >
          Von hier schätzen
        </Text>
      ) : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </Section>
  );
}

/**
 * Wovon der Weg rechnet (Deine Orte, Maria Arkadieff, 2026-12-30): „Von zu Hause“, „Von der Arbeit“, beim Termin davor
 * „Nach „Zahnarzt““. Eigene Namen stehen in „…“, weil der Artikel fehlt.
 */
const PLACE_TEXT: Record<string, string> = { arbeit: 'Von der Arbeit', uni: 'Von der Uni', schule: 'Von der Schule', 'büro': 'Vom Büro', kita: 'Von der Kita' };
function startText(start: TravelState['start']): string {
  if (!start || start.kind === 'home') return t('Von zu Hause');
  if (start.kind === 'before') return t('Nach „{name}“', { name: start.name });
  const known = PLACE_TEXT[start.name.trim().toLowerCase()];
  return known ? t(known) : t('Von „{name}“', { name: start.name });
}

/** „um 15:35“, ist die Zeit schon vorbei „sofort“ */
function leaveText(start: string, startsAt: Date, minutes: number): string {
  if (startsAt.getTime() - minutes * 60 * 1000 <= Date.now()) return t('sofort');
  return t('um {time}', { time: leaveAt(start, minutes) });
}

const styles = themed(() =>
  StyleSheet.create({
    action: { alignSelf: 'flex-start', paddingTop: space[4] },
    note: { ...text.small, color: color.text.secondary, paddingTop: space[4] },
  }),
);
