import { Image } from 'expo-image';
import { memo, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { signStickers, stickerUrl } from '../../data/remote/photos';
import { cleanSticker, resizeAndTurn, type PlacedSticker } from '../../data/stickerPlacement';
import { t } from '@kiezcoins/sprache/texts';
import type { ImageSource } from '../../data/types';
import { useLook } from '@kiezcoins/ui/theme/look';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';
import { themed, color, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { dragPan } from '@kiezcoins/ui/lib/dragPan';

/**
 * Eigene Sticker auf dem Foto (Maria Arkadieff, 2026-12-10). Eine Ebene über dem Foto wie der Text auf dem Foto
 * (PhotoText.tsx): Lage als Anteil der Fläche, Größe als Anteil der kürzeren Seite (data/stickerPlacement.ts).
 * `StickerOverlay` zeigt sie in Feed, Detail und Vorschau, `StickersOnPhoto` lässt sie beim Erstellen verschieben,
 * drehen, größer oder kleiner ziehen und abziehen.
 */

/** Holt fehlende Links zu den Dateien (privater Speicher) und zeichnet neu, sobald sie da sind */
function useStickerSources(paths: string[]) {
  const [, setReady] = useState(0);
  const key = paths.join('|');
  useEffect(() => {
    const missing = paths.filter((p) => !stickerUrl(p));
    if (!missing.length) return;
    let active = true;
    signStickers(missing).then(() => active && setReady((n) => n + 1));
    return () => {
      active = false;
    };
    // `key` steht für die Liste der Pfade
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/**
 * Lage eines Stickers in Pixeln in einer Fläche `w` × `h`. Die Größe misst an der kürzeren Seite: Dasselbe Foto steht
 * beim Erstellen am Desktop quer, im Post hoch. An der Breite gemessen wäre der Sticker quer doppelt so groß.
 */
const frame = (s: PlacedSticker, w: number, h: number) => {
  const side = s.s * Math.min(w, h);
  return { left: s.x * w - side / 2, top: s.y * h - side / 2, width: side, height: side, transform: [{ rotate: `${s.r}deg` }] };
};

/** Sticker über dem Foto, ohne Bedienung. Liegt absolut im Eltern-Element, das das Foto zeigt. */
export const StickerOverlay = memo(function StickerOverlay({ stickers }: { stickers?: PlacedSticker[] }) {
  useLook();
  const [box, setBox] = useState({ w: 0, h: 0 });
  useStickerSources((stickers ?? []).map((s) => s.path));
  if (!stickers?.length) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {box.w
        ? stickers.map((s, i) => (
            <Image key={`${s.path}-${i}`} source={stickerUrl(s.path)} contentFit="contain" style={[styles.sticker, frame(s, box.w, box.h)]} />
          ))
        : null}
    </View>
  );
});

/**
 * Sticker beim Erstellen. Ziehen verschiebt, Tippen wählt einen aus: Dann zeigt er einen Rahmen, oben links das ×
 * zum Abziehen und unten rechts den Griff, der ihn größer, kleiner und schräg zieht. Tippen daneben hebt die Wahl auf.
 * `sources`: Bilder aus den eigenen Kollektionen, damit ein frisch hochgeladener sofort zu sehen ist.
 */
export function StickersOnPhoto({
  value,
  onChange,
  sources,
}: {
  value: PlacedSticker[];
  onChange: (value: PlacedSticker[]) => void;
  sources?: Map<string, ImageSource>;
}) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [selected, setSelected] = useState<number | null>(null);
  const layer = useRef<View>(null);
  const origin = useRef({ x: 0, y: 0 });
  const measure = () => layer.current?.measure((_x, _y, _w, _h, px, py) => (origin.current = { x: px, y: py }));
  useStickerSources(value.filter((s) => !sources?.has(s.path)).map((s) => s.path));
  // Ein neuer Sticker ist gleich ausgewählt, damit Griff und × zu sehen sind
  const count = useRef(value.length);
  useEffect(() => {
    if (value.length > count.current) setSelected(value.length - 1);
    else if (selected !== null && selected >= value.length) setSelected(null);
    count.current = value.length;
  }, [value.length, selected]);

  const update = (i: number, s: PlacedSticker) => onChange(value.map((v, j) => (j === i ? cleanSticker(s) : v)));
  const remove = (i: number) => {
    setSelected(null);
    onChange(value.filter((_, j) => j !== i));
  };

  if (!value.length) return null;
  return (
    <View
      ref={layer}
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
        measure();
      }}
    >
      {/* Tippen daneben hebt die Wahl auf; ohne Wahl gehört das Foto wieder dem Text auf dem Foto */}
      {selected !== null ? (
        <Pressable accessibilityLabel={t('Auswahl aufheben')} style={StyleSheet.absoluteFill} onPress={() => setSelected(null)} />
      ) : null}
      {box.w
        ? value.map((s, i) => (
            <PlacedOne
              key={`${s.path}-${i}`}
              sticker={s}
              source={sources?.get(s.path) ?? stickerUrl(s.path)}
              box={box}
              origin={origin}
              measure={measure}
              selected={selected === i}
              onSelect={() => setSelected(i)}
              onChange={(next) => update(i, next)}
              onRemove={() => remove(i)}
            />
          ))
        : null}
    </View>
  );
}

function PlacedOne({
  sticker,
  source,
  box,
  origin,
  measure,
  selected,
  onSelect,
  onChange,
  onRemove,
}: {
  sticker: PlacedSticker;
  source?: ImageSource;
  box: { w: number; h: number };
  origin: React.RefObject<{ x: number; y: number }>;
  measure: () => void;
  selected: boolean;
  onSelect: () => void;
  onChange: (s: PlacedSticker) => void;
  onRemove: () => void;
}) {
  const focus = useFocusColor();
  const latest = useRef({ sticker, box, onSelect, onChange });
  latest.current = { sticker, box, onSelect, onChange };
  const start = useRef<{ sticker: PlacedSticker; moved: boolean; from: { x: number; y: number } }>({ sticker, moved: false, from: { x: 0, y: 0 } });

  // Ziehen am Sticker verschiebt ihn; Tippen wählt ihn aus
  const move = useRef(
    dragPan({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        start.current = { sticker: latest.current.sticker, moved: false, from: { x: 0, y: 0 } };
        latest.current.onSelect();
      },
      onPanResponderMove: (_, g) => {
        if (Math.abs(g.dx) + Math.abs(g.dy) > 3) start.current.moved = true;
        if (!start.current.moved) return;
        const { box: b, onChange: change } = latest.current;
        const s0 = start.current.sticker;
        change({ ...s0, x: s0.x + g.dx / (b.w || 1), y: s0.y + g.dy / (b.h || 1) });
      },
    }),
  ).current;

  // Griff unten rechts: Abstand und Winkel zur Mitte bestimmen Größe und Drehung
  const handle = useRef(
    dragPan({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (_, g) => {
        measure();
        const { sticker: s, box: b } = latest.current;
        const cx = origin.current.x + s.x * b.w;
        const cy = origin.current.y + s.y * b.h;
        start.current = { sticker: s, moved: false, from: { x: g.x0 - cx, y: g.y0 - cy } };
      },
      onPanResponderMove: (_, g) => {
        const { box: b, onChange: change } = latest.current;
        const s0 = start.current.sticker;
        const cx = origin.current.x + s0.x * b.w;
        const cy = origin.current.y + s0.y * b.h;
        change(resizeAndTurn(s0, start.current.from, { x: g.moveX - cx, y: g.moveY - cy }));
      },
    }),
  ).current;

  return (
    <View style={[styles.placed, frame(sticker, box.w, box.h)]}>
      <View
        style={[StyleSheet.absoluteFill, styles.grab]}
        accessibilityRole="button"
        accessibilityLabel={t('Sticker verschieben')}
        {...move.panHandlers}
      >
        <Image source={source} contentFit="contain" style={StyleSheet.absoluteFill} />
      </View>
      {selected ? (
        <>
          <View pointerEvents="none" style={[styles.outline, { borderColor: focus }]} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Sticker abziehen')}
            onPress={onRemove}
            hitSlop={12}
            style={[styles.knob, styles.remove]}
          >
            <Icon name="close" size={12} color={color.shade.white} />
          </Pressable>
          <View
            accessibilityRole="adjustable"
            accessibilityLabel={t('Sticker größer, kleiner oder schräg ziehen')}
            hitSlop={12}
            style={[styles.knob, styles.handle, { backgroundColor: focus }, styles.grabHandle]}
            {...handle.panHandlers}
          />
        </>
      ) : null}
    </View>
  );
}

/** Durchmesser von × und Griff; die Druckfläche ist mit `hitSlop` 44 groß */
const KNOB = 22;

const styles = themed(() => StyleSheet.create({
  sticker: { position: 'absolute' },
  placed: { position: 'absolute' },
  grab: Platform.OS === 'web' ? ({ cursor: 'grab', touchAction: 'none', userSelect: 'none' } as object) : {},
  grabHandle: Platform.OS === 'web' ? ({ cursor: 'nwse-resize', touchAction: 'none' } as object) : {},
  outline: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 4 },
  knob: {
    position: 'absolute',
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: color.shade.white,
  },
  remove: { top: -KNOB / 2, left: -KNOB / 2, backgroundColor: withAlpha(color.shade.black, 0.75) },
  handle: { right: -KNOB / 2, bottom: -KNOB / 2 },
}));
