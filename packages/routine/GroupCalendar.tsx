import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { FieldGroup, Notice, QuestionHint } from '@kiezcoins/ui/components/Content';
import { ChoiceRow, RadioGroup, RadioOption, SwitchRow } from '@kiezcoins/ui/components/Form';
import { useSaveMarks } from '@kiezcoins/ui/components/SaveMark';
import { Text } from '@kiezcoins/ui/components/T';
import { loadCalendarPrefs, loadShares, setCalendarPrefs, shareMyCalendar, type CalendarPrefs, type ShareLevel } from '@kiezcoins/daten/data/groupCalendar';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { useAccount } from '@kiezcoins/daten/lib/account';
import type { CalendarGroup } from '@kiezcoins/daten/data/groupCalendars';
import { t } from '@kiezcoins/sprache/texts';
import { color, text, themed } from '@kiezcoins/ui/theme/tokens';

/**
 * Was jede Stufe heißt (Maria, 2026-12-28, Mockup Blatt E): als Auswahl und, kurz, in der Liste der Mitglieder.
 * Die Datenbank gibt bei „busy“ keinen Titel heraus (`calendar_busy`).
 */
const LEVELS: ShareLevel[] = ['none', 'busy', 'titles'];
const LEVEL_LABEL: Record<ShareLevel, string> = {
  none: 'Nichts',
  busy: 'Nur, wann Du Zeit hast',
  titles: 'Alle Termine mit Titel',
};
const LEVEL_TEXT: Record<ShareLevel, string> = {
  none: 'Deine eigenen Termine sieht nur Du.',
  busy: 'Die anderen sehen, wann Du keine Zeit hast, aber nicht, was Du vorhast.',
  titles: 'Die anderen sehen Deine Termine mit Titel und Uhrzeit.',
};
/** Zeile unter dem Namen in der Mitgliederliste */
export const SHARE_META: Record<ShareLevel, string> = {
  none: 'zeigt nichts aus dem eigenen Kalender',
  busy: 'zeigt, wann Zeit ist',
  titles: 'zeigt alle Termine',
};

/** Freigaben der Mitglieder (Person → Stufe), neu geladen, wenn die Seite wieder vorn ist */
export function useCalendarShares(group: Pick<CalendarGroup, 'id' | 'calendarOn'>): Map<string, ShareLevel> {
  const [shares, setShares] = useState<Map<string, ShareLevel>>(new Map());
  const on = group.calendarOn !== false;
  useFocusEffect(
    useCallback(() => {
      if (on) loadShares(group.id).then(setShares, () => setShares(new Map()));
      else setShares(new Map());
    }, [group.id, on]),
  );
  return shares;
}

/**
 * Abschnitt „Kalender“ auf der Gruppenseite (Maria, 2026-12-28: „Bauen wir das fertig“, Plan „Kalender gemeinsam
 * nutzen“). Die Gründer:in schaltet den gemeinsamen Kalender ein und wählt, wer eintragen darf; darunter, nur wenn er
 * an ist (UX-Regeln › Schalter), stellt jedes Mitglied für sich ein, was die Gruppe vom eigenen Kalender sieht, ob die
 * Einträge in der Routine stehen und ob Mitteilungen kommen.
 */
export function GroupCalendarSection({ group, isFounder, shares, onShared, setCalendar, inCalendar = false }: {
  group: Pick<CalendarGroup, 'id' | 'name' | 'calendarOn' | 'calendarEditors'>;
  isFounder: boolean;
  shares: Map<string, ShareLevel>;
  /** Eigene Stufe geändert: Die Mitgliederliste zeigt sie gleich */
  onShared: (level: ShareLevel) => void;
  /** Kalender an oder aus und wer eintragen darf; jede App aktualisiert danach ihren eigenen Stand der Gruppe */
  setCalendar: (groupId: string, on: boolean, editors?: 'founder' | 'group') => Promise<unknown>;
  /** In der Kalender-App heißt der Ort der Einträge „Kalender“, in KiezCoins „Routine“. Auch die Gruppe heißt dort
   * „Kalender“: „Alle im Kalender“ statt „Alle in der Gruppe“ (Koordinator, 2026-12-30, nach der Trennung geteilter
   * Kalender von Network-Gruppen in #1427). In KiezCoins bleibt „Gruppe“. */
  inCalendar?: boolean;
}) {
  const { userId: currentUserId } = useAccount();
  // Live speichern (UX-Regeln › So speichern Formulare): Schalter und Auswahl speichern sofort, „✓ Gespeichert“ steht
  // hinter dem Namen der Zeile, die gerade gespeichert hat (Maria, 2026-12-29: „Hier ist nicht klar, ob der Prozess
  // abgeschlossen wurde“)
  const saves = useSaveMarks();
  const [error, setError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<CalendarPrefs>({ shown: true, notify: true });
  useFocusEffect(
    useCallback(() => {
      loadCalendarPrefs().then((all) => setPrefs(all.get(group.id) ?? { shown: true, notify: true }), () => {});
    }, [group.id]),
  );
  // Ohne Spalte (Datenbank noch ohne Kalender) gibt es den Abschnitt nicht
  if (group.calendarOn === undefined) return null;
  const on = group.calendarOn;
  const editors = group.calendarEditors === 'founder' ? 'founder' : 'group';
  const mine = (currentUserId && shares.get(currentUserId)) || 'none';

  const run = async (key: string, work: () => Promise<unknown>) => {
    setError(null);
    try {
      await saves.track(key, work());
    } catch (e) {
      setError(errorText(e));
    }
  };
  const share = (level: ShareLevel) => {
    if (level === mine) return;
    onShared(level);
    void run('share', () => shareMyCalendar(group.id, level)).then(() => undefined);
  };
  const changePrefs = (key: 'shown' | 'notify', next: CalendarPrefs) => {
    const before = prefs;
    setPrefs(next);
    saves.track(key, setCalendarPrefs(group.id, next)).then((ok) => {
      if (!ok) {
        setPrefs(before);
        setError(t('Nicht gespeichert. Das liegt bei uns, nicht an Dir.'));
      }
    });
  };

  return (
    <FieldGroup heading blocks label="Kalender">
      {isFounder ? (
        <SwitchRow
          label="Gemeinsamer Kalender"
          description={
            on
              ? inCalendar
                ? 'Alle im Kalender sehen die gemeinsamen Einträge in ihrem Kalender.'
                : 'Alle in der Gruppe sehen die gemeinsamen Einträge in ihrer Routine.'
              : 'Kein gemeinsamer Kalender. Bestehende Einträge bleiben gespeichert und erscheinen wieder, wenn Du ihn einschaltest.'
          }
          value={on}
          saveState={saves.mark('on')}
          onValueChange={(next) => run('on', () => setCalendar(group.id, next))}
        >
          {on ? (
            <ChoiceRow
              label="Wer darf eintragen?"
              saveState={saves.mark('editors')}
              choice={
                <RadioGroup>
                  <RadioOption label={inCalendar ? 'Alle im Kalender' : 'Alle in der Gruppe'} selected={editors === 'group'} onPress={() => editors !== 'group' && run('editors', () => setCalendar(group.id, true, 'group'))} />
                  <RadioOption label="Nur Du" selected={editors === 'founder'} onPress={() => editors !== 'founder' && run('editors', () => setCalendar(group.id, true, 'founder'))} />
                </RadioGroup>
              }
            />
          ) : null}
        </SwitchRow>
      ) : (
        // Ohne Schalter der Stand und wer ihn einstellt (Regel wege-symmetrisch)
        <Text style={styles.note}>
          {!on
            ? t('Die Gründer:in hat den gemeinsamen Kalender ausgeschaltet.')
            : editors === 'founder'
              ? t('Eintragen kann nur die Gründer:in. Den Kalender stellt die Gründer:in ein.')
              : inCalendar
                ? t('Alle im Kalender können eintragen. Den Kalender stellt die Gründer:in ein.')
                : t('Alle in der Gruppe können eintragen. Den Kalender stellt die Gründer:in ein.')}
        </Text>
      )}
      {on ? (
        <ChoiceRow
          label={t('Was „{name}“ von Deinem Kalender sieht', { name: group.name })}
          saveState={saves.mark('share')}
          choice={
            <RadioGroup>
              {LEVELS.map((level) => (
                <RadioOption key={level} label={LEVEL_LABEL[level]} description={LEVEL_TEXT[level]} selected={level === mine} onPress={() => share(level)} />
              ))}
            </RadioGroup>
          }
        />
      ) : null}
      {on ? (
        <SwitchRow
          label="Im Kalender zeigen"
          description={
            inCalendar
              ? prefs.shown
                ? 'Die gemeinsamen Einträge stehen in Deinem Kalender.'
                : 'Die gemeinsamen Einträge stehen nicht in Deinem Kalender.'
              : prefs.shown
                ? 'Die Einträge der Gruppe stehen in Deiner Routine.'
                : 'Die Einträge der Gruppe stehen nicht in Deiner Routine.'
          }
          value={prefs.shown}
          saveState={saves.mark('shown')}
          onValueChange={(shown) => changePrefs('shown', { ...prefs, shown })}
        >
          {prefs.shown ? (
            <SwitchRow
              label="Mitteilungen"
              description="Wenn Dich jemand einträgt, ein Eintrag sich ändert oder ausfällt, und vor dem Termin."
              value={prefs.notify}
              saveState={saves.mark('notify')}
              onValueChange={(notify) => changePrefs('notify', { ...prefs, notify })}
            />
          ) : null}
        </SwitchRow>
      ) : null}
      {on ? (
        // „FAQ muss den Code spiegeln“: `calendar_busy` liest nur Termine mit Uhrzeit aus der Routine
        <QuestionHint
          question="Welche Termine sehen die anderen?"
          answer={
            inCalendar
              ? 'Nur Deine eigenen Termine mit Uhrzeit. Termine aus verbundenen Kalendern wie Google bleiben bei Dir. Die gemeinsamen Einträge sehen alle im Kalender.'
              : 'Nur Termine mit Uhrzeit aus Deiner Routine. Termine aus verbundenen Kalendern wie Google bleiben bei Dir. Die gemeinsamen Einträge sehen alle in der Gruppe.'
          }
        />
      ) : null}
      {error ? <Notice variant="warning" message={error} onClose={() => setError(null)} /> : null}
    </FieldGroup>
  );
}

const styles = themed(() => StyleSheet.create({
  note: { ...text.caption, color: color.text.secondary },
}));
