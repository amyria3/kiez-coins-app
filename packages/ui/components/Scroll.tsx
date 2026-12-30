import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  ScrollView as RNScrollView,
  StyleSheet,
  type LayoutChangeEvent,
  type ScrollViewProps,
} from 'react-native';

import { endPadding, fitsWithoutEnd, freeEnd } from '../lib/scrollEnd';

/**
 * ScrollView der ganzen App, mit einer Regel (Maria, 2026-12-29: „hier wird gescrollt, obwohl darunter nichts mehr ist.
 * Das heißt nur wegen Padding. In solchen Fällen, wenn nur noch Padding sichtbar wäre beim Scrollen nicht scrollen
 * lassen. Und das ist eine allgemeine UX-Regel.“): Passt der Inhalt ohne den Abstand am Ende in die Fläche, rollt sie
 * nicht. Der Abstand am Ende bleibt im Layout und wird nur abgeschnitten; gibt es darunter noch Inhalt, rollt die
 * Fläche wie bisher bis einschließlich Abstand. Regel: design/UX_UI_Regeln.md, „Nicht rollen, wenn nur Abstand käme“.
 *
 * Abstand am Ende ist das Polster des Inhalts (`contentContainerStyle`) unten, beim waagerechten Rollen rechts.
 * Abstände aus leeren Views zählen als Inhalt. Alle Seiten importieren `ScrollView` von hier statt aus react-native
 * (scripts/test.mjs prüft das).
 *
 * `coveredEnd`: wie viel vom Abstand am Ende unter schwebenden Knöpfen liegt. Dieser Teil ist kein bloßer Abstand,
 * er hält den Inhalt über dem Knopf frei, und die Fläche rollt, sobald Inhalt darunter läge.
 */
export type ScrollView = RNScrollView;

export function ScrollView({
  ref,
  scrollEnabled = true,
  horizontal,
  contentContainerStyle,
  onLayout,
  onContentSizeChange,
  coveredEnd = 0,
  ...props
}: ScrollViewProps & { ref?: RefObject<RNScrollView | null> | ((r: RNScrollView | null) => void); coveredEnd?: number }) {
  const [box, setBox] = useState(0);
  const [content, setContent] = useState(0);
  const own = useRef<RNScrollView | null>(null);
  const setRef = useCallback(
    (r: RNScrollView | null) => {
      own.current = r;
      if (typeof ref === 'function') ref(r);
      else if (ref) ref.current = r;
    },
    [ref],
  );

  // Vor dem ersten Messen nichts sperren
  const fits = fitsWithoutEnd(box, content, freeEnd(endPadding(StyleSheet.flatten(contentContainerStyle), horizontal), coveredEnd));
  // Ziehen zum Neuladen braucht die Rollfläche auch bei kurzem Inhalt
  const enabled = scrollEnabled && (!fits || !!props.refreshControl);
  // Gesperrt, nachdem schon gerollt war (Fenster größer, Inhalt kleiner): zurück an den Anfang
  useEffect(() => {
    if (fits && !props.refreshControl) own.current?.scrollTo({ x: 0, y: 0, animated: false });
  }, [fits, props.refreshControl]);

  return (
    <RNScrollView
      ref={setRef}
      horizontal={horizontal}
      contentContainerStyle={contentContainerStyle}
      scrollEnabled={enabled}
      onLayout={(e: LayoutChangeEvent) => {
        setBox(horizontal ? e.nativeEvent.layout.width : e.nativeEvent.layout.height);
        onLayout?.(e);
      }}
      onContentSizeChange={(w, h) => {
        setContent(horizontal ? w : h);
        onContentSizeChange?.(w, h);
      }}
      {...props}
    />
  );
}
