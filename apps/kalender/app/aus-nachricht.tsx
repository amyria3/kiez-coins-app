import { useEffect, useRef, useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import { senderOf, type Found, type FoundEvent } from '@kiezcoins/daten/data/messageEvents';
import { phonesIn, placeQuery, type Outgoing } from '@kiezcoins/daten/data/messagePrivacy';
import { placeNearby } from '@kiezcoins/daten/data/placeSearch';
import { useAccount } from '@kiezcoins/daten/lib/account';
import { capitalize } from '@kiezcoins/daten/data/reminderDates';
import { whenText } from '@kiezcoins/daten/data/reminderText';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { useSession } from '@kiezcoins/daten/lib/session';
import { ReminderExtrasRow } from '@kiezcoins/routine/ReminderExtras';
import { t } from '@kiezcoins/sprache/texts';
import { Button } from '@kiezcoins/ui/components/Button';
import { ChatReply, Notice, CHAT_GAP_CHANGE, CHAT_GAP_SAME } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

import { ClaudePreview } from '../components/ClaudePreview';
import { VoiceReader } from '../components/VoiceReader';
import { voiceSupported } from '../lib/voiceDecode';
import { complete, EventEditor, missingOf } from '../components/EventEditor';
import { MESSAGE_TTL_MS, setMessageDraft } from '../lib/messageDraft';
import { CLAUDE_READY, loadClaudeOk, readLocally, readWithClaude, saveClaudeOk, saveFound, undoSaved } from '../lib/readMessage';

/**
 * Termine aus einer Nachricht (Maria Arkadieff, 2026-12-29): aus WhatsApp, Telegram oder einem anderen Messenger
 * geteilt (Adresse `/aus-nachricht?text=…`, im Browser über das Teilen-Menü von Android) oder hier eingefügt.
 *
 * Ein Termin wird gleich gespeichert, mit „Bearbeiten“ und „Rückgängig“ (ihr Auftrag: „… den Termin speichern“).
 * Mehrere: erst die Frage „4 Termine aus dieser Nachricht importieren?“ mit „Alle“ und „Einzeln“ (Maria, 22:16).
 * Erst liest das Telefon (lokal), darunter steht die Originalnachricht; passt es nicht, „Claude fragen“ (Maria, 22:42).
 */
export default function AusNachricht() {
  useLook();
  const goBack = useGoBack();
  const { loading, session } = useSession();
  // Web Share Target schickt `title`, `text` und `url` einzeln; WhatsApp legt alles in `text`
  const params = useLocalSearchParams<{ text?: string; title?: string; url?: string; audio?: string }>();
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  const shared = [params.title, params.text, params.url].filter((s) => typeof s === 'string' && s.trim()).join('\n');
  return (
    <SubScreen title="Aus einer Nachricht" navigation="close" onLeadingPress={goBack} column={DESKTOP_MENU_WIDTH}>
      <Read shared={shared} audio={params.audio} onDone={goBack} />
    </SubScreen>
  );
}

type Saved = Record<number, string | null>;
type Reader = 'local' | 'claude';

function Read({ shared, audio, onDone }: { shared: string; audio?: string; onDone: () => void }) {
  const router = useRouter();
  const [draft, setDraft] = useState(shared);
  // Sprachnachricht: Pfad aus dem Teilen-Menü (iPhone) oder im Browser gewählte Datei (Maria, 2026-12-30)
  const [voice, setVoice] = useState<string | Blob | null>(audio ?? null);
  const [fromVoice, setFromVoice] = useState(false);
  // Die gelesene Nachricht; steht unter dem Ergebnis, damit man vergleichen kann
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  // Vorschau „Das geht an Claude“ offen; beim ersten Mal steht die Einwilligung darin
  const [preview, setPreview] = useState<{ consent: boolean } | null>(null);
  const [found, setFound] = useState<(Found & { by: Reader }) | null>(null);
  // Index des Termins → id der gespeicherten Erinnerung; `null` heißt: zurückgenommen
  const [saved, setSaved] = useState<Saved>({});
  const { kiez } = useAccount();
  // Ort des Vorschlags als passender Treffer aus OpenStreetMap, nahe dem Standort oder Kiez („Kosmos“ → „Kosmos, …, Leipzig“)
  const [guessPlace, setGuessPlace] = useState<string | undefined>();
  const rawPlace = found?.guess?.place;
  useEffect(() => {
    setGuessPlace(undefined);
    if (!rawPlace) return;
    let live = true;
    placeNearby(rawPlace, kiez)
      .then((hit) => live && hit && setGuessPlace(hit))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [rawPlace, kiez]);
  // Index → von Hand geänderte Fassung; Index → Felder offen
  const [edited, setEdited] = useState<Record<number, FoundEvent>>({});
  const [editing, setEditing] = useState<Record<number, boolean>>({});
  const [storing, setStoring] = useState<number | null>(null);
  const guess = found?.guess ? { ...found.guess, ...(guessPlace ? { place: guessPlace } : {}) } : undefined;
  const [choice, setChoice] = useState<'all' | 'single' | null>(null);
  const ran = useRef(false);

  // Geteilter Text steht im Web in der Adresse (Share Target): sofort raus, sonst bliebe er im Verlauf des Browsers
  useEffect(() => {
    if (shared || audio) router.setParams({ text: undefined, title: undefined, url: undefined, audio: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Die Nachricht bleibt höchstens 15 Minuten auf der Seite (Datenschutz › Termine aus Nachrichten, Maria 2026-12-29)
  useEffect(() => {
    if (!message && !draft) return;
    const id = setTimeout(() => {
      setDraft('');
      setMessage('');
      setFound(null);
      setSaved({});
      setEdited({});
      setEditing({});
      setChoice(null);
      setPreview(null);
    }, MESSAGE_TTL_MS);
    return () => clearTimeout(id);
  }, [message, draft]);

  const openPreview = async () => setPreview({ consent: !(await loadClaudeOk()) });

  /**
   * Vor dem Speichern auf dem Gerät ergänzen (Maria Arkadieff, 2026-12-30): die Telefonnummer aus der Nachricht und
   * für einen Ort ohne Adresse einen passenden Treffer aus OpenStreetMap in der Nähe („Physiotherapie bei Dr. Weber“).
   * Gibt es keinen, oder antwortet die Ortssuche nicht binnen 2,5 Sekunden, bleibt der Ort, wie er in der Nachricht steht.
   */
  const withDetails = async (e: FoundEvent): Promise<FoundEvent> => {
    const phone = e.phone ?? phonesIn(e.text)[0];
    const query = placeQuery(e.place);
    const hit = query
      ? await Promise.race([placeNearby(query, kiez).catch(() => undefined), new Promise<undefined>((done) => setTimeout(() => done(undefined), 2500))])
      : undefined;
    return { ...e, ...(hit ? { place: hit } : {}), ...(phone ? { phone } : {}) };
  };

  const store = async (found: FoundEvent[], which: number[]) => {
    const events = [...found];
    await Promise.all(which.map(async (i) => (events[i] = await withDetails(found[i]))));
    const ids = await Promise.all(which.map((i) => saveFound(events[i]).catch(() => null)));
    setEdited((prev) => ({ ...prev, ...Object.fromEntries(which.map((i) => [i, events[i]])) }));
    setSaved((s) => ({ ...s, ...Object.fromEntries(which.map((i, n) => [i, ids[n]])) }));
    const failed = ids.filter((id) => !id).length;
    if (failed) Alert.alert(t('Hat nicht geklappt'), failed === 1 ? t('Ein Termin ist nicht gespeichert.') : t('{n} Termine sind nicht gespeichert.', { n: failed }));
  };

  /**
   * Aus den Feldern speichern: neu anlegen oder die schon gespeicherte Fassung ersetzen (die alte geht ganz weg,
   * wie bei „Rückgängig“). Klappt es nicht, bleiben die Felder offen.
   */
  const saveEdited = async (i: number, e: FoundEvent) => {
    setStoring(i);
    const old = saved[i];
    const id = await saveFound({ ...e, phone: e.phone ?? phonesIn(e.text)[0] }).catch(() => null);
    if (id && old) await undoSaved(old);
    setStoring(null);
    if (!id) return Alert.alert(t('Hat nicht geklappt'), t('Ein Termin ist nicht gespeichert.'));
    setSaved((prev) => ({ ...prev, [i]: id }));
    setEdited((prev) => ({ ...prev, [i]: e }));
    setEditing((prev) => ({ ...prev, [i]: false }));
  };

  /**
   * Kein Termin gefunden: gleich das Formular, vorbelegt mit einer Erinnerung „{Name}?“ ohne Tag und der Nachricht
   * als Beschreibung (Maria, 2026-12-29, 23:04). Der Name kommt aus der Kopfzeile, sonst bleibt der Titel leer.
   * Mit Vorschlag (Uhrzeit ohne Tag) übernimmt das Formular dessen Tag, Uhrzeit und Ort.
   */
  const toForm = (text: string, from?: FoundEvent) => {
    const name = senderOf(text);
    if (from) {
      const { text: _text, title, ...when } = from;
      setMessageDraft({ want: title, ...when, description: text.trim(), nothingFound: true });
    } else setMessageDraft({ want: name ? t('{name}?', { name }) : '', description: text.trim(), nothingFound: true });
    router.replace('/neu?aus=nachricht');
  };

  /** Erst immer lokal (Maria, 2026-12-29, 22:42); Claude nur auf Wunsch, wenn das Ergebnis nicht passt */
  const read = async (text: string, by: Reader, send?: Outgoing) => {
    if (!text.trim()) return;
    setBusy(true);
    // Mit „An Claude schicken“ eingewilligt, auch wenn die Antwort danach scheitert
    if (send) void saveClaudeOk();
    try {
      const result = by === 'claude' && send ? await readWithClaude(text, send) : await readLocally(text);
      if (by === 'claude') setPreview(null);
      // Claude ersetzt das lokale Ergebnis: Was davon gespeichert ist, kommt wieder raus
      const before = Object.values(saved).filter((id): id is string => !!id);
      if (by === 'claude' && before.length) await Promise.all(before.map((id) => undoSaved(id)));
      setMessage(text);
      setSaved({});
      setEdited({});
      setEditing({});
      setChoice(null);
      // Nichts gefunden und Claude (noch) nicht da: gleich ins Formular
      // Mit Vorschlag zeigt die Seite ihn zum Bestätigen; findet auch Claude nichts, nimmt das Formular den lokalen Vorschlag
      if (!result.events.length && !result.past && !result.guess && (by === 'claude' || !CLAUDE_READY)) return toForm(text, guess);
      setFound({ ...result, by });
      // Ein vollständiger Termin: gleich speichern; fehlt etwas, sind die Felder gleich offen (Maria, 2026-12-30)
      if (result.events.length === 1 && complete(result.events[0])) await store(result.events, [0]);
    } catch (e) {
      Alert.alert(t('Hat nicht geklappt'), errorText(e));
    } finally {
      setBusy(false);
    }
  };

  // Geteilt: gleich lesen
  useEffect(() => {
    if (ran.current || !shared.trim()) return;
    ran.current = true;
    void read(shared, 'local');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const undo = async (i: number) => {
    const id = saved[i];
    if (!id) return;
    if (!(await undoSaved(id))) return Alert.alert(t('Hat nicht geklappt'), t('Der Termin ist noch in Deinem Kalender.'));
    setSaved((s) => ({ ...s, [i]: null }));
  };

  if (!found && voice) {
    return (
      <VoiceReader
        source={voice}
        onText={(heard) => {
          setVoice(null);
          setFromVoice(true);
          setDraft(heard);
          void read(heard, 'local');
        }}
        onCancel={() => setVoice(null)}
      />
    );
  }

  if (!found) {
    return (
      <View style={styles.all}>
        <TextField label="Nachricht" placeholder="Hier die Nachricht einfügen" value={draft} onChangeText={setDraft} multiline autoFocus={!shared} />
        <Button label="Termine übernehmen" busy={busy} disabled={!draft.trim()} onPress={() => void read(draft, 'local')} />
        {Platform.OS === 'web' && voiceSupported ? <Button label="Sprachnachricht wählen" variant="secondary" disabled={busy} onPress={() => pickVoiceFile(setVoice)} /> : null}
      </View>
    );
  }

  const events = found.events;
  // Ohne Termin, aber mit Vorschlag (Uhrzeit ohne Tag): der Vorschlag wie ein Termin
  const items = events.length ? events : guess ? [guess] : [];
  const many = events.length > 1;
  const savedCount = Object.values(saved).filter(Boolean).length;
  const askLabel = CLAUDE_READY && found.by === 'local' ? 'Mit Claude probieren' : null;
  const single = items.length === 1 ? (edited[0] ?? items[0]) : undefined;
  // Felder offen: von Hand geöffnet, oder es fehlt etwas und der Termin ist noch nicht gespeichert
  const open = (i: number) => editing[i] || (!(i in saved) && !(events.length && complete(items[i])) && (!many || choice === 'single'));
  // Ein erkannter Termin, dem etwas fehlt: oben steht, was
  const missing = events.length === 1 && single && open(0) && !editing[0] ? missingOf(single) : [];

  return (
    <View style={styles.all}>
      <View style={styles.chat}>
        {events.length === 0 && !(guess && 0 in saved) ? (
          <Notice message={found.past ? t('Der Termin in dieser Nachricht ist schon vorbei.') : guess ? t('Das System konnte in diesem Text keinen Tag erkennen. Vorschlag:') : found.by === 'claude' ? t('Auch Claude konnte in diesem Text keinen Termin erkennen.') : t('Das System konnte in diesem Text keinen Termin erkennen.')} />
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
        ) : missing.length ? (
          missing.map((m) => <Notice key={m} message={m === 'place' ? t('Das System konnte in diesem Text keinen Ort erkennen.') : t('Das System konnte in diesem Text nicht erkennen, worum es geht.')} />)
        ) : (
          <Notice message={saved[0] ? t('Gespeichert in Deinem Kalender.') : saved[0] === null ? t('Der Termin ist nicht mehr in Deinem Kalender.') : t('Der Termin wird gespeichert …')} />
        )}
        {found.past && events.length ? <Notice message={found.past === 1 ? t('Ein Termin ist schon vorbei und fehlt hier.') : t('{n} Termine sind schon vorbei und fehlen hier.', { n: found.past })} /> : null}
      </View>

      {items.length ? (
        <View>
          {items.map((item, i) => {
            const e = edited[i] ?? item;
            const key = `${found.by}-${item.onDate}-${item.atTime ?? ''}-${i}`;
            // Felder direkt auf der Seite (Maria, 2026-12-30: „ich sollte direkt hier den Termin bearbeiten können“)
            return open(i) ? (
              <View key={key} style={styles.card}>
                <EventEditor
                  event={e}
                  resolvedPlace={!events.length && !(i in edited) ? guessPlace : undefined}
                  busy={storing === i}
                  onSave={(next) => void saveEdited(i, next)}
                  onCancel={editing[i] ? () => setEditing((prev) => ({ ...prev, [i]: false })) : undefined}
                />
              </View>
            ) : (
              <FoundCard
                key={key}
                event={e}
                state={i in saved ? (saved[i] ? 'saved' : 'undone') : many && choice === 'single' ? 'ask' : 'open'}
                onSave={() => void store(items, [i])}
                onEdit={() => setEditing((prev) => ({ ...prev, [i]: true }))}
                onUndo={() => void undo(i)}
              />
            );
          })}
        </View>
      ) : null}

      {/* Die Originalnachricht direkt darunter, zum Vergleichen (Maria, 2026-12-29, 22:42). Mit offener Vorschau steht
          dort die Nachricht, wie sie an Claude geht. */}
      {preview ? (
        <ClaudePreview message={message} askConsent={preview.consent} busy={busy} onSend={(send) => void read(message, 'claude', send)} onCancel={() => setPreview(null)} />
      ) : (
        <View style={styles.original}>
          <Text style={styles.label}>{fromVoice ? t('Sprachnachricht, aufgeschrieben') : t('Originalnachricht')}</Text>
          <Text style={styles.message}>{message}</Text>
        </View>
      )}

      <View style={styles.reply}>
        {askLabel && !preview ? <ChatReply label={askLabel} sent={busy} onPress={() => void openPreview()} /> : null}
        {events.length === 0 && !found.past && !savedCount && !preview ? <ChatReply label="Selbst eintragen" sent={false} onPress={() => toForm(message, guess)} /> : null}
      </View>

      {savedCount && !preview ? <Button label="Fertig" onPress={onDone} /> : null}
    </View>
  );
}

/** Im Browser: Sprachnachricht vom Gerät wählen (aus WhatsApp Web „Herunterladen“ oder aus dem Download-Ordner) */
function pickVoiceFile(onFile: (file: Blob) => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'audio/*,.opus,.ogg,.oga,.m4a';
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) onFile(file);
  };
  input.click();
}

function FoundCard({ event: e, state, onSave, onEdit, onUndo }: { event: FoundEvent; state: 'open' | 'ask' | 'saved' | 'undone'; onSave: () => void; onEdit: () => void; onUndo: () => void }) {
  return (
    <View style={[styles.card, state === 'undone' && styles.cardUndone]}>
      <Text style={styles.title}>{e.title}</Text>
      <Text style={styles.when}>{capitalize(whenText(e))}</Text>
      {e.place || e.link || e.phone ? <ReminderExtrasRow place={e.place} phone={e.phone} link={e.link} ink={color.text.secondary} /> : null}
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
    original: { gap: space[4] },
    label: { ...text.small, color: color.text.secondary },
    message: { ...text.body, color: color.text.primary },
    card: { gap: space[4], paddingVertical: space[16], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line.hairline },
    cardUndone: { opacity: 0.5 },
    title: { ...text.bodyStrong, color: color.text.primary },
    when: { ...text.body, color: color.text.secondary },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8], marginTop: space[8] },
  }),
);
