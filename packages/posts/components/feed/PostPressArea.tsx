import { useRef, type ReactNode } from 'react';
import { Platform, Pressable, type View } from 'react-native';

/**
 * Die ganze Postkarte öffnet den Post (Daria, 2026-12-01: „ganzes Bild nicht nur das Foto drin, alles was nicht Icon
 * ist“): Rahmen, Rand unter dem Bild, die Zeile mit Name, Ort und Zeit, der Text darunter. Knöpfe, der Name als Link
 * und andere Tippflächen darin behalten ihre eigene Aktion, denn die innerste Tippfläche gewinnt.
 *
 * Die Fläche ist nur eine Vergrößerung für Maus und Finger, kein eigenes Element: Sie hat keine Rolle, keinen Namen
 * und keinen Tab-Halt. Tastatur und Screenreader erreichen den Post über die Taste auf dem Bild („… öffnen“). So steckt
 * im Web kein Knopf im Knopf, und der Post wird nicht doppelt vorgelesen (Muster „Karte mit einem Link“, Inclusive
 * Components).
 *
 * Text markieren bleibt möglich: Wer über den Text zieht, öffnet nichts (das erledigt react-native-web), und solange in
 * der Karte etwas markiert ist, hebt ein Klick nur die Markierung auf. Wischen und Scrollen übernimmt die Liste. Im Web zeigt der Zeiger überall auf der
 * Karte eine Hand (Pressable).
 */
export function PostPressArea({ onPress, children }: { onPress: () => void; children: ReactNode }) {
  const host = useRef<View>(null);
  // Der Browser hebt eine Markierung schon beim Drücken auf, darum wird sie beim Aufsetzen des Zeigers gemerkt
  const hadSelection = useRef(false);
  const pointerDown = () => {
    hadSelection.current = selectedInside(host.current);
  };
  const press = () => {
    if (hadSelection.current || selectedInside(host.current)) return;
    onPress();
  };
  return (
    <Pressable ref={host} onPointerDown={pointerDown} onPress={press} {...NOT_AN_ELEMENT}>
      {children}
    </Pressable>
  );
}

/**
 * Kein eigenes Element für Tastatur und Screenreader. Am Handy fasst eine Pressable ihren Inhalt sonst zu einem
 * Element zusammen, und die Knöpfe darin wären nicht mehr einzeln erreichbar. Im Web setzt Pressable sonst
 * `tabindex="0"`; `accessible` kennt das Web nicht.
 */
const NOT_AN_ELEMENT = Platform.OS === 'web' ? ({ tabIndex: -1 } as const) : ({ accessible: false, focusable: false } as const);

/** Web: Ist in diesem Element gerade Text markiert? */
function selectedInside(node: unknown): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.getSelection) return false;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed) return false;
  const el = node as Node;
  try {
    // Markierung beginnt oder endet in der Karte, oder sie reicht über die Karte hinweg
    return el.contains(selection.anchorNode) || el.contains(selection.focusNode) || selection.containsNode(el, true);
  } catch {
    return false;
  }
}
