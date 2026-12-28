import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Text } from './T';
import { themed, fields, space, text, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { useSpaceText } from '@kiezcoins/ui/theme/signal';

// Rand und Lage laufen im JS-Treiber mit; alle Werte eines Chips teilen sich deshalb denselben Treiber
const native = false;
/** Höhe und Rand wie die kleinen Chips über dem Blatt (Chip `sheet`), damit sie ins 44 hohe Feld passen */
const CHIP_H = 36;
const CHIP_PAD = 12;
const CHIP_LINE = 1;
/** Die übrigen Vorschläge verpuffen: kurz größer werden und verblassen */
const POOF_MS = 220;
/** Der gewählte gleitet an den Anfang des Felds und wird dort zum eingetragenen Text */
const SLIDE_MS = 260;


/**
 * Vorschläge, die im leeren Feld schweben (Daria, 20.12.2026: „schwebend innerhalb des Input und man kann eins
 * anklicken und die anderen verpuffen“). Für `TextField inside`. Gezeigt werden nur so viele, wie in eine Zeile passen,
 * damit das Feld seine Höhe behält. Tippen auf einen: die anderen verpuffen, er gleitet an die Stelle des Texts, verliert
 * seinen Rand, dann steht sein Name im Feld. Tippt man selbst, verpuffen alle. Ist das Feld wieder leer, kommen sie zurück.
 */
export function FieldSuggestions({
  names,
  empty,
  onPick,
  onPressIn,
  flush,
}: {
  names: string[];
  empty: boolean;
  onPick: (name: string) => void;
  /** Vor dem Tippen auf einen Vorschlag, noch bevor das Feld den Fokus verliert (EditableRow speichert sonst beim Verlassen) */
  onPressIn?: () => void;
  /**
   * Ohne eigenen Rand: Die Ebene liegt genau auf einer Eingabe ohne Innenabstand (EditableRow). Die Chips beginnen
   * bündig mit der Bezeichnung darüber, Abstand zwischen ihnen wie in der ChipGroup.
   */
  flush?: boolean;
}) {
  const tone = useSpaceText();
  const [box, setBox] = useState<{ w: number; h: number }>();
  const [widths, setWidths] = useState<Record<number, number>>({});
  const [shown, setShown] = useState(empty);
  const [picked, setPicked] = useState<number>();
  const fade = useRef(names.map(() => new Animated.Value(0))).current;
  const slide = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const line = useRef(new Animated.Value(1)).current;
  const rowRef = useRef<View>(null);
  const holders = useRef<(View | null)[]>([]);

  // Im Feld rundum derselbe Abstand: so viel Luft, wie das Feld über und unter dem Chip lässt
  const inset = flush ? 0 : box ? Math.max(0, (box.h - CHIP_H) / 2) : 0;
  const gap = flush ? space[8] : inset;
  const measured = !!box && names.every((_, i) => widths[i] !== undefined);
  // Lage aus den Breiten errechnet: Im Browser meldet onLayout nur Größenänderungen, nicht, wenn ein Chip nur rückt
  const left = (i: number) => inset + names.slice(0, i).reduce((sum, _, j) => sum + (widths[j] ?? 0) + gap, 0);
  const fits = (i: number) => !!box && widths[i] !== undefined && left(i) + widths[i] <= box.w - inset + 0.5;

  // Feld leer: Vorschläge erscheinen. Feld gefüllt, ohne dass einer gewählt wurde: alle verpuffen.
  useEffect(() => {
    if (empty) {
      setShown(true);
      return;
    }
    if (picked !== undefined || !shown) return;
    Animated.parallel(fade.map((v) => Animated.timing(v, { toValue: 0, duration: POOF_MS, easing: Easing.out(Easing.quad), useNativeDriver: native }))).start(
      ({ finished }) => finished && setShown(false),
    );
  }, [empty]); // eslint-disable-line react-hooks/exhaustive-deps

  // Erst nach dem Messen einblenden, nacheinander, damit nichts aufblitzt, das nicht in die Zeile passt
  useEffect(() => {
    if (!shown || !empty || !measured) return;
    setPicked(undefined);
    slide.setValue({ x: 0, y: 0 });
    line.setValue(1);
    Animated.stagger(
      60,
      fade.map((v, i) => Animated.timing(v, { toValue: fits(i) ? 1 : 0, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: native })),
    ).start();
  }, [shown, empty, measured, box?.w]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shown || !names.length) return null;

  const pick = (i: number) => {
    if (picked !== undefined || !fits(i)) return;
    setPicked(i);
    const chip = holders.current[i];
    if (!rowRef.current || !chip) return slideTo(i, left(i));
    // Lage genau messen, auch Bruchteile von Pixeln; die errechnete aus den Breiten ist im Browser auf ganze Pixel gerundet
    // measureLayout zählt im Browser die Innenabstände der Zeile nicht mit; die Lage auf der Seite stimmt
    const row = rowRef.current;
    chip.measure((_x, _y, _w, _h, chipX) => row.measure((_rx, _ry, _rw, _rh, rowX) => slideTo(i, chipX - rowX)));
  };

  const slideTo = (i: number, x: number) => {
    // Ziel: Die Schrift des Chips steht dort, wo die Eingabe ihren Text beginnt: im TextField Rand plus 12, bündig am Anfang
    const textStart = flush ? 0 : fields.line + CHIP_PAD;
    const to = { x: textStart - CHIP_PAD - CHIP_LINE - x, y: 0 };
    Animated.parallel([
      ...fade.map((v, j) =>
        j === i ? null : Animated.timing(v, { toValue: 0, duration: POOF_MS, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      ).filter((a): a is Animated.CompositeAnimation => !!a),
      Animated.timing(slide, { toValue: to, duration: SLIDE_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: native }),
      Animated.timing(line, { toValue: 0, duration: SLIDE_MS, easing: Easing.in(Easing.quad), useNativeDriver: native }),
    ]).start(() => {
      setShown(false);
      onPick(names[i]);
    });
  };

  const onBox = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((b) => (b && Math.abs(b.w - width) < 0.5 && Math.abs(b.h - height) < 0.5 ? b : { w: width, h: height }));
  };

  return (
    <View ref={rowRef} onLayout={onBox} pointerEvents="box-none" style={[styles.row, { paddingHorizontal: inset, gap }]}>
      {names.map((name, i) => {
        const on = fits(i) && (picked === undefined || picked === i);
        const v = fade[i];
        const chosen = picked === i;
        // Rand halb so kräftig wie der des Felds: erkennbar als Knopf, aber leiser als das Feld selbst
        const ring = withAlpha(tone.secondary, 0.45);
        // Erscheinen: aus etwas kleiner. Verpuffen: etwas größer werden und verblassen.
        const from = picked !== undefined || !empty ? 1.25 : 0.92;
        return (
          // Gemessen an der unbewegten Hülle: Im Browser rechnet onLayout die Skalierung sonst in die Breite ein
          <View
            key={name}
            ref={(node) => {
              holders.current[i] = node;
            }}
            onLayout={(e: LayoutChangeEvent) => {
              const { width } = e.nativeEvent.layout;
              setWidths((all) => (all[i] !== undefined && Math.abs(all[i] - width) < 0.5 ? all : { ...all, [i]: width }));
            }}
            pointerEvents={on ? 'box-none' : 'none'}
          >
          <Animated.View
            pointerEvents={on ? 'auto' : 'none'}
            style={{
              opacity: v,
              transform: chosen
                ? slide.getTranslateTransform()
                : [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) }],
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityElementsHidden={!on}
              importantForAccessibility={on ? 'auto' : 'no-hide-descendants'}
              onPressIn={onPressIn}
              onPress={() => pick(i)}
            >
              <Animated.View
                style={[
                  styles.chip,
                  { borderColor: chosen ? line.interpolate({ inputRange: [0, 1], outputRange: [withAlpha(tone.secondary, 0), ring] }) : ring },
                ]}
              >
                <Text noTranslate numberOfLines={1} style={[styles.label, { color: tone.primary }]}>
                  {name}
                </Text>
              </Animated.View>
            </Pressable>
          </Animated.View>
          </View>
        );
      })}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    // Eine Zeile; was nicht passt, bleibt unsichtbar statt umzubrechen
    row: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
    chip: {
      height: CHIP_H,
      paddingHorizontal: CHIP_PAD,
      justifyContent: 'center',
      borderRadius: CHIP_H / 2,
      borderWidth: CHIP_LINE,
    },
    label: { ...text.body },
  }),
);
