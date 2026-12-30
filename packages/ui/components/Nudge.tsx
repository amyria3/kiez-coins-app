import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { AccessibilityInfo, Alert, Dimensions, Platform, StyleSheet, TextInput, View, type AlertButton, type ScrollViewProps } from 'react-native';
import { ScrollView } from './Scroll';
import { Text } from './T';

import { revealDelta, revealInBrowser, visibleSpan } from '../lib/reveal.mjs';
import { themed, color, radius, space, stroke, text } from '@kiezcoins/ui/theme/tokens';
import { keyboardMetrics } from './keyboardMetrics';

/**
 * Hinweis an der richtigen Stelle, wenn ein Button deaktiviert ist (Daria, 21.10.2026):
 * - Fehlt eine Angabe, scrollt der Screen zum Feld, hebt es hervor und zeigt einen Hinweis darunter.
 *   Die Tastatur bleibt zu, damit die Person erst sieht, was fehlt.
 * - Liegt es an etwas anderem, erscheint eine Meldung (`explain`).
 *
 * Verwendung: `const title = useNudge();` → `<TextField nudge={title} …/>` oder `<NudgeArea nudge={title}>…</NudgeArea>`,
 * am Button `whyDisabled={() => title.nudge('Gib einen Titel ein.')}`.
 */

/** `start`: Ansicht oben mit etwas Luft (Felder). `end`: nur so weit, dass die Ansicht unten ganz zu sehen ist (Buttons). */
type ScrollAlign = 'start' | 'end';
type ScrollTarget = {
  scrollToView: (view: View | null, align?: ScrollAlign) => void;
  /** Führt `change` aus und hält die Ansicht dabei an ihrer Stelle auf dem Bildschirm. */
  holdView: (view: View | null, change: () => unknown) => void;
  /** iPhone und Android: aktives Feld und nächstes Feld nach der Regel in data/reveal.mjs ins Bild holen */
  revealField: (field: View, next: View | null, partial?: boolean) => void;
  /** Die Scrollfläche selbst: Nur sie darf ein Feld ins Bild holen, das in ihr liegt */
  node: () => View | null;
};

/**
 * Scrollflächen der offenen Screens mit ihren Formularfeldern, die jüngste oben. Die Screen-Komponente ruft useNudge()
 * außerhalb ihres SubScreen auf, deshalb läuft das über diese Liste und nicht über einen React-Kontext.
 */
const scrollTargets: { scroll: ScrollTarget; fields: FieldRegistry }[] = [];
const topTarget = () => scrollTargets[scrollTargets.length - 1];

const measureSpan = (view: View) =>
  new Promise<{ top: number; bottom: number }>((resolve) => view.measureInWindow((_x, y, _w, h) => resolve({ top: y, bottom: y + h })));

/** Browser: Feld mit Fokus, das die Tastatur öffnet */
function focusedEditable(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const el = document.activeElement as HTMLElement | null;
  if (!el) return null;
  if (el.tagName === 'INPUT') return /^(button|checkbox|color|file|hidden|image|radio|range|reset|submit)$/.test((el as HTMLInputElement).type) ? null : el;
  return el.tagName === 'TEXTAREA' || el.isContentEditable ? el : null;
}

/** Für Screens mit ScrollView: stellt bereit, dass Felder sich ins Bild scrollen lassen. */
export function useNudgeScroll(scrollRef: RefObject<ScrollView | null>) {
  const offset = useRef(0);
  const scrollToView = useCallback(
    (view: View | null, align: ScrollAlign = 'start') => {
      const scroll = scrollRef.current;
      if (!view || !scroll) return;
      // Steht in der Ansicht ein Feld mit offener Tastatur (aufgeklapptes Formular mit autoFocus), gilt die eine Regel
      // für Felder. Zwei Scrolls nacheinander liefen sonst gegeneinander (Daria, 2026-11-23, Visitenkarte).
      const active = Platform.OS === 'web' ? focusedEditable() : null;
      if (active && (view as unknown as HTMLElement).contains?.(active)) {
        revealFocused();
        return;
      }
      // Lage der Ansicht relativ zur ScrollView berechnen, dann animiert hinscrollen
      const scrollNode = scroll as unknown as View;
      view.measureInWindow((_x, viewY, _w, viewH) => {
        scrollNode.measureInWindow((_sx, scrollY, _sw, scrollH) => {
          let y = offset.current + (viewY - scrollY) - space[24];
          if (align === 'end') {
            const hidden = viewY + viewH + space[24] - (scrollY + scrollH);
            if (hidden <= 0) return;
            y = offset.current + hidden;
          }
          scroll.scrollTo({ y: Math.max(0, y), animated: true });
        });
      });
    },
    [scrollRef],
  );
  const holdView = useCallback(
    (view: View | null, change: () => unknown) => {
      const scroll = scrollRef.current;
      if (!view || !scroll) {
        change();
        return;
      }
      // Erst messen, dann ändern: Das Messen läuft nicht sofort, sonst stünde der neue Inhalt schon da
      view.measureInWindow((_x, before) => {
        const result = change();
        const restore = () =>
          view.measureInWindow((_x2, after) => {
            const delta = after - before;
            if (Math.abs(delta) < 1) return;
            offset.current = Math.max(0, offset.current + delta);
            scroll.scrollTo({ y: offset.current, animated: false });
          });
        // Einmal gleich nach dem neuen Layout, einmal später, falls noch etwas nachlädt. Lädt `change` erst Daten
        // (Promise), zählt die Zeit ab dann: So bleibt ein Schalter unter dem Finger, auch wenn darüber nach dem
        // Speichern neue Abschnitte erscheinen (Daria, 2026-11-25, „Für alle sichtbar“ im Safari am iPhone).
        const settle = () => {
          setTimeout(restore, 50);
          setTimeout(restore, 400);
        };
        if (result instanceof Promise) result.then(settle, settle);
        else settle();
      });
    },
    [scrollRef],
  );
  const revealField = useCallback(
    (field: View, next: View | null, partial = false) => {
      const scroll = scrollRef.current;
      if (!scroll) return;
      Promise.all([measureSpan(field), next ? measureSpan(next) : null, measureSpan(scroll as unknown as View)]).then(
        ([f, n, s]) => {
          // Die Tastatur verdeckt alles unterhalb von Bildschirmhöhe minus Tastaturhöhe
          const screen = Dimensions.get('window').height;
          const delta = revealDelta(f, visibleSpan(s, { top: 0, bottom: screen - keyboardMetrics.height }), n, 24, partial);
          if (Math.abs(delta) < 1) return;
          scroll.scrollTo({ y: Math.max(0, offset.current + delta), animated: true });
        },
      );
    },
    [scrollRef],
  );
  const onScroll = useCallback((y: number) => {
    offset.current = y;
  }, []);
  const node = useCallback(() => {
    const scroll = scrollRef.current as (ScrollView & { getNativeScrollRef?: () => unknown }) | null;
    return ((scroll?.getNativeScrollRef?.() ?? scroll) as View | null) ?? null;
  }, [scrollRef]);
  return useMemo(() => ({ scrollToView, holdView, revealField, onScroll, node }), [scrollToView, holdView, revealField, onScroll, node]);
}

/**
 * Formulare (Daria, 21. und 27.10.2026): „Weiter“, „Fertig“ oder Enter in einem einzeiligen Feld springt ins
 * nächste Feld darunter und scrollt es animiert ins Bild. Nach dem letzten Feld geht es zum Absende-Button:
 * Die Tastatur geht zu, der Screen scrollt zum Button, im Browser bekommt er den Fokus. Ein zweites Enter schickt ab.
 * Die Reihenfolge ergibt sich aus der Lage auf dem Bildschirm.
 */
type FieldEntry = { input: RefObject<TextInput | null>; view: RefObject<View | null> };
type ButtonEntry = { view: RefObject<View | null>; fixed: boolean };
type FieldRegistry = {
  add: (f: FieldEntry) => () => void;
  addButton: (b: ButtonEntry) => () => void;
  next: (from: FieldEntry) => boolean;
  /** Angemeldetes Feld zu einem Eingabeelement und das Feld direkt darunter */
  locate: (input: unknown) => Promise<{ field: FieldEntry; below: FieldEntry | null } | null>;
};
const FieldContext = createContext<FieldRegistry | null>(null);

/** Buttons in der festen ActionBar unter dem Scrollbereich */
export const FixedBarContext = createContext(false);

const measureY = (view: RefObject<View | null>) =>
  new Promise<number>((resolve) => view.current!.measureInWindow((_x, y) => resolve(y)));

function focusButton(view: View) {
  if (Platform.OS === 'web') {
    (view as unknown as HTMLElement).focus?.();
    return;
  }
  // iPhone und Android: Buttons nehmen keinen Tastaturfokus. Der Screenreader springt aber hin.
  try {
    AccessibilityInfo.sendAccessibilityEvent(view, 'focus');
  } catch {
    // ohne Screenreader-Fokus geht es auch
  }
}

function useFieldRegistry(scroll: ScrollTarget): FieldRegistry {
  const fields = useRef<FieldEntry[]>([]);
  const buttons = useRef<ButtonEntry[]>([]);
  return useMemo(
    () => ({
      add: (f) => {
        fields.current.push(f);
        return () => {
          fields.current = fields.current.filter((x) => x !== f);
        };
      },
      addButton: (b) => {
        buttons.current.push(b);
        return () => {
          buttons.current = buttons.current.filter((x) => x !== b);
        };
      },
      // Nächstes Feld unterhalb suchen, fokussieren und hinscrollen, sonst den Absende-Button.
      next: (from) => {
        if (!from.view.current) return false;
        const list = fields.current.filter((f) => f.view.current && f.input.current);
        const targets = buttons.current.filter((b) => b.view.current);
        Promise.all([Promise.all(list.map((f) => measureY(f.view))), Promise.all(targets.map((b) => measureY(b.view)))]).then(
          ([ys, buttonYs]) => {
            const own = ys[list.indexOf(from)];
            const below = list
              .map((f, i) => ({ f, y: ys[i] }))
              .filter((e) => e.f !== from && e.y > own + 1)
              .sort((a, b) => a.y - b.y)[0];
            if (below) {
              below.f.input.current?.focus();
              // Die Tastatur bleibt offen, also meldet sie sich nicht neu: hier selbst ins Bild holen
              revealFocused();
              return;
            }
            // Erst ein Button im Formular unterhalb, sonst der Haupt-Button der ActionBar (der oberste)
            const candidates = targets.map((b, i) => ({ b, y: buttonYs[i] })).filter((e) => e.y > own + 1);
            const pick = (fixed: boolean) => candidates.filter((e) => e.b.fixed === fixed).sort((a, b) => a.y - b.y)[0];
            const button = (pick(false) ?? pick(true))?.b;
            from.input.current?.blur();
            const view = button?.view.current;
            if (!button || !view) return;
            if (!button.fixed) scroll.scrollToView(view, 'end');
            focusButton(view);
          },
        );
        return true;
      },
      locate: async (input) => {
        const list = fields.current.filter((f) => f.view.current && f.input.current);
        const field = list.find((f) => f.input.current === input);
        if (!field) return null;
        const ys = await Promise.all(list.map((f) => measureY(f.view)));
        const own = ys[list.indexOf(field)];
        const below = list
          .map((f, i) => ({ f, y: ys[i] }))
          .filter((e) => e.f !== field && e.y > own + 1)
          .sort((a, b) => a.y - b.y)[0];
        return { field, below: below?.f ?? null };
      },
    }),
    [scroll],
  );
}

/** Für TextField: meldet das Feld an und liefert „weiter zum nächsten Feld“. */
export function useNextField(input: RefObject<TextInput | null>, view: RefObject<View | null>) {
  const registry = useContext(FieldContext);
  const entry = useRef<FieldEntry>({ input, view }).current;
  useEffect(() => registry?.add(entry), [registry, entry]);
  return registry ? () => registry.next(entry) : undefined;
}

/** Für Button: meldet ihn als mögliches Ziel nach dem letzten Feld an. */
export function useSubmitTarget(view: RefObject<View | null>, enabled: boolean) {
  const registry = useContext(FieldContext);
  const fixed = useContext(FixedBarContext);
  const entry = useRef<ButtonEntry>({ view, fixed }).current;
  entry.fixed = fixed;
  useEffect(() => (enabled ? registry?.addButton(entry) : undefined), [registry, entry, enabled]);
}

/**
 * Ansicht ins Bild scrollen, z. B. das Kommentarfeld, sobald die Tastatur da ist.
 * `end`: nur so weit, dass sie unten ganz zu sehen ist (Keyboard.tsx, aktives Feld über der Tastatur).
 */
export function scrollIntoView(view: View | null, align?: ScrollAlign) {
  topTarget()?.scroll.scrollToView(view, align);
}

/**
 * Was aufklappt, steht danach ganz im Bild (Daria, 02.12.2026: „Wenn ich auf Einladen klicke bitte so scrollen, dass
 * das eingeblendete Menü komplett sichtbar ist – allgemeine UX-Direktive“). Für jedes Bauteil, das sich öffnet: `ref`
 * an die äußere Ansicht, `key` wechselt beim Öffnen (true, Name des Kastens), falsch heißt zu. Gescrollt wird nach dem
 * Aufklappen und nur so weit, dass die Unterkante mit Luft zu sehen ist; steht schon alles da, bleibt die Seite stehen.
 */
export function useRevealOnOpen(key: string | boolean | null | undefined, delay = 280) {
  const ref = useRef<View>(null);
  useEffect(() => {
    if (!key) return;
    const timer = setTimeout(() => scrollIntoView(ref.current, 'end'), delay);
    return () => clearTimeout(timer);
  }, [key, delay]);
  return ref;
}

/**
 * Das aktive Feld ins Bild holen, nach der einen Regel in data/reveal.mjs (Daria, 2026-11-23): Beschriftung, Feld und
 * das nächste Feld darunter stehen mit Luft über der Tastatur. Aufgerufen, sobald die Tastatur steht (Keyboard.tsx),
 * beim Sprung ins nächste Feld und beim Aufklappen eines Formulars. Felder außerhalb von TextField (Kommentare, Chat,
 * Suche) kommen ohne nächstes Feld ins Bild. Mit `suggestions` (Vorschläge unter dem Feld, z. B. Orte): Beschriftung,
 * Feld und die Vorschläge stehen über der Tastatur; passen nicht alle, bleibt das Feld oben stehen (Maria Arkadieff,
 * 2026-12-30: „Input, wenn Vorschläge, besser ausrichten“).
 */
export function revealFocused(suggestions?: View | null) {
  const input = Platform.OS === 'web' ? focusedEditable() : TextInput.State.currentlyFocusedInput();
  if (!input) return;
  // Browser: revealInBrowser sucht die Scrollfläche um das Feld selbst. iPhone und Android: die angemeldete Scrollfläche,
  // in der das Feld liegt, nicht einfach die jüngste. Unter dem Kater-Gespräch blieb der Feed angemeldet; gescrollt wurde
  // dann er, und die Eingabe blieb unter der Tastatur (Daria, 2026-12-29, Bildschirmfoto). Liegt das Feld in keiner
  // angemeldeten Fläche, scrollt nichts: Eine fremde Seite zu verschieben hilft nie.
  const pick = Platform.OS === 'web' ? Promise.resolve(topTarget()) : containingTarget(input as unknown as View);
  pick.then((target) => {
    if (!target) return;
    return target.fields.locate(input).then((found) => {
    const field = (found?.field.view.current ?? input) as unknown as View;
    // Vorschläge zum Feld gehen dem nächsten Feld vor
    const next = suggestions ?? found?.below?.view.current ?? null;
    if (Platform.OS === 'web') revealInBrowser(field as unknown as HTMLElement, next as unknown as HTMLElement | null, keyboardMetrics.safeTop, !!suggestions);
    else target.scroll.revealField(field, next, !!suggestions);
    });
  });
}

/** Liegt `view` in `ancestor`? `measureLayout` meldet einen Fehler, wenn `ancestor` kein Vorfahre ist (Fabric). */
const isInside = (view: View, ancestor: View) =>
  new Promise<boolean>((resolve) => {
    try {
      view.measureLayout(ancestor, () => resolve(true), () => resolve(false));
    } catch {
      resolve(false);
    }
  });

/** Jüngste angemeldete Scrollfläche, in der das Feld liegt */
async function containingTarget(field: View) {
  for (let i = scrollTargets.length - 1; i >= 0; i--) {
    const entry = scrollTargets[i];
    const node = entry.scroll.node();
    if (node && (await isInside(field, node))) return entry;
  }
  return undefined;
}

/**
 * Scrollfläche mit Eingabefeldern außerhalb von SubScreen und HeroScreen (Kater-Gespräch, Umfrage, Tour, Dialoge): meldet
 * sich an, damit `revealFocused` das aktive Feld in ihr über die Tastatur holen kann (UX_UI_Regeln: Das aktive Feld ist
 * immer zu sehen, Daria 2026-11-15). Eine ScrollView mit Feld darin ist immer diese, nie eine nackte `ScrollView`.
 */
export function FieldScrollView({ ref, onScroll, children, ...props }: ScrollViewProps & { ref?: RefObject<ScrollView | null> }) {
  const own = useRef<ScrollView>(null);
  const scrollRef = ref ?? own;
  const nudge = useNudgeScroll(scrollRef);
  return (
    <NudgeScrollProvider value={nudge}>
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        {...props}
        onScroll={(e) => {
          nudge.onScroll(e.nativeEvent.contentOffset.y);
          onScroll?.(e);
        }}
      >
        {children}
      </ScrollView>
    </NudgeScrollProvider>
  );
}


/**
 * Ansicht an ihrer Stelle auf dem Bildschirm halten, während sich darüber etwas ändert, z. B. das Kommentarfeld
 * nach dem Abschicken (Daria, 2026-11-09). `change` führt die Änderung aus.
 */
export function holdInView(view: View | null, change: () => unknown) {
  const target = topTarget();
  if (target) target.scroll.holdView(view, change);
  else change();
}

/** Meldet die Scrollfläche eines Screens an, solange er offen ist. */
export function NudgeScrollProvider({ value, children }: { value: ScrollTarget; children: ReactNode }) {
  const registry = useFieldRegistry(value);
  useEffect(() => {
    const entry = { scroll: value, fields: registry };
    scrollTargets.push(entry);
    return () => {
      const i = scrollTargets.indexOf(entry);
      if (i >= 0) scrollTargets.splice(i, 1);
    };
  }, [value, registry]);
  return <FieldContext.Provider value={registry}>{children}</FieldContext.Provider>;
}

export type Nudge = {
  ref: RefObject<View | null>;
  hint?: string;
  nudge: (hint: string) => void;
  clear: () => void;
};

/** Ein Feld, auf das ein deaktivierter Button zeigen kann. */
export function useNudge(): Nudge {
  const ref = useRef<View>(null);
  const [hint, setHint] = useState<string>();
  const nudge = useCallback((h: string) => {
    setHint(h);
    topTarget()?.scroll.scrollToView(ref.current);
  }, []);
  const clear = useCallback(() => setHint(undefined), []);
  return { ref, hint, nudge, clear };
}

/** Meldung für Buttons, die aus einem anderen Grund nicht gehen. Mit `buttons` bietet sie Wege weiter an. */
export function explain(title: string, message?: string, buttons?: AlertButton[]) {
  Alert.alert(title, message, buttons);
}

/**
 * „Als Entwurf speichern“ ohne Inhalt: echte Wahl statt nur „OK“ (Daria, 28.11.2026).
 * Reihenfolge wie von Daria: oben „Nichts posten, zurück zum Feed“ (verlässt das Formular), darunter „Weiter posten“ (schließt nur den Dialog).
 */
export function nothingToSave(message: string, onLeave: () => void, leaveLabel = 'Nichts posten, zurück zum Feed') {
  Alert.alert('Noch nichts zu speichern', message, [{ text: leaveLabel, onPress: onLeave }, { text: 'Weiter posten' }]);
}

/**
 * Rahmen für Ziele, die kein Textfeld sind (Foto, Auswahl, Schalter): hebt sie hervor und zeigt den Hinweis darunter.
 */
export function NudgeArea({ nudge, children }: { nudge: Nudge; children: ReactNode }) {
  return (
    <View ref={nudge.ref} style={[styles.area, nudge.hint ? styles.areaActive : null]}>
      {children}
      {nudge.hint ? <Text style={styles.hint}>{nudge.hint}</Text> : null}
    </View>
  );
}

// Fehlende Pflichtangaben in der Fehlerfarbe (Daria, 2026-11-12 und 13.11.: „Fehlermeldung“), nicht mehr im Lila
export const nudgeStyles = themed(() => StyleSheet.create({
  hint: { ...text.caption, color: color.accent.error },
}));

const styles = themed(() => StyleSheet.create({
  area: { gap: space[8], borderRadius: radius.md, borderWidth: stroke.thin, borderColor: 'transparent', margin: -space[8], padding: space[8] },
  areaActive: { borderColor: color.accent.error },
  hint: nudgeStyles.hint,
}));
