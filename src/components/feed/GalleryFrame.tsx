import { createContext, useContext, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { color, size, space } from '../../theme/tokens';
import { isKlartext, isLight } from '../../theme/look';
import { HandFrame } from '../HandFrame';
import { SHEET_RATIO } from '../TextSheets';

/**
 * Galerie-Rahmen (Daria, 2026-11-28, Variante A „Passepartout“): In der Desktop-Wand hängen die Bilder wie in einer
 * Galerie mit sehr dunklen Wänden, mit breitem weißem Rahmen, eckigen Kanten und weichem Schatten. Nur in der breiten
 * Wand („Nur nicht für schmale Formate“), nicht am Handy und nicht in schmalen Fenstern. In den hellen Looks gibt es
 * keine dunkle Wand, dort bleibt das Bild ohne Rahmen.
 *
 * Die Knöpfe (Herz, Kommentar, Teilen) stehen in Tinte auf dem unteren Rand des Rahmens, wie bei einem Polaroid
 * (Daria, 2026-11-28: „klasse aber mehr Space“). Sie gehören damit sichtbar zum Bild.
 */
const Wall = createContext(0);

/**
 * Klartext (Daria, 2026-11-29: „mehr Flair von nem Instafoto“, „viele Elemente erst auf Hover“): Der Rahmen gilt auch
 * hier, als Sofortbild. Weißes Papier mit gezeichneter Linie statt Schatten, unten der breitere Rand mit den Knöpfen,
 * die erst beim Zeigen erscheinen. Vorher galt der Rahmen nur auf der dunklen Wand, deshalb fehlte er im hellen Klartext.
 */
const framedLook = !isLight || isKlartext;

/** Die Feed-Wand schaltet den Rahmen ein und nennt die Breite eines Bildes samt Rahmen. 0: kein Rahmen. */
export const GalleryWall = Wall.Provider;

/** Hängt der Post gerade gerahmt in der Wand? Dann sind seine Bilder eckig. */
export const useGalleryFramed = () => useContext(Wall) > 0 && framedLook;

/** Tinte auf dem Papier des Rahmens */
const INK = '#161616';
/** Papierweiß des Rahmens: dasselbe Weiß wie alle hellen Flächen im Kiez-Look (`color.paper`) */
const PAPER = color.paper;
/** Breite des Papierrands um das Bild */
const FRAME = space[12];

/**
 * Größe der Icons im Rahmen wächst mit dem Bild (Daria, 2026-11-28: „im Verhältnis etwas kleiner, bitte dynamisches
 * Konzept für Größe“): ein Zwanzigstel der Rahmenbreite, mindestens 16, höchstens die übliche Größe.
 */
const iconFor = (width: number) => Math.max(16, Math.min(size.icon, Math.round(width / 20)));

/**
 * Höhe eines Fotos in der Wand: Es hat das Format der Textblätter (4:5, `SHEET_RATIO`), damit Foto-, Vorher-Nachher-
 * und Textposts dieselbe Anatomie haben (Daria, 2026-11-29: „Möglich, das aneinander anzupassen?“). Außerhalb der Wand
 * gilt `fallback`.
 */
export function useGalleryPhotoHeight(fallback: number): number {
  const width = useContext(Wall);
  if (!width || !framedLook) return fallback;
  return Math.round((width - 2 * FRAME) * SHEET_RATIO);
}

/** Für die Knopfzeile: Farbe und Icon-Größe im Rahmen, sonst `null` */
export function useGalleryActions(): { ink: string; icon: number } | null {
  const width = useContext(Wall);
  if (!width || !framedLook) return null;
  return { ink: isKlartext ? color.text.primary : INK, icon: iconFor(width) };
}

/** Umschließt das Bild eines Posts, `footer` ist die Knopfzeile. Außerhalb der Wand ändert sich nichts. */
export function GalleryFrame({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const on = useGalleryFramed();
  if (!on) {
    return (
      <>
        {children}
        {footer}
      </>
    );
  }
  return <Framed footer={footer}>{children}</Framed>;
}

/** Geräte ohne Maus (Touch) können nicht hovern: Dort bleiben die Knöpfe immer sichtbar. */
const CAN_HOVER =
  Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(hover: hover)').matches;

/**
 * Die Knöpfe erscheinen erst, wenn die Maus auf dem Bild steht oder die Tastatur hineinspringt
 * (Daria, 2026-11-28: „Icons nur auf Hover einblenden“). Der Rand des Papiers bleibt, damit nichts springt.
 */
function Framed({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const shown = !CAN_HOVER || hover || focus;
  return (
    <View
      style={[styles.frame, isKlartext && styles.frameDrawn]}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
    >
      {isKlartext ? <HandFrame fill={color.bg.screen} line={color.text.primary} seed={3} /> : null}
      {children}
      {footer ? <View style={[styles.footer, styles.fade, !shown && styles.hidden]}>{footer}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    padding: FRAME,
    backgroundColor: PAPER,
    boxShadow: '0 18px 40px rgba(0, 0, 0, 0.45)',
    // Luft zum Text unter dem Bild
    marginBottom: space[16],
  },
  frameDrawn: { backgroundColor: 'transparent', boxShadow: 'none' } as object,
  // Unterer Rand des Passepartouts: mehr Luft über den Knöpfen als am Bildrand
  footer: { paddingTop: space[16], paddingBottom: space[4], paddingHorizontal: space[8] },
  fade: Platform.OS === 'web' ? ({ transitionProperty: 'opacity', transitionDuration: '160ms' } as object) : {},
  hidden: { opacity: 0 },
});
