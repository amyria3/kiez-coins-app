import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Dimensions, Easing, Pressable, StyleSheet, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { useDesktop } from '@kiezcoins/ui/theme/layout';
import { themed, color, shapes, space, stroke, text } from '@kiezcoins/ui/theme/tokens';
import { Button } from './Button';
import { HandOutline } from './HandOutline';
import { Icon } from './icons/Icon';
import { useRevealOnOpen } from './Nudge';
import { Text } from './T';

/**
 * Hauptknopf mit verborgenen Knöpfen dahinter (Daria, 02.12.2026: „Primary Button mit der Aktionsbezeichnung, die
 * anderen Buttons verstecken sich dahinter und werden auf Tap ausgefahren“, „Bau bitte dafür ne neue Komponente“).
 * Für wichtige Sätze von Aktionen, zuerst das Teilen der Digitalen Visitenkarte.
 *
 * Zu: nur der gefüllte Hauptknopf mit dem Namen der Handlung und drei Punkten danach (drei Punkte = es gibt mehr an
 * Ort und Stelle). Offen: Der Hauptknopf wird zweitrangig, heißt „Auswahl zumachen“ mit Kreuz, und seine Form zieht
 * sich nach oben über die übrigen Handlungen, die als Zeilen in ihr stehen. Das ist der offene Zustand, den Daria am
 * 01.12.2026 für alles Auffächern festgelegt hat („möglich, dass der Button verformt wird, damit die Liste quasi im
 * Button ist?“, „dieses Muster müssen wir wiederholen so oft es geht“, PR #771): Was aufgeht, gehört sichtbar zu
 * seinem Knopf und steht nicht als Spalte gleichrangiger Knöpfe daneben. Beim Bau des gefüllten Hauptknopfs (#777)
 * ging das verloren und blieb nur im `Dropdown`; hier steht es wieder für jeden Fan. Ein Tipp auf „Auswahl zumachen“
 * fährt die Form wieder ein (Daria, 02.12.2026: „sonst könnte es sein, dass eine Person zum zweiten Mal drauf drückt“).
 *
 * Anders als `Dropdown` (Auswahl, Liste in der aufgeklappten Pille): Der Fan sind Handlungen als Knöpfe, eher selten
 * (Daria, 02.12.2026: „die Auswahl ist im Grunde ein Drop-down-Menü, Fan ne andere UI-Sache, relativ selten“).
 * Der Fan schließt nur, wenn die Seite `open` auf false setzt.
 *
 * Was ein Knopf aufklappt (QR-Code, Formulare), steht im Fan selbst, nicht in einer anderen Ebene der Seite (Daria,
 * 02.12.2026: „die Option selbst erscheint in einem anderen Layer, das ist doof“): Mit `panel` fahren die übrigen
 * Knöpfe ein, der gewählte wächst über dem Hauptknopf zu einem Kasten mit seiner Aufschrift oben und dem Inhalt
 * darunter, wie die Liste im `Dropdown` in ihrer Pille steht. Das X oben rechts schließt ihn, der Hauptknopf
 * darunter fächert die Knöpfe wieder auf. Die Seite stellt den Fan dann nicht mehr fest über ihren Inhalt, sondern fügt ihn in den Inhalt ein
 * (Daria, 02.12.2026: „ursprünglich überlagert der Button den Screen, fügt sich dann aber auf Tap ein“): Die Seite
 * scrollt wie gewohnt, auch mit Tastatur, und nichts liegt über dem Kasten.
 */
export type FanPanel = { key: string; label: string; content: ReactNode; onClose: () => void };
export type FanItem = { key: string; label: string; onPress: () => void; busy?: boolean };

/** Höhe eines Knopfs und Abstand in der Spalte (Knopfregel: 52 hoch, übereinander) */
const BUTTON_H = 52;
const GAP = space[8];
/** Mindestbreite wie Knöpfe nach Beschriftung (Knopfregel) */
const MIN_WIDTH = 200;

/**
 * Breite und Lage regelt der Fan selbst, keine Seite setzt sie (Daria, 02.12.2026: „Wenn ein Objekt deutlich schmaler
 * sein MUSS als seine Umgebung, dann bekommt ein span die max-w, Inhalte sind ansonsten zentriert, außer es ist eine
 * bewusste Abweichung … mit align-left“). Am Handy füllt er die Breite (Knopfregel), am Desktop so breit wie seine längste
 * Zeile, mittig (Daria, 02.12.2026: „insgesamt ein bisschen weniger breit, natürlich responsiv“). `align="start"` nur als bewusste Abweichung, mit Begründung an der Stelle.
 * `width="fill"`: Die Umgebung gibt die Breite schon vor, z. B. die Leiste unten (CardFanBar).
 */
export function Fan({
  width = 'column',
  align = 'center',
  size,
  ...props
}: FanProps & {
  width?: 'column' | 'fill';
  align?: 'center' | 'start';
  /**
   * `mini`: dieselbe Form und dasselbe Verhalten eine Stufe kleiner, so groß wie die kleine Pille (28 hoch, Schrift
   * klein), für eine Zeile mit Text, z. B. „Teilen“ hinter dem Titel des Schaufensters (Daria, 02.12.2026: „Teilen hier
   * inkonsistent, also brauchen wir einen Mini-Fan für dieses Format“). Ohne Kasten (`panel`).
   */
  size?: 'mini';
}) {
  const { desktop } = useDesktop();
  // Aufgefächert oder mit offenem Kasten steht der Fan ganz im Bild (useRevealOnOpen)
  const reveal = useRevealOnOpen(size === 'mini' ? false : (props.panel?.key ?? props.open));
  if (size === 'mini') return <FanMini {...props} />;
  const fill = width === 'fill' || !desktop;
  return (
    <View ref={reveal} style={fill ? styles.fill : [styles.hug, align === 'start' && styles.start]}>
      <FanBody {...props} />
      {/* Unsichtbar alle Zeilen: Sie geben dem Fan seine Breite, zu wie offen, damit er beim Auffächern nicht springt */}
      {fill ? null : (
        <View style={styles.sizer} aria-hidden pointerEvents="none">
          {/* Zu: der gefüllte Knopf selbst, damit die Breite genau stimmt */}
          <Button label={props.label} icon={props.items.length ? 'more' : undefined} expanded={false} onPress={() => {}} />
          {[t('Auswahl zumachen'), ...props.items.map((i) => i.label)].map((l, i) => (
            <View key={i} style={styles.sizerRow}>
              <Text style={styles.rowText} numberOfLines={1}>
                {l}
              </Text>
              {i === 0 ? <View style={styles.sizerIcon} /> : null}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

type FanProps = {
  /** Name der Handlung, z. B. „Digitale Visitenkarte teilen“; kurz auch eine Rückmeldung wie „Link kopiert“ */
  label: string;
  open: boolean;
  onToggle: () => void;
  /** Von unten nach oben: der erste steht direkt über dem Hauptknopf */
  items: FanItem[];
  /** Aufgeklappte Option, im Fan über dem Hauptknopf */
  panel?: FanPanel | null;
  /**
   * Höhe aller Knöpfe des Fans. Direkt über der unteren Leiste so hoch wie die Leiste (`TAB_BAR_HEIGHT`), dazu so
   * breit wie sie (Daria, 02.12.2026: „Button und Menu gleich hoch und gleich breit“). Sonst 52 nach der Knopfregel.
   */
  height?: number;
};

function FanBody({ label, open, onToggle, items, panel, height = BUTTON_H }: FanProps) {
  const size = height === BUTTON_H ? undefined : { minHeight: height };
  const progress = useRef(new Animated.Value(open ? 1 : 0)).current;
  // Knöpfe bleiben stehen, bis sie ganz eingefahren sind
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open) setShown(true);
    const run = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: open ? 260 : 200,
      easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    run.start(({ finished }) => finished && !open && setShown(false));
    return () => run.stop();
  }, [open, progress]);

  if (panel) {
    return (
      <View style={styles.stack}>
        <FanBox key={panel.key} panel={panel} />
        {/* Ohne weitere Knöpfe ist der Kasten die ganze Handlung: kein zweiter, gleicher Knopf darunter */}
        {items.length ? <Button label={label} icon="more" expanded={false} onPress={onToggle} style={size} /> : null}
      </View>
    );
  }
  if (!shown) return <Button label={label} icon={items.length ? 'more' : undefined} expanded={false} onPress={onToggle} style={size} />;
  return (
    <Animated.View
      style={[{ opacity: progress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }) }]}
      pointerEvents={open ? 'auto' : 'none'}
    >
      {/* Die Form des zweitrangigen Knopfs, nach oben gestreckt; die Ecken der Pille liegen unten um „Auswahl zumachen“.
          Grund der Seite darin, damit nichts durchscheint; bei Nacht die Fläche als Kontur wie beim Kasten einer Option. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flip]}>
        <HandOutline line={shapes.outlined ? color.accent.outline : shapes.fill} fill={color.bg.screen} width={BOX_LINE} pillHeight={height} />
      </View>
      <View accessibilityRole="menu">
        {/* Oberster zuerst, damit die Liste von oben nach unten liest; der erste steht direkt über „Auswahl zumachen“ */}
        {[...items].reverse().map((item, r) => {
          const k = items.length - 1 - r;
          return (
            <Animated.View
              key={item.key}
              style={{ transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [(k + 1) * BUTTON_H * 0.5, 0] }) }] }}
            >
              <Pressable
                accessibilityRole="menuitem"
                accessibilityState={{ disabled: !!item.busy }}
                disabled={item.busy}
                onPress={item.onPress}
                style={({ pressed }) => [styles.row, (pressed || item.busy) && styles.pressed]}
              >
                <Text style={styles.rowText}>{item.label}</Text>
              </Pressable>
              <View style={styles.divider} />
            </Animated.View>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Auswahl zumachen')}
        accessibilityState={{ expanded: true }}
        onPress={onToggle}
        style={({ pressed }) => [styles.row, { minHeight: height }, pressed && styles.pressed]}
      >
        <Text style={styles.rowText}>{t('Auswahl zumachen')}</Text>
        <Icon name="close" size={18} color={color.accent.outline} />
      </Pressable>
    </Animated.View>
  );
}

/**
 * Der gewählte Knopf als Kasten: dieselbe Form und Kontur wie ein zweitrangiger Knopf, nach oben zum Kasten
 * gestreckt (`HandOutline` mit `pillHeight`: oben die Ecken der Pille, um die Aufschrift). Oben die Aufschrift des
 * Knopfs und das X, darunter der Inhalt.
 */
function FanBox({ panel }: { panel: FanPanel }) {
  const appear = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const run = Animated.timing(appear, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [appear]);
  return (
    <Animated.View
      style={[
        styles.box,
        { opacity: appear, transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [BUTTON_H, 0] }) }] },
      ]}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {/* Kontur wie ein zweitrangiger Knopf, Grund der Seite darin, damit sie nicht durchscheint. Bei Nacht stehen
            Knöpfe als Fläche, Felder aber auch: Auf einer Fläche verschwänden sie. Dort deshalb die Fläche als Kontur. */}
        <HandOutline line={shapes.outlined ? color.accent.outline : shapes.fill} fill={color.bg.screen} width={BOX_LINE} pillHeight={BUTTON_H} />
      </View>
      {/* Aufschrift als Überschrift des Kastens; das X oben rechts schließt ihn (Daria, 02.12.2026: „gib bitte dem
          Kasten mit Optionen trotzdem ein X zum Schließen“). Beidseits gleich eingerückt, damit die Aufschrift mittig
          bleibt. */}
      {/* Drei Spalten (Maria Arkadieff, 2026-12-30: „jedes Item … flex oder grid“): links leer so breit wie das X, damit
          die Aufschrift mittig bleibt, rechts das X auf Höhe der ersten Zeile */}
      <View style={styles.head}>
        <View style={styles.headSide} />
        <View style={styles.headMiddle}>
          <Text style={styles.headText} numberOfLines={2} accessibilityRole="header">
            {panel.label}
          </Text>
        </View>
        <View style={styles.headSide}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Schließen')}
            hitSlop={8}
            onPress={panel.onClose}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          >
            <Icon name="close" size={18} color={color.accent.outline} />
          </Pressable>
        </View>
      </View>
      <View style={styles.content}>{panel.content}</View>
    </Animated.View>
  );
}

/** Höhe der kleinen Pille, die Tippfläche bleibt mit hitSlop 44 */
const MINI_H = 28;
/**
 * Zeilen im offenen Mini-Fan, alle gleich hoch (Daria, 02.12.2026: „Padding in dieser Komponente“): je 4 mehr Luft
 * über und unter der Schrift als in der Pille. Die Form steht deshalb 4 höher, damit „Auswahl zumachen“ mittig auf der
 * Pille bleibt. Seitlich 16 wie die Linien, in jeder Zeile gleich viel Luft.
 */
const MINI_ROW = MINI_H + space[8];
/** Breite des offenen Mini-Fans, bis seine Zeilen gemessen sind */
const MINI_OPEN = 190;

/**
 * Mini-Fan: zu eine kleine gefüllte Pille mit drei Punkten. Offen wird sie zweitrangig und zieht sich nach unten über
 * die Handlungen, wie das `Dropdown` in einer Zeile: oben „Auswahl zumachen ×“ an der Stelle der Pille, darunter die
 * Zeilen. Die Form liegt über dem Inhalt darunter, damit die Zeile mit dem Titel ihre Höhe behält; sie ist so breit
 * wie ihre längste Zeile (Daria, 02.12.2026: „too much empty space“), die Zeilen brechen nicht um.
 */
function FanMini({ label, open, onToggle, items }: FanProps) {
  const reveal = useRevealOnOpen(open, 60);
  const pill = useRef<View>(null);
  // Reicht der Platz rechts nicht, öffnet die Form zur rechten Kante der Pille hin nach links
  const [toLeft, setToLeft] = useState(false);
  // Breite der offenen Form = längste Zeile (flex-row: Titel fill und kürzt, die Form fixed nach Inhalt; Daria,
  // 2026-12-07). Gemessen in einer unsichtbaren Kopie ohne Breitengrenze: Als absolute Form in der schmalen Pille
  // bekäme sie sonst nur deren Breite und kürzte ihre eigenen Zeilen („Auswahl z…“). Höchstens das Fenster minus
  // Rand; nur dann kürzen die Zeilen, das ist die notwendige Ausnahme.
  const [natural, setNatural] = useState(0);
  const [maxW, setMaxW] = useState(0);
  const openW = natural || MINI_OPEN;
  const toggle = () => {
    if (open || !pill.current) return onToggle();
    pill.current.measureInWindow((x, _y, w) => {
      const win = Dimensions.get('window').width;
      const right = x + openW <= win - space[16];
      const left = x + w - openW >= space[16];
      const goLeft = !right && left;
      setToLeft(goLeft);
      setMaxW(Math.max(0, right || !left ? win - space[16] - x : x + w - space[16]));
      onToggle();
    });
  };
  const rows = [t('Auswahl zumachen'), ...items.map((i) => i.label)];
  return (
    <View style={styles.mini}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: false }}
        ref={pill}
        hitSlop={8}
        onPress={toggle}
        style={({ pressed }) => [styles.miniPill, open && styles.hidden, pressed && styles.pressed]}
      >
        <HandOutline fill={color.accent.primary} width={0} />
        <Text style={[styles.miniText, { color: color.text.onAccent }]} numberOfLines={1}>
          {label}
        </Text>
        <View style={styles.miniIcon}>
          <Icon name="more" size={16} color={color.text.onAccent} />
        </View>
      </Pressable>
      <View style={styles.miniMeasure} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
        <View
          style={styles.miniMeasureCol}
          onLayout={(e) => {
            const w = Math.ceil(e.nativeEvent.layout.width);
            setNatural((n) => (n === w ? n : w));
          }}
        >
          {rows.map((label, i) => (
            <View key={i} style={styles.miniRow}>
              <Text style={styles.miniRowText} numberOfLines={1}>
                {label}
              </Text>
              {i === 0 ? <View style={[styles.miniIcon, { width: 12 }]} /> : null}
            </View>
          ))}
        </View>
      </View>
      {open ? (
        <View
          ref={reveal}
          style={[styles.miniOpen, toLeft ? styles.miniOpenLeft : styles.miniOpenRight, natural ? { width: maxW ? Math.min(natural, maxW) : natural } : null]}
        >
          <HandOutline line={shapes.outlined ? color.accent.outline : shapes.fill} fill={color.bg.screen} width={BOX_LINE} pillHeight={MINI_ROW} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Auswahl zumachen')}
            accessibilityState={{ expanded: true }}
            hitSlop={8}
            onPress={onToggle}
            style={({ pressed }) => [styles.miniRow, pressed && styles.pressed]}
          >
            <Text style={styles.miniRowText} numberOfLines={1}>
              {t('Auswahl zumachen')}
            </Text>
            <View style={styles.miniIcon}>
              <Icon name="close" size={12} color={color.accent.outline} />
            </View>
          </Pressable>
          <View accessibilityRole="menu">
            {items.map((item) => (
              <Pressable
                key={item.key}
                accessibilityRole="menuitem"
                accessibilityState={{ disabled: !!item.busy }}
                disabled={item.busy}
                onPress={item.onPress}
                style={({ pressed }) => [styles.miniRow, (pressed || item.busy) && styles.pressed]}
              >
                <View style={styles.miniDivider} />
                <Text style={styles.miniRowText} numberOfLines={1}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Fläche des X oben rechts im Kasten, mit hitSlop 44 tippbar */
const CLOSE = 28;

/** Kontur wie die Knöpfe (Button.tsx, SHAPE_LINE) */
const BOX_LINE = 1.5;

const styles = themed(() => StyleSheet.create({
  // Hülle des Fans: am Handy volle Breite, am Desktop so breit wie die längste Zeile, mittig oder bewusst links
  fill: { alignSelf: 'stretch' },
  hug: { alignSelf: 'center', minWidth: MIN_WIDTH, maxWidth: '100%' },
  sizer: { height: 0, overflow: 'hidden' },
  sizerRow: { flexDirection: 'row', gap: space[8], paddingHorizontal: space[24] },
  // Platz der drei Punkte oder des Kreuzes hinter der Aufschrift
  sizerIcon: { width: 18 },
  start: { alignSelf: 'flex-start' },
  stack: { gap: GAP },
  flip: { transform: [{ scaleY: -1 }] },
  // Zeile wie ein Knopf: gleiche Höhe, Schrift und Farbe, mittig
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[8], minHeight: BUTTON_H, paddingHorizontal: space[24], paddingVertical: space[12] },
  rowText: { ...text.buttonLightOnDark, color: color.accent.outline, textAlign: 'center', flexShrink: 1 },
  // Linie innerhalb der Form, auf Abstand zum Rand wie im Dropdown
  divider: { marginHorizontal: space[16], height: stroke.ultraThin, backgroundColor: color.line.hairline },
  box: { minHeight: BUTTON_H },
  // Aufschrift wie im Knopf: gleiche Höhe, Schrift und Farbe, mittig
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space[8], paddingHorizontal: space[16] },
  // Spalten links und rechts so hoch wie der Knopf: Das X steht mittig zur ersten Zeile, auch wenn die Aufschrift umbricht
  headSide: { width: CLOSE, height: BUTTON_H, justifyContent: 'center' },
  // Lange Aufschriften brechen um, dann mit Luft zur Kante wie im Knopf (paddingVertical dort ebenso 12)
  headMiddle: { flex: 1, minWidth: 0, minHeight: BUTTON_H, paddingVertical: space[12], alignItems: 'center', justifyContent: 'center' },
  close: { width: CLOSE, height: CLOSE, alignItems: 'center', justifyContent: 'center' },
  headText: { ...text.buttonLightOnDark, color: color.accent.outline, textAlign: 'center' },
  content: { gap: space[16], paddingHorizontal: space[16], paddingBottom: space[24] },
  // Mini-Fan: Maße der kleinen Pille (Pill `small`), offen als Form über dem Inhalt darunter
  mini: { position: 'relative', zIndex: 20 },
  miniPill: { flexDirection: 'row', alignItems: 'center', gap: space[6], minHeight: MINI_H, paddingHorizontal: space[12] },
  miniText: { ...text.bodySm },
  hidden: { opacity: 0 },
  // Sonst schrumpft das Zeichen in der Zeile auf null
  miniIcon: { flexShrink: 0 },
  miniOpen: { position: 'absolute', top: -(MINI_ROW - MINI_H) / 2 },
  // Unsichtbare Kopie der Zeilen, ohne Breitengrenze, damit die längste Zeile ihre volle Breite zeigt
  miniMeasure: { position: 'absolute', right: 0, top: 0, width: 4000, height: 0, overflow: 'hidden', opacity: 0 },
  miniMeasureCol: { alignSelf: 'flex-start' },
  miniOpenRight: { left: 0 },
  miniOpenLeft: { right: 0 },
  miniRow: { flexDirection: 'row', alignItems: 'center', gap: space[6], minHeight: MINI_ROW, paddingHorizontal: space[16] },
  miniRowText: { ...text.bodySm, color: color.accent.outline },
  miniDivider: { position: 'absolute', top: 0, left: space[16], right: space[16], height: stroke.ultraThin, backgroundColor: color.line.hairline },
  pressed: { opacity: 0.7 },
}));
