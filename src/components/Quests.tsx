import { SectionBlock } from './Content';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path, SvgXml } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { themed, color, page, space, text, groundStyle } from '../theme/tokens';
import { useColumnGap } from '../theme/layout';
import { iconSvgs } from './icons/svgs';
import { Text } from './T';
import { t } from '../data/texts';
import type { Quest } from '../data/achievements';

/**
 * Ziele mit Fortschrittsbalken und Geschenk (Daria, 29.10.2026), ähnlich „Start a streak“ in Lern-Apps:
 * Titel, schmaler Balken mit „1 von 1“, rechts das Geschenk. Ist ein Ziel neu erreicht, öffnet sich das Geschenk
 * einmal und pinke Herzen steigen heraus. Danach bleibt es offen. Gemerkt pro Gerät und Ziel.
 */
const native = Platform.OS !== 'web';
const GIFT_H = 40;
const GIFT_W = (iconSvgs.gift.width / iconSvgs.gift.height) * GIFT_H;
// Deckel mit Schleife: oberer Teil des Geschenks bis zur Fuge (y ≈ 17 von 35)
const LID = Math.round(GIFT_H * (17.2 / 35));
const SEEN = (key: string) => `kiez-ziel-geoeffnet:${key}`;

/** `label`: Überschrift des Abschnitts, erscheint nur mit Zielen (Daria, 2026-11-10) */
export function Quests({ quests, label, first }: { quests: Quest[]; label?: string; first?: boolean }) {
  const [seen, setSeen] = useState<Record<string, boolean> | null>(null);
  const keys = quests.map((q) => q.seenKey).join('|');
  useEffect(() => {
    let active = true;
    Promise.all(quests.map((q) => AsyncStorage.getItem(SEEN(q.seenKey)).catch(() => null)))
      .then((values) => active && setSeen(Object.fromEntries(quests.map((q, i) => [q.seenKey, !!values[i]]))))
      .catch(() => active && setSeen({}));
    return () => {
      active = false;
    };
    // Nur neu lesen, wenn sich die Ziele ändern
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys]);
  if (!quests.length || !seen) return null;
  const shelf = <QuestRoute quests={quests} />;
  return label ? (
    <SectionBlock label={label} first={first}>
      {shelf}
    </SectionBlock>
  ) : (
    shelf
  );
}

/**
 * Alle Ziele liegen an einem Weg (Daria, 2026-11-28, Entwurf 3 „Weg“). Geholte stehen offen und grün vorn, bis
 * dorthin ist die Linie durchgezogen, danach gepunktet. Das nächste Ziel ist ein großes Geschenk und wackelt, spätere
 * sind Ringe. Ein Tipp auf einen Halt zeigt darunter sein Ziel, bei einem geholten steigen die Herzen noch einmal.
 * Ohne Fläche: Grün heißt „geholt“, das nächste Ziel und der Fortschritt stehen in `color.progress` (2026-11-29). Strichstärke und Handzug setzt der Look (`page.route`).
 */
const GIFT_BOX = GIFT_W + 8;
const DONE_SCALE = 0.85;
const NEXT_SCALE = 1.75;
const RING = 18;
// Der Weg im Entwurfsmaß 350 × 206: eine Zeile nach rechts, Kehre, eine Zeile zurück. Vier Punkte je Bogen.
const ROUTE_W = 350;
const ROUTE_H = 206;
type Pt = { x: number; y: number };
const CURVES: [number, number][][] = [
  [[12, 76], [58, 54], [100, 98], [150, 76]],
  [[150, 76], [200, 54], [240, 54], [286, 76]],
  [[286, 76], [346, 102], [346, 166], [286, 182]],
  [[286, 182], [240, 194], [200, 160], [150, 180]],
  [[150, 180], [100, 200], [62, 198], [22, 178]],
];
const SAMPLES = 24;

/** Punkte entlang des Wegs in der Breite der Seite, dazu die Länge bis zu jedem Punkt */
function routePoints(width: number) {
  const sx = width / ROUTE_W;
  const points: Pt[] = [];
  CURVES.forEach((c, n) => {
    for (let i = n ? 1 : 0; i <= SAMPLES; i += 1) {
      const u = i / SAMPLES;
      const k = [(1 - u) ** 3, 3 * (1 - u) ** 2 * u, 3 * (1 - u) * u ** 2, u ** 3];
      points.push({ x: sx * k.reduce((sum, w, j) => sum + w * c[j][0], 0), y: k.reduce((sum, w, j) => sum + w * c[j][1], 0) });
    }
  });
  const lengths = [0];
  for (let i = 1; i < points.length; i += 1) lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  return { points, lengths };
}

/** Der Punkt, der den Anteil `share` des Wegs hinter sich hat, und seine Nummer in der Punktfolge */
function pointAt({ points, lengths }: ReturnType<typeof routePoints>, share: number) {
  const target = share * lengths[lengths.length - 1];
  const i = Math.max(1, lengths.findIndex((l) => l >= target));
  const span = lengths[i] - lengths[i - 1] || 1;
  const u = (target - lengths[i - 1]) / span;
  return { x: points[i - 1].x + (points[i].x - points[i - 1].x) * u, y: points[i - 1].y + (points[i].y - points[i - 1].y) * u, index: i };
}

/** Linie durch die Punkte. Mit `wobble` weicht sie leicht ab, wie von Hand gezogen; immer gleich, nie zufällig. */
function routeLine(points: Pt[], wobble: number) {
  return points
    .map((p, i) => {
      const x = p.x + wobble * 0.6 * Math.sin(i * 0.8 + 2);
      const y = p.y + wobble * (Math.sin(i * 0.55) + 0.6 * Math.sin(i * 1.3 + 1));
      return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

function QuestRoute({ quests }: { quests: Quest[] }) {
  const done = (q: Quest) => q.value >= q.goal;
  // Geholte zuerst: Der Weg füllt sich von vorn
  const row = [...quests.filter(done), ...quests.filter((q) => !done(q))];
  const reached = quests.filter(done).length;
  const next = row.find((q) => !done(q));
  const [chosen, setChosen] = useState<string>();
  const selected = row.find((q) => q.key === chosen) ?? next ?? row[row.length - 1];
  const [replay, setReplay] = useState<Record<string, number>>({});
  const [width, setWidth] = useState(0);
  const route = useMemo(() => (width ? routePoints(width) : undefined), [width]);
  // Halte in gleichen Abständen, mit etwas Luft an beiden Enden
  const stops = route ? row.map((_, i) => pointAt(route, row.length > 1 ? 0.03 + (0.955 * i) / (row.length - 1) : 0.5)) : [];
  const steps = { have: Math.min(selected.value, selected.goal), need: selected.goal };
  const share = Math.min(1, selected.value / selected.goal);
  const g = useColumnGap();
  return (
    <View style={[styles.route, { gap: g.item }]}>
      <View style={styles.routeMap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {route ? (
          <Svg width={width} height={ROUTE_H} style={styles.routeLine} pointerEvents="none">
            <Path
              d={routeLine(route.points, page.route.wobble)}
              fill="none"
              stroke={color.progress.open}
              strokeWidth={page.route.strokeWidth}
              strokeLinecap="round"
              strokeDasharray={[2, 9]}
            />
            {reached ? (
              <Path
                d={routeLine(route.points.slice(0, stops[reached - 1].index + 1), page.route.wobble)}
                fill="none"
                stroke={color.accent.confirmation}
                strokeWidth={page.route.strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
          </Svg>
        ) : null}
        {stops.map((at, i) => {
          const q = row[i];
          const on = q.key === selected.key;
          const scale = done(q) ? DONE_SCALE : NEXT_SCALE;
          const isGift = done(q) || q === next;
          return (
            <Pressable
              key={q.key}
              hitSlop={isGift ? 4 : 12}
              style={[
                styles.routeStop,
                isGift
                  ? { left: at.x - (GIFT_BOX * scale) / 2, top: at.y - GIFT_H * scale + 4, width: GIFT_BOX * scale, height: GIFT_H * scale }
                  : { left: at.x - RING / 2, top: at.y - RING / 2 },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${t(q.title)}, ${done(q) ? t('Geschafft') : t('{have} von {need}', { have: q.value, need: q.goal })}`}
              onPress={() => {
                setChosen(q.key);
                if (done(q)) setReplay((r) => ({ ...r, [q.key]: (r[q.key] ?? 0) + 1 }));
              }}
            >
              {isGift ? (
                <View style={[styles.routeGift, { transform: [{ scale }] }]}>
                  {/* Das nächste Ziel wackelt auch ohne Fortschritt: Es lädt ein */}
                  <Gift open={done(q)} tint={done(q) ? undefined : color.progress.fill} seenKey={q.seenKey} share={q === next ? Math.max(0.4, q.value / q.goal) : q.value / q.goal} index={i} replay={replay[q.key] ?? 0} />
                </View>
              ) : (
                <View style={[styles.routeRing, on && styles.routeRingOn]} />
              )}
              {/* Marke unter einem Geschenk, das die Person selbst gewählt hat */}
              {on && isGift && q !== next ? <View style={styles.routeMark} /> : null}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.routeDetail}>
        <View style={styles.routeTexts}>
          <Text style={[styles.routeKicker, done(selected) ? styles.routeKickerDone : selected === next ? styles.routeKickerNext : null]}>{done(selected) ? 'Geschafft' : selected === next ? 'Als Nächstes' : 'Noch offen'}</Text>
          <Text style={styles.routeTitle}>{t(selected.title)}</Text>
        </View>
        {done(selected) ? null : (
          <Text noTranslate style={styles.routeCount}>
            {t('{have} von {need}', steps)}
          </Text>
        )}
      </View>
      {!done(selected) && selected.goal > 1 ? (
        <View style={styles.bar}>
          <View style={[styles.fill, { width: `${share * 100}%` }]} />
        </View>
      ) : null}
      <Text noTranslate style={styles.routeSum}>
        {t('{have} von {need} Zielen geholt', { have: reached, need: row.length })}
      </Text>
    </View>
  );
}

/** Herz ohne die Striche an der Seite: nur der Umriss, erster Teilpfad (Daria, 2026-11-28) */
const plainHeart = () => iconSvgs.heart.svg(color.accent.affection).replace(/Z M[^"]*"/, 'Z"');

const HEARTS = [
  { x: -18, delay: 120, size: 14 },
  { x: 14, delay: 220, size: 18 },
  { x: -2, delay: 320, size: 12 },
  { x: 22, delay: 420, size: 11 },
  { x: -24, delay: 500, size: 10 },
];

/**
 * Geschlossenes Geschenk (Daria, 29.10.2026): wackelt ab und zu, je näher das Ziel, desto kräftiger.
 * Ohne Fortschritt bleibt es ruhig. Die Geschenke wackeln versetzt, nicht alle gleichzeitig.
 */
const WIGGLE_PAUSE = 5200;
function useWiggle(active: boolean, share: number, index: number) {
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active || share <= 0) {
      shake.setValue(0);
      return;
    }
    let loop: Animated.CompositeAnimation | undefined;
    let still = false;
    const timer = setTimeout(async () => {
      try {
        still = await AccessibilityInfo.isReduceMotionEnabled();
      } catch {
        // dann wackeln
      }
      if (still) return;
      const step = (toValue: number, duration: number) => Animated.timing(shake, { toValue, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: native });
      loop = Animated.loop(
        Animated.sequence([step(1, 90), step(-1, 110), step(0.6, 100), step(-0.4, 90), step(0, 120), Animated.delay(WIGGLE_PAUSE)]),
      );
      loop.start();
    }, 900 + index * 1400);
    return () => {
      clearTimeout(timer);
      loop?.stop();
    };
  }, [active, share, index, shake]);
  // Mehr Fortschritt, kräftiger: 4° bis 10°, dazu ein kleiner Hüpfer
  const deg = 4 + 6 * Math.min(1, share);
  return {
    transform: [
      { translateY: shake.interpolate({ inputRange: [-1, 0, 1], outputRange: [-2, 0, -3] }) },
      { rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: [`${-deg}deg`, `${deg}deg`] }) },
    ],
  };
}

function Gift({ open, seenKey, share, index, replay = 0, tint }: { open: boolean; seenKey: string; share: number; index: number; replay?: number; tint?: string }) {
  const wiggle = useWiggle(!open, share, index);
  // 0 = zu, 1 = offen
  const lid = useRef(new Animated.Value(0)).current;
  const rise = useRef(HEARTS.map(() => new Animated.Value(0))).current;
  const [burst, setBurst] = useState(false);

  useEffect(() => {
    if (!open) {
      lid.setValue(0);
      return;
    }
    let active = true;
    (async () => {
      let seen = false;
      let still = false;
      try {
        [seen, still] = await Promise.all([
          AsyncStorage.getItem(SEEN(seenKey)).then((v) => !!v),
          AccessibilityInfo.isReduceMotionEnabled(),
        ]);
      } catch {
        // dann einfach öffnen
      }
      if (!active) return;
      if (still) {
        lid.setValue(1);
        return;
      }
      // Kurz rütteln, dann springt der Deckel auf
      const pop = (extra: Animated.CompositeAnimation[] = []) => [
        Animated.sequence([0.06, -0.06, 0.04, 0].map((v) => Animated.timing(lid, { toValue: v, duration: 70, useNativeDriver: native }))),
        Animated.parallel([Animated.spring(lid, { toValue: 1, friction: 4, tension: 120, useNativeDriver: native }), ...extra]),
      ];
      lid.setValue(0);
      // Schon gesehen: Der Deckel springt bei jedem Besuch kurz auf, eins nach dem anderen. Herzen nur beim ersten Mal
      // und beim Tipp auf das Ziel.
      if (seen && !replay) {
        Animated.sequence([Animated.delay(600 + index * 220), ...pop()]).start();
        return;
      }
      AsyncStorage.setItem(SEEN(seenKey), '1').catch(() => {});
      setBurst(true);
      rise.forEach((v) => v.setValue(0));
      Animated.sequence([
        Animated.delay(replay ? 0 : 400),
        ...pop(
          rise.map((v, i) =>
            Animated.timing(v, { toValue: 1, duration: 1300, delay: HEARTS[i].delay, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
          ),
        ),
      ]).start(() => active && setBurst(false));
    })();
    return () => {
      active = false;
    };
  }, [open, seenKey, lid, rise, index, replay]);

  // Offenes Geschenk grün (Ziel erreicht), Herzen pink (Daria, 30.10.2026: Geschenk und Herzen in verschiedenen Farben)
  const xml = iconSvgs.gift.svg(tint ?? (open ? color.accent.confirmation : color.text.secondary));
  // Normales Herz wie beim Like, nicht das Doppelherz des Feeds (Daria, 30.10.2026)
  const heartIcon = iconSvgs.heart;
  return (
    <Animated.View style={[styles.gift, wiggle]}>
      {burst
        ? HEARTS.map((h, i) => (
            <Animated.View
              key={i}
              pointerEvents="none"
              style={[
                styles.heart,
                {
                  opacity: rise[i].interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] }),
                  transform: [
                    { translateX: rise[i].interpolate({ inputRange: [0, 1], outputRange: [0, h.x] }) },
                    { translateY: rise[i].interpolate({ inputRange: [0, 1], outputRange: [0, -46 - h.size * 2] }) },
                    { scale: rise[i].interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.3, 1.1, 0.9] }) },
                  ],
                },
              ]}
            >
              <SvgXml xml={plainHeart()} width={(heartIcon.width / heartIcon.height) * h.size} height={h.size} />
            </Animated.View>
          ))
        : null}
      {/* Unterteil: das Geschenk ab der Fuge */}
      <View style={[styles.part, { top: LID, height: GIFT_H - LID }]}>
        <View style={{ marginTop: -LID, width: GIFT_W, height: GIFT_H }}>
          <SvgXml xml={xml} width={GIFT_W} height={GIFT_H} />
        </View>
      </View>
      {/* Deckel mit Schleife: hebt sich und kippt nach hinten */}
      <Animated.View
        style={[
          styles.part,
          { top: 0, height: LID },
          {
            transform: [
              { translateY: lid.interpolate({ inputRange: [-1, 0, 1], outputRange: [6, 0, -14] }) },
              { translateX: lid.interpolate({ inputRange: [-1, 0, 1], outputRange: [-4, 0, 6] }) },
              { rotate: lid.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-10deg', '0deg', '18deg'] }) },
            ],
          },
        ]}
      >
        {/* Eigene Größe wie beim Unterteil: Sonst passt das Web das ganze Geschenk in die Deckelhöhe ein
            (kleines zweites Geschenk obendrauf, Daria, 29.10.2026) */}
        <View style={{ width: GIFT_W, height: GIFT_H }}>
          <SvgXml xml={xml} width={GIFT_W} height={GIFT_H} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = themed(() => StyleSheet.create({
  bar: { height: 8, borderRadius: 4, backgroundColor: color.progress.track, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: color.progress.fill },
  route: {},
  // Oben Luft für die Deckel, die aufspringen, und für das große nächste Geschenk
  routeMap: { height: ROUTE_H },
  routeLine: { position: 'absolute', left: 0, top: 0 },
  routeStop: { position: 'absolute' },
  routeGift: { width: GIFT_BOX, height: GIFT_H, transformOrigin: 'top left' },
  routeRing: { width: RING, height: RING, borderRadius: RING / 2, borderWidth: 2, borderColor: color.progress.open, backgroundColor: color.bg.screen, ...groundStyle },
  routeRingOn: { borderColor: color.progress.fill },
  routeMark: { position: 'absolute', bottom: -space[8], alignSelf: 'center', width: 6, height: 6, borderRadius: 3, backgroundColor: color.text.primary },
  routeDetail: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space[12] },
  routeTexts: { flex: 1, gap: space[2] },
  // Hierarchie wie auf der ganzen Seite (2026-11-29): Vorzeile `label`, Titel `cardTitle`, Zählung `metricSm`
  routeKicker: { ...text.label, color: color.text.secondary },
  routeKickerDone: { color: color.accent.confirmation },
  routeKickerNext: { color: color.progress.fill },
  routeTitle: { ...text.cardTitle, color: color.text.primary },
  routeCount: { ...text.metricSm, color: color.text.primary },
  routeSum: { ...text.body, color: color.text.secondary },
  gift: { width: GIFT_W + 8, height: GIFT_H, alignItems: 'center' },
  part: { position: 'absolute', left: 4, width: GIFT_W, overflow: 'hidden' },
  heart: { position: 'absolute', top: GIFT_H * 0.3, left: GIFT_W / 2 - 4 },
}));
