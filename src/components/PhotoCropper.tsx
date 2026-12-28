import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, Platform, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@kiezcoins/ui/components/Button';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { Text } from '@kiezcoins/ui/components/T';
import { t } from '@kiezcoins/sprache/texts';
import type { ImageSource } from '../data/types';
import { FEED_POST_MAX_WIDTH, useAppDimensions, useDesktop } from '@kiezcoins/ui/theme/layout';
import { Dialog } from '@kiezcoins/ui/components/Dialog';
import { themed, color, radius, space, text, withAlpha, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { dragPan } from '@kiezcoins/ui/lib/dragPan';

/**
 * Ausschnitt wählen (Daria, 29.10.2026 fürs Profilbild, 01.12.2026 für alle Fotos): Foto im Rahmen verschieben und
 * zoomen, dann „Übernehmen“. Mit einem Finger oder der Maus verschieben, mit zwei Fingern, dem Mausrad oder Minus
 * und Plus zoomen.
 *
 * Ohne `aspect` ist der Rahmen ein Kreis (Profilbild, Logo); gespeichert wird ein Quadrat mit 640 px Kantenlänge,
 * der Kreis entsteht erst in der Anzeige. Mit `aspect` (Breite durch Höhe) ein Rechteck mit der Rundung der Fläche,
 * in der das Foto später steht; die lange Kante wird höchstens 2048 px wie beim Hochladen (`uploadPhoto`).
 */
const MAX_ZOOM = 4;
/** Dialogkarte am Desktop: so breit wie jeder Dialog (Dialog.tsx), dann füllen die Knöpfe die Breite wie dort */
const DIALOG_WIDTH = 360;
/** Höhe von allem außer dem Rahmen im Dialog samt Abstand zum Fensterrand, grob gemessen */
const DIALOG_CHROME = 400;

/** Finger statt Maus, gleiche Prüfung wie in `choosePhoto` */
const coarsePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
const OUT_ROUND = 640;
const OUT_MAX = 2048;

type Size = { w: number; h: number };

export function PhotoCropper({
  uri,
  aspect,
  onDone,
  onCancel,
}: {
  /** Foto zum Zuschneiden; leer = geschlossen */
  uri?: string;
  /** Seitenverhältnis des Rahmens (Breite / Höhe); ohne: Kreis */
  aspect?: number;
  onDone: (uri: string) => void;
  onCancel: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useAppDimensions();
  // Am Desktop als Dialog wie die übrigen Rückfragen, am Handy ganzer Bildschirm (Daria, 01.12.2026: „Layout nicht
  // optimal“, vorher standen die Knöpfe am Desktop links unten, weit weg vom Bild)
  const { desktop } = useDesktop();
  const round = !aspect;
  const ratio = aspect ?? 1;
  // Handy: so breit wie der Bildschirm abzüglich Rand, Kreis höchstens 360. Desktop: Innenbreite der Dialogkarte,
  // höchstens so hoch, dass Titel, Hinweis, Zoom und Knöpfe noch daneben passen.
  const frameW = Math.round(
    desktop
      ? Math.min(DIALOG_WIDTH - 2 * space[24], (screenH - DIALOG_CHROME) * ratio)
      : Math.min(screenW - 2 * space[24], screenH * 0.5 * ratio, round ? 360 : FEED_POST_MAX_WIDTH),
  );
  const frameH = Math.round(frameW / ratio);
  const [size, setSize] = useState<Size>();
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);

  // Natürliche Größe des Fotos; beim Öffnen steht es mittig und füllt den Kreis
  useEffect(() => {
    setSize(undefined);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    if (!uri) return;
    Image.getSize(
      uri,
      (w, h) => setSize({ w, h }),
      () => setSize({ w: 1, h: 1 }),
    );
  }, [uri]);

  // Bei Zoom 1 füllt das Foto den Rahmen gerade ganz aus
  const base = size ? Math.max(frameW / size.w, frameH / size.h) : 1;
  const shown = size ? { w: size.w * base * zoom, h: size.h * base * zoom } : { w: frameW, h: frameH };
  // Das Foto deckt den Rahmen immer ganz ab
  const clampOffset = (o: { x: number; y: number }, z: number) => {
    if (!size) return o;
    const maxX = Math.max(0, (size.w * base * z - frameW) / 2);
    const maxY = Math.max(0, (size.h * base * z - frameH) / 2);
    return { x: Math.min(maxX, Math.max(-maxX, o.x)), y: Math.min(maxY, Math.max(-maxY, o.y)) };
  };

  // Aktueller Stand für die Gesten, ohne die Gesten bei jeder Änderung neu anzulegen
  const live = useRef({ zoom, offset, clampOffset });
  live.current = { zoom, offset, clampOffset };
  const start = useRef({ x: 0, y: 0, zoom: 1, dist: 0, touches: 0 });

  const pan = useMemo(() => {
    const distance = (e: GestureResponderEvent) => {
      const touches = e.nativeEvent.touches;
      if (!touches || touches.length < 2) return 0;
      return Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
    };
    const begin = (e: GestureResponderEvent, dx = 0, dy = 0) => {
      const c = live.current;
      start.current = {
        x: c.offset.x - dx,
        y: c.offset.y - dy,
        zoom: c.zoom,
        dist: distance(e),
        touches: e.nativeEvent.touches?.length ?? 1,
      };
    };
    return dragPan({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => begin(e),
      onPanResponderMove: (e, g) => {
        const c = live.current;
        const touches = e.nativeEvent.touches?.length ?? 1;
        // Ein Finger kommt dazu oder geht: neu ansetzen, sonst springt das Foto
        if (touches !== start.current.touches) begin(e, g.dx, g.dy);
        let z = c.zoom;
        if (touches >= 2 && start.current.dist > 0) {
          z = Math.min(MAX_ZOOM, Math.max(1, (start.current.zoom * distance(e)) / start.current.dist));
          setZoom(z);
        }
        setOffset(c.clampOffset({ x: start.current.x + g.dx, y: start.current.y + g.dy }, z));
      },
    });
  }, []);

  const zoomBy = (factor: number) => {
    const z = Math.min(MAX_ZOOM, Math.max(1, zoom * factor));
    setZoom(z);
    setOffset(clampOffset({ x: offset.x * (z / zoom), y: offset.y * (z / zoom) }, z));
  };

  const confirm = async () => {
    if (!uri || !size || busy) return;
    setBusy(true);
    try {
      // Ausschnitt in Pixeln des Originals: Rahmen-Mitte minus Verschiebung, Kanten = Rahmen / Maßstab
      const scale = base * zoom;
      const cropW = Math.min(size.w, frameW / scale);
      const cropH = Math.min(size.h, frameH / scale);
      const cx = size.w / 2 - offset.x / scale;
      const cy = size.h / 2 - offset.y / scale;
      const originX = Math.max(0, Math.min(size.w - cropW, cx - cropW / 2));
      const originY = Math.max(0, Math.min(size.h - cropH, cy - cropH / 2));
      const outW = round ? Math.min(OUT_ROUND, cropW) : Math.min(cropW, (OUT_MAX * cropW) / Math.max(cropW, cropH));
      const result = await manipulateAsync(
        uri,
        [
          { crop: { originX: Math.round(originX), originY: Math.round(originY), width: Math.round(cropW), height: Math.round(cropH) } },
          { resize: { width: Math.round(outW) } },
        ],
        { format: SaveFormat.JPEG, compress: 0.85 },
      );
      onDone(result.uri);
    } catch {
      // Zum Beispiel ein Foto von einem fremden Server, das der Browser nicht zuschneiden darf: dann unverändert
      onDone(uri);
    } finally {
      setBusy(false);
    }
  };

  // Kreis: außen abgedunkelt. Rechteck: der ganze Rahmen ist der Ausschnitt, nur die Ecken nach der Rundung der Fläche.
  const corner = round ? frameW / 2 : radius.md;
  const ring = `M0 0H${frameW}V${frameH}H0Z M${frameW / 2} 0A${frameW / 2} ${frameH / 2} 0 1 0 ${frameW / 2} ${frameH}A${frameW / 2} ${frameH / 2} 0 1 0 ${frameW / 2} 0Z`;

  // Browser: Mausrad zoomt (Daria, 01.12.2026), zum Mauszeiger hin wäre schöner, die Mitte reicht für den Anfang
  const frameRef = useRef<View>(null);
  useEffect(() => {
    const node = frameRef.current as unknown as HTMLElement | null;
    if (Platform.OS !== 'web' || !node?.addEventListener) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const c = live.current;
      const z = Math.min(MAX_ZOOM, Math.max(1, c.zoom * Math.exp(-event.deltaY / 400)));
      setZoom(z);
      setOffset(c.clampOffset({ x: c.offset.x * (z / c.zoom), y: c.offset.y * (z / c.zoom) }, z));
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [uri]);

  const hint =
    Platform.OS === 'web' && !coarsePointer()
      ? 'Verschiebe das Foto mit der Maus, zoome mit dem Mausrad oder mit Minus und Plus.'
      : 'Verschiebe das Foto mit dem Finger, zoome mit zwei Fingern oder mit Minus und Plus.';

  // Rahmen und Zoom gehören zusammen: Minus und Plus stehen direkt unter dem Bild
  const editor = (
    <View style={styles.editor}>
      <View
        ref={frameRef}
        style={[styles.frame, { width: frameW, height: frameH, borderRadius: round ? 0 : radius.md }, Platform.OS === 'web' && (styles.webFrame as object)]}
        {...pan.panHandlers}
        accessibilityLabel={round ? t('Ausschnitt des Profilbilds') : t('Ausschnitt des Fotos')}
      >
        {uri && size ? (
          <Image
            source={{ uri }}
            style={{
              position: 'absolute',
              width: shown.w,
              height: shown.h,
              left: (frameW - shown.w) / 2 + offset.x,
              top: (frameH - shown.h) / 2 + offset.y,
            }}
            resizeMode="cover"
          />
        ) : null}
        {/* Fängt den Finger ab; im Browser würde sonst das Bild selbst gezogen */}
        <View style={StyleSheet.absoluteFill} />
        {/* Außerhalb des Kreises abgedunkelt, damit man sieht, was im Profilbild landet */}
        {round ? (
          <Svg width={frameW} height={frameH} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Path d={ring} fillRule="evenodd" fill={withAlpha(color.shade.black, 0.55)} />
          </Svg>
        ) : null}
        <View style={[styles.circle, { width: frameW, height: frameH, borderRadius: corner }]} pointerEvents="none" />
      </View>
      <View style={styles.zoomRow}>
        <IconButton icon="minus" accessibilityLabel={t('Kleiner')} onPress={() => zoomBy(1 / 1.2)} />
        <Text style={styles.zoomText}>{Math.round(zoom * 100)} %</Text>
        <IconButton icon="plus" accessibilityLabel={t('Größer')} onPress={() => zoomBy(1.2)} />
      </View>
    </View>
  );
  const buttons = (
    <>
      <Button label={busy ? 'Wird zugeschnitten …' : 'Übernehmen'} busy={busy} onPress={confirm} disabled={!size || busy} />
      <Button label="Abbrechen" variant="ghost" onPress={onCancel} disabled={busy} />
    </>
  );

  return (
    <Modal visible={!!uri} animationType="fade" onRequestClose={onCancel} transparent>
      {desktop ? (
        <Dialog title="Ausschnitt wählen" message={hint} onDismiss={busy ? undefined : onCancel} buttons={buttons}>
          {editor}
        </Dialog>
      ) : (
        <View style={[styles.screen, { paddingTop: insets.top + space[16], paddingBottom: insets.bottom + space[16] }]}>
          {/* Bild direkt unter dem Hinweis, die Knöpfe unten in Daumennähe */}
          <View style={styles.top}>
            <View style={styles.head}>
              <Text style={styles.title} accessibilityRole="header">
                Ausschnitt wählen
              </Text>
              <Text style={styles.hint}>{hint}</Text>
            </View>
            {editor}
          </View>
          <View style={styles.actions}>{buttons}</View>
        </View>
      )}
    </Modal>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[24] },
  top: { alignSelf: 'stretch', alignItems: 'center', gap: space[24] },
  head: { alignSelf: 'stretch', gap: space[8] },
  title: { ...text.headline, color: color.text.primary },
  hint: { ...text.body, color: color.text.secondary },
  frame: { overflow: 'hidden', backgroundColor: color.bg.surface },
  webFrame: { touchAction: 'none', userSelect: 'none' } as object,
  circle: { position: 'absolute', left: 0, top: 0, borderWidth: 2, borderColor: withAlpha(color.shade.white, 0.8) },
  // Rahmen und Zoom als ein Block; im Dialog etwas Luft zum Hinweis darüber
  editor: { alignItems: 'center', gap: space[8], marginTop: space[8] },
  zoomRow: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  zoomText: { ...text.caption, color: color.text.secondary, minWidth: 48, textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: space[8] },
}));

const uriOf = (photo?: ImageSource | null) =>
  typeof photo === 'object' && photo && 'uri' in photo && typeof photo.uri === 'string' ? photo.uri : undefined;

/**
 * Ausschnitt für eine Fotofläche (Daria, 01.12.2026): Nach der Wahl steht das ganze Foto da. „Ausschnitt ändern“ im
 * Menü des Fotos (`cropOption` als `extra` an `choosePhoto`) öffnet den Zuschneider, nie von selbst, damit Posten
 * so schnell bleibt. Zugeschnitten wird immer vom zuletzt gewählten Original, so nimmt ein zweiter Schnitt nichts weg.
 * `picked` statt `onChange` an `choosePhoto` und `useImageDrop` geben, `cropper` irgendwo in die Fläche rendern.
 */
export function usePhotoCrop(onChange: (photo: ImageSource) => void, aspect: number) {
  const original = useRef<string | undefined>(undefined);
  const [cropUri, setCropUri] = useState<string>();
  const picked = (photo: ImageSource) => {
    original.current = uriOf(photo);
    onChange(photo);
  };
  const cropOption = (photo?: ImageSource) => {
    const uri = original.current ?? uriOf(photo);
    return photo && uri ? { text: t('Ausschnitt ändern'), onPress: () => setCropUri(uri) } : undefined;
  };
  const cropper = (
    <PhotoCropper
      uri={cropUri}
      aspect={aspect}
      onCancel={() => setCropUri(undefined)}
      onDone={(uri) => {
        setCropUri(undefined);
        onChange({ uri });
      }}
    />
  );
  return { picked, cropOption, cropper };
}

/** Profilbild und Logo: runder Ausschnitt */
export function AvatarCropper(props: { uri?: string; onDone: (uri: string) => void; onCancel: () => void }) {
  return <PhotoCropper {...props} />;
}
