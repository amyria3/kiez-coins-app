import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Animated, Easing, Platform, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';
import { SvgXml } from 'react-native-svg';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ActionBar } from '@kiezcoins/ui/components/ActionBar';
import { Button } from '@kiezcoins/ui/components/Button';
import { IconButton } from '@kiezcoins/ui/components/IconButton';

import { KaterCard } from '@kiezcoins/ui/components/Content';
import { KaterCircle } from '@kiezcoins/ui/components/icons/KaterCircle';
import { CheckOption, SwitchRow, TextField } from '@kiezcoins/ui/components/Form';
import { FieldScrollView, explain } from '@kiezcoins/ui/components/Nudge';
import { iconSvgs } from '@kiezcoins/ui/components/icons/svgs';
import { errorText, saveTourFeedback, type TourFeedbackChoice } from '../data/remote';
import { Text, withKarlaSpacing } from '@kiezcoins/ui/components/T';
import { DemoCue, DemoFocus, TourDemo } from '../components/tour/TourDemo';
import { setExtraShown, setPostsShown, setRoutineShown, useExtrasShown, useModes, usePostsShown, useRoutineShown } from '../data/features';
import { useFeature } from '../data/unlock';
import { useCrosspostAvailable } from '../data/crosspost';
import { useCalendarAvailable } from '../data/routine';
import { useStore } from '../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { TOUR_FEEDBACK_OTHER_MAX, TOUR_SEEN_KEY, tourFeedbackOptions, tourSteps as allTourSteps, type TourChoice, type TourStep } from '../data/tour';
import { useAppDimensions, usePageGutter } from '@kiezcoins/ui/theme/layout';
import { themed, color, radius, size, space, text, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { KeyboardArea } from '@kiezcoins/ui/components/Keyboard';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `tour` („Wie geht KiezCoins“): Beispiele zum Ausprobieren für die Hauptfunktionen (Daria, 22./31.10.2026).
 * Etwa 5 Minuten nach dem Anheuern fragt die App, ob sie die Tour zeigen soll (TourOffer), sonst über Dein Konto › Wie geht KiezCoins. `next`: Ziel danach.
 * Wischen oder „Weiter“ blättert. Videos stehen in data/tour.ts.
 * Das X oben links beendet die Tour auf jeder Seite, wie das X in der NavigationBar ein Modal schließt (Daria, 27.11.2026).
 * „Nächste Frage“ oben rechts blättert weiter, auch auf Seiten, die auf eine Aktion warten (Daria, 27.11.2026).
 */
export default function Tour() {
  useLook();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { width } = useAppDimensions();
  const gutter = usePageGutter();
  const pager = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  // Finger auf einer Karte zum Wischen (Routine): Solange blättert die Tour nicht
  const [locked, setLocked] = useState(false);
  // Seiten zu verborgenen Modi entfallen, z. B. „Gruppen“ bei verborgenem Modus Gruppe
  const modes = useModes();
  // Kalender und Schaufenster nur, wenn sie freigeschaltet sind; die Schalter am Schluss brauchen ein Konto
  const { currentUserId } = useStore();
  const available = {
    routine: useFeature('routine'),
    schaufenster: useFeature('schaufenster'),
    weiterposten: useCrosspostAvailable(),
    kalender: useCalendarAvailable(),
  };
  // Fragen vor Routine, Visitenkarte, Weiterposten und Kalender (Daria, 01.12.2026): Die Antwort steht hier und
  // zugleich im Konto (setExtraShown, setRoutineShown). „Nein“ blendet die Seite nach der Frage aus.
  const extrasShown = useExtrasShown();
  const routineShown = useRoutineShown();
  const [answers, setAnswers] = useState<Partial<Record<TourChoice, boolean>>>({});
  const extraOn = (e: TourChoice) => answers[e] ?? (e === 'routine' ? routineShown : extrasShown[e]);
  const tourSteps = allTourSteps.filter(
    (s) =>
      !s.hidden &&
      (!s.mode || modes.isVisible(s.mode)) &&
      (!s.feature || available[s.feature]) &&
      (s.kind !== 'features' || !!currentUserId) &&
      (s.kind === 'question' || !s.extra || extraOn(s.extra)),
  );
  // Schalter am Schluss (Daria, 2026-11-13): derselbe Stand wie unter Dein Konto › Funktionen
  const postsShown = usePostsShown();
  // Höhe des Blätterbereichs: Jede Seite füllt sie, damit die Fläche oben den Rest neben Titel und Text nimmt
  const [pagerH, setPagerH] = useState(0);
  const last = page === tourSteps.length - 1;
  const onFeedback = tourSteps[page]?.kind === 'feedback';

  // Letzte Seite: Wie fandest Du diese Erklärung? (Daria, 29.10.2026)
  const [choices, setChoices] = useState<TourFeedbackChoice[]>([]);
  const [other, setOther] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const answered = choices.length > 0 || !!other.trim();

  const finish = async () => {
    try {
      await AsyncStorage.setItem(TOUR_SEEN_KEY, '1');
    } catch {
      // dann kommt die Tour beim nächsten Mal noch einmal
    }
    if (next) router.replace(next as never);
    else if (router.canGoBack()) router.back();
    else router.replace('/feed');
  };

  const send = async () => {
    if (!answered || sending) return;
    // Auch mit Beispieldaten und ohne Konto (Daria, 29.10.2026): dann ohne Person gespeichert
    setSending(true);
    try {
      await saveTourFeedback(choices, other);
    } catch (error) {
      Alert.alert('Antwort nicht gesendet', errorText(error));
      return;
    } finally {
      setSending(false);
    }
    setSent(true);
  };

  const goTo = (i: number) => {
    pager.current?.scrollTo({ x: i * width, animated: true });
    setPage(i);
  };

  /** Schalter auf einer Frage (Daria, 01.12.2026: „interaktiv mit Switch“): sofort an oder aus, aus blendet die Seite danach aus */
  const answer = (e: TourChoice, yes: boolean) => {
    setAnswers((a) => ({ ...a, [e]: yes }));
    if (!currentUserId) return;
    if (e === 'routine') setRoutineShown(currentUserId, yes);
    else setExtraShown(currentUserId, e, yes);
  };

  // Im Browser blättern die Pfeiltasten vor und zurück; der Fokus bleibt auf „Weiter“ (Daria, 28.10.2026).
  // Escape beendet die Tour wie das X (Daria, 27.11.2026).
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      // Nicht beim Tippen im Feld „Anderes“
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight' && page < tourSteps.length - 1) goTo(page + 1);
      else if (e.key === 'ArrowLeft' && page > 0) goTo(page - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / Math.max(width, 1));
    if (i !== page) setPage(i);
  };

  const toggle = (key: TourFeedbackChoice) =>
    setChoices((all) => (all.includes(key) ? all.filter((k) => k !== key) : [...all, key]));

  // Zähler mittig zwischen Kreuz und „Nächste Frage“. Reicht der Platz dort nicht, etwa bei großer Systemschrift,
  // steht er in einer eigenen Zeile darunter, statt unter dem Knopf zu liegen (2026-12-24).
  const [topWidth, setTopWidth] = useState(0);
  const [nextWidth, setNextWidth] = useState(0);
  const [counterWidth, setCounterWidth] = useState(0);
  const side = Math.max(size.touchTarget, last ? 0 : nextWidth);
  const counterBelow = topWidth > 0 && counterWidth > 0 && topWidth - 2 * side - space[16] < counterWidth;
  const counter = (
    <Text style={[styles.step, counterBelow ? styles.counterBelow : styles.counter]} pointerEvents="none">
      {t('{n} von {total}', { n: page + 1, total: tourSteps.length })}
    </Text>
  );

  return (
    <KeyboardArea
      style={[styles.screen, { paddingTop: insets.top + space[16] }]}
    >
      <View style={styles.top} onLayout={(e) => setTopWidth(e.nativeEvent.layout.width)}>
        <IconButton icon="close" accessibilityLabel={t('Tour beenden')} onPress={finish} />
        {counterBelow ? null : counter}
        {last ? <View style={styles.topSpacer} /> : (
          <View onLayout={(e) => setNextWidth(e.nativeEvent.layout.width)}>
            <Button label="Nächste Frage" variant="ghost" onPress={() => goTo(page + 1)} />
          </View>
        )}
      </View>
      {counterBelow ? counter : null}
      <View style={styles.counterProbe} pointerEvents="none" aria-hidden>
        <Text style={styles.step} numberOfLines={1} onLayout={(e) => setCounterWidth(e.nativeEvent.layout.width)}>
          {t('{n} von {total}', { n: page + 1, total: tourSteps.length })}
        </Text>
      </View>
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        scrollEnabled={!locked}
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={32}
        keyboardShouldPersistTaps="handled"
        onLayout={(e) => setPagerH(e.nativeEvent.layout.height)}
      >
        {tourSteps.map((step, i) => (
          <View key={step.key} style={[styles.page, { width, paddingHorizontal: gutter }, pagerH ? { height: pagerH } : null]}>
            {step.kind === 'feedback' ? (
              sent ? (
                <CaptainLikes choices={choices} other={other} />
              ) : (
                <FieldScrollView style={styles.flex} contentContainerStyle={styles.feedback}>
                  {<KaterCircle size={64} />}
                  <Text style={styles.title} accessibilityRole="header">
                    {step.title}
                  </Text>
                  <Text style={styles.step}>{step.text}</Text>
                  {tourFeedbackOptions.map((o) => (
                    <CheckOption key={o.key} label={o.label} selected={choices.includes(o.key)} onPress={() => toggle(o.key)} />
                  ))}
                  <TextField
                    label="Anderes"
                    helperText={t('Freiwillig, höchstens {max} Zeichen.', { max: TOUR_FEEDBACK_OTHER_MAX })}
                    value={other}
                    onChangeText={setOther}
                    maxLength={TOUR_FEEDBACK_OTHER_MAX}
                    multiline
                  />
                </FieldScrollView>
              )
            ) : step.kind === 'question' && step.extra ? (
              <ScrollView style={styles.flex} contentContainerStyle={styles.feedback}>
                {<KaterCircle size={64} />}
                <Text style={styles.title} accessibilityRole="header">
                  {step.title}
                </Text>
                <Text style={styles.body}>{step.text}</Text>
                <SwitchRow
                  label={choiceName(step.extra)}
                  description="Auch später unter „Dein Konto“ › „Funktionen“."
                  value={extraOn(step.extra)}
                  onValueChange={(on) => answer(step.extra!, on)}
                />
              </ScrollView>
            ) : step.kind === 'features' ? (
              <ScrollView style={styles.flex} contentContainerStyle={styles.feedback}>
                {<KaterCircle size={64} />}
                <Text style={styles.title} accessibilityRole="header">
                  {step.title}
                </Text>
                <SwitchRow
                  label="Bilder und Textposts"
                  description="Posts ohne Challenge im Kiez-Feed und in „Überall“. Du kannst Bilder und Texte trotzdem posten."
                  value={postsShown.kiez || postsShown.everywhere}
                  onValueChange={(v) => {
                    if (!currentUserId) return;
                    setPostsShown(currentUserId, 'kiez', v);
                    setPostsShown(currentUserId, 'everywhere', v);
                  }}
                />
                {available.routine ? (
                  <SwitchRow
                    label="Routine"
                    description="Kalender, Erinnerungen und Termine."
                    value={routineShown}
                    onValueChange={(v) => currentUserId && setRoutineShown(currentUserId, v)}
                  />
                ) : null}
                <BodyWithLink step={step} onLink={(href) => router.push(href as never)} />
              </ScrollView>
            ) : (
              <>
                <TourMedia step={step} active={i === page} onLock={setLocked} />
                {/* Langer Text auf kleinen Bildschirmen: Er lässt sich scrollen, statt abgeschnitten zu werden */}
                <ScrollView style={styles.textBlock} contentContainerStyle={styles.textContent} showsVerticalScrollIndicator={false}>
                  <Text style={styles.title} accessibilityRole="header">
                    {step.title}
                  </Text>
                  <Text style={styles.body}>{step.text}</Text>
                </ScrollView>
              </>
            )}
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots} accessibilityElementsHidden>
        {tourSteps.map((s, i) => (
          <View key={s.key} style={[styles.dot, i === page && styles.dotActive]} />
        ))}
      </View>
      <ActionBar>
        {onFeedback && !sent ? (
          <Button
            label={sending ? 'Wird gesendet …' : 'Absenden'}
            busy={sending}
            disabled={!answered || sending}
            whyDisabled={() => !sending && explain('Noch keine Antwort', 'Wähle eine Antwort oder schreib etwas unter „Anderes“. Oder beende die Tour oben mit dem X.')}
            onPress={send}
          />
        ) : (
          <Button autoFocus label={last ? 'Los geht’s' : 'Weiter'} icon="this-way" onPress={() => (last ? finish() : goTo(page + 1))} />
        )}
      </ActionBar>
    </KeyboardArea>
  );
}

/** Text mit einem Link mitten im Satz (Daria, 01.12.2026: „Schau Dich um“ statt Knopf „Zu den Funktionen“) */
function BodyWithLink({ step, onLink }: { step: TourStep; onLink: (href: string) => void }) {
  const whole = t(step.text);
  const label = step.link ? t(step.link.label) : '';
  const at = label ? whole.indexOf(label) : -1;
  if (!step.link || at < 0) return <Text style={styles.body}>{step.text}</Text>;
  const href = step.link.href;
  return (
    <Text style={styles.body} noTranslate>
      {whole.slice(0, at)}
      <Text noTranslate accessibilityRole="link" style={styles.bodyLink} onPress={() => onLink(href)}>
        {label}
      </Text>
      {whole.slice(at + label.length)}
    </Text>
  );
}

/** Name der Funktion am Schalter einer Frage */
function choiceName(e: TourChoice): string {
  return e === 'schaufenster' ? 'Dein eigenes Schaufenster' : e === 'weiterposten' ? 'Weiterposten' : e === 'routine' ? 'Routine' : 'Kalender';
}

/**
 * Dank nach der Rückmeldung (Daria, 29.10.2026): Die Antwort steht als Sprechblase da, Cat The Käptn gibt ihr
 * ein Herz (springt auf die Blase, kleine Herzen steigen auf), darunter sein Dank.
 * Mit „Bewegung reduzieren“ erscheint das Herz ohne Sprung und ohne aufsteigende Herzen.
 */
function CaptainLikes({ choices, other }: { choices: TourFeedbackChoice[]; other: string }) {
  const pop = useRef(new Animated.Value(0)).current;
  const rise = useRef(LIKE_HEARTS.map(() => new Animated.Value(0))).current;
  const thanks = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let stopped = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (stopped) return;
        const native = Platform.OS !== 'web';
        if (reduce) {
          pop.setValue(1);
          Animated.timing(thanks, { toValue: 1, duration: 200, useNativeDriver: native }).start();
          return;
        }
        Animated.sequence([
          Animated.delay(450),
          Animated.parallel([
            Animated.spring(pop, { toValue: 1, friction: 4, tension: 140, useNativeDriver: native }),
            ...rise.map((v, i) =>
              Animated.timing(v, { toValue: 1, duration: 900, delay: 120 + i * 110, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
            ),
          ]),
          Animated.timing(thanks, { toValue: 1, duration: 260, useNativeDriver: native }),
        ]).start();
      });
    return () => {
      stopped = true;
    };
  }, [pop, rise, thanks]);

  const labels = tourFeedbackOptions.filter((o) => choices.includes(o.key)).map((o) => t(o.label));
  const answer = [...labels, other.trim() ? `„${other.trim()}“` : ''].filter(Boolean).join(' · ');
  const heart = (h: number) => {
    const icon = iconSvgs.feed;
    return <SvgXml xml={icon.svg(color.accent.affection)} width={(icon.width / icon.height) * h} height={h} />;
  };

  return (
    <View style={styles.likes}>
      <View style={styles.answerRow}>
        <View style={styles.answer} accessibilityLabel={t('Deine Antwort: {answer}', { answer })}>
          <Text style={styles.answerLabel}>Deine Antwort</Text>
          <Text style={styles.answerText} numberOfLines={6}>
            {answer}
          </Text>
          <Animated.View
            style={[styles.like, { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }] }]}
            accessibilityElementsHidden
          >
            {heart(30)}
            {LIKE_HEARTS.map((h, i) => (
              <Animated.View
                key={i}
                style={[
                  styles.likeSmall,
                  {
                    opacity: rise[i].interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
                    transform: [
                      { translateX: rise[i].interpolate({ inputRange: [0, 1], outputRange: [0, h.x] }) },
                      { translateY: rise[i].interpolate({ inputRange: [0, 1], outputRange: [0, -h.y] }) },
                    ],
                  },
                ]}
              >
                {heart(h.size)}
              </Animated.View>
            ))}
          </Animated.View>
        </View>
        <Animated.Text style={withKarlaSpacing([styles.liked, { opacity: pop }])}>{t('Cat The Käptn gefällt das')}</Animated.Text>
      </View>
      <Animated.View style={{ opacity: thanks, transform: [{ translateY: thanks.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
        <KaterCard mood="high" title="Danke, dass Du uns unterstützt!">
          Denn ohne Dein Feedback tappen wir im Dunklen.
        </KaterCard>
      </Animated.View>
    </View>
  );
}

const LIKE_HEARTS = [
  { x: -22, y: 46, size: 14 },
  { x: 14, y: 58, size: 11 },
  { x: -4, y: 74, size: 9 },
];

/**
 * Ohne Video zeigt jede Seite echte Elemente der App mit Beispieldaten zum Ausprobieren (Daria, 28./31.10.2026).
 * Die Fläche passt sich dem Bildschirm an, der Text darunter bleibt ganz sichtbar (Daria, 29.10.2026).
 * Deshalb misst die Vorschau Fläche und Inhalt und verkleinert den Inhalt, bis er hineinpasst.
 */
function TourPreview({ stepKey, onLock }: { stepKey: string; onLock: (on: boolean) => void }) {
  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0);
  const [cue, setCue] = useState('');
  // Volle Breite wie in der App (Daria, 31.10.2026). Der Hinweis steht fest oben. Ist ein Beispiel höher als
  // die Fläche, scrollt sie von selbst so, dass der lila Ring in der Mitte steht.
  // Element mit dem lila Ring (oder der Kater am Ende); nach einem neuen Hinweis scrollt die Fläche wieder hin
  const target = useRef<View | null>(null);
  const frame = useMemo(() => {
    const center = (view: View) => {
      const box = scroll.current as unknown as View | null;
      if (!box) return;
      view.measureInWindow((_x, viewY, _w, viewH) => {
        box.measureInWindow((_bx, boxY, _bw, boxH) => {
          // Passt das Ziel nicht ganz hinein, zählt sein Anfang (z. B. die Coins oben am Foto)
          const delta = viewH > boxH - space[16] ? viewY - boxY - space[8] : viewY + viewH / 2 - (boxY + boxH / 2);
          if (Math.abs(delta) < 8) return;
          scroll.current?.scrollTo({ y: Math.max(0, offset.current + delta), animated: true });
        });
      });
    };
    return {
      focus: (view: View | null) => {
        target.current = view;
        if (view) center(view);
      },
      blur: (view: View | null) => {
        if (target.current === view) target.current = null;
      },
      lock: onLock,
      // Neuer Schritt: erst nach oben, dann wieder zum Ziel, falls es geblieben ist
      cue: (next: string) => {
        setCue(next);
        scroll.current?.scrollTo({ y: 0, animated: false });
        setTimeout(() => {
          if (target.current) center(target.current);
        }, 120);
      },
    };
  }, [onLock]);
  return (
    <DemoFocus.Provider value={frame}>
      <View style={styles.previewBox}>
        {cue ? (
          <View style={styles.previewCue}>
            <DemoCue>{cue}</DemoCue>
          </View>
        ) : null}
        <ScrollView
          ref={scroll}
          style={styles.flex}
          contentContainerStyle={styles.preview}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
          scrollEventThrottle={16}
          onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
            offset.current = e.nativeEvent.contentOffset.y;
          }}
        >
          <TourDemo stepKey={stepKey} />
        </ScrollView>
      </View>
    </DemoFocus.Provider>
  );
}

/** Video der Seite, läuft nur, solange die Seite zu sehen ist. Ohne Video echte Elemente der App. */
function TourMedia({ step, active, onLock }: { step: TourStep; active: boolean; onLock: (on: boolean) => void }) {
  if (!step.video) {
    return (
      <View style={styles.media}>
        {/* Neuer key beim Zurückkommen: Das Beispiel fängt wieder von vorn an */}
        <TourPreview key={active ? 'aktiv' : 'ruhig'} stepKey={step.key} onLock={onLock} />
      </View>
    );
  }
  return <TourVideo source={step.video} active={active} />;
}

function TourVideo({ source, active }: { source: number | string; active: boolean }) {
  // Erst laden, wenn es wirklich ein Video gibt: So braucht die App das native Videomodul nur dann.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useVideoPlayer, VideoView } = require('expo-video') as typeof import('expo-video');
  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.muted = true;
  });
  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [active, player]);
  return (
    <View style={styles.media}>
      <VideoView player={player} style={styles.video} contentFit="cover" nativeControls={false} />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  // X links, Zähler in der Mitte, „Nächste Frage“ rechts
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space[4] },
  // Mittig über die ganze Breite, unabhängig von der Breite der Knöpfe links und rechts
  counter: { position: 'absolute', left: 0, right: 0, textAlign: 'center' },
  counterBelow: { textAlign: 'center', paddingBottom: space[4] },
  // Misst die Breite des Zählers in einer Zeile, außerhalb des Bildes
  counterProbe: { position: 'absolute', left: -10000, top: 0, width: 5000, opacity: 0, alignItems: 'flex-start' },
  step: { ...text.caption, color: color.text.secondary },
  // flex-col je Seite; Rand aus `usePageGutter()` wie auf jeder Seite (Flex-Regel, Daria, 2026-12-07)
  page: { gap: space[16], paddingTop: space[8], paddingBottom: space[8] },
  // Nimmt den Platz, den Titel und Text übrig lassen, höchstens 460
  media: {
    flex: 1,
    maxHeight: 460,
    minHeight: 160,
    borderRadius: radius.xl,
    backgroundColor: color.bg.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  video: { width: '100%', height: '100%' },
  // Beispiel in voller Breite, mittig; zu hohe Beispiele scrollen (TourPreview)
  preview: { flexGrow: 1, justifyContent: 'center', paddingVertical: space[16] },
  previewBox: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  previewCue: { paddingTop: space[16], paddingBottom: space[8] },
  flex: { flex: 1 },
  topSpacer: { width: size.touchTarget, height: size.touchTarget },
  textBlock: { flexGrow: 0, flexShrink: 1 },
  textContent: { gap: space[16] },
  feedback: { gap: space[12], paddingBottom: space[24], alignItems: 'stretch' },
  likes: { flex: 1, justifyContent: 'center', gap: space[32] },
  answerRow: { alignItems: 'flex-end', gap: space[8] },
  answer: {
    maxWidth: '85%',
    gap: space[4],
    paddingVertical: space[12],
    paddingHorizontal: space[16],
    borderRadius: radius.lg,
    borderBottomRightRadius: radius.sm,
    backgroundColor: color.bg.surface,
  },
  answerLabel: { ...text.caption, color: color.text.secondary },
  answerText: { ...text.body, color: color.text.primary },
  // Herz unten links auf der Blase, wie ein Like auf einer Nachricht
  like: { position: 'absolute', left: -12, bottom: -14, alignItems: 'center' },
  likeSmall: { position: 'absolute', top: 0 },
  liked: { ...text.caption, color: color.accent.affection, paddingRight: space[4] },
  title: { ...text.headline, color: color.text.primary },
  body: { ...text.readingLarge, color: color.text.secondary },
  bodyLink: { color: color.text.primary, textDecorationLine: 'underline' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: space[8], paddingVertical: space[12] },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: color.line.hairline },
  dotActive: { width: 18, backgroundColor: color.accent.primary },
}));
