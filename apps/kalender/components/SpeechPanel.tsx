import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, SvgXml } from 'react-native-svg';

import { CHAT_GAP_CHANGE, CHAT_GAP_SAME, ChatReply, Notice, SaidBubble, SystemAvatar } from '@kiezcoins/ui/components/Content';
import { phXml } from '@kiezcoins/ui/components/icons/phosphor';
import { GearsLoader, SMALL_GEARS } from '@kiezcoins/ui/components/GearsLoader';
import { useKeyboardHeight } from '@kiezcoins/ui/components/Keyboard';
import { FieldScrollView } from '@kiezcoins/ui/components/Nudge';
import { t } from '@kiezcoins/sprache/texts';
import { Text } from '@kiezcoins/ui/components/T';
import { dragPan } from '@kiezcoins/ui/lib/dragPan';
import { useLook } from '@kiezcoins/ui/theme/look';
import { color, groundStyle, radius, space, stroke, text, themed } from '@kiezcoins/ui/theme/tokens';

import type { FoundEvent } from '@kiezcoins/daten/data/messageEvents';
import { capitalize } from '@kiezcoins/daten/data/reminderDates';
import { whenText } from '@kiezcoins/daten/data/reminderText';
import { ReminderExtrasRow } from '@kiezcoins/routine/ReminderExtras';

import { ASK_TEXT, MODEL_SIZE } from '../lib/speech';
import { EventEditor } from './EventEditor';
import { CLAUDE_CONSENT } from '../lib/speechClaude';

/**
 * Was das Fenster gerade zeigt. Die Reihenfolge ist der Weg eines Satzes (Maria Arkadieff, 2026-12-29: „wenn Sachen
 * angekommen sind und verarbeitet werden, oder wenn ich auf Input warte, der noch übertragen wird“):
 * - `listening`: hört zu; der Pegel zeigt, dass der Ton ankommt, die Wörter erscheinen rechts, sobald sie erkannt sind
 * - `arriving`: Satz zu Ende, die letzten Wörter werden noch erkannt
 * - `working`: Satz angekommen (Blase gefärbt), die App sucht den Termin und ändert ihn
 * - `confirm`: Nachfrage, was verstanden wurde (Ja, Nein oder nochmal sprechen), erst dann ändert sich etwas
 * - `done`: Ergebnis, mit „Rückgängig“
 * - `unclear`: nichts oder nichts Passendes verstanden, mit „Nochmal sprechen“
 * - `ask`, `download`: Einschalten beim ersten Mal, der günstige Moment (die Person will gerade sprechen)
 * - `rest`: vor dem Sprechen nur Krabbe und Mikrofon, klein und ebenso verschiebbar (Maria Arkadieff, 2026-12-29: „Da
 *   müsste einfach die Krabbe und das Zeichen für sprechen sein“). Antippen startet.
 */
export type SpeechView =
  | { step: 'rest' }
  | { step: 'ask' }
  | { step: 'download'; share: number }
  | { step: 'listening'; said: string; levels: number[] }
  | { step: 'arriving'; said: string; since: number }
  | { step: 'working'; said: string }
  /**
   * `event`: neuer Termin, als Karte wie bei „Termin aus Nachricht“, mit „Bearbeiten“ zum direkten Ergänzen (Maria
   * Arkadieff, 2026-12-30: „Ich müsste hier direkt ergänzen können?“). `editing`: die Felder sind offen.
   */
  | { step: 'confirm'; said: string; question: string; yes: string; event?: FoundEvent; editing?: boolean }
  | { step: 'done'; said: string; result: string }
  /** `claude`: auf dem Gerät offen geblieben, das Fenster bietet Claude an; `consent`: noch nicht zugestimmt, Einwilligungstext zeigen */
  | { step: 'unclear'; said: string; why: string; details?: string; claude?: boolean; consent?: boolean };

/** So viele Striche hat der Pegel, der jüngste rechts */
export const LEVEL_BARS = 7;

/**
 * Sprechen als schwebendes Fenster über dem Kalender (Maria Arkadieff, 2026-12-29: „wenn Sprechen auf einer getrennten
 * Seite stattfindet, dann macht es keinen Sinn … schwebendes Bauteil, ein bisschen größer und auf dem Bildschirm
 * verschiebbar, damit ich gleichzeitig sehen kann, was passiert“). Der Kalender bleibt dahinter sichtbar und bedienbar.
 *
 * Aufbau wie jede schwebende Konversation der App (`FloatingConversation` in KiezCoins): die App links (`Notice`), die
 * Person rechts, geschlossen wird über die letzte Antwort „Konversation schließen“, nicht über ein Kreuz. Verschieben an
 * der ganzen Fläche wie die schwebende Pille (`PillShell`), die Punkte oben links zeigen es an.
 */
export function SpeechPanel({
  view,
  bottom,
  onStart,
  onEnable,
  onCancel,
  onAgain,
  onFinish,
  onStopWaiting,
  onPlayBack,
  onConfirm,
  onEdit,
  onEdited,
  onClaude,
  onUndo,
  openLabel,
  onOpen,
  onClose,
  onCover,
}: {
  view: SpeechView;
  /** Abstand zum unteren Rand, über der Leiste mit „Neuer Termin“ */
  bottom: number;
  /** Antippen im Ruhezustand: zuhören oder, beim ersten Mal, einschalten */
  onStart: () => void;
  onEnable: () => void;
  onCancel: () => void;
  onAgain: () => void;
  /** Beim Zuhören: Satz ist fertig, ohne auf die Stille zu warten */
  onFinish: () => void;
  /** Beim Mitschreiben: nicht länger warten, nichts ändern */
  onStopWaiting: () => void;
  /** Nach einem Fehlschlag: die Aufnahme so anhören, wie das Sprachmodell sie bekam (nur auf dem Handy) */
  onPlayBack?: () => void;
  /** Antwort auf die Nachfrage: `true` ändert, `false` lässt alles, wie es ist */
  onConfirm: (yes: boolean) => void;
  /** Neuer Termin: Felder öffnen (true) oder wieder schließen */
  onEdit?: (open: boolean) => void;
  /** Neuer Termin: mit den ergänzten Feldern eintragen */
  onEdited?: (event: FoundEvent) => void;
  /** Den Satz von Claude auswerten lassen (beim ersten Mal zugleich die Zustimmung); fehlt, solange nichts anzubieten ist */
  onClaude?: () => void;
  /** Fehlt, solange die Änderung nicht zurückgenommen werden kann (Testfassung ändert noch nichts) */
  onUndo?: () => void;
  /** Nach dem Anlegen: „Termin im Kalender bearbeiten“ oder „Aufgabe …“, öffnet das Formular und schließt das Fenster */
  openLabel?: string;
  onOpen?: () => void;
  onClose: () => void;
  /**
   * Wie hoch über dem unteren Rand das Fenster gerade reicht, nach jedem Größenwechsel und Verschieben. Die Tagesliste
   * endet darüber, damit ihre letzte Zeile frei bleibt, auch beim Zuhören und mit langem Text (2026-12-30).
   */
  onCover?: (fromBottom: number) => void;
}) {
  useLook();
  const pos = useRef(new Animated.ValueXY()).current;
  const box = useRef<View>(null);
  const screen = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  // Felder offen: Ziehen aus, damit Wischen in den Feldern scrollt und Tippen nicht das Fenster verschiebt
  const editing = view.step === 'confirm' && !!view.editing;
  const still = useRef(editing);
  still.current = editing;
  // Nach dem Ziehen und beim Wechsel zwischen Pille und Fenster ganz auf den Bildschirm zurückschieben. Pille und
  // Fenster teilen die Verschiebung; eine nach links gezogene Pille schob das breite Fenster sonst rechts hinaus.
  const keepInside = () => {
    box.current?.measureInWindow((x, y, width, height) => {
      if (!width) return;
      const margin = space[12];
      const dx = x < margin ? margin - x : x + width > screen.width - margin ? Math.max(margin - x, screen.width - margin - (x + width)) : 0;
      const dy = y < margin * 4 ? margin * 4 - y : y + height > screen.height - margin ? screen.height - margin - (y + height) : 0;
      onCover?.(Math.max(0, screen.height - (y + dy)));
      if (!dx && !dy) return;
      pos.stopAnimation(({ x: px, y: py }) => {
        Animated.spring(pos, { toValue: { x: px + dx, y: py + dy }, useNativeDriver: false, bounciness: 4 }).start();
      });
    });
  };
  const inside = useRef(keepInside);
  inside.current = keepInside;
  const pan = useRef(
    dragPan({
      // Ab 4 Punkten Bewegung ist es Ziehen statt Tippen, wie bei der Pille
      onMoveShouldSetPanResponderCapture: (_e, g) => !still.current && Math.hypot(g.dx, g.dy) > 4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => pos.extractOffset(),
      onPanResponderMove: Animated.event([null, { dx: pos.x, dy: pos.y }], { useNativeDriver: false }),
      onPanResponderRelease: () => {
        pos.flattenOffset();
        inside.current();
      },
      onPanResponderTerminate: () => {
        pos.flattenOffset();
        inside.current();
      },
    }),
  ).current;

  const rows: ReactNode[] = [];
  const said = 'said' in view ? view.said : '';
  if (view.step === 'ask') {
    // Erster Satz von Maria Arkadieff (2026-12-29), der Rest nach Marias Wortlaut vom 2026-12-29 zu „Aus einer Nachricht“
    // („per Knopfdruck an unseren Claude-Account senden“), Fassung des Koordinators vom 2026-12-30 ohne Einwand von Maria.
    rows.push(<Notice key="frage" message={t(ASK_TEXT, { size: MODEL_SIZE })} />);
    rows.push(<Reply key="an" label="Sprache einschalten" onPress={onEnable} first />);
    rows.push(<Reply key="nicht" label="Nicht jetzt" onPress={onClose} />);
  } else if (view.step === 'download') {
    rows.push(
      <Notice key="laden" message={t('Die App lädt das Sprachmodell … {percent} %', { percent: Math.round(view.share * 100) })}>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.round(view.share * 100)}%` }]} />
        </View>
      </Notice>,
    );
    rows.push(<Reply key="abbrechen" label="Abbrechen" onPress={onCancel} first />);
  } else {
    // Die App spricht zuerst, darunter das Gesagte, darunter ihre Antwort: Frage und Antwort wie im Chat
    rows.push(
      <Notice key="zuhoeren" message={view.step === 'listening' ? 'Das Mikrofon ist an.' : 'Das Mikrofon ist aus.'} />,
    );
    if (said || view.step === 'listening') {
      rows.push(
        <View key="gesagt" style={styles.change}>
          {said ? <SaidBubble said={said} done={view.step !== 'listening' && view.step !== 'arriving'} /> : <Waiting />}
        </View>,
      );
    }
    if (view.step === 'listening') {
      // Beenden schickt das Gesagte zum Mitschreiben, Abbrechen verwirft es und ändert nichts
      rows.push(<Reply key="fertig" label="Aufnahme beenden" onPress={onFinish} first />);
      rows.push(<Reply key="abbrechen" label="Abbrechen" onPress={onClose} />);
    } else if (view.step === 'arriving') {
      rows.push(
        <View key="mit" style={styles.change}>
          <Arriving since={view.since} />
        </View>,
      );
      rows.push(<Reply key="abbrechen" label="Abbrechen" onPress={onStopWaiting} first />);
    } else if (view.step === 'working') {
      rows.push(
        <View key="arbeit" style={styles.change}>
          <Notice message="Angekommen. Das System sucht den Termin …" />
        </View>,
      );
    } else if (view.step === 'confirm') {
      const e = view.event;
      // Fehlt der Ort, sind die Felder gleich offen, und oben steht, warum: wie bei „Termin aus Nachricht“
      const noPlace = !!e && !!view.editing && !e.place;
      rows.push(
        <View key="frage" style={styles.change}>
          <Notice message={noPlace ? 'Das System konnte in diesem Satz keinen Ort erkennen.' : view.question} />
        </View>,
      );
      if (e && view.editing && onEdited) {
        // Höhe über der Tastatur, abzüglich Kopf und Blasen darüber; der Rest der Felder scrollt
        const room = Math.max(220, screen.height - keyboard - bottom - 300);
        rows.push(
          <FieldScrollView key="felder" style={[styles.change, styles.cardFrame, { maxHeight: room }]} contentContainerStyle={styles.cardInner} keyboardShouldPersistTaps="handled">
            <EventEditor event={e} onSave={onEdited} onCancel={noPlace ? undefined : () => onEdit?.(false)} />
          </FieldScrollView>,
        );
        // Ohne „Abbrechen“ in den Feldern: Nein und Nochmal sprechen wie sonst auch
        if (noPlace) {
          rows.push(<Reply key="nein" label="Nein, lieber nicht" onPress={() => onConfirm(false)} first />);
          rows.push(<Reply key="nochmal" label="Nochmal sprechen" onPress={onAgain} />);
        }
      } else {
        if (e) {
          rows.push(
            <View key="karte" style={[styles.change, styles.card]}>
              <Text style={styles.cardTitle}>{e.title}</Text>
              <Text style={styles.cardWhen}>{capitalize(whenText(e))}</Text>
              {e.place ? <ReminderExtrasRow place={e.place} ink={color.text.secondary} /> : null}
            </View>,
          );
        }
        rows.push(<Reply key="ja" label={view.yes} onPress={() => onConfirm(true)} first />);
        if (e && onEdit) rows.push(<Reply key="bearbeiten" label="Bearbeiten" onPress={() => onEdit(true)} />);
        rows.push(<Reply key="nein" label="Nein, lieber nicht" onPress={() => onConfirm(false)} />);
      // Falsch verstanden: gleich neu sagen, nichts ist geändert
        rows.push(<Reply key="nochmal" label="Nochmal sprechen" onPress={onAgain} />);
      }
    } else if (view.step === 'done') {
      rows.push(
        <View key="fertig" style={styles.change}>
          <Notice message={view.result} />
        </View>,
      );
      if (onUndo) rows.push(<Reply key="zurueck" label="Rückgängig" onPress={onUndo} first />);
      if (openLabel && onOpen) rows.push(<Reply key="bearbeiten" label={openLabel} onPress={onOpen} first={!onUndo} />);
      rows.push(<Reply key="schliessen" label="Konversation schließen" onPress={onClose} first={!onUndo && !openLabel} />);
    } else if (view.step === 'unclear') {
      rows.push(
        <View key="unklar" style={styles.change}>
          <Notice message={view.why} />
        </View>,
      );
      // Messwerte der Aufnahme, klein darunter: ein Foto davon zeigt, ob Ton ankam
      if (view.details) rows.push(<Text key="werte" style={styles.details}>{view.details}</Text>);
      // Jedes Mal ein Knopf, wenn ein Satz auf dem Gerät offen blieb; der Einwilligungstext nur bis zur ersten Zustimmung
      if (onClaude) {
        if (view.consent) {
          rows.push(
            <View key="claude" style={styles.change}>
              <Notice message={CLAUDE_CONSENT} />
            </View>,
          );
        }
        rows.push(<Reply key="mit-claude" label="Von Claude auswerten lassen" onPress={onClaude} first />);
      }
      rows.push(<Reply key="nochmal" label="Nochmal sprechen" onPress={onAgain} first={!onClaude} />);
      if (onPlayBack) rows.push(<Reply key="anhoeren" label="Aufnahme anhören" onPress={onPlayBack} />);
      rows.push(<Reply key="schliessen" label="Konversation schließen" onPress={onClose} />);
    }
  }

  if (view.step === 'rest') {
    return (
      <View style={[styles.wrap, styles.wrapRest, { bottom }]} pointerEvents="box-none">
        <Animated.View ref={box} onLayout={keepInside} style={[styles.rest, { transform: pos.getTranslateTransform() }]} {...pan.panHandlers}>
          <Grip />
          <Pressable onPress={onStart} accessibilityRole="button" accessibilityLabel="Sprechen" style={({ pressed }) => [styles.restBody, pressed && styles.pressed]}>
            <SystemAvatar />
            <SvgXml xml={phXml('microphone', color.text.primary)} width={24} height={24} />
          </Pressable>
        </Animated.View>
      </View>
    );
  }

  return (
    <View style={[styles.wrap, { bottom: bottom + keyboard }]} pointerEvents="box-none">
      <Animated.View ref={box} onLayout={keepInside} style={[styles.panel, { transform: pos.getTranslateTransform() }]} {...pan.panHandlers}>
        <View style={styles.head} accessibilityHint="Ziehen verschiebt das Fenster">
          <Grip />
          <Text style={styles.title}>Sprechen</Text>
          {/* Immer an derselben Stelle oben rechts, was gerade läuft: Pegel beim Zuhören, Punkte beim Mitschreiben,
              Zahnrad beim Verarbeiten. So sieht man es mit einem Blick, auch wenn die Blasen darunter wechseln. */}
          <View style={styles.state}>
            {view.step === 'listening' ? (
              <Level levels={view.levels} />
            ) : view.step === 'arriving' ? (
              <Dots ink={color.text.primary} />
            ) : view.step === 'working' || view.step === 'download' ? (
              <GearsLoader size={20} only={SMALL_GEARS} tint={color.text.primary} />
            ) : null}
          </View>
        </View>
        {rows}
      </Animated.View>
    </View>
  );
}

/** Punkte zum Verschieben, wie an der schwebenden Pille */
function Grip() {
  return (
    <Svg width={10} height={16}>
      {[2, 8].flatMap((x) => [2, 8, 14].map((y) => <Circle key={`${x}${y}`} cx={x} cy={y} r={1.4} fill={color.text.secondary} />))}
    </Svg>
  );
}

/** Antwort der Person zum Antippen; die erste mit Abstand wie beim Wechsel der Seite */
function Reply({ label, onPress, first }: { label: string; onPress: () => void; first?: boolean }) {
  return (
    <View style={first ? styles.change : styles.same}>
      <ChatReply label={label} sent={false} onPress={onPress} />
    </View>
  );
}

/**
 * Pegel: senkrechte Striche, jeder ein Zehntel Sekunde, der jüngste rechts. Bewegen sie sich, kommt der Ton an; stehen
 * sie flach, hört das Mikrofon nichts.
 */
function Level({ levels }: { levels: number[] }) {
  const bars = [...Array(Math.max(0, LEVEL_BARS - levels.length)).fill(0), ...levels.slice(-LEVEL_BARS)] as number[];
  return (
    <View style={styles.level} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {bars.map((v, i) => (
        <View key={i} style={[styles.bar, { height: 3 + Math.min(1, v * 8) * 15 }]} />
      ))}
    </View>
  );
}

/**
 * Wartezeile beim Mitschreiben mit Sekunden, damit man sieht, dass es weiterläuft. Das große Sprachmodell braucht
 * auf älteren iPhones für einen Satz deutlich länger als auf neuen, beim ersten Mal kommt das Laden dazu.
 */
function Arriving({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const seconds = Math.max(0, Math.round((now - since) / 1000));
  return (
    <Notice
      message={
        seconds < 5
          ? 'Das System schreibt Deinen Satz auf …'
          : t('Das System schreibt Deinen Satz auf … {seconds} s', { seconds })
      }
    />
  );
}

/** Platzhalter rechts, bis das erste Wort erkannt ist: drei Punkte wie beim Schreiben im Chat */
function Waiting() {
  return (
    <View style={styles.waiting}>
      <Dots ink={color.text.secondary} />
    </View>
  );
}

function Dots({ ink }: { ink: string }) {
  const phase = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(phase, { toValue: 3, duration: 1200, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [phase]);
  return (
    <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={[styles.dot, { backgroundColor: ink, opacity: phase.interpolate({ inputRange: [0, i, i + 0.5, i + 1, 3], outputRange: [0.3, 0.3, 1, 0.3, 0.3], extrapolate: 'clamp' }) }]}
        />
      ))}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    // Über die volle Breite gelegt, das Fenster selbst mittig und höchstens so breit wie eine Konversation am Desktop
    wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: space[12], zIndex: 20 },
    // Eigene Fläche mit Schatten wie ein schwebendes Menü (FloatingMenu), damit der Kalender dahinter sichtbar bleibt
    // und das Fenster sich trotzdem abhebt
    panel: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: color.bg.screen,
      ...groundStyle,
      borderRadius: radius.xl,
      borderWidth: stroke.ultraThin,
      borderColor: color.line.hairline,
      paddingTop: space[8],
      paddingBottom: space[16],
      paddingHorizontal: space[16],
      elevation: 24,
      shadowColor: color.shade.black,
      shadowOpacity: 0.18,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      cursor: 'grab',
    } as object,
    // Ruhezustand rechts über dem Knopf „Neuer Termin“, so klein wie Krabbe und Mikrofon mit Rand
    wrapRest: { alignItems: 'flex-end', paddingHorizontal: space[16] },
    rest: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[8],
      paddingLeft: space[12],
      backgroundColor: color.bg.screen,
      ...groundStyle,
      borderRadius: radius.full,
      borderWidth: stroke.ultraThin,
      borderColor: color.line.hairline,
      elevation: 24,
      shadowColor: color.shade.black,
      shadowOpacity: 0.18,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      cursor: 'grab',
    } as object,
    restBody: { flexDirection: 'row', alignItems: 'center', gap: space[8], paddingVertical: space[8], paddingRight: space[16] },
    pressed: { opacity: 0.6 },
    head: { flexDirection: 'row', alignItems: 'center', gap: space[8], paddingBottom: space[12] },
    title: { ...text.small, color: color.text.secondary },
    card: { gap: space[4], paddingVertical: space[12], borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.line.hairline },
    // Felder: Linien an der Rollfläche, Abstand im Inhalt, damit die Beschriftung beim Rollen nicht an der Linie klebt
    cardFrame: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.line.hairline },
    cardInner: { paddingVertical: space[16] },
    cardTitle: { ...text.bodyStrong, color: color.text.primary },
    cardWhen: { ...text.body, color: color.text.secondary },
    details: { ...text.small, color: color.text.secondary, marginTop: space[8] },
    change: { marginTop: CHAT_GAP_CHANGE },
    same: { marginTop: CHAT_GAP_SAME },
    state: { flex: 1, alignItems: 'flex-end', justifyContent: 'center', height: 20 },
    level: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 18 },
    bar: { width: 3, borderRadius: 1.5, backgroundColor: color.text.primary },
    dots: { flexDirection: 'row', gap: 5, alignItems: 'center', height: 18 },
    dot: { width: 6, height: 6, borderRadius: 3 },
    waiting: { alignSelf: 'flex-end', paddingVertical: space[8], paddingHorizontal: space[16] },
    track: { height: 4, borderRadius: 2, backgroundColor: color.line.hairline, marginTop: space[8], overflow: 'hidden' },
    fill: { height: 4, backgroundColor: color.system.text },
  }),
);
