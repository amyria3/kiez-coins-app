import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useGlobalSearchParams } from 'expo-router';

import { errorText } from '@kiezcoins/daten/lib/errors';
import type { FoundEvent } from '@kiezcoins/daten/data/messageEvents';
import type { CalendarEvent } from '@kiezcoins/daten/data/calendar';
import {
  archiveReminder,
  createReminder,
  eraseReminder,
  markReminderDone,
  moveReminder,
  restoreReminder,
  restoreReminderWhen,
  undoReminderDone,
  type Reminder,
} from '@kiezcoins/daten/data/reminders';
import { t } from '@kiezcoins/sprache/texts';
import { dayName, whenText } from '@kiezcoins/daten/data/reminderText';
import { EXAMPLE, correctionIn, inTurn, localInterpreter, type Candidate, type Intent, type Interpreter, type LastChange } from '../lib/speechIntent';
import { SPEECH_CLAUDE_READY, interpretWithClaude, loadSpeechClaudeOk, saveSpeechClaudeOk } from '../lib/speechClaude';
import { onDeviceInterpreter } from '../modules/on-device-model';
import { Cancelled, cancelEnable, enableSpeech, level, newConversation, recognize, speechOn, speechSupported, stopRecognizing, to16kHz, louder, warmUp, withoutNoise } from '../lib/speech';
import { MicrophoneDenied, useMicrophone } from '../lib/microphone';
import { canPlayBack, forgetRecording, playBack } from '../lib/playback';
import { runningUpdate } from '../lib/updateTime';
import { SPEECH_LEVEL, sentenceDone } from '../lib/speechAudio';
import { LEVEL_BARS, SpeechPanel, type SpeechView } from './SpeechPanel';

/**
 * Platz, den das kleine Fenster über „Neuer Termin“ braucht (Krabbe und Mikrofon samt Abstand). Die Liste darunter
 * bekommt ihn unten dazu, damit der letzte Eintrag nie dauerhaft verdeckt ist.
 */
export const SPEECH_DOCK_ROOM = speechSupported ? 56 : 0;

/** So oft werden während des Zuhörens die bisher gesagten Wörter erkannt, damit sie im Fenster mitlaufen */
const LIVE_EVERY_MS = 2000;
// Länger als das wartet niemand auf das Mitschreiben eines Satzes
const ARRIVING_LIMIT_MS = 90_000;
/** Ein Strich des Pegels */
const LEVEL_STEP_MS = 100;
// So lange darf das Mikrofon schweigen, bevor die App sagt, dass kein Ton ankommt (ein echtes Mikrofon rauscht immer etwas)
const SILENT_MIC_MS = 4000;
// Wenn gar kein Ton ankam: kein Rat zum Lauter-Sprechen, denn daran lag es nicht
const NO_SOUND = 'Vom Mikrofon kam kein Ton an. Im Kalender ist nichts geändert. Versuch es bitte noch einmal.';

/**
 * Sprechen im Kalender (Testfassung, Maria Arkadieff, 2026-12-29): das schwebende Fenster über dem Tag samt Zuhören und
 * Erkennen auf dem Handy. In Ruhe nur Krabbe und Mikrofon; Antippen hört sofort zu oder fragt beim ersten Mal, ob die
 * Sprache eingeschaltet werden soll (der günstige Moment, nie ein Hinweis von selbst). Der Link
 * `kiezcoinscalendar://sprechen` (Siri, Aktionstaste) öffnet den Tag mit `?sprechen=1` und startet ebenso.
 *
 * Gedeutet wird auf dem Handy mit festen Sätzen (`lib/speechIntent.ts`): verschieben, anlegen, absagen, abhaken. Vor
 * dem Absagen fragt das Fenster nach, jede Änderung lässt sich zurücknehmen, der Kalender dahinter lädt sofort neu. Was
 * gesagt wurde, verlässt das Handy als Ton nie. Als Text geht der erkannte Satz nur an Claude, wenn die Person
 * „Von Claude auswerten lassen“ antippt (Einwilligungstext seit 2026-12-30, `ASK_TEXT` in lib/speech.ts). Gespeichert
 * wird nur die Änderung am Termin, wie bei jedem Termin.
 */
/**
 * Deutung: erst die festen Sätze, was dort offen bleibt, Apples Modell auf dem Gerät (neuere iPhones, sonst nichts).
 * Beides bleibt auf dem Handy. Bleibt der Satz auch dort offen, deutet ihn Claude, aber nur nach einmaliger Zustimmung
 * der Person (`understand`, lib/speechClaude.ts).
 */
const interpret: Interpreter = inTurn(localInterpreter, onDeviceInterpreter);

/** Was der Kalender gerade zeigt, als mögliche Ziele eines Satzes */
function candidatesOf(entries: Reminder[], events: CalendarEvent[]): Candidate[] {
  return [
    ...entries.map((r) => ({
      id: r.id,
      title: r.want,
      onDate: r.onDate,
      atTime: r.atTime,
      untilTime: r.untilTime,
      repeating: !r.onDate && !!(r.perWeek || r.weekdays?.length),
    })),
    ...events.map((e) => ({ id: e.id, title: e.title, readOnly: true })),
  ];
}


/**
 * `hidden`: Solange die Krabbe etwas anderes fragt (z. B. nach Mitteilungen), steht sie nicht zweimal auf dem Bildschirm.
 * Ein laufendes Gespräch bleibt stehen, nur der Ruhezustand weicht.
 */
export function SpeechDock({
  bottom,
  hidden = false,
  entries,
  events,
  onChanged,
  onOpenEntry,
  onCover,
}: {
  bottom: number;
  hidden?: boolean;
  /** Wie hoch über dem unteren Rand Krabbe oder Fenster reichen; 0, solange nichts steht (`SpeechPanel`) */
  onCover?: (fromBottom: number) => void;
  /** Eigene Einträge und Termine aus verbundenen Kalendern, wie der Tag sie geladen hat */
  entries: Reminder[];
  events: CalendarEvent[];
  /** Nach jeder Änderung: Kalender neu laden, damit sie dahinter sofort zu sehen ist */
  onChanged: () => void;
  /** Eigenen Eintrag im Formular des Kalenders öffnen (am Desktop rechts, am Handy eigene Seite) */
  onOpenEntry?: (id: string) => void;
}) {
  const [view, setView] = useState<SpeechView>({ step: 'rest' });
  const chunks = useRef<Float32Array[]>([]);
  const rate = useRef(16000);
  const times = useRef<{ started: number; spoke: number | null; loud: number | null }>({ started: 0, spoke: null, loud: null });
  const levels = useRef<number[]>([]);
  const peak = useRef(0);
  // Whisper erkennt immer nur einen Satz zugleich: jede Erkennung wartet auf die davor
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const live = useRef('');
  // Was beim Aufnehmen ankam, für die Zeile unter einem Fehlschlag: Damit reicht ein Foto, um zu sehen, woran es lag
  const sound = useRef({ channels: 1, loudest: 0 });
  const heardAudio = useRef<Float32Array | null>(null);
  // Zählt jeden fertigen Satz; ändert sich die Zahl, ist das Warten darauf abgebrochen
  const rounds = useRef(0);
  const listening = useRef(false);
  // Was „Rückgängig“ tut, und die Deutung, die noch auf das Ja wartet
  const undo = useRef<(() => Promise<boolean>) | null>(null);
  // Eben angelegt: „Termin im Kalender bearbeiten“ öffnet ihn im Formular
  const created = useRef<{ id: string; timed: boolean } | null>(null);
  const pending = useRef<{ said: string; intent: Exclude<Intent, { kind: 'unclear' }> } | null>(null);
  // Die letzte Änderung per Sprache und wie sie sich zurücknehmen lässt: für „Ups, das war falsch“ (30 Minuten)
  const lastChange = useRef<{ change: LastChange; undo: () => Promise<boolean> } | null>(null);
  const known = useRef<Reminder[]>(entries);
  known.current = entries;
  const shown = useRef<CalendarEvent[]>(events);
  shown.current = events;

  /** Pegel eines Stücks oder einer Messung: Anzeige, lautester Wert, Satzanfang und -ende */
  const heardLevel = (l: number) => {
    sound.current.loudest = Math.max(sound.current.loudest, l);
    peak.current = Math.max(peak.current, l);
    if (l >= SPEECH_LEVEL) {
      const now = Date.now();
      times.current.spoke ??= now;
      times.current.loud = now;
    }
  };

  const stream = useMicrophone(
    (s, sampleRate, channels) => {
      chunks.current.push(s);
      rate.current = sampleRate;
      sound.current.channels = channels;
      // Beim Weg über die Datei kommt der ganze Ton erst beim Stoppen; die Pegel liefen dann schon über die Messung
      if (listening.current) heardLevel(level(s));
    },
    heardLevel,
  );

  const inTurn = <T,>(job: () => Promise<T>): Promise<T> => {
    const next = queue.current.then(job, job);
    queue.current = next.catch(() => undefined);
    return next;
  };

  /**
   * Zeit im Satz: „auf morgen um 13:00“, nicht „auf Morgen“ (Test Maria Arkadieff, 2026-12-30). Nur „Heute“ und
   * „Morgen“ werden klein, „Do, 31.12.“ bleibt.
   */
  const inSentence = (when: { onDate: string; atTime: string | null; untilTime: string | null }) => {
    const text = whenText({ onDate: when.onDate, atTime: when.atTime ?? undefined, untilTime: when.untilTime ?? undefined });
    const day = dayName(when.onDate);
    return text.startsWith(day) && (day === t('Heute') || day === t('Morgen')) ? day.toLocaleLowerCase() + text.slice(day.length) : text;
  };

  /**
   * Zeigt, was verstanden wurde, und fragt nach, bevor sich etwas ändert (Maria Arkadieff, 2026-12-30: „habe ich das
   * richtig verstanden? Oder so eintragen oder so übernehmen … eine kleine Rückfrage, mit der ich sagen kann, ob das
   * so gestimmt hat“). Stimmt es nicht: „Nochmal sprechen“ oder „Nein, lieber nicht“.
   */
  const act = async (said: string, intent: Intent, details?: string, offerClaude = false, askConsent = false) => {
    undo.current = null;
    if (intent.kind === 'unclear') return setView({ step: 'unclear', said, why: intent.example ? `${t(intent.why, intent.vars)} ${t(EXAMPLE)}` : t(intent.why, intent.vars), details, claude: offerClaude, consent: offerClaude && askConsent });
    pending.current = { said, intent };
    if (intent.kind === 'cancel') return setView({ step: 'confirm', said, question: t('„{title}“ absagen? Der Termin steht dann durchgestrichen im Kalender.', { title: intent.title }), yes: 'Ja, absagen' });
    if (intent.kind === 'move') return setView({ step: 'confirm', said, question: t('„{title}“ verschieben auf {when}?', { title: intent.title, when: inSentence(intent) }), yes: 'Ja, verschieben' });
    if (intent.kind === 'create') {
      // Als Karte wie bei „Termin aus Nachricht“; fehlt der Ort, sind die Felder gleich offen (Maria Arkadieff, 2026-12-30)
      const event = { title: intent.title, onDate: intent.onDate, atTime: intent.atTime ?? undefined, untilTime: intent.untilTime ?? undefined, place: intent.place, text: said };
      return setView({ step: 'confirm', said, question: 'Neu im Kalender. Stimmt das?', yes: 'So eintragen', event, editing: !event.place });
    }
    if (intent.kind === 'undo') return setView({ step: 'confirm', said, question: t('Die letzte Änderung an „{title}“ zurücknehmen?', { title: intent.title }), yes: 'Ja, zurücknehmen' });
    return setView({ step: 'confirm', said, question: t('„{title}“ für heute abhaken?', { title: intent.title }), yes: 'Ja, abhaken' });
  };

  /** Führt aus, was nach dem Ja gilt */
  const run = async (said: string, intent: Exclude<Intent, { kind: 'unclear' }>) => {
    let ok = false;
    let result = '';
    let change: LastChange | null = null;
    created.current = null;
    if (intent.kind === 'undo') {
      const last = lastChange.current;
      lastChange.current = null;
      ok = !!last && (await last.undo());
      if (!ok) return setView({ step: 'unclear', said, why: 'Das Zurücknehmen hat nicht geklappt. Schau bitte im Kalender nach.' });
      onChanged();
      return setView({ step: 'done', said, result: t('Zurückgenommen. Im Kalender steht alles wie vorher.') });
    }
    if (intent.kind === 'cancel') {
      ok = await archiveReminder(intent.id, 'cancelled');
      if (!ok) return setView({ step: 'unclear', said, why: 'Das hat nicht geklappt, der Termin steht noch im Kalender.' });
      undo.current = () => restoreReminder(intent.id);
      change = { id: intent.id, title: intent.title, kind: 'cancel', at: Date.now() };
      result = t('„{title}“ ist abgesagt.', { title: intent.title });
    } else if (intent.kind === 'move') {
      const before = known.current.find((r) => r.id === intent.id);
      ok = await moveReminder(intent.id, intent.onDate, intent.atTime, intent.untilTime);
      undo.current = () => restoreReminderWhen(intent.id, before?.onDate ?? null, before?.atTime ?? null, before?.untilTime ?? null);
      change = { id: intent.id, title: intent.title, kind: 'move', before: { onDate: before?.onDate, atTime: before?.atTime }, after: { onDate: intent.onDate, atTime: intent.atTime }, at: Date.now() };
      result = t('„{title}“ ist verschoben auf {when}.', { title: intent.title, when: inSentence(intent) });
    } else if (intent.kind === 'create') {
      const id = await createReminder({ want: intent.title, onDate: intent.onDate, atTime: intent.atTime ?? undefined, untilTime: intent.untilTime ?? undefined, place: intent.place, required: true });
      ok = !!id;
      if (id) undo.current = () => eraseReminder(id);
      if (id) change = { id, title: intent.title, kind: 'create', after: { onDate: intent.onDate, atTime: intent.atTime }, at: Date.now() };
      if (id) created.current = { id, timed: !!intent.atTime };
      // Ort nur, wenn einer eingetragen ist; das Ende nennt inSentence nur, wenn es gesagt oder eingetragen wurde
      result = intent.place
        ? t('„{title}“ steht im Kalender: {when}, {place}.', { title: intent.title, when: inSentence(intent), place: intent.place })
        : t('„{title}“ steht im Kalender: {when}.', { title: intent.title, when: inSentence(intent) });
    } else if (intent.kind === 'done') {
      ok = !!(await markReminderDone(intent.id));
      undo.current = () => undoReminderDone(intent.id);
      change = { id: intent.id, title: intent.title, kind: 'done', at: Date.now() };
      result = t('„{title}“ ist für heute abgehakt.', { title: intent.title });
    }
    if (!ok) {
      undo.current = null;
      return setView({ step: 'unclear', said, why: 'Das hat nicht geklappt, im Kalender ist nichts geändert. Versuch es gleich noch einmal.' });
    }
    lastChange.current = change && undo.current ? { change, undo: undo.current } : null;
    onChanged();
    setView({ step: 'done', said, result });
  };

  const confirm = async (yes: boolean) => {
    const wait = pending.current;
    pending.current = null;
    if (!wait) return;
    if (!yes) return setView({ step: 'done', said: wait.said, result: 'Gut, dann bleibt alles, wie es ist.' });
    await run(wait.said, wait.intent);
  };

  /** Neuer Termin: Felder auf oder zu, die Deutung wartet weiter auf das Ja */
  const editCreate = (open: boolean) => setView((v) => (v.step === 'confirm' && v.event ? { ...v, editing: open } : v));

  /** Neuer Termin mit den ergänzten Feldern: Speichern gilt als Ja */
  const saveEdited = async (e: FoundEvent) => {
    const wait = pending.current;
    pending.current = null;
    if (!wait) return;
    await run(wait.said, { kind: 'create', title: e.title, onDate: e.onDate, atTime: e.atTime ?? null, untilTime: e.atTime ? (e.untilTime ?? null) : null, place: e.place });
  };

  const takeBack = async () => {
    const back = undo.current;
    undo.current = null;
    lastChange.current = null;
    if (!back) return;
    created.current = null;
    const ok = await back();
    onChanged();
    setView((v) => ({ step: 'done', said: 'said' in v ? v.said : '', result: ok ? 'Zurückgenommen. Im Kalender steht alles wie vorher.' : 'Das Zurücknehmen hat nicht geklappt. Schau bitte im Kalender nach.' }));
  };

  /**
   * Was der Satz meint. „Rückgängig“ und „Das war falsch“ erkennt das Telefon selbst. Für Korrekturen mit neuer Angabe
   * und alles, was auf dem Gerät offen bleibt, bietet das Fenster jedes Mal den Knopf „Von Claude auswerten lassen“ an
   * (`offer`); von selbst geht nie ein Satz an Claude (Koordinator auf Marias Wortlaut „per Knopfdruck“, 2026-12-30).
   * Den Einwilligungstext zeigt es nur, solange die Person nicht zugestimmt hat (`consent`).
   */
  const understand = async (said: string): Promise<{ intent: Intent; offer: boolean; consent: boolean }> => {
    const now = new Date();
    const candidates = candidatesOf(known.current, shown.current);
    const last = lastChange.current?.change ?? null;
    const correction = correctionIn(said, last, now);
    if (correction && correction !== 'claude') return { intent: correction.undo, offer: false, consent: false };
    const local: Intent =
      correction === 'claude'
        ? { kind: 'unclear', why: 'Wie soll die letzte Änderung aussehen? Sag zum Beispiel „Rückgängig“ und dann den Satz noch einmal.', open: true }
        : await interpret(said, candidates, now);
    if (local.kind !== 'unclear' || !local.open || !SPEECH_CLAUDE_READY) return { intent: local, offer: false, consent: false };
    return { intent: local, offer: true, consent: !(await loadSpeechClaudeOk()) };
  };

  /** Knopf „Von Claude auswerten lassen“: beim ersten Mal gilt das Tippen als Zustimmung, dann den Satz deuten lassen */
  const askClaude = async () => {
    if (view.step !== 'unclear' || !view.said) return;
    const said = view.said;
    await saveSpeechClaudeOk();
    setView({ step: 'working', said });
    try {
      const intent = await interpretWithClaude(said, candidatesOf(known.current, shown.current), new Date(), lastChange.current?.change ?? null);
      await act(said, intent);
    } catch {
      setView({ step: 'unclear', said, why: 'Claude ist gerade nicht erreichbar. Im Kalender ist nichts geändert.' });
    }
  };

  const finish = useCallback(async () => {
    if (!listening.current) return;
    listening.current = false;
    // Vor dem Stoppen festhalten, ob das Mikrofon lief und was es geliefert hat
    const mic = { ...stream.stats(), listened: (Date.now() - times.current.started) / 1000 };
    const round = ++rounds.current;
    setView({ step: 'arriving', said: live.current, since: Date.now() });
    // Beim Weg über die Datei liest das Stoppen erst den Ton ein
    await stream.stop().catch(() => undefined);
    // Ein Zwischenergebnis, das noch rechnet, abbrechen: Der ganze Satz wird gleich ohnehin neu erkannt
    stopRecognizing();
    // Ältere iPhones brauchen für das große Modell lange. Nach dieser Zeit aufgeben statt endlos zu warten.
    const limit = setTimeout(() => {
      if (rounds.current !== round) return;
      rounds.current++;
      stopRecognizing();
      setView({ step: 'unclear', said: '', why: 'Das Mitschreiben dauert auf diesem Gerät zu lange. Im Kalender ist nichts geändert.' });
    }, ARRIVING_LIMIT_MS);
    try {
      const audio = louder(to16kHz(chunks.current, rate.current));
      chunks.current = [];
      // Für „Aufnahme anhören“ nach einem Fehlschlag; bleibt nur im Speicher der App
      heardAudio.current = audio;
      const began = Date.now();
      const heard = await inTurn(() => recognize(audio, true));
      clearTimeout(limit);
      // Abgebrochen oder aufgegeben: ein halbes Ergebnis nicht ausführen
      if (rounds.current !== round) return;
      const said = withoutNoise(heard.text);
      if (!said) {
        const details = t('Ton: {seconds} s, {rate} Hz, {channels} Kanal, lautester Pegel {loudest}. Mitschreiben: {took} s, Sprache „{language}“, Text „{raw}“. Mikrofon ({way}): {listened} s an, {pieces} Stücke, {bytes} Byte, Art {kind}, lief {running}. Update: {update}.', {
          seconds: (audio.length / 16000).toFixed(1),
          rate: rate.current,
          channels: sound.current.channels,
          loudest: sound.current.loudest.toFixed(3),
          took: ((Date.now() - began) / 1000).toFixed(1),
          language: heard.language,
          raw: heard.text.trim().slice(0, 40),
          way: t(mic.way),
          listened: mic.listened.toFixed(1),
          pieces: mic.pieces,
          bytes: mic.bytes,
          kind: mic.kind,
          running: mic.running ? t('ja') : t('nein'),
          update: runningUpdate(),
        });
        const silent = audio.length === 0;
        return setView({ step: 'unclear', said: '', why: silent ? NO_SOUND : 'Das System konnte keinen Satz erkennen. Sprich ruhig etwas lauter.', details });
      }
      setView({ step: 'working', said });
      const { intent, offer, consent } = await understand(said);
      // Auch wenn ein Satz ankam, aber unklar blieb: Länge des Tons zeigen, damit ein Foto sagt, ob zu wenig aufgenommen wurde
      await act(said, intent, t('Ton: {seconds} s, Weg {way}. Update: {update}.', { seconds: (audio.length / 16000).toFixed(1), way: t(mic.way), update: runningUpdate() }), offer, consent);
    } catch (error) {
      clearTimeout(limit);
      if (rounds.current !== round) return;
      setView({ step: 'unclear', said: live.current, why: errorText(error) });
    }
  }, [stream]);

  /** Warten auf das Mitschreiben abbrechen: nichts wird geändert */
  const stopWaiting = useCallback(() => {
    rounds.current++;
    stopRecognizing();
    setView({ step: 'rest' });
  }, []);

  const listen = useCallback(async () => {
    try {
      chunks.current = [];
      levels.current = [];
      live.current = '';
      sound.current = { channels: 1, loudest: 0 };
      times.current = { started: Date.now(), spoke: null, loud: null };
      newConversation();
      await stream.start();
      listening.current = true;
      setView({ step: 'listening', said: '', levels: [] });
      // Modell laden, während jemand spricht, damit das Erkennen gleich beginnt
      warmUp().catch(() => {});
    } catch (error) {
      setView({ step: 'unclear', said: '', why: error instanceof MicrophoneDenied ? error.message : errorText(error) });
    }
  }, [stream]);

  // Während des Zuhörens: Pegel je Zehntelsekunde, Satzende nach kurzer Stille, Wörter alle zwei Sekunden
  useEffect(() => {
    if (view.step !== 'listening') return;
    const tick = setInterval(() => {
      levels.current = [...levels.current, peak.current].slice(-LEVEL_BARS);
      peak.current = 0;
      const { started } = times.current;
      // Auch der Rückfall über die Datei bringt keinen Pegel: sofort sagen, statt auf das Satzende zu warten
      if (Date.now() - started > SILENT_MIC_MS && sound.current.loudest === 0) {
        clearInterval(tick);
        clearInterval(words);
        const mic = stream.stats();
        listening.current = false;
        stream.stop().catch(() => undefined);
        chunks.current = [];
        heardAudio.current = null;
        setView({
          step: 'unclear',
          said: '',
          why: NO_SOUND,
          details: t('Mikrofon ({way}): {seconds} s an, {pieces} Stücke, {bytes} Byte, Art {kind}, lief {running}. Update: {update}.', {
            way: t(mic.way),
            seconds: ((Date.now() - started) / 1000).toFixed(1),
            pieces: mic.pieces,
            bytes: mic.bytes,
            kind: mic.kind,
            running: mic.running ? t('ja') : t('nein'),
            update: runningUpdate(),
          }),
        });
        return;
      }
      if (sentenceDone(started, Date.now())) {
        clearInterval(tick);
        clearInterval(words);
        finish();
        return;
      }
      setView((v) => (v.step === 'listening' ? { ...v, levels: levels.current } : v));
    }, LEVEL_STEP_MS);
    let busy = false;
    const words = setInterval(() => {
      if (busy || !times.current.spoke) return;
      busy = true;
      const audio = louder(to16kHz(chunks.current, rate.current));
      inTurn(() => recognize(audio))
        .then((heard) => {
          if (!listening.current) return;
          live.current = withoutNoise(heard.text);
          setView((v) => (v.step === 'listening' ? { ...v, said: live.current } : v));
        })
        .catch(() => undefined)
        .finally(() => {
          busy = false;
        });
    }, LIVE_EVERY_MS);
    return () => {
      clearInterval(tick);
      clearInterval(words);
    };
    // Nur beim Wechsel in den Zustand „hört zu“
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.step === 'listening', finish]);

  const start = useCallback(() => {
    speechOn().then((on) => (on ? listen() : setView({ step: 'ask' })));
  }, [listen]);

  // Einstieg über den Link `kiezcoinscalendar://sprechen` (Siri, Aktionstaste): Tag mit `?sprechen=1`
  const { sprechen } = useGlobalSearchParams<{ sprechen?: string }>();
  useEffect(() => {
    if (!sprechen) return;
    router.setParams({ sprechen: undefined });
    start();
  }, [sprechen, start]);

  useEffect(
    () => () => {
      listening.current = false;
      stream.stop().catch(() => undefined);
      cancelEnable();
    },
    // Nur beim Verlassen
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const close = () => {
    listening.current = false;
    stream.stop().catch(() => undefined);
    // Ein Satz, der noch mitgeschrieben wird, soll das Fenster nicht wieder öffnen
    rounds.current++;
    stopRecognizing();
    // Die Aufnahme verschwindet mit dem Fenster
    heardAudio.current = null;
    forgetRecording();
    setView({ step: 'rest' });
  };

  const enable = async () => {
    setView({ step: 'download', share: 0 });
    try {
      await enableSpeech((share) => setView({ step: 'download', share }));
      await listen();
    } catch (error) {
      if (error instanceof Cancelled) return setView({ step: 'ask' });
      setView({ step: 'unclear', said: '', why: errorText(error) });
    }
  };

  const gone = !speechSupported || (hidden && view.step === 'rest');
  // Nichts steht mehr: Die Liste braucht den Platz nicht
  useEffect(() => {
    if (gone) onCover?.(0);
  }, [gone, onCover]);
  if (gone) return null;
  return (
    <SpeechPanel
      view={view}
      bottom={bottom}
      onCover={onCover}
      onStart={start}
      onEnable={enable}
      onCancel={() => {
        cancelEnable();
        setView({ step: 'ask' });
      }}
      onAgain={listen}
      onFinish={finish}
      onStopWaiting={stopWaiting}
      onPlayBack={view.step === 'unclear' && canPlayBack && heardAudio.current ? () => heardAudio.current && playBack(heardAudio.current) : undefined}
      onConfirm={confirm}
      onEdit={editCreate}
      onEdited={(e) => void saveEdited(e)}
      onClaude={view.step === 'unclear' && view.claude ? askClaude : undefined}
      onUndo={view.step === 'done' && undo.current ? takeBack : undefined}
      openLabel={view.step === 'done' && created.current && onOpenEntry ? (created.current.timed ? 'Termin im Kalender bearbeiten' : 'Aufgabe im Kalender bearbeiten') : undefined}
      onOpen={() => {
        const id = created.current?.id;
        if (!id || !onOpenEntry) return;
        close();
        onOpenEntry(id);
      }}
      onClose={close}
    />
  );
}
