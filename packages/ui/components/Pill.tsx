import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { themed, color, fields, nameFont, shapes, size, space, text } from '@kiezcoins/ui/theme/tokens';
import { HandOutline } from './HandOutline';
import { Icon, type IconName } from './icons/Icon';
import { Text } from './T';

/**
 * Die eine Pille der App (Daria, 01.12.2026: „Die Pille im Schaufenster hat eine andere Variante, nennen wir sie eben
 * Signal, die Primitives (Farben) ändern sich“). Form, Höhe, Schrift und Abstände sind überall gleich; die Variante
 * tauscht nur die Farben.
 *
 * - `default`: Rand und Schrift in Textfarbe, z. B. „Gruppe verwalten ⚙“, „Andere Gruppen zeigen ⌄“, „Schaufenster ›“.
 * - `signal`: Rand und Schrift in der Signalfarbe des Schaufensters, z. B. „Teilen“ und „Digitale Visitenkarte“ im
 *   Schaufenster-Kopf (Daria, 2026-11-17). Mit `filled` gefüllt, z. B. „<Name> folgen“.
 *
 * Rand als gezeichnete Form (HandOutline) im Kiez-Look, glatt im Mono-Look (Daria, 01.12.2026, PR #749). Zeichen
 * immer nach dem Text (Daria, 01.12.2026: „Icon immer nach Label“), auch der Haken bei „Du folgst“. Mit `name` steht
 * im Text `{name}`: Nur der Name wird gekürzt, der Rest des Satzes bleibt in jeder Sprache stehen.
 */
export type PillVariant = 'default' | 'signal';

export function Pill({
  label,
  name,
  icon,
  glyph,
  variant = 'default',
  filled,
  selected,
  expanded,
  disabled,
  accessibilityLabel,
  onPress,
  small,
  back,
  block,
  iconOnly,
}: {
  label: string;
  /** Wird für `{name}` eingesetzt und als einziger Teil gekürzt */
  name?: string;
  icon?: IconName;
  /** Eigenes Zeichen statt `icon`, z. B. Herz und Haus für „Feed“ */
  glyph?: ReactNode;
  variant?: PillVariant;
  /** Gefüllt statt mit Rand (nur `signal`) */
  filled?: boolean;
  /** Ausgewählt, z. B. „Du folgst“: Haken nach dem Text */
  selected?: boolean;
  /** Klappt etwas auf („Andere Gruppen zeigen“), für Vorlesehilfen */
  expanded?: boolean;
  disabled?: boolean;
  /** Vorgelesener Text, wenn die Aufschrift allein zu knapp ist, z. B. mit dem Namen der Gruppe */
  accessibilityLabel?: string;
  onPress: () => void;
  /**
   * Eine Stufe kleiner, so groß wie die kleinen Knöpfe in „Struktur“ (28 hoch, Rand 12, Schrift klein), für Zeilen in
   * Listen (Daria, 01.12.2026). Die Tippfläche bleibt mit hitSlop 44 hoch.
   */
  small?: boolean;
  /**
   * Zurück zu einer Übersicht: das Zeichen (Pfeil nach links) steht vor dem Text, die eine Ausnahme von „Icon immer nach
   * Label“ (Daria, 02.12.2026: „Wenn es zur Übersicht geht, dann ja zurück, also Pfeil nach links vor dem Label“).
   */
  back?: boolean;
  /** So breit wie der Platz, Inhalt mittig, z. B. die Spalte unter der Switch im Feed einer Gruppe (Daria, 02.12.2026) */
  block?: boolean;
  /**
   * Nur das Zeichen, ohne Wort: rund, so hoch und breit wie die Pille, Zeichen so groß wie in der Pille mit Wort. Für eine Abkürzung neben
   * einer Pille mit Wort, deren Bedeutung das Zeichen allein trägt, z. B. das Zahnrad neben „‹ Deine anderen Gruppen“
   * (Maria Arkadieff, 28.12.2026: „kleinerer Knopf rechts davon mit dem Settings Icon“). `label` wird nur vorgelesen.
   */
  iconOnly?: boolean;
}) {
  const ink = pillInk(variant, filled);
  // Abstand kommt aus `gap`, daher ohne Leerzeichen an den Rändern
  const [before, after = ''] = (name ? label.split('{name}') : [label]).map((p) => p.trim());
  const textStyle = [styles.text, small && styles.textSmall, { color: ink }];
  const mark = selected ? <Icon name="check" size={16} color={ink} /> : (glyph ?? (icon ? <Icon name={icon} size={12} color={ink} /> : null));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (name ? label.replace('{name}', name) : t(label))}
      accessibilityState={{ disabled, selected, expanded }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={small ? 8 : undefined}
      style={({ pressed }) => [styles.pill, small && styles.pillSmall, block && styles.pillBlock, iconOnly && styles.pillIcon, pressed && styles.pressed]}
    >
      {filled ? <HandOutline fill={pillFill()} width={0} /> : <HandOutline line={pillLine(variant)} width={fields.line} />}
      {iconOnly ? mark : null}
      {iconOnly ? null : (
        <>
          {back ? mark : null}
          {/* Zwischen den Teilen des Satzes nur so viel Luft wie ein Leerzeichen, nicht der Abstand zum Zeichen */}
          <View style={styles.words}>
            {before ? (
              <Text style={[textStyle, name && styles.fixed]} numberOfLines={1}>
                {before}
              </Text>
            ) : null}
            {name ? (
              <Text noTranslate numberOfLines={1} style={[textStyle, styles.name, small && styles.nameSmall]}>
                {name}
              </Text>
            ) : null}
            {after ? (
              <Text style={[textStyle, styles.fixed]} numberOfLines={1}>
                {after}
              </Text>
            ) : null}
          </View>
          {back ? null : mark}
        </>
      )}
    </Pressable>
  );
}

/**
 * Farbe des Rands. `default`: immer mit Strich, auch bei Nacht statt als Fläche, wie die Knöpfe im Kalender (Daria,
 * 01.12.2026: „solche Buttons konsistent mit Stroke wie in der Kalenderansicht“). `signal`: Signalfarbe des Schaufensters.
 */
export function pillLine(variant: PillVariant = 'default') {
  if (variant === 'signal') return color.showcaseCards.secondaryOnDark;
  return fields.inkLine || !shapes.outlined ? color.text.primary : color.text.secondary;
}

const pillFill = () => color.showcaseCards.action ?? color.showcaseCards.event;

function pillInk(variant: PillVariant, filled?: boolean) {
  if (variant === 'default') return color.text.primary;
  return filled ? (color.showcaseCards.onAction ?? color.showcaseCards.ink) : color.showcaseCards.secondaryOnDark;
}

const styles = themed(() => StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[6],
    // Höhe der Chips in der ganzen App (2026-11-30)
    minHeight: size.touchTarget,
    paddingHorizontal: space[16],
    maxWidth: '100%',
  },
  pillSmall: { minHeight: 28, paddingHorizontal: space[12] },
  pillBlock: { alignSelf: 'stretch', justifyContent: 'center' },
  // Rund: so breit wie hoch, das Zeichen mittig
  pillIcon: { width: size.touchTarget, paddingHorizontal: 0, justifyContent: 'center' },
  text: { ...text.body, flexShrink: 1 },
  textSmall: { ...text.bodySm },
  // Der Name setzt sich vom festen Wort ab: kursiv in Karla, Medium in Klartext (`nameFont`)
  name: { flexShrink: 1, minWidth: 0, fontFamily: nameFont(text.body.fontFamily) },
  nameSmall: { fontFamily: nameFont(text.bodySm.fontFamily) },
  // Mit `name` behalten die Worte davor und danach ihre volle Breite und brechen nie um; gekürzt wird nur der Name
  // (Daria, 02.12.2026: „Mehr truncate, Titel nur verfügbaren Platz geben“, Raumregel)
  fixed: { flexShrink: 0 },
  words: { flexDirection: 'row', alignItems: 'center', gap: space[4], flexShrink: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
}));
