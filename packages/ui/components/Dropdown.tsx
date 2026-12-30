import { Pressable, StyleSheet, View } from 'react-native';

import { isRtl, t } from '@kiezcoins/sprache/texts';
import { themed, color, fields, font, markerShape, size, space, stroke, text, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { HandOutline } from './HandOutline';
import { Icon, type IconName } from './icons/Icon';
import { useRevealOnOpen } from './Nudge';
import { Pill, pillLine } from './Pill';
import { Text } from './T';

/**
 * Dropdown: eine Auswahl aus einer Liste, z. B. Schaufenster oder Gruppe wechseln (Daria, 02.12.2026: „Die Auswahl
 * ist im Grunde ein Drop-down-Menü“). Für Handlungen als Knöpfe hinter einem Hauptknopf gibt es `Fan` (Fan.tsx).
 * Zu: eine Pille mit Pfeil nach unten. Offen: Die Pille verformt sich und zieht sich über die ganze Breite nach unten,
 * die Einträge stehen in ihr (Daria, 01.12.2026: „möglich, dass der Button verformt wird, damit die Liste quasi im
 * Button ist?“). So gehört die Liste sichtbar zu ihrem Knopf, statt versetzt als fremder Block darunter zu stehen.
 * Oben bleibt die Zeile der Pille mit Pfeil nach oben, ein Tipp darauf klappt wieder zu.
 *
 * Form und Strich wie die Pille (`HandOutline` mit `pillHeight`): im Kiez-Look gezeichnet, im Mono-Look glatt.
 * Zeichen stehen nach dem Text (Daria, 01.12.2026: „Icon immer nach Label“), auch Haken und Plus.
 */
export type DropdownOption = {
  key: string;
  label: string;
  /** Gewählt: Haken nach dem Text, Schrift kräftiger */
  selected?: boolean;
  /** Namen von Gruppen und Schaufenstern nicht übersetzen */
  noTranslate?: boolean;
  icon?: IconName;
  /** Läuft gerade (z. B. Senden): ausgegraut, nicht tippbar */
  busy?: boolean;
  onPress: () => void;
};

export function Dropdown({
  open,
  onToggle,
  showLabel,
  closeLabel,
  options,
  direction = 'down',
}: {
  /** `up`: Knopf unten, die Einträge fächern nach oben auf, z. B. fest über der Leiste der App (Visitenkarte) */
  direction?: 'down' | 'up';
  open: boolean;
  onToggle: () => void;
  showLabel: string;
  closeLabel: string;
  options: DropdownOption[];
}) {
  // chevron-right ist in Arabisch und Hebräisch gespiegelt: runter heißt aufklappen, rauf zuklappen
  const up = direction === 'up';
  // Offen steht die Liste ganz im Bild (useRevealOnOpen)
  const reveal = useRevealOnOpen(open, 60);
  const turn = (open !== up ? -90 : 90) * (isRtl() ? -1 : 1);
  const chevron = (
    <View style={{ transform: [{ rotate: `${turn}deg` }] }}>
      <Icon name="chevron-right" size={14} color={color.text.primary} />
    </View>
  );
  if (!open) return <Pill label={showLabel} expanded={false} onPress={onToggle} glyph={chevron} />;
  const head = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(closeLabel)}
      accessibilityState={{ expanded: true }}
      onPress={onToggle}
      style={({ pressed }) => [styles.head, pressed && styles.pressed]}
    >
      <Text style={styles.headText} numberOfLines={1}>
        {closeLabel}
      </Text>
      {chevron}
    </Pressable>
  );
  const list = (
    <View accessibilityRole="menu">
      {options.map((o) => (
        <Pressable
          key={o.key}
          accessibilityRole="menuitem"
          accessibilityState={{ selected: !!o.selected, disabled: !!o.busy }}
          disabled={o.busy}
          onPress={o.onPress}
          style={({ pressed }) => [styles.option, (pressed || o.busy) && styles.pressed]}
        >
          {/* Linie innerhalb der Form, auf Abstand zum Rand wie der Text, zum Knopf hin: als Rand der Zeile im Einzug,
              nicht frei darübergelegt (Maria Arkadieff, 2026-12-30: „jedes Item … flex oder grid“) */}
          <View style={[styles.optionRow, up ? styles.dividerBelow : styles.dividerAbove]}>
            {/* Gewählter Eintrag mit Textmarker hinterlegt wie die gewählte Gruppe in der Liste (Daria, 02.12.2026:
                „Könnte man die ausgewählte noch farblich hinterlegen“) */}
            <View style={styles.optionWrap}>
              <View style={[styles.marker, o.selected && styles.markerOn]}>
                <Text noTranslate={o.noTranslate} style={[styles.optionText, o.selected && styles.optionSelected]} numberOfLines={1}>
                  {o.label}
                </Text>
              </View>
            </View>
            {o.selected ? <Icon name="check" size={size.icon} color={color.accent.confirmation} /> : null}
            {o.icon && !o.selected ? <Icon name={o.icon} size={16} color={color.text.primary} /> : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
  return (
    <View ref={reveal} style={[styles.box, up ? styles.boxUp : styles.boxDown]}>
      {/* Nach oben: dieselbe Form gespiegelt, die Ecken der Pille liegen unten am Knopf */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, up && styles.flip]}>
        <HandOutline line={pillLine()} width={fields.line} pillHeight={size.touchTarget} />
      </View>
      {up ? list : head}
      {up ? head : list}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  // Ganze Breite: In einer Reihe von Pillen rücken die übrigen darunter
  box: { width: '100%' },
  boxDown: { paddingBottom: space[6] },
  boxUp: { paddingTop: space[6] },
  flip: { transform: [{ scaleY: -1 }] },
  // Zeile der Pille: gleiche Höhe, gleicher Einzug wie zu
  head: { flexDirection: 'row', alignItems: 'center', gap: space[6], minHeight: size.touchTarget, paddingHorizontal: space[16] },
  headText: { ...text.body, color: color.text.primary, flexShrink: 1 },
  option: { paddingHorizontal: space[16] },
  // Zeile im Einzug: Ihr Rand ist die Linie, so lang wie der Text eingerückt ist, die Höhe bleibt 44 samt Linie
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: space[12], minHeight: size.touchTarget, borderColor: color.line.hairline },
  // Gegenüber gleich viel Polster wie die Linie dick ist: Der Text bleibt genau mittig in der Zeile
  dividerAbove: { borderTopWidth: stroke.ultraThin, paddingBottom: stroke.ultraThin },
  dividerBelow: { borderBottomWidth: stroke.ultraThin, paddingTop: stroke.ultraThin },
  optionWrap: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  // Fläche hinter dem Text, links um ihren Innenabstand vorgezogen, damit die Schrift in der Flucht bleibt
  marker: { maxWidth: '100%', paddingHorizontal: space[8], paddingVertical: space[4], marginLeft: -space[8] },
  // Leicht schräg wie ein Textmarker nur beim gewählten, die übrigen Zeilen bleiben gerade
  markerOn: { ...markerShape, backgroundColor: color.nav.selectedFill ?? withAlpha(color.text.primary, 0.12) },
  optionText: { ...text.body, color: color.text.primary },
  optionSelected: { fontFamily: font.medium, color: color.nav.onMarker ?? color.text.primary },
  pressed: { opacity: 0.7 },
}));
