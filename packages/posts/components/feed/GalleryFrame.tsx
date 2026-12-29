import { createContext, useContext, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { themed, cardState, color, print, size, space, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { appLook } from '@kiezcoins/ui/theme/look';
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
 * hier, als Sofortbild. Unten der breitere Rand mit den Knöpfen, die erst beim Zeigen erscheinen. Der Abzug ist eine
 * Fläche im hellen Weißton ohne Linie auf dem dunkleren Grund (Daria, 2026-11-29: „mit den beiden Farben … und ohne
 * Linie“, „Objekte immer TICK heller als der Hintergrund“). Ein Objekt trägt Ton oder Linie, nie beides.
 */
const framedLook = () => !appLook.isLight || appLook.isKlartext;
/** Die Feed-Wand schaltet den Rahmen ein und nennt die Breite eines Bildes samt Rahmen. 0: kein Rahmen. */
export const GalleryWall = Wall.Provider;

/**
 * In Klartext ist jeder Post ein Abzug, auf jeder Breite (Daria, 2026-11-29: „Hier ist die Insta-Foto Ästhetik
 * verloren“ zum Foto ohne Rahmen am Handy). In den anderen Looks nur in der Wand am Desktop.
 */
const alwaysFramed = () => appLook.isKlartext;
/** Steht der Post gerade gerahmt? Dann sind seine Bilder eckig. */
export function useGalleryFramed() {
  const wall = useContext(Wall);
  return alwaysFramed() || (wall > 0 && framedLook());
}

/**
 * Rand des Abzugs um das Bild, für alle Bild- und Textposts gleich (Daria, 2026-11-29: „Slightly mehr Rand wäre hier vlt
 * cool“): 16 an den Seiten und oben. Unten wird er mit der Knopfzeile breiter wie bei einem Sofortbild.
 */
const FRAME = space[16];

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
  // Außerhalb der Wand (Handy) bleibt die übliche Höhe: Die Breite kennt erst das Layout
  if (!width || !framedLook()) return fallback;
  return Math.round((width - 2 * FRAME) * SHEET_RATIO);
}

/** Für die Knopfzeile: Farbe und Icon-Größe im Rahmen, sonst `null` */
export function useGalleryActions(): { ink: string; icon: number } | null {
  const width = useContext(Wall);
  if (alwaysFramed() && !width) return { ink: print.ink, icon: size.icon };
  if (!width || !framedLook()) return null;
  return { ink: print.ink, icon: iconFor(width) };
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

/**
 * Derselbe Abzug ohne Antwort auf Zeigen, Fokus und Drücken, z. B. um das Foto der geöffneten Post-Ansicht am Desktop
 * (Daria, 2026-12-01: „Der weiße Rahmen darf hier auch bleiben, nur ohne Hoveraktion“). Dort gibt es nichts mehr zu
 * öffnen. Rand rundum gleich, denn darunter stehen keine Knöpfe.
 */
export function PaperFrame({ children }: { children: ReactNode }) {
  return <View style={[styles.frame, styles.still, appLook.isKlartext && styles.frameFlat]}>{children}</View>;
}

/** Steht der Abzug in diesem Look? Wie in der Wand: in den dunklen Looks und in Klartext. */
export const paperFrameOn = framedLook;
/** Rand des Abzugs, damit Seiten das Bild darin passend verkleinern */
export const PAPER_FRAME = FRAME;

/** Geräte ohne Maus (Touch) können nicht hovern: Dort bleiben die Knöpfe immer sichtbar. */
const CAN_HOVER =
  Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(hover: hover)').matches;

/** „Bewegung reduzieren“ im System: Dann hebt sich nichts, die Helligkeit allein antwortet */
const REDUCED_MOTION =
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  !!window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const LIFT = CAN_HOVER && !REDUCED_MOTION ? cardState.lift : 0;

/** Fokus von der Tastatur, nicht vom Klick: Nur dann zeigt der Abzug seinen Fokusrahmen */
const keyboardFocus = (target: unknown) => {
  const el = target as { matches?: (selector: string) => boolean } | null;
  try {
    return !!el?.matches?.(':focus-visible');
  } catch {
    return false;
  }
};

/**
 * Die Knöpfe erscheinen erst, wenn die Maus auf dem Bild steht oder die Tastatur hineinspringt
 * (Daria, 2026-11-28: „Icons nur auf Hover einblenden“). Der Rand des Papiers bleibt, damit nichts springt.
 *
 * Mit `cardState` antwortet der Abzug über die Helligkeit (Daria, 2026-11-29: „noch einen Vorschlag bei dem der Post
 * sich bei hover / focus / touch über die Helligkeit absetzt“): Zeigen und Fokus eine Stufe, Berühren und Drücken eine
 * zweite. Der Tastaturfokus trägt dazu einen Rahmen in Tinte, denn eine Helligkeitsstufe allein ist für die Tastatur
 * zu schwach (WCAG 2.4.7).
 */
function Framed({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [keyFocus, setKeyFocus] = useState(false);
  const [down, setDown] = useState(false);
  const shown = !CAN_HOVER || hover || focus;
  const states = cardState.on;
  const fill = !states ? null : down ? cardState.pressed : hover || keyFocus ? cardState.hover : null;
  // Zeigen hebt den Abzug leicht an, Drücken setzt ihn wieder ab
  const lifted = states && LIFT > 0 && hover && !down;
  return (
    <View
      style={[
        styles.frame,
        appLook.isKlartext && styles.frameFlat,
        states && styles.fill,
        fill ? { backgroundColor: fill } : null,
        states && keyFocus ? styles.focusRing : null,
        lifted ? { transform: [{ translateY: -LIFT }] } : null,
      ]}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => {
        setHover(false);
        setDown(false);
      }}
      onPointerDown={states ? () => setDown(true) : undefined}
      onPointerUp={states ? () => setDown(false) : undefined}
      onPointerCancel={states ? () => setDown(false) : undefined}
      onFocus={(e) => {
        setFocus(true);
        setKeyFocus(keyboardFocus(e.target));
      }}
      onBlur={() => {
        setFocus(false);
        setKeyFocus(false);
      }}
    >
      {children}
      {footer ? <View style={[styles.footer, styles.fade, !shown && styles.hidden]}>{footer}</View> : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  frame: {
    padding: FRAME,
    backgroundColor: print.paper,
    boxShadow: `0 18px 40px ${withAlpha(color.shade.black, 0.45)}`,
    // Luft zum Text unter dem Bild
    marginBottom: space[16],
  },
  // Ruhender Abzug: ohne den Abstand zum Text darunter, der Platz gehört der Seite
  still: { marginBottom: 0 },
  // Klartext: Fläche ohne Schatten, scharfe Ecken wie ein Abzug (Daria, 2026-11-29: „Bitte bei den Posts scharfe Ecken“)
  frameFlat: { boxShadow: 'none', borderRadius: 0 } as object,
  // Unterer Rand des Passepartouts: mehr Luft über den Knöpfen als am Bildrand
  // Seitlich ohne eigenen Abstand: Die Tippflächen der Knöpfe bringen ihn mit, das letzte Icon schließt so mit der
  // Bildkante ab (Rasterlinien 2026-11-29)
  footer: { paddingTop: space[16], paddingBottom: space[4] },
  fade: Platform.OS === 'web' ? ({ transitionProperty: 'opacity', transitionDuration: '160ms' } as object) : {},
  hidden: { opacity: 0 },
  // Helligkeit gleitet wie die Knöpfe
  fill:
    Platform.OS === 'web'
      ? ({ transitionProperty: 'background-color, transform', transitionDuration: '160ms', transitionTimingFunction: 'ease-out' } as object)
      : {},
  focusRing: { outlineWidth: 2, outlineStyle: 'solid', outlineColor: cardState.focusRing, outlineOffset: 2 } as object,
}));
