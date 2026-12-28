import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import type { ImageSource } from '../data/types';
import { stroke } from '@kiezcoins/ui/theme/tokens';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';

/**
 * Bilder per Ziehen und Fallenlassen (Daria, 2026-12-01), nur im Browser. Überall dort, wo `choosePhoto` die Mediathek
 * öffnet, nimmt dieselbe Fläche auch Bilder an, die man aus dem Dateimanager herüberzieht. Auf dem Handy ändert sich
 * nichts: Dort gibt es kein Ziehen von Dateien, der Hook tut nichts.
 *
 * Solange ein Bild über der Fläche schwebt, zeigt sie den Zustand, den sie auch beim Drücken hat: den kräftigen
 * Rand in der Fokusfarbe wie ein aktives Feld (`DropRing` oder der eigene Gedrückt-Stil der Fläche).
 */

/** Ziehen nur im Browser mit DOM */
const canDrop = Platform.OS === 'web' && typeof window !== 'undefined';

type DropTransfer = { types?: readonly string[]; items?: DataTransferItemList; files?: FileList; dropEffect?: string } | null;

/** Zieht die Person Dateien (nicht Text oder einen Link aus der Seite)? */
function carriesFiles(data: DropTransfer): boolean {
  return !!data?.types && Array.from(data.types).includes('Files');
}

/**
 * Ist vorab erkennbar, dass keine der Dateien ein Bild ist? Chrome und Firefox nennen die Art schon beim Ziehen,
 * Safari erst beim Fallenlassen; ohne Angabe nimmt die Fläche die Dateien an und prüft sie beim Fallenlassen.
 */
function surelyNoImage(data: DropTransfer): boolean {
  const kinds = data?.items ? Array.from(data.items).map((item) => item.type) : [];
  return kinds.length > 0 && kinds.every((kind) => kind !== '' && !kind.startsWith('image/'));
}

/**
 * Ein Bild, das neben eine Fläche fällt, öffnet der Browser sonst an Stelle der App, und das Formular ist weg.
 * Solange eine Fläche da ist, fängt das Fenster solche Würfe ab. Flächen fangen ihre eigenen vorher ab (`defaultPrevented`).
 */
let guards = 0;
function blockStrayDrop(event: DragEvent) {
  if (event.defaultPrevented || !carriesFiles(event.dataTransfer)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
}
function guardWindow(): () => void {
  if (guards++ === 0) {
    window.addEventListener('dragover', blockStrayDrop);
    window.addEventListener('drop', blockStrayDrop);
  }
  return () => {
    if (--guards === 0) {
      window.removeEventListener('dragover', blockStrayDrop);
      window.removeEventListener('drop', blockStrayDrop);
    }
  };
}

/**
 * Macht die Fläche hinter `dropRef` zum Ziel für Bilder. `onDrop` bekommt alle Bilder des Wurfs in ihrer Reihenfolge,
 * als Blob-Adresse wie aus der Mediathek (expo-image-picker im Browser), damit Hochladen und Zuschneiden gleich bleiben.
 * Ohne `onDrop` (z. B. während des Hochladens) nimmt die Fläche nichts an. `dropRef` ist ein Callback-Ref, so bleibt
 * das Ziel auch dann aktiv, wenn die Fläche erst später erscheint (z. B. die „+“-Kachel bei weiteren Fotos).
 */
export function useImageDrop(onDrop: ((photos: ImageSource[]) => void) | undefined) {
  // react-native-web gibt als Ref den DOM-Knoten heraus
  const [node, setNode] = useState<HTMLElement | null>(null);
  const dropRef = useCallback((view: View | null) => setNode(view as unknown as HTMLElement | null), []);
  const [dragging, setDragging] = useState(false);
  const handler = useRef(onDrop);
  handler.current = onDrop;
  const enabled = canDrop && !!onDrop;

  useEffect(() => {
    if (!enabled || !node?.addEventListener) return;
    // Betreten und Verlassen feuern auch für jedes Kind; erst wenn alle wieder verlassen sind, ist das Bild weg
    let depth = 0;
    const reset = () => {
      depth = 0;
      setDragging(false);
    };
    const accepts = (event: DragEvent) => carriesFiles(event.dataTransfer) && !surelyNoImage(event.dataTransfer);
    const enter = (event: DragEvent) => {
      if (!accepts(event)) return;
      event.preventDefault();
      depth += 1;
      setDragging(true);
    };
    const over = (event: DragEvent) => {
      if (!accepts(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    };
    const leave = (event: DragEvent) => {
      if (!carriesFiles(event.dataTransfer)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const drop = (event: DragEvent) => {
      if (!carriesFiles(event.dataTransfer)) return;
      event.preventDefault();
      reset();
      const files = Array.from(event.dataTransfer?.files ?? []).filter((file) => file.type.startsWith('image/'));
      if (files.length) handler.current?.(files.map((file) => ({ uri: URL.createObjectURL(file) })));
    };
    node.addEventListener('dragenter', enter);
    node.addEventListener('dragover', over);
    node.addEventListener('dragleave', leave);
    node.addEventListener('drop', drop);
    // Abgebrochen (Esc) oder woanders fallen gelassen: Zustand zurücksetzen
    window.addEventListener('drop', reset);
    window.addEventListener('dragend', reset);
    const unguard = guardWindow();
    return () => {
      node.removeEventListener('dragenter', enter);
      node.removeEventListener('dragover', over);
      node.removeEventListener('dragleave', leave);
      node.removeEventListener('drop', drop);
      window.removeEventListener('drop', reset);
      window.removeEventListener('dragend', reset);
      unguard();
      setDragging(false);
    };
  }, [enabled, node]);

  return { dropRef, dragging: enabled && dragging };
}

/**
 * Rand über einer Bildfläche, solange ein Bild darüber schwebt: kräftig und in der Fokusfarbe wie beim aktiven Feld.
 * Liegt innen auf der Fläche, damit nichts springt. `radius` wie die Fläche darunter.
 */
export function DropRing({ radius }: { radius: number }) {
  const accent = useFocusColor();
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        borderRadius: radius,
        borderWidth: stroke.focus,
        borderColor: accent,
        zIndex: 2,
      }}
    />
  );
}
