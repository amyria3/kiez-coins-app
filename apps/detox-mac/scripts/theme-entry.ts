// Liest die Werte aus packages/ui im Look Kiez (Klartext), hell und dunkel. Aufruf über theme.mjs.
import { setLook, setShade } from '../../../packages/ui/theme/look';
import * as T from '../../../packages/ui/theme/tokens';

const pick = () => ({
  color: {
    screen: T.color.bg.screen,
    surface: T.color.bg.surface,
    lineRow: T.color.line.row,
    lineSection: T.color.line.section,
    textPrimary: T.color.text.primary,
    textSecondary: T.color.text.secondary,
    onAccent: T.color.text.onAccent,
    accent: T.color.accent.primary,
    signal: T.color.accent.signal,
    marker: T.color.selection.fill,
    toggleOff: T.color.toggle.off,
  },
  text: Object.fromEntries(['headline', 'title', 'settingsHeading', 'body', 'bodyStrong', 'bodyLarge', 'hint'].map((k) => [k, (T.text as any)[k]])),
});

setLook('kiez');
setShade('hell');
const light = pick();
setShade('dunkel');
const dark = pick();
console.log(JSON.stringify({ light, dark, space: T.space, radius: T.radius }));
