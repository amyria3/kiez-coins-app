import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import type { Found, FoundEvent } from '@kiezcoins/daten/data/messageEvents';
import { capitalize } from '@kiezcoins/daten/data/reminderDates';
import { whenText } from '@kiezcoins/daten/data/reminderText';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { useSession } from '@kiezcoins/daten/lib/session';
import { ReminderExtrasRow } from '@kiezcoins/routine/ReminderExtras';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { ChatReply, FieldGroup, Notice, CHAT_GAP_CHANGE, CHAT_GAP_SAME } from '@kiezcoins/ui/components/Content';
import { RadioGroup, RadioOption, TextField } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

import { setMessageDraft } from '../lib/messageDraft';
import { loadReader, readLocally, readWithClaude, saveFound, saveReader, undoSaved, type Reader } from '../lib/readMessage';

/**
 * Termine aus einer Nachricht (Maria Arkadieff, 2026-12-29): aus WhatsApp, Telegram oder einem anderen Messenger
 * geteilt (Adresse `/aus-nachricht?text=…`, im Browser über das Teilen-Menü von Android) oder hier eingefügt.
 *
 * Ein Termin wird gleich gespeichert, mit „Bearbeiten“ und „Rückgängig“ (ihr Auftrag: „… den Termin speichern“).
 * Mehrere: erst die Frage „4 Termine aus dieser Nachricht importieren?“ mit „Alle“ und „Einzeln“ (Maria, 22:16).
 * Wer liest, wählt die Person: „mit einem lokalen Sprachmodell“ oder „von Claude ausgewertet“ (Maria, 22:21).
 */
export default function AusNachricht() {
  useLook();
  const goBack = useGoBack();
  const { loading, session } = useSession();
  // Web Share Target schickt `title`, `text` und `url` einzeln; WhatsApp legt alles in `text`
  const params = useLocalSearchParams<{ text?: string; title?: string; url?: string }>();
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  const shared = [params.title, params.text, params.url].filter((s) => typeof s === 'string' && s.trim()).join('\n');
  return (
    <SubScreen title="Aus einer Nachricht" navigation="close" onLeadingPress={goBack} column={DESKTOP_MENU_WIDTH}>
      <Read shared={shared} onDone={goBack} />
    </SubScreen>
  );
}

type Saved = Record<number, string | null>;

function Read({ shared, onDone }: { shared: string; onDone: () => void }) {
  const router = useRouter();
  const [message, setMessage] = useState(shared);
  const [reader, setReader] = useState<Reader | null>(null);
  const [claudeOk, setClaudeOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<(Found & { by: Reader }) | null>(null);
  // Index des Termins → id der gespeicherten Erinnerung; `null` heißt: zurückgenommen
  const [saved, setSaved] = useState<Saved>({});
  const [choice, setChoice] = useState<'all' | 'single' | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    loadReader().then(({ reader: r, claudeOk: ok }) => {
      setReader(r);
      setClaudeOk(ok);
    });
  }, []);

  /** Einmal fragen, bevor die erste Nachricht an Anthropic geht */
  const askClaude = (): Promise<boolean> =>
    claudeOk
      ? Promise.resolve(true)
      : new Promise((resolve) =>
          Alert.alert(t('Nachricht an Claude schicken?'), t('Die Nachricht geht zum Auswerten an Anthropic, den Anbieter von Claude. Darin stehen auch Worte anderer Menschen. KiezCoins speichert sie nicht.'), [
            { text: t('Abbrechen'), style: 'cancel', onPress: () => resolve(false) },
            {
              text: t('Schicken'),
              onPress: () => {
                setClaudeOk(true);
                void saveReader('claude', true);
                resolve(true);
              },
            },
          ]),
        );

  const read = async (by: Reader) => {
    if (!message.trim()) return;
    if (by === 'claude' && !(await askClaude())) return;
    setBusy(true);
    setSaved({});
    setChoice(null);
    try {
      const result = by === 'claude' ? await readWithClaude(message) : await readLocally(message);
      setFound({ ...result, by });
      // Ein Termin: gleich speichern
      if (result.events.length === 1) await store(result.events, [0]);
    } catch (e) {
      setFound(null);
      Alert.alert(t('Hat nicht geklappt'), errorText(e));
    } finally {
      setBusy(false);
    }
  };

  // Geteilt: gleich lesen, sobald die Wahl geladen ist
  useEffect(() => {
    if (ran.current || !reader || !shared.trim()) return;
    ran.current = true;
    void read(reader === 'claude' && claudeOk ? 'claude' : 'local');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reader]);

  const store = async (events: FoundEvent[], which: number[]) => {
    const ids = await Promise.all(which.map((i) => saveFound(events[i]).catch(() => null)));
    setSaved((s) => ({ ...s, ...Object.fromEntries(which.map((i, n) => [i, ids[n]])) }));
    const failed = ids.filter((id) => !id).length;
    if (failed) Alert.alert(t('Hat nicht geklappt'), failed === 1 ? t('Ein Termin ist nicht gespeichert.') : t('{n} Termine sind nicht gespeichert.', { n: failed }));
  };

  const undo = async (i: number) => {
    const id = saved[i];
    if (!id) return;
    if (!(await undoSaved(id))) return Alert.alert(t('Hat nicht geklappt'), t('Der Termin ist noch in Deinem Kalender.'));
    setSaved((s) => ({ ...s, [i]: null }));
  };

  const choose = (r: Reader) => {
    setReader(r);
    void saveReader(r);
  };

  const selfEnter = () => {
    setMessageDraft({ want: '', description: message.trim() });
    router.replace('/neu?aus=nachricht');
  };

  const events = found?.events ?? [];
  const many = events.length > 1;
  const savedCount = Object.values(saved).filter(Boolean).length;

  return (
    <View style={styles.all}>
      {found ? (
        <View style={styles.chat}>
          {events.length === 0 ? (
            <>
              <Notice message={found.past ? t('Der Termin in dieser Nachricht ist schon vorbei.') : t('In dieser Nachricht finde ich keinen Termin mit Tag.')} />
              <View style={styles.reply}>
                {found.by === 'local' ? <ChatReply label="Von Claude auswerten lassen" sent={false} onPress={() => void read('claude')} /> : null}
                <ChatReply label="Selbst eintragen" sent={false} onPress={selfEnter} />
              </View>
            </>
          ) : many ? (
            <>
              <Notice message={t('{n} Termine aus dieser Nachricht importieren?', { n: events.length })} />
              <View style={styles.reply}>
                {choice !== 'single' ? (
                  <ChatReply
                    label="Alle"
                    sent={choice === 'all'}
                    onPress={() => {
                      setChoice('all');
                      void store(events, events.map((_, i) => i));
                    }}
                  />
                ) : null}
                {choice !== 'all' ? <ChatReply label="Einzeln" sent={choice === 'single'} onPress={() => setChoice('single')} /> : null}
              </View>
            </>
          ) : (
            <Notice message={saved[0] ? t('Gespeichert in Deinem Kalender.') : saved[0] === null ? t('Zurückgenommen. Der Termin ist nicht mehr in Deinem Kalender.') : t('Der Termin wird gespeichert …')} />
          )}
          {found.past && events.length ? <Notice message={found.past === 1 ? t('Ein Termin ist schon vorbei und fehlt hier.') : t('{n} Termine sind schon vorbei und fehlen hier.', { n: found.past })} /> : null}
        </View>
      ) : null}

      {events.length ? (
        <View style={styles.list}>
          {events.map((e, i) => (
            <FoundCard
              key={`${e.onDate}-${e.atTime ?? ''}-${i}`}
              event={e}
              state={i in saved ? (saved[i] ? 'saved' : 'undone') : many && choice === 'single' ? 'ask' : 'open'}
              onSave={() => void store(events, [i])}
              onEdit={() => saved[i] && router.push(`/neu?id=${saved[i]}`)}
              onUndo={() => void undo(i)}
            />
          ))}
        </View>
      ) : null}

      {savedCount ? <Button label="Fertig" onPress={onDone} /> : null}

      <TextField label="Nachricht" placeholder="Hier die Nachricht einfügen" value={message} onChangeText={setMessage} multiline autoFocus={!shared} />
      {reader ? (
        <FieldGroup label="Wer liest die Nachricht?">
          <RadioGroup>
            <RadioOption label="Mit einem lokalen Sprachmodell" description="Die Nachricht bleibt auf Deinem Telefon." selected={reader === 'local'} onPress={() => choose('local')} />
            <RadioOption
              label="Von Claude ausgewertet"
              description="Die Nachricht geht zum Auswerten an Anthropic, den Anbieter von Claude. Versteht auch freie Sätze. KiezCoins speichert sie nicht."
              selected={reader === 'claude'}
              onPress={() => choose('claude')}
            />
          </RadioGroup>
        </FieldGroup>
      ) : null}
      <Button label={found ? 'Noch mal lesen' : 'Termine übernehmen'} variant={found ? 'secondary' : 'primary'} busy={busy} disabled={!message.trim() || !reader} onPress={() => reader && void read(reader)} />
    </View>
  );
}

function FoundCard({ event: e, state, onSave, onEdit, onUndo }: { event: FoundEvent; state: 'open' | 'ask' | 'saved' | 'undone'; onSave: () => void; onEdit: () => void; onUndo: () => void }) {
  return (
    <View style={[styles.card, state === 'undone' && styles.cardUndone]}>
      <Text style={styles.title}>{e.title}</Text>
      <Text style={styles.when}>{capitalize(whenText(e))}</Text>
      {e.place || e.link ? <ReminderExtrasRow place={e.place} link={e.link} ink={color.text.secondary} /> : null}
      {state === 'ask' ? (
        <View style={styles.actions}>
          <Button label="Speichern" variant="secondary" onPress={onSave} />
        </View>
      ) : state === 'saved' ? (
        <View style={styles.actions}>
          <Button label="Bearbeiten" variant="secondary" onPress={onEdit} />
          <Button label="Rückgängig" variant="ghost" onPress={onUndo} />
        </View>
      ) : state === 'undone' ? (
        <Text style={styles.when}>{t('Zurückgenommen')}</Text>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[24] },
    chat: { gap: CHAT_GAP_SAME },
    reply: { gap: CHAT_GAP_SAME, marginTop: CHAT_GAP_CHANGE - CHAT_GAP_SAME },
    list: { gap: 0 },
    card: { gap: space[4], paddingVertical: space[16], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line.hairline },
    cardUndone: { opacity: 0.5 },
    title: { ...text.bodyStrong, color: color.text.primary },
    when: { ...text.body, color: color.text.secondary },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8], marginTop: space[8] },
  }),
);
