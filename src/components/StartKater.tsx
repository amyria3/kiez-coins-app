import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path, SvgXml } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { themed, color, space, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { appLook } from '@kiezcoins/ui/theme/look';
import { t } from '@kiezcoins/sprache/texts';
import { GearsLoader } from '@kiezcoins/ui/components/GearsLoader';
import { GEARS_DURATION } from '@kiezcoins/ui/components/icons/gearsSvgs';
import { BILDMARKE_SVG, WORDMARK_LETTERS } from './icons/wordmarkLetters';
import { DESKTOP_FROM } from '@kiezcoins/ui/theme/layout';
import { hasPhrase, nextSticker, seeded } from './startSticker';

/** Wortbildmarke: 105 × 24 Einheiten, Kater im Kreis bei x 0 bis 22, Buchstaben ab x 21,8 */
const MARK_W = 105;
const MARK_H = 24;
const CAT = { x: 0, y: 1, size: 22 };

/**
 * Am Desktop (Daria, 27.12.2026: „ursprünglich für Handy“): Logo und Zahnräder stehen als eine Gruppe in der Mitte des
 * Fensters, statt das Logo in der Mitte und die Räder ganz unten am Rand. Das Logo wird etwas größer, die Räder etwas
 * kleiner, damit das Logo führt. Muss zu `#boot` in public/index.html (`min-width: 680px`) passen.
 * Eine spätere Kater-Animation bekommt ihren Platz über dem Logo in derselben Gruppe.
 */
const DESK_LOGO_MAX = 440;
const DESK_LOGO_VW = 0.34;
const DESK_GEARS_MAX = 176;
const DESK_GEARS_VH = 0.2;
/**
 * Platz für das Video der Kater-Animation über dem Logo (Daria, 27.12.2026: „wir müssen Platz für das Video lassen“).
 * 16:9 wie die Clips aus Kling, höchstens 248 hoch (so breit wie das Logo), auf niedrigen Fenstern 28 % der Höhe.
 * Bis das Video da ist, bleibt die Fläche leer; die Gruppe steht schon so, dass es ohne Verschieben hineinpasst.
 */
const DESK_VIDEO_MAX = 248;
const DESK_VIDEO_VH = 0.28;
const DESK_VIDEO_GAP = 32;

/**
 * Sticker auf dem Startbildschirm (Daria, 27.12.2026): drei kommen von selbst, jedes Tippen klebt einen weiteren an die
 * Stelle. Höchstens 14, der älteste fällt ab. Höhe am Desktop 104, am Handy 84.
 */
const STICKER_AUTO_MS = [500, 1100, 1700];
const STICKER_MAX = 14;
type PlacedSticker = { id: number; x: number; y: number; w: number; h: number; rot: number; svg: string; pop: Animated.Value };

const CAT_IN_MS = 750;
/** Buchstaben starten, wenn der Kater fast da ist */
const LETTERS_IN_AFTER_MS = 450;
const LETTER_STAGGER_MS = 70;
const LETTER_FALL_MS = 420;
const IN_MS = LETTERS_IN_AFTER_MS + LETTER_STAGGER_MS * (WORDMARK_LETTERS.length - 1) + LETTER_FALL_MS;
/** So lange steht das fertige Logo mindestens */
const HOLD_MS = 600;
const LETTER_OUT_STAGGER_MS = 55;
const LETTER_OUT_MS = 380;
const CAT_OUT_MS = 650;
const GEARS_OUT_MS = 1800;
const FADE_MS = 250;
/** Spielraum der Sicherheitsuhr nach der geplanten Dauer des Abgangs */
const SAFETY_MS = 600;

/**
 * Stand der Zahnräder aus public/index.html (0 bis 1 eines Durchlaufs). Sie drehen per CSS, seit die Seite da ist;
 * die eigenen Räder setzen genau dort an (Daria, 2026-12-01: „Animation ohne Glitch“). Ohne Web oder ohne
 * Animationen: 0.
 */
function bootPhase() {
  if (typeof document === 'undefined') return 0;
  const spin = document.querySelector('#boot .kc-rad') as (Element & { getAnimations?: () => Animation[] }) | null;
  const time = spin?.getAnimations?.()[0]?.currentTime;
  return typeof time === 'number' && time > 0 ? (time % GEARS_DURATION) / GEARS_DURATION : 0;
}

/**
 * Startbildschirm (Daria, 2026-11-16):
 * - Der Kater im Kreis rollt von links ins Bild, die Buchstaben von „KiezCoins“ fallen nacheinander dazu.
 *   Unten drehen die Zahnräder.
 * - Ist die App geladen, gehen die Buchstaben einzeln nacheinander wieder raus (kurz hoch, dann nach unten weg),
 *   der Kater rollt nach rechts aus dem Bild, und die Zahnräder fallen einzeln auf den Boden und rollen in verschiedene Richtungen weg.
 *   Dann blendet der Grund aus.
 * - Jedes Tippen klebt einen Sticker auf (startSticker.ts), drei kommen von selbst. Mit „Bewegung reduzieren“ steht alles still da und
 *   blendet nur aus.
 * Vorher: Kater mit Besen und Spruch (bis 2026-11-16).
 */
export function StartKater({ loaded, onDone }: { loaded: boolean; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  // Ausnahme zur Flex-Regel: Der Startbildschirm füllt das ganze Fenster, sein Container ist das Fenster selbst
  const { width: screenWidth, height } = useWindowDimensions();
  const desk = Platform.OS === 'web' && screenWidth >= DESKTOP_FROM;
  // Am Desktop ungerundet wie `min(440px, 34vw)` in public/index.html, weil die Lage der Räder davon abhängt
  const logoWidth = desk ? Math.min(DESK_LOGO_MAX, screenWidth * DESK_LOGO_VW) : Math.round(Math.min(320, screenWidth * 0.78));
  const scale = logoWidth / MARK_W;
  const logoHeight = MARK_H * scale;
  const catSize = CAT.size * scale;
  // Ungerundet wie `min(200px, 22dvh)` in public/index.html, damit die Räder beim Übergang nicht um einen halben Punkt springen
  const gearsSize = desk ? Math.min(DESK_GEARS_MAX, height * DESK_GEARS_VH) : Math.min(200, height * 0.22);
  // Abstand Logo → Räder in der Gruppe (Desktop); am Handy sitzen die Räder unten am Rand
  const gap = space[48];
  const videoHeight = desk ? Math.min(DESK_VIDEO_MAX, height * DESK_VIDEO_VH) : 0;
  const videoSpace = desk ? videoHeight + DESK_VIDEO_GAP : 0;
  const gearsBottom = desk ? (height - videoSpace - logoHeight - gap - gearsSize) / 2 : insets.bottom + space[32];
  // Grund und Räder im Web wie der Look der App (Daria, 27.12.2026: „wieso schwarz?“): Nacht warmgrau mit Korn, Kiez hell
  // und Mono hell mit allen Rädern in Tinte. Das Schwarz stammt vom Handy-Start; in den Apps bleibt es,
  // weil der native Startbildschirm davor schwarz ist. Muss zu `kc-start-*` in public/index.html passen.
  const web = Platform.OS === 'web';
  const lightGround = web && !appLook.isDark && (appLook.isKlartext || appLook.isMono || appLook.isLight);
  const ground = web ? color.bg.screen : color.start.ground;
  const gearTint = lightGround ? color.text.primary : color.start.gear;
  // Auf hellem Grund alle Räder in Tinte: Rosa und Senf verschwinden dort fast (Klartext: Tinte auf Weiß)
  const gearTints = lightGround ? undefined : color.start.gears;

  const stickerH = desk ? 104 : 84;
  const rand = useRef(seeded()).current;
  const stickerCount = useRef(0);
  const phraseCount = useRef(0);
  const [stickers, setStickers] = useState<PlacedSticker[]>([]);
  const stickAt = (x: number, y: number) => {
    const n = stickerCount.current++;
    const s = nextSticker(rand, n, phraseCount.current);
    if (hasPhrase(n)) phraseCount.current++;
    const pop = new Animated.Value(still ? 1 : 0);
    const w = stickerH * s.wide;
    setStickers((all) => [...all, { id: n, x, y, w, h: stickerH, rot: rand() * 48 - 24, svg: s.svg, pop }].slice(-STICKER_MAX));
    if (!still) Animated.timing(pop, { toValue: 1, duration: 320, easing: Easing.bezier(0.2, 0.8, 0.3, 1), useNativeDriver: true }).start();
  };

  const catIn = useRef(new Animated.Value(0)).current;
  const catOut = useRef(new Animated.Value(0)).current;
  const lettersIn = useRef(WORDMARK_LETTERS.map(() => new Animated.Value(0))).current;
  const lettersOut = useRef(WORDMARK_LETTERS.map(() => new Animated.Value(0))).current;
  const gearsOut = useRef(new Animated.Value(0)).current;
  const screen = useRef(new Animated.Value(1)).current;
  const [still, setStill] = useState<boolean | undefined>(undefined);
  const [entered, setEntered] = useState(false);
  const leaving = useRef(false);
  // Ab dem Ausblenden lässt der Startbildschirm jedes Tippen zur App durch (2026-12-03, siehe `leave`)
  const [gone, setGone] = useState(false);
  const finished = useRef(false);
  const safety = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(safety.current), []);
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    clearTimeout(safety.current);
    onDone();
  };

  // Die Zahnräder aus public/index.html übernehmen: Ab hier drehen die eigenen an derselben Stelle und im selben Stand
  // (`phase` liest ihn, bevor dieser Effekt sie entfernt: Effekte der Kinder laufen zuerst). Beides vor dem ersten
  // Zeichnen, sonst stehen für ein Bild beide Räder übereinander.
  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    document.getElementById('boot')?.remove();
    document.getElementById('boot-moment')?.remove();
  }, []);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(setStill);
  }, []);

  // Rein: Kater rollt, Buchstaben fallen
  useEffect(() => {
    if (still === undefined) return;
    if (still) {
      catIn.setValue(1);
      lettersIn.forEach((v) => v.setValue(1));
      setEntered(true);
      return;
    }
    Animated.parallel([
      Animated.timing(catIn, { toValue: 1, duration: CAT_IN_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ...lettersIn.map((v, i) =>
        Animated.sequence([
          Animated.delay(LETTERS_IN_AFTER_MS + i * LETTER_STAGGER_MS),
          Animated.timing(v, { toValue: 1, duration: LETTER_FALL_MS, easing: Easing.bezier(0.34, 1.45, 0.64, 1), useNativeDriver: true }),
        ]),
      ),
    ]).start();
    const timer = setTimeout(() => setEntered(true), IN_MS + HOLD_MS);
    return () => clearTimeout(timer);
  }, [still, catIn, lettersIn]);

  // Drei Sticker von selbst, an freien Stellen neben Logo und Zahnrädern
  useEffect(() => {
    if (still === undefined) return;
    // Feste Bänder je Sticker, abwechselnd links und rechts, damit sich die drei nicht überdecken
    const bands = [
      [0.18, 0.34],
      [0.34, 0.66],
      [0.64, 0.8],
    ];
    const phoneBands = [
      [0.08, 0.2],
      [0.5, 0.62],
      [0.14, 0.24],
    ];
    const timers = STICKER_AUTO_MS.map((ms, i) =>
      setTimeout(() => {
        if (leaving.current) return;
        const side = i % 2 ? 1 : -1;
        const free = (screenWidth - logoWidth) / 2;
        const besideLogo = free > stickerH * 1.6;
        const x = besideLogo
          ? screenWidth / 2 + side * (logoWidth / 2 + free * (0.3 + rand() * 0.35))
          : screenWidth / 2 + side * screenWidth * (0.14 + rand() * 0.16);
        // Am Handy über dem Logo oder zwischen Logo und Zahnrädern, nie auf den Rädern unten
        const [from, to] = (besideLogo ? bands : phoneBands)[i];
        stickAt(x, height * (from + rand() * (to - from)));
      }, ms),
    );
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);

  // Raus: Buchstaben einzeln, Kater rollt weg, Zahnräder einzeln, dann der Grund
  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    setGone(true);
    // Sicherheitsuhr (2026-12-03): Im iPhone-Build (TestFlight 11) kam das Ende der Animation nicht an. Der Startbildschirm
    // blieb unsichtbar über der App liegen, fing jedes Tippen ab, die Statusleiste blieb weiß und der Kopf im Feed ging nie
    // weg. Kommt die Rückmeldung nicht, endet er spätestens kurz nach der geplanten Dauer.
    safety.current = setTimeout(finish, (still ? FADE_MS : GEARS_OUT_MS + FADE_MS) + SAFETY_MS);
    const fade = Animated.timing(screen, { toValue: 0, duration: FADE_MS, useNativeDriver: true });
    if (still) {
      fade.start(finish);
      return;
    }
    Animated.sequence([
      Animated.parallel([
        ...lettersOut.map((v, i) =>
          Animated.sequence([
            Animated.delay(i * LETTER_OUT_STAGGER_MS),
            Animated.timing(v, { toValue: 1, duration: LETTER_OUT_MS, easing: Easing.in(Easing.quad), useNativeDriver: true }),
          ]),
        ),
        Animated.sequence([
          Animated.delay(250),
          Animated.timing(catOut, { toValue: 1, duration: CAT_OUT_MS, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
        ]),
        // Linear: Fallen und Rollen formt GearsLoader je Rad selbst
        Animated.timing(gearsOut, { toValue: 1, duration: GEARS_OUT_MS, easing: Easing.linear, useNativeDriver: true }),
      ]),
      fade,
    ]).start(finish);
  };

  useEffect(() => {
    if (loaded && entered) leave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, entered]);

  // Rollen: So weit, wie der Kreis rollt, dreht er sich (Umfang = π × Durchmesser)
  const rollIn = screenWidth / 2 + logoWidth / 2;
  const rollOut = screenWidth;
  // Fenster ohne Größe (verstecktes Browser-Fenster beim Laden): 0 / 0 gäbe „NaNdeg“ und die App stürzte ab
  const turnsIn = catSize > 0 ? rollIn / (Math.PI * catSize) : 0;
  const turnsOut = catSize > 0 ? rollOut / (Math.PI * catSize) : 0;

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.screen, { backgroundColor: ground, opacity: screen }, web && appLook.isDark ? { ...groundStyle } : null]} pointerEvents={gone ? 'none' : 'auto'}>
      <Pressable
        // Tippen klebt einen Sticker an die Stelle (Daria, 27.12.2026) und überspringt nicht mehr die Wartezeit; die Seite
        // geht wie gewohnt, sobald die App geladen ist. pageX statt locationX: locationX zählt ab dem getroffenen Kind.
        onPress={(e) => stickAt(e.nativeEvent.pageX, e.nativeEvent.pageY)}
        style={[styles.area, { paddingTop: videoSpace, paddingBottom: desk ? gearsSize + gap : insets.bottom + space[32] + gearsSize + space[24] }]}
        accessibilityRole="button"
        accessibilityLabel={t('Sticker aufkleben')}
      >
        <View accessibilityRole="image" accessibilityLabel="KiezCoins" style={{ width: logoWidth, height: logoHeight }}>
          <Animated.View
            style={[
              styles.part,
              {
                left: CAT.x * scale,
                top: CAT.y * scale,
                transform: [
                  { translateX: Animated.add(catIn.interpolate({ inputRange: [0, 1], outputRange: [-rollIn, 0] }), catOut.interpolate({ inputRange: [0, 1], outputRange: [0, rollOut] })) },
                  { rotate: catIn.interpolate({ inputRange: [0, 1], outputRange: [`${-turnsIn * 360}deg`, '0deg'] }) },
                  { rotate: catOut.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${turnsOut * 360}deg`] }) },
                ],
              },
            ]}
          >
            <SvgXml xml={BILDMARKE_SVG} width={catSize} height={catSize} />
          </Animated.View>
          {WORDMARK_LETTERS.map((l, i) => {
            const w = (l.x1 - l.x0) * scale;
            const tilt = i % 2 ? '-14deg' : '12deg';
            const outTilt = i % 2 ? '18deg' : '-16deg';
            return (
              <Animated.View
                key={`${l.char}-${i}`}
                style={[
                  styles.part,
                  {
                    left: l.x0 * scale,
                    top: 0,
                    opacity: Animated.multiply(
                      lettersIn[i].interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 1] }),
                      lettersOut[i].interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
                    ),
                    transform: [
                      { translateY: lettersIn[i].interpolate({ inputRange: [0, 1], outputRange: [-logoHeight * 2.2, 0] }) },
                      // Raus: kurz hoch, dann nach unten weg
                      { translateY: lettersOut[i].interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, -logoHeight * 0.4, logoHeight * 3] }) },
                      { rotate: lettersIn[i].interpolate({ inputRange: [0, 1], outputRange: [tilt, '0deg'] }) },
                      { rotate: lettersOut[i].interpolate({ inputRange: [0, 1], outputRange: ['0deg', outTilt] }) },
                    ],
                  },
                ]}
              >
                <Svg width={w} height={logoHeight} viewBox={`${l.x0} 0 ${l.x1 - l.x0} ${MARK_H}`}>
                  <Path d={l.d} fill={color.start.wordmark} />
                </Svg>
              </Animated.View>
            );
          })}
        </View>
      </Pressable>
      <View pointerEvents="none" style={[styles.gears, { bottom: gearsBottom }]}>
        <GearsLoader size={gearsSize} tint={gearTint} tints={gearTints} exit={gearsOut} exitDistance={screenWidth} exitFloor={gearsBottom} phase={bootPhase} />
      </View>
      {/* Sticker kleben über allem, auch über den Zahnrädern */}
      {stickers.map((s) => (
        <Animated.View
          key={s.id}
          pointerEvents="none"
          style={[
            styles.part,
            {
              left: s.x - s.w / 2,
              top: s.y - s.h / 2,
              opacity: s.pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
              transform: [{ rotate: `${s.rot}deg` }, { scale: s.pop.interpolate({ inputRange: [0, 1], outputRange: [1.7, 1] }) }],
            },
          ]}
        >
          <SvgXml xml={s.svg} width={s.w} height={s.h} />
        </Animated.View>
      ))}
    </Animated.View>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { zIndex: 10 },
  area: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  part: { position: 'absolute' },
  gears: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
}));
