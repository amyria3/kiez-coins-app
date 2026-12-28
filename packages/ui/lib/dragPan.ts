import { PanResponder, Platform, type PanResponderCallbacks } from 'react-native';

/**
 * Ziehen ohne Text markieren (Maria Arkadieff, 2026-12-21: „wenn ich was bewege dann nicht simultan Text auswählen“).
 * Im Browser markiert die gedrückte Maus beim Bewegen sonst Text, über den sie fährt. Solange etwas gezogen wird,
 * ist Markieren auf der ganzen Seite aus; eine angefangene Markierung wird aufgehoben. Beim Loslassen wieder an.
 * Jede Ziehfläche der App baut ihren PanResponder deshalb mit `dragPan` statt `PanResponder.create`.
 */
const web = Platform.OS === 'web' && typeof document !== 'undefined';

let held = false;
let before = { user: '', webkit: '' };
const block = (e: Event) => e.preventDefault();

function holdSelection() {
  if (!web || held) return;
  held = true;
  const s = document.body.style as CSSStyleDeclaration & { webkitUserSelect: string };
  before = { user: s.userSelect, webkit: s.webkitUserSelect };
  s.userSelect = 'none';
  s.webkitUserSelect = 'none';
  document.addEventListener('selectstart', block, true);
  window.getSelection()?.removeAllRanges();
}

function releaseSelection() {
  if (!web || !held) return;
  held = false;
  const s = document.body.style as CSSStyleDeclaration & { webkitUserSelect: string };
  s.userSelect = before.user;
  s.webkitUserSelect = before.webkit;
  document.removeEventListener('selectstart', block, true);
}

if (web) {
  // Sicherung: Endet das Ziehen, ohne dass der Responder es meldet (Maus außerhalb des Fensters losgelassen,
  // Fenster gewechselt), ist Markieren trotzdem wieder an
  for (const type of ['mouseup', 'touchend', 'touchcancel', 'pointercancel']) {
    document.addEventListener(type, () => setTimeout(releaseSelection, 0), { capture: true, passive: true });
  }
  window.addEventListener('blur', releaseSelection);
}

/** `PanResponder.create`, der während des Ziehens im Browser kein Markieren von Text zulässt */
export function dragPan(config: PanResponderCallbacks) {
  return PanResponder.create({
    ...config,
    onPanResponderGrant: (e, g) => {
      holdSelection();
      config.onPanResponderGrant?.(e, g);
    },
    onPanResponderRelease: (e, g) => {
      releaseSelection();
      config.onPanResponderRelease?.(e, g);
    },
    onPanResponderTerminate: (e, g) => {
      releaseSelection();
      config.onPanResponderTerminate?.(e, g);
    },
  });
}
