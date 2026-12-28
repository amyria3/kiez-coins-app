import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import MaskedView from '@react-native-masked-view/masked-view';
import { BlurView } from 'expo-blur';
import Svg, { Path } from 'react-native-svg';
import { useRouter } from 'expo-router';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthorRow } from '../../../components/AuthorRow';
import { Notice } from '@kiezcoins/ui/components/Content';
import { Button } from '@kiezcoins/ui/components/Button';
import { DeadlineBadge, StatusBadge, VeryPrivateBadge } from '../../../components/Badges';
import { markComposeDone } from '../../../components/compose/compose';
import { celebratePost } from '../../../components/HeartBurst';
import { CoinsIcon, LivingCrystal } from '@kiezcoins/ui/components/icons/Brand';
import { HeroScreen } from '../../../components/Screen';
import { formatBountyShort } from '../../../data/format';
import { useCurrentUser, useStore } from '../../../data/store';
import { themed, color, motion, radius, size, space, stroke, text, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { useAppDimensions } from '@kiezcoins/ui/theme/layout';
import { photoTextInput, captionsInput, stickersInput, useDraft } from './_layout';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { PHOTO_TAG, WithMentions } from '../../../components/WithMentions';
import { TextHero } from '../../../components/TextSheets';
import { RiddleRewardComment } from '../../../components/feed/RiddleAnswer';
import type { RiddleReward } from '../../../data/types';
import { participationText } from '../../../data/weChallenge';
import { sharedBountyText } from '../../../data/coins';
import { crosspostChallenge, loadCrosspostSelection, useCrosspostEnabled } from '../../../data/crosspost';
import { t } from '@kiezcoins/sprache/texts';
import { useLook } from '@kiezcoins/ui/theme/look';
import { dragPan } from '@kiezcoins/ui/lib/dragPan';

/** Breite des ausgeblurrten Rands links und rechts (schmal, Daria 22.10.2026) */
const EDGE = space[8];
const NO_INSETS = { top: 0, bottom: 0, left: 0, right: 0 };
/** Rundung des scharfen Fensters innen */
const WINDOW_RADIUS = radius.post;

/** Rechteck mit abgerundetem Loch als SVG-Pfad (evenodd): außen der Bildschirm, innen das Fenster. */
function framePath(w: number, h: number, x: number, y: number, iw: number, ih: number, r: number) {
  const outer = `M0 0H${w}V${h}H0Z`;
  const inner =
    `M${x + r} ${y}H${x + iw - r}A${r} ${r} 0 0 1 ${x + iw} ${y + r}V${y + ih - r}` +
    `A${r} ${r} 0 0 1 ${x + iw - r} ${y + ih}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + ih - r}` +
    `V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  return `${outer} ${inner}`;
}
/** Höhe der Button-Leiste unten (Button 52 + Abstand oben) */
const BAR = 52 + space[12];

/**
 * Route `challenge/create/preview`. Vorschau vor dem Veröffentlichen: die Challenge so, wie sie im Detail
 * erscheint, mit ausgeblurrtem Rand. Unten ein langer Button „Veröffentlichen“, links daneben ein kleiner
 * „Bearbeiten“ zurück zu Schritt 2.
 */
export default function CreatePreview() {
  useLook();
  const router = useRouter();
  const goBack = useGoBack();
  const insets = useSafeAreaInsets();
  const [draft] = useDraft();
  const user = useCurrentUser();
  const { canOfferBounties, createChallenge, publishDraft } = useStore();
  const [busy, setBusy] = useState(false);
  const crosspost = useCrosspostEnabled();

  const deadline = new Date(Date.now() + draft.durationDays * 24 * 60 * 60 * 1000).toISOString();
  const isPhoto = draft.type === 'photo';
  // Post nur mit Text: Blätter statt Foto (Daria, 07.11.2026)
  const isText = isPhoto && !!draft.pages?.length;
  // Rätsel: Vorschau wie der Post für die Autor:in (Frage auf dem Blatt, Belohnung als Kommentar der Krabbe)
  const riddle = isPhoto ? draft.riddle : undefined;
  // Bild an der Frage (Daria, 12.12.2026): Die Vorschau zeigt es wie ein Bild, die Frage darunter
  const riddleImage = riddle?.image?.photo;
  const riddleReward: RiddleReward | undefined = riddle
    ? isText
      ? { pages: draft.pages, sheetFont: draft.sheetFont, stickers: draft.stickers }
      : { image: draft.photo, stickers: draft.stickers, text: draft.text.trim() || undefined }
    : undefined;
  const bountyAmount = isPhoto ? undefined : draft.bountyAmount;
  const edensteine = isPhoto || bountyAmount ? undefined : draft.edensteine;
  const bottom = Math.max(insets.bottom, space[16]);
  const top = insets.top + space[8];
  // Größe aus dem eigenen Layout, nicht aus der Fenstergröße (Daria, 2026-11-18, Bildschirmfoto „Big Bug“): Im
  // Browser meldet die Fenstergröße den sichtbaren Ausschnitt. Kam man mit offener Tastatur aus Schritt 2, war die
  // Vorschau nur so hoch wie der Platz über der Tastatur, darunter blieb eine leere Fläche bis zu den Knöpfen.
  const appSize = useAppDimensions();
  const [layout, setLayout] = useState<{ width: number; height: number } | null>(null);
  const screenW = layout?.width ?? appSize.width;
  const screenH = layout?.height ?? appSize.height;
  const windowBottom = BAR + bottom + space[8];
  // Fenster für die Vorschau: Der Post wird so verkleinert, dass er genau hineinpasst
  const iw = screenW - 2 * EDGE;
  const ih = screenH - top - windowBottom;
  const scale = iw / screenW;
  const innerH = ih / scale;
  const frame = framePath(screenW, screenH, EDGE, top, iw, ih, WINDOW_RADIUS);

  // Kater fragt oben nach, ob alles drin ist
  const ask = useRef(new Animated.Value(0)).current;
  const [asking, setAsking] = useState(true);
  useEffect(() => {
    Animated.spring(ask, { toValue: 1, delay: 350, useNativeDriver: true, ...motion.barrierSpring }).start();
  }, [ask]);
  const framePathUrl = `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${screenW}" height="${screenH}" viewBox="0 0 ${screenW} ${screenH}"><path d="${frame}" fill-rule="evenodd" fill="#000"/></svg>`,
  )}")`;

  // Innerhalb des Fensters lässt sich die Vorschau seitlich verschieben. Sie steht immer mittig und federt zurück.
  const shiftX = useRef(new Animated.Value(0)).current;
  const singlePhoto = draft.extras.length === 0 && (draft.pages?.length ?? 0) < 2;
  const pan = useMemo(() => {
    const clamp = (v: number) => Math.max(-EDGE, Math.min(EDGE, v));
    const horizontal = (dx: number, dy: number) => Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 2;
    return dragPan({
      // Ein Foto: seitlich ziehen verschiebt die Vorschau. Mehrere Fotos: erst wischen die Fotos.
      onMoveShouldSetPanResponderCapture: (_, g) => singlePhoto && horizontal(g.dx, g.dy),
      onMoveShouldSetPanResponder: (_, g) => horizontal(g.dx, g.dy),
      onPanResponderMove: (_, g) => {
        const raw = g.dx;
        // Über den Rand hinaus nur mit Widerstand
        const over = raw - clamp(raw);
        shiftX.setValue(clamp(raw) + over * 0.2);
      },
      // Loslassen: zurück in die Mitte
      onPanResponderRelease: () =>
        Animated.spring(shiftX, { toValue: 0, useNativeDriver: true, ...motion.barrierSpring }).start(),
      onPanResponderTerminate: () =>
        Animated.spring(shiftX, { toValue: 0, useNativeDriver: true, ...motion.barrierSpring }).start(),
    });
  }, [shiftX, singlePhoto]);

  // Mehrere Personen nur für We-Challenges (Daria, 27.10.2026)
  const participation = draft.type === 'photo' ? undefined : draft.participation;

  const publish = async () => {
    if ((!draft.photo && !isText) || busy) return;
    if (bountyAmount && !canOfferBounties) {
      Alert.alert(
        'Keine Coins möglich',
        'Nach einer Meldung wegen nicht gezahlter Coins kannst Du keine Coins mehr anbieten. Challenges ohne Coins kannst Du weiterhin erstellen.',
      );
      return;
    }
    setBusy(true);
    try {
      const id = draft.id
        ? await publishDraft(
            draft.id,
            {
              type: draft.type,
              title: draft.title,
              text: draft.text,
              location: draft.location,
              bountyAmount,
              edensteine,
              participation,
              photo: draft.imagePath ? undefined : draft.photo,
              imagePath: draft.imagePath,
              coords: draft.coords,
              extras: draft.extras,
              localOnly: draft.localOnly,
              veryPrivate: draft.veryPrivate,
              photoText: photoTextInput(draft),
              photoCaptions: captionsInput(draft),
              stickers: stickersInput(draft),
              pages: draft.pages,
              sheetFont: draft.sheetFont,
              ...(isPhoto && draft.riddle ? { riddle: draft.riddle } : {}),
            },
            deadline,
          )
        : await createChallenge({
            type: draft.type,
            title: draft.title.trim(),
            text: draft.text.trim(),
            location: draft.location.trim(),
            bountyAmount,
            edensteine,
            participation,
            photo: isText ? undefined : draft.photo,
            pages: isText ? draft.pages : undefined,
            sheetFont: isText ? draft.sheetFont : undefined,
            deadline,
            coords: draft.coords,
            extras: draft.extras,
            private: draft.private,
            localOnly: draft.localOnly,
            veryPrivate: draft.veryPrivate,
            photoText: photoTextInput(draft) ?? undefined,
            photoCaptions: isText ? undefined : captionsInput(draft),
            ...(isPhoto && draft.riddle ? { riddle: draft.riddle } : {}),
            stickers: stickersInput(draft) ?? undefined,
          });
      // Weiterposten (Daria, 05.11.2026): nur öffentliche Posts, im Hintergrund. Auch Posts nur im Kiez (Daria, 01.12.2026).
      // Fehler stehen in crosspost_posts und stören das Veröffentlichen nicht.
      // Text-Posts gehen noch nicht weiter (Export kommt in Teil 2)
      // Rätsel gehen nicht weiter: Draußen gäbe es nur die Frage (Daria, 10.12.2026)
      if (crosspost && !draft.private && !draft.veryPrivate && !isText && !draft.riddle) {
        loadCrosspostSelection()
          // Im Erstellen-Blatt abgewählte Plattformen bleiben bei diesem Post aus (Daria, 13.11.2026)
          .then((platforms) => crosspostChallenge(id, platforms.filter((p) => !draft.crosspostOff?.includes(p))))
          .catch(() => undefined);
      }
      markComposeDone();
      celebratePost();
      router.replace({ pathname: '/challenge/create/success', params: { id } });
    } catch (error) {
      Alert.alert('Nicht veröffentlicht', (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!draft.photo && !isText) return null;

  const summary = (
    <>
      <View style={styles.statusRow}>
        <StatusBadge status="open" showOpen photo={isPhoto} textOnly={isText} riddle={!!riddle} />
        {draft.veryPrivate ? <VeryPrivateBadge /> : null}
        <Text style={styles.caption}>gerade eben</Text>
      </View>
      {/* Ohne Titel keine Zeile (Daria, 06.11.2026). Beim Text-Post steht er auf dem ersten Blatt. */}
      {draft.title.trim() && !isText ? (
        <Text style={styles.headline} accessibilityRole="header">
          {draft.title.trim()}
        </Text>
      ) : null}
      <View style={styles.metrics}>
        {edensteine ? (
          <View style={styles.metric}>
            <LivingCrystal height={52} seed="neue-we-challenge" />
            <Text style={[styles.metricValue, styles.eden]}>{edensteine}</Text>
          </View>
        ) : null}
        {bountyAmount ? (
          <View style={styles.metric}>
            <CoinsIcon height={28} />
            <Text style={styles.metricLabel}>Coins</Text>
            <Text style={[styles.metricValue, styles.signal]}>{formatBountyShort(bountyAmount)}</Text>
          </View>
        ) : null}
        {isPhoto ? null : (
          <View style={styles.deadline}>
            <DeadlineBadge deadline={deadline} />
          </View>
        )}
      </View>
      {participation && participationText(participation.max, participation.mode) ? (
        <Text style={styles.note}>{participationText(participation.max, participation.mode)}</Text>
      ) : null}
      {participation && sharedBountyText(bountyAmount, participation.max) ? (
        <Text style={styles.note}>{sharedBountyText(bountyAmount, participation.max)}</Text>
      ) : null}
    </>
  );

  return (
    <View
      style={styles.screen}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setLayout((old) => (old && old.width === width && old.height === height ? old : { width, height }));
      }}
    >
      <Animated.View
        style={[styles.window, { left: EDGE, top, width: iw, height: ih, transform: [{ translateX: shiftX }] }]}
        {...pan.panHandlers}
      >
      <View
        style={{
          width: screenW,
          height: innerH,
          transform: [{ translateX: (iw - screenW) / 2 }, { translateY: (ih - innerH) / 2 }, { scale }],
        }}
      >
      <SafeAreaInsetsContext.Provider value={NO_INSETS}>
      <HeroScreen
        hero={
          riddle && !riddleImage ? (
            // Rätsel: Alle sehen zuerst das Blatt mit der Frage; die Belohnung steht darunter wie im Post (Daria, 12.12.2026)
            <TextHero pages={[riddle.question]} title={t('Rätsel')} fontKey={riddle.font} stickers={riddle.stickers} />
          ) : isText ? (
            <TextHero pages={draft.pages!} title={draft.title} fontKey={draft.sheetFont} stickers={draft.stickers} />
          ) : undefined
        }
        image={riddle ? riddleImage : draft.photo}
        moreImages={riddle ? [] : draft.extras.map((e) => e.photo)}
        imageLabel={draft.title.trim() || t('Foto')}
        photoText={isPhoto && !riddle ? draft.photoText : undefined}
        captions={isPhoto && !riddle && !isText ? captionsInput(draft) : undefined}
        stickers={riddle ? (riddleImage ? riddle.stickers : undefined) : isPhoto && !isText ? draft.stickers : undefined}
        // Kein Zurück-Pfeil im Foto: Zurück geht über „Bearbeiten“, oben steht nur der Kater (Daria, 30.10.2026)
        summary={summary}
      >
        {/* Hashtags wie im Feed: Bild mit #InDiesemMoment (auch ohne Text), We-Challenge mit #vorher (Daria, 31.10.2026) */}
        {/* Rätsel: kein Text und kein #InDiesemMoment unter dem Blatt, die Belohnung kommt als Kommentar der Krabbe (Daria, 12.12.2026) */}
        {riddle && riddleImage ? <Text style={styles.description}>{riddle.question}</Text> : null}
        {riddleReward ? <RiddleRewardComment reward={riddleReward} authorId={user?.id ?? ''} style={styles.riddleReward} /> : null}
        {riddle ? null : (isPhoto && !isText) || draft.text.trim() ? (
          <Text style={styles.description}>
            <WithMentions
              value={isPhoto ? [PHOTO_TAG, draft.text.trim()].filter(Boolean).join(' ') : `#vorher ${draft.text.trim()}`}
            />
          </Text>
        ) : null}
        <View style={styles.authorBlock}>
          <AuthorRow user={user} location={draft.private ? undefined : draft.location.trim()} />
        </View>
      </HeroScreen>
      </SafeAreaInsetsContext.Provider>
      </View>
      </Animated.View>

      {/* Ausgeblurrter Rand mit innen abgerundetem Fenster, ohne Tönung. Die Mitte bleibt scharf. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {Platform.OS === 'web' ? (
          // Browser: Unschärfe per CSS, das Fenster schneidet eine SVG-Maske aus
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backdropFilter: 'blur(14px)',
              WebkitBackdropFilter: 'blur(14px)',
              maskImage: framePathUrl,
              WebkitMaskImage: framePathUrl,
              maskSize: '100% 100%',
              WebkitMaskSize: '100% 100%',
            }}
          />
        ) : (
          <MaskedView
            style={StyleSheet.absoluteFill}
            maskElement={
              // Nur die Deckkraft zählt: deckend = Unschärfe, Loch = scharfes Fenster
              <Svg width={screenW} height={screenH}>
                <Path d={frame} fillRule="evenodd" fill={color.shade.black} />
              </Svg>
            }
          >
            <BlurView intensity={40} tint="default" style={StyleSheet.absoluteFill} />
          </MaskedView>
        )}
      </View>

      {asking ? (
        <Animated.View
          style={[
            styles.ask,
            {
              top: top + space[8],
              opacity: ask,
              transform: [{ translateY: ask.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }, { scale: ask.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }],
            },
          ]}
        >
          <Pressable accessibilityRole="button" accessibilityLabel={t('Hinweis schließen')} onPress={() => setAsking(false)}>
            <Notice message="Alle Infos drin?" />
          </Pressable>
        </Animated.View>
      ) : null}

      <View style={[styles.bar, { paddingBottom: bottom }]}>
        <Button label="Bearbeiten" variant="secondary" onPress={() => goBack()} disabled={busy} />
        <Button
          label={busy ? 'Wird veröffentlicht …' : 'Veröffentlichen'}
          onPress={publish}
          busy={busy}
          style={styles.flex}
        />
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  riddleReward: { marginBottom: space[12] },
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
  flex: { flex: 1 },
  window: { position: 'absolute', borderRadius: WINDOW_RADIUS, overflow: 'hidden' },
  // Rechts oben über der Vorschau, links bleibt der Zurück-Knopf frei
  ask: { position: 'absolute', left: EDGE + space[8], right: EDGE + space[8] },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: space[8],
    paddingTop: space[12],
    paddingHorizontal: space[16],
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  caption: { ...text.meta, color: color.text.secondary },
  // Sätze stehen in der Schrift des Texts, Mono nur für Angaben wie Zeit, Ort und Zählung (Daria, 2026-11-29)
  note: { ...text.caption, color: color.text.secondary },
  headline: { ...text.headline, color: color.text.primary },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] },
  metric: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[8],
    minHeight: size.touchTarget,
    paddingHorizontal: space[12],
    borderRadius: radius.lg,
    backgroundColor: color.bg.surface,
  },
  metricLabel: { ...text.meta, color: color.text.secondary },
  deadline: { justifyContent: 'center', minHeight: size.touchTarget },
  metricValue: { ...text.metricSm, color: color.text.primary },
  signal: { color: color.accent.signal },
  eden: { color: color.accent.confirmation },
  description: { ...text.reading, color: color.text.secondary },
  authorBlock: { borderTopWidth: stroke.ultraThin, borderTopColor: color.line.hairline },
}));
