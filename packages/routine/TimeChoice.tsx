import { StyleSheet, View } from 'react-native';

import { parseUntil, TIME } from '@kiezcoins/daten/data/reminders';
import { themed, space } from '@kiezcoins/ui/theme/tokens';
import { Chip, ChipGroup, TextField } from '@kiezcoins/ui/components/Form';
import type { SaveState } from '@kiezcoins/ui/components/SaveMark';
import { type Nudge } from '@kiezcoins/ui/components/Nudge';

/** `none`: ohne Uhrzeit (Daria, 2026-11-14) */
export type TimeKind = 'until' | 'at' | 'range' | 'none';

export const kindOfTimes = (atTime?: string, untilTime?: string): TimeKind =>
  atTime && untilTime ? 'range' : atTime ? 'at' : untilTime ? 'until' : 'none';

/** Ist die Zeit vollständig? Ohne Uhrzeit immer. `withDate`: „Bis“ nimmt auch einen Tag. */
export const timesReady = (kind: TimeKind, from: string, until: string, withDate = false) =>
  kind === 'none'
    ? true
    : kind === 'until'
      ? withDate
        ? !!parseUntil(until)
        : TIME.test(until.trim())
      : kind === 'at'
        ? TIME.test(from.trim())
        : TIME.test(from.trim()) && TIME.test(until.trim());

const hhmm = (v: string) => v.trim().padStart(5, '0');

/** Werte zum Speichern: „um“ und „von“ in atTime, „bis“ in untilTime */
export const timesOf = (kind: TimeKind, from: string, until: string) => ({
  atTime: kind === 'at' || kind === 'range' ? hhmm(from) : undefined,
  untilTime: kind === 'until' || kind === 'range' ? hhmm(until) : undefined,
});

/**
 * Uhrzeit einer Erinnerung: „ohne Uhrzeit“, „bis“, „um“ oder „von … bis“. Gilt für einmalige und für feste Tage
 * (Daria, 2026-11-16: „Auch bei Terminen mit festen Tagen wäre ‚bis 10:00‘ cool“).
 */
export function TimeChoice({
  kind,
  onKind,
  from,
  onFrom,
  until,
  onUntil,
  fromNudge,
  untilNudge,
  withDate = false,
  fromLive,
  untilLive,
  dayWording = false,
  fromHint,
}: {
  kind: TimeKind;
  onKind: (k: TimeKind) => void;
  from: string;
  onFrom: (v: string) => void;
  until: string;
  onUntil: (v: string) => void;
  fromNudge: Nudge;
  untilNudge: Nudge;
  /** Einmalig: „Bis“ nimmt auch einen Tag, „22.11.“ oder „22.11. 18:00“ (Daria, 2026-11-16) */
  withDate?: boolean;
  /** Beim Bearbeiten (live speichern): Verlassen des Felds speichert, daneben „✓ Gespeichert“ */
  fromLive?: { onBlur?: () => void; saveState?: SaveState };
  untilLive?: { onBlur?: () => void; saveState?: SaveState };
  /**
   * Kalender (Blatt I, Maria Arkadieff, 2026-12-28): drei Wahlen „Im Laufe des Tages“ (voreingestellt, links) ·
   * „Feste Uhrzeit“ · „Bis … Uhr“. „Von … bis“ aus KiezCoins steht dort unter „Feste Uhrzeit“ und bleibt bearbeitbar.
   */
  dayWording?: boolean;
  /** Hinweis unter der Uhrzeit, z. B. dass sie vorgeschlagen ist */
  fromHint?: string;
}) {
  const fromOk = !from.trim() || TIME.test(from.trim());
  const dateAllowed = withDate && kind === 'until';
  const untilOk = !until.trim() || (dateAllowed ? !!parseUntil(until) : TIME.test(until.trim()));
  return (
    <>
      {dayWording ? (
        <ChipGroup>
          <Chip label="Im Laufe des Tages" selected={kind === 'none'} onPress={() => onKind('none')} />
          <Chip label="Feste Uhrzeit" selected={kind === 'at' || kind === 'range'} onPress={() => kind !== 'range' && onKind('at')} />
          <Chip label="Bis … Uhr" selected={kind === 'until'} onPress={() => onKind('until')} />
        </ChipGroup>
      ) : (
        <ChipGroup>
          {/* Ohne Uhrzeit vorn, da Standard (Daria, 2026-11-14) */}
          <Chip label="ohne Uhrzeit" selected={kind === 'none'} onPress={() => onKind('none')} />
          <Chip label="bis" selected={kind === 'until'} onPress={() => onKind('until')} />
          <Chip label="um" selected={kind === 'at'} onPress={() => onKind('at')} />
          <Chip label="von … bis" selected={kind === 'range'} onPress={() => onKind('range')} />
        </ChipGroup>
      )}
      <View style={styles.times}>
        {kind === 'at' || kind === 'range' ? (
          <View style={styles.time}>
            <TextField
              label={kind === 'at' ? (dayWording ? 'Uhrzeit' : 'Um') : 'Von'}
              placeholder="Format 9:00"
              value={from}
              onChangeText={onFrom}
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              nudge={fromNudge}
              {...fromLive}
              helperText={fromHint}
              error={fromOk ? undefined : 'Bitte so: 9:00'}
            />
          </View>
        ) : null}
        {kind === 'until' || kind === 'range' ? (
          <View style={styles.time}>
            <TextField
              label={dayWording && kind === 'until' ? 'Erledigt bis' : 'Bis'}
              placeholder={dateAllowed ? 'z. B. 18:00 oder 22.11.' : 'Format 18:00'}
              value={until}
              onChangeText={onUntil}
              keyboardType="numbers-and-punctuation"
              maxLength={dateAllowed ? 17 : 5}
              nudge={untilNudge}
              {...untilLive}
              error={untilOk ? undefined : dateAllowed ? 'Bitte so: 18:00, 22.11. oder 22.11. 18:00' : 'Bitte so: 18:00'}
            />
          </View>
        ) : null}
      </View>
    </>
  );
}

const styles = themed(() => StyleSheet.create({
  times: { flexDirection: 'row', gap: space[12] },
  time: { flex: 1 },
}));
