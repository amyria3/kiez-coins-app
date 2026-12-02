import { memo, useEffect, useId, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { color } from '../../theme/tokens';
import { useLook, appLook } from '../../theme/look';
import { klartextSvgs } from './klartextSvgs';
import { phXml } from './phosphor';
import { coinsSvg, wordmarkSvg, type CatMood } from './brandSvgs';
import { brandArt } from './brandArt';
import { iconSvgs } from './svgs';
import { crownSvg } from './crownSvg';
import { diamondSvgs, type DiamondVariant } from './diamondSvgs';
import { edensteinLine } from './edensteinLine';
import { ICON_SCALE } from './Icon';
// Edenstein: Phosphor hat keinen Edelstein, daher bleibt Font Awesome Free „gem“ (CC BY 4.0)

import { t } from '../../data/texts';

type CatProps = {
  mood?: CatMood;
  /** Höhe in pt (Original 39 pt) */
  height?: number;
  /** Fashionable Look: Farbe des Katers, sonst Textfarbe */
  tint?: string;
};

/**
 * Im Einsatz sind nur noch das Icon „cat“ (lila, dunkle Gläser) und `kater-high` (Daria, 2026-11-05).
 * Normal und money zeigen deshalb das Icon „cat“; `kater-normal` (orange Gläser) und `kater-money` sind raus.
 */
const CAT_ART: Partial<Record<CatMood, string>> = { high: 'kater-high' };
export const Cat = memo(function Cat({ mood = 'default', height = 39, tint }: CatProps) {
  useLook();

  const art = CAT_ART[mood] ? brandArt[CAT_ART[mood]!] : undefined;
  if (!art) {
    const icon = iconSvgs.cat;
    return <SvgXml xml={icon.svg(color.brand.signature)} width={(icon.width / icon.height) * height} height={height} />;
  }
  return <SvgXml xml={signature(art.svg)} width={(art.width / art.height) * height} height={height} />;
});

/** Lila aus Figma (#8F90FA) gegen die Signaturfarbe des Looks tauschen. Im Kiez-Look bleibt alles, wie es ist. */
const signature = (svg: string) => svg;

/**
 * Schriftzug der Wortbildmarke umfärben: Nur der letzte lila Pfad (die Buchstaben) bekommt die Farbe.
 * Kater, dunkle Brille und gelbgrüner Kreis bleiben wie in der Marke (Daria, 2026-11-15: keine weiße Brille).
 */
export function tintWordmark(svg: string, ink: string): string {
  const i = svg.toUpperCase().lastIndexOf('#7E94FF');
  return i < 0 ? svg : svg.slice(0, i) + ink + svg.slice(i + 7);
}

/**
 * Logo: Wortbildmarke, Kater im gelbgrünen Kreis und Schriftzug „KiezCoins“ (`assets/marke/wortbildmarke.svg`,
 * Daria 2026-11-15), in allen Looks. `tint`: eigene Farbe nur für den Schriftzug, z. B. auf hellem Grund.
 */
export const Logo = memo(function Logo({ height = 24, tint }: { height?: number; tint?: string }) {
  useLook();
  const art = brandArt.wortbildmarke;
  const ink = tint ?? color.brand.wordmark;
  const xml = ink ? tintWordmark(art.svg, ink) : art.svg;
  return <SvgXml xml={xml} width={(art.width / art.height) * height} height={height} />;
});

/** Schriftzug „KIEZ COINS“ (alt, für Stellen ohne Kater) */
export const Wordmark = memo(function Wordmark() {
  useLook();
  return <SvgXml xml={wordmarkSvg(color.brand.signature)} width={131.7} height={24.8} />;
});

/** Zwei Münzen hintereinander: vorn ein ganzer Kreis, hinten nur der Bogen, der hervorschaut */
/** icon/coins mit Verlauf, Standardgröße wie im BountyBadge (19×22) */
export const CoinsIcon = memo(function CoinsIcon({ height = 22 }: { height?: number }) {
  useLook();
  // Klartext: Münzen als Linie in der Farbe des Betrags, Strich 1,5 pt (Daria, 2026-11-29)
  if (appLook.isKlartext) {
    const c = klartextSvgs.coins;
    return <SvgXml xml={c.svg(color.accent.signal, (1.5 * c.height) / height, (2 * c.height) / height)} width={(c.width / c.height) * height + 4} height={height + 4} />;
  }

  return <SvgXml xml={coinsSvg} width={(30 / 35) * height} height={height} />;
});

/** Diamant aus Figma (icon/diamand/1–3), Originalgröße 35 pt hoch. Striche daneben in Textfarbe. */
export const DiamondIcon = memo(function DiamondIcon({
  variant = 1,
  height = 35,
}: {
  variant?: DiamondVariant;
  height?: number;
}) {
  useLook();
  // Kennung ohne Sonderzeichen, damit sie als Verlaufs-id in url(#…) taugt
  const gid = 'g' + useId().replace(/\W/g, '');

  if (appLook.isKlartext || appLook.isMono) {
    const l = appLook.isKlartext ? inkStone(variant, height, gid) : lineStone(variant, height);
    return <SvgXml xml={l.xml} width={l.width} height={l.height} />;
  }
  const d = diamondSvgs[variant];
  return <SvgXml xml={d.svg(color.text.primary)} width={(d.width / d.height) * height} height={height} />;
});

/**
 * Edenstein im Kiez-Look (Daria, 2026-12-01: „Linie UND die Farbe, plus Tinte als Hintergrund INNERHALB des Icons,
 * damit die hellen Farben mehr strahlen“, und zu den Linien-Steinen: „wunderschöne Objekte“). Darias Linie trägt:
 * 1. die Außenkante aus edensteinLine.ts als Strich in Textfarbe, 1,5 pt in jeder Größe wie in Icon.tsx,
 * 2. darin der Verlauf des Figma-Steins als Füllung,
 * 3. Tinte als schmaler Rand innen an der Linie und als Facettenlinien.
 * Rundum Luft (Rand + Linie + 1), damit keine Fläche mit `overflow: hidden` den Strich kappt. `height` ist die Höhe
 * des Steins ohne Luft; `width`/`height` im Ergebnis sind die Maße mit Luft, `air` die Luft in pt.
 */
/**
 * Edenstein im Kiez-Look (Daria, 2026-12-01: „leg mein Icon UND deine Zeichnung einfach übereinander“): Darias
 * Figma-Stein mit seinem Verlauf und seinen Facetten bleibt, wie er ist. Darüber liegt nur die gezeichnete Außenlinie
 * aus edensteinLine, 1,5 pt wie jedes Icon. Der Stein wird auf die Zeichenfläche der Linie (20 × 35) gelegt und an
 * ihr beschnitten, damit nichts über die Linie hinausragt. Keine Tinte dahinter (Daria: „Tinte dahinter lassen wir
 * jetzt erstmal“).
 *
 * `gid`: eigene Kennung für Verlauf und Beschnitt je Stein. Im Web löst der Browser `url(#d1)` auf das erste Element
 * mit dieser id im ganzen Dokument auf. Liegt das in einem versteckten Tab oder einer Seite im Stapel (display:none),
 * zeichnet er keinen Verlauf, und der Stein stand als Ring ohne Farbe da („fast schwarzer Klumpen“).
 */
function inkStone(variant: DiamondVariant, height: number, gid: string, lineCol: string = color.text.primary) {
  const d = edensteinLine[variant];
  const outer = d.svg('X', 1).match(/<path d="([^"]+)"\/>/)?.[1] ?? '';
  // Figma-Stein ohne die Striche daneben, Verlauf und Facetten unverändert, nur die Kennung des Verlaufs eigen
  const src = diamondSvgs[variant].svg('STRICH').replace(/<path[^>]*fill="STRICH"[^>]*\/>/g, '');
  const defs = (src.match(/<defs>.*<\/defs>/)?.[0] ?? '').replace(`id="d${variant}"`, `id="${gid}"`);
  const stone = src
    .replace(/<defs>.*<\/defs>/, '')
    .replace(/<\/?svg[^>]*>/g, '')
    .replace(new RegExp(`url\\(#d${variant}\\)`, 'g'), `url(#${gid})`);
  const c = CRYSTAL_CROP[variant];
  const unit = d.height / height;
  const line = 1.5 * unit;
  const pad = line + 1;
  const outerH = height + (2 * pad) / unit;
  const outerW = ((d.width + 2 * pad) / (d.height + 2 * pad)) * outerH;
  const xml =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${d.width + 2 * pad} ${d.height + 2 * pad}" fill="none">` +
    `${defs}<clipPath id="${gid}c"><path d="${outer}"/></clipPath>` +
    `<g clip-path="url(#${gid}c)"><g transform="scale(${d.width / c.w} ${d.height / c.h}) translate(${-c.x} ${-c.y})">${stone}</g></g>` +
    `<path d="${outer}" stroke="${lineCol}" stroke-width="${line}" stroke-linejoin="round"/></svg>`;
  return { xml, width: outerW, height: outerH, ratio: d.width / d.height, air: pad / unit };
}

/**
 * Edenstein im Mono-Look (Daria, 2026-12-02: „für Mono die nehmen, ohne Farbe“): nur die gezeichnete Linie aus
 * edensteinLine mit ihren Facetten, in Textfarbe, 1,5 pt wie jedes Icon, kein Verlauf. Luft rundum wie bei inkStone.
 */
function lineStone(variant: DiamondVariant, height: number, lineCol: string = color.text.primary) {
  const d = edensteinLine[variant];
  const unit = d.height / height;
  const line = 1.5 * unit;
  const pad = line + 1;
  const outerH = height + (2 * pad) / unit;
  const outerW = ((d.width + 2 * pad) / (d.height + 2 * pad)) * outerH;
  return { xml: d.svg(lineCol, line, pad), width: outerW, height: outerH, ratio: d.width / d.height, air: pad / unit };
}

/** Krone aus Figma (icon/crown) mit Verlauf. Export 43 × 40, Striche daneben in Textfarbe. */
export const CrownIcon = memo(function CrownIcon({ height = 40, fill }: { height?: number; fill?: string }) {
  useLook();
  // Mono: Linien-Krone aus Phosphor wie die übrigen Icons (Daria, 2026-11-28: „Gesucht: Icon im passenden Stil“)
  if (appLook.isMono) return <SvgXml xml={phXml('crown-simple', fill ?? color.text.primary)} width={height} height={height} />;
  // Klartext (2026-11-29): Darias Krone als Linie, Strich 1,5 pt
  if (appLook.isKlartext) {
    const c = klartextSvgs.crown;
    return <SvgXml xml={c.svg(fill ?? color.text.primary, (1.5 * c.height) / height, (2 * c.height) / height)} width={(c.width / c.height) * height + 4} height={height + 4} />;
  }
  return (
    <SvgXml
      // Große Icons im Kiez-Look in color.icon.large (Daria, 2026-11-05: Krone im Konto); `fill` setzt eine eigene Farbe
      xml={crownSvg.svg(fill ?? (height >= 18 ? color.icon.large : color.text.primary))}
      width={(crownSvg.width / crownSvg.height) * height}
      height={height}
    />
  );
});

/**
 * Einzelne Kristalle ohne die Striche daneben: die drei Diamanten aus Figma, auf den Stein zugeschnitten.
 * Grundlage für den Edenstein-Haufen.
 */
const CRYSTAL_CROP: Record<DiamondVariant, { x: number; y: number; w: number; h: number }> = {
  1: { x: 7.2, y: 0.6, w: 19.8, h: 33 },
  2: { x: 8.6, y: 0, w: 16.4, h: 35 },
  3: { x: 7.6, y: 0, w: 18.4, h: 35 },
};
const crystalSvgs = ([1, 2, 3] as DiamondVariant[]).map((v) => {
  const c = CRYSTAL_CROP[v];
  const stone = diamondSvgs[v].svg('STRICH').replace(/<path[^>]*fill="STRICH"[^>]*\/>/g, '');
  return {
    ratio: c.w / c.h,
    svg: stone
      .replace(/viewBox="[^"]*"/, `viewBox="${c.x} ${c.y} ${c.w} ${c.h}"`)
      .replace(/width="[^"]*" height="[^"]*"/, ''),
  };
});
/** Kristall je Typ: im Fashionable Look immer der glatte Stein */
const stoneOf = (type: number) => crystalSvgs[type];

/**
 * Lage der Kristalle im Haufen, in Kristallbreiten (x) und -höhen (y), in der Reihenfolge, wie sie dazukommen:
 * 1 steht, 2 daneben, 3 liegt davor, 4 liegt obendrauf, 5 und 6 hinten außen, 7 und 8 vorn außen,
 * 9 und 10 oben daneben. `z`: hinten 0, oben 1, vorn 2. Vorn größer, hinten etwas dunkler, jeder leicht gedreht,
 * die Typen wechseln sich ab.
 */
const PILE: { x: number; y: number; z: number; rot: number; scale: number; type: 0 | 1 | 2 }[] = [
  { x: 0, y: 0, z: 0, rot: -6, scale: 1, type: 0 },
  { x: 0.8, y: 0.05, z: 0, rot: 10, scale: 0.95, type: 1 },
  { x: 0.4, y: 0.45, z: 2, rot: -4, scale: 1.1, type: 2 },
  { x: 0.42, y: -0.52, z: 1, rot: 16, scale: 0.9, type: 1 },
  { x: -0.8, y: 0.1, z: 0, rot: -14, scale: 0.92, type: 2 },
  { x: 1.6, y: 0.1, z: 0, rot: 14, scale: 0.92, type: 0 },
  { x: -0.4, y: 0.48, z: 2, rot: 8, scale: 1.05, type: 1 },
  { x: 1.2, y: 0.48, z: 2, rot: -10, scale: 1.05, type: 0 },
  { x: -0.25, y: -0.46, z: 1, rot: -16, scale: 0.88, type: 0 },
  { x: 1.05, y: -0.46, z: 1, rot: 12, scale: 0.88, type: 2 },
];

/**
 * Edensteine als Haufen: Jeder Stein ist ein Kristall, bis 10 übereinander und nebeneinander gestapelt.
 * Mehr als 10 zeigt den vollen Haufen. `height` ist die Höhe eines Kristalls.
 */
export const EdensteinPile = memo(function EdensteinPile({ amount, height = 24 }: { amount: number; height?: number }) {
  useLook();
  const gid = 'g' + useId().replace(/\W/g, '');
  const n = Math.max(1, Math.min(10, Math.round(amount)));
  const w = height * 0.58;
  const used = PILE.slice(0, n);
  const minX = Math.min(...used.map((p) => p.x));
  const maxX = Math.max(...used.map((p) => p.x));
  const minY = Math.min(...used.map((p) => p.y));
  const maxY = Math.max(...used.map((p) => p.y));
  const order = used.map((p, i) => ({ ...p, i })).sort((a, b) => a.z - b.z || a.i - b.i);
  return (
    <View
      style={{ width: (maxX - minX + 1.1) * w, height: (maxY - minY + 1.1) * height }}
      accessible
      accessibilityLabel={t('{amount} Edensteine', { amount })}
    >
      {order.map((p) => {
        const h = height * p.scale;
        const v = (p.type + 1) as DiamondVariant;
        const lined = appLook.isKlartext ? inkStone(v, h, `${gid}s${p.i}`) : appLook.isMono ? lineStone(v, h) : undefined;
        const crystal = stoneOf(p.type);
        const cw = h * (lined ? lined.ratio : crystal.ratio);
        return (
          <View
            key={p.i}
            style={{
              position: 'absolute',
              left: (p.x - minX) * w + (w - cw) / 2,
              top: (p.y - minY) * height + (height - h),
              opacity: p.z === 0 && n > 2 ? 0.85 : 1,
              // Glatter Stein liegt gerade, damit der Haufen ruhig und symmetrisch wirkt
              transform: [{ rotate: `${p.rot}deg` }],
            }}
          >
            {lined ? <SvgXml xml={lined.xml} width={lined.width} height={lined.height} /> : <SvgXml xml={crystal.svg} width={cw} height={h} />}
          </View>
        );
      })}
    </View>
  );
});

/** Welcher Diamant zu wie vielen Edensteinen passt: 1–3 klein, 4–6 mittel, 7–10 groß */
const diamondFor = (amount?: number): DiamondVariant => (!amount || amount <= 3 ? 1 : amount <= 6 ? 2 : 3);

/**
 * Edenstein, ideelle Bounty in Gruppen. Zeigt den Diamanten aus Figma (DiamondIcon), etwas größer als
 * die angegebene Höhe (ICON_SCALE), damit er neben Text so kräftig wirkt wie die übrigen Icons.
 */
export const EdensteinIcon = memo(function EdensteinIcon({ height = 18, amount }: { height?: number; amount?: number }) {
  useLook();
  return <DiamondIcon variant={diamondFor(amount)} height={Math.round(height * ICON_SCALE)} />;
});

const SPARKLE = '<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><path d="M5 0C5.4 3.3 6.7 4.6 10 5C6.7 5.4 5.4 6.7 5 10C4.6 6.7 3.3 5.4 0 5C3.3 4.6 4.6 3.3 5 0Z" fill="#FFFFFF"/></svg>';

/**
 * Unruhiges Wandern zwischen -1 und 1: jedes Stück mit neuem Ziel und neuer Dauer, ab und zu ein kurzer Ruck.
 * So wiederholt sich nichts, die Bewegung wirkt lebendig und ein wenig sprunghaft.
 */
function useWander(run: boolean, slow: number) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!run) return;
    let alive = true;
    const step = () => {
      if (!alive) return;
      const jolt = Math.random() < 0.18;
      Animated.timing(v, {
        toValue: (Math.random() * 2 - 1) * (jolt ? 1 : 0.6),
        duration: jolt ? 160 + Math.random() * 180 : slow * (0.5 + Math.random()),
        easing: jolt ? Easing.out(Easing.back(2.2)) : Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }).start(({ finished }) => finished && step());
    };
    step();
    return () => {
      alive = false;
      v.stopAnimation();
    };
  }, [v, run, slow]);
  return v;
}

/** Schubs fürs Scrollen: Der Feed meldet, wie weit er sich bewegt; jeder Edenstein reagiert auf seine eigene Art. */
const kickListeners = new Set<(delta: number) => void>();
export function nudgeCrystals(delta: number) {
  if (!delta) return;
  kickListeners.forEach((l) => l(delta));
}

/** Eigene Antwort auf den Schubs: Stärke, Richtung, Verzögerung und Federung je Stein verschieden */
function useScrollKick(run: boolean) {
  const v = useRef(new Animated.Value(0)).current;
  const feel = useRef({
    gain: 0.6 + Math.random() * 0.8,
    delay: Math.random() * 140,
    friction: 2.4 + Math.random() * 2.2,
    tension: 40 + Math.random() * 45,
  }).current;
  useEffect(() => {
    if (!run) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const listener = (delta: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        v.stopAnimation();
        v.setValue(Math.max(-1, Math.min(1, (delta / 40) * feel.gain)));
        Animated.spring(v, { toValue: 0, friction: feel.friction, tension: feel.tension, useNativeDriver: true }).start();
      }, feel.delay);
    };
    kickListeners.add(listener);
    return () => {
      kickListeners.delete(listener);
      clearTimeout(timer);
    };
  }, [v, run, feel]);
  return v;
}

/** Aus einer Kennung (z. B. Challenge-ID) eine feste Zahl, damit jeder Stein sein eigenes Aussehen behält */
function hashSeed(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Ein einzelner, großer Edenstein, der lebt (Daria, 22.10.2026):
 * 1. Schweben: Er hebt, senkt und neigt sich unruhig, mit wechselndem Tempo und gelegentlichem Ruck.
 *    Beim Scrollen im Feed hängt er nach und federt zurück (nudgeCrystals).
 * 2. Funkeln: In unregelmäßigen Abständen blitzt oben am Stein ein Lichtstern auf, der Stein wird dabei kurz größer.
 * Mit „Bewegung reduzieren“ steht er still. `height` ist die Höhe des Kristalls; er darf über seinen Rahmen ragen.
 */
/** `calm`: ruht, ohne Bewegung und Funkeln (z. B. wenn es nichts zu holen gibt) */
export const LivingCrystal = memo(function LivingCrystal(props: { height?: number; amount?: number; seed?: string; calm?: boolean }) {
  useLook();
  return <KiezCrystal {...props} />;
});

const KiezCrystal = memo(function KiezCrystal({
  height = 48,
  seed,
  calm,
}: {
  height?: number;
  amount?: number;
  seed?: string;
  calm?: boolean;
}) {
  useLook();
  const gid = 'g' + useId().replace(/\W/g, '');
  const [reduced, setStill] = useState(false);
  const still = reduced || !!calm;
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
  }, []);
  const bob = useWander(!still, 1500);
  const tilt = useWander(!still, 2100);
  const drift = useWander(!still, 2700);
  const scrollKick = useScrollKick(!still);
  // Je Kennung ein anderer Kristall, mal gespiegelt, mit eigener Grundneigung
  const look = useRef(seed ? hashSeed(seed) : Math.floor(Math.random() * 2 ** 31)).current;
  const flash = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(() => {
        flash.setValue(0);
        Animated.timing(flash, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(next);
      }, 2500 + Math.random() * 4500);
    };
    next();
    return () => clearTimeout(timer);
  }, [flash, still]);
  const crystal = stoneOf(look % 3);
  // Kiez-Look: Darias Stein mit der Linie darüber, Mono: nur die Linie ohne Farbe (Daria, 2026-12-01 und 2026-12-02)
  const variant = ((look % 3) + 1) as DiamondVariant;
  const lined = appLook.isKlartext ? inkStone(variant, height, gid) : appLook.isMono ? lineStone(variant, height) : undefined;
  // Glatter Stein: nie gespiegelt oder schief, er schwebt nur und funkelt
  const mirror = (look >> 3) % 2 === 1;
  const lean = (((look >> 5) % 13) - 6) * 1.5;
  const tiltRange = ['-22deg', '22deg'];
  // Glatter Stein ist breiter als hoch: auf 55 % der Höhe gezeichnet, damit er so breit ist wie der Kristall
  const gemH = height;
  const w = gemH * (lined ? lined.ratio : crystal.ratio);
  const star = height * 0.42;
  return (
    <Animated.View
      style={{
        width: w,
        height,
        justifyContent: 'center',
        transform: [
          { translateX: drift.interpolate({ inputRange: [-1, 1], outputRange: [-height * 0.03, height * 0.03] }) },
          {
            translateY: Animated.add(
              bob.interpolate({ inputRange: [-1, 1], outputRange: [height * 0.05, -height * 0.05] }),
              // Beim Scrollen hängt der Stein etwas nach und federt zurück
              scrollKick.interpolate({ inputRange: [-1, 1], outputRange: [-height * 0.18, height * 0.18] }),
            ),
          },
          {
            rotate: Animated.add(tilt, scrollKick.interpolate({ inputRange: [-1, 1], outputRange: [1.4, -1.4] })).interpolate({
              inputRange: [-2.4, 2.4],
              outputRange: tiltRange,
            }),
          },
          { rotate: `${lean}deg` },
          { scale: flash.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1, 1.08, 1] }) },
          { scaleX: mirror ? -1 : 1 },
        ],
      }}
    >
      {lined ? (
        <View style={{ marginHorizontal: -lined.air, marginVertical: -lined.air }}>
          <SvgXml xml={lined.xml} width={lined.width} height={lined.height} />
        </View>
      ) : (
        <SvgXml xml={crystal.svg} width={w} height={gemH} />
      )}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: height * 0.02,
          right: -star * 0.3,
          width: star,
          height: star,
          opacity: flash.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 0] }),
          transform: [
            { scale: flash.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.2, 1, 0.4] }) },
            { rotate: flash.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) },
          ],
        }}
      >
        <SvgXml xml={SPARKLE} width={star} height={star} />
      </Animated.View>
    </Animated.View>
  );
});

export type { CatMood, DiamondVariant };
