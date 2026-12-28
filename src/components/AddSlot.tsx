import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { useColumnGap } from '@kiezcoins/ui/theme/layout';
import { appLook } from '@kiezcoins/ui/theme/look';
import { themed, color, fields, page, radius, space, text } from '@kiezcoins/ui/theme/tokens';
import { HandFrame } from '@kiezcoins/ui/components/HandFrame';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Text } from '@kiezcoins/ui/components/T';

/**
 * Platz für etwas Neues (Daria, 01.12.2026): gestrichelt, mit Plus und dem, was hinzukommt, z. B. „Termin
 * hinzufügen“. Gestrichelt heißt in der App „noch offen“ (Abzeichen, die noch nicht gewonnen sind, leeres Fotofeld,
 * das Plus für weitere Fotos), deshalb steht es dort, wo das Neue erscheinen wird, und ist selbst der Knopf.
 *
 * Damit haben Eigentümer-Aktionen zwei Formen: Drei Punkte bearbeiten, was schon da ist, das gestrichelte Feld legt
 * etwas Neues an. Nur wer anlegen darf, sieht es. `hint` sagt, wo das Neue erscheint, ohne mehr Sichtbarkeit zu
 * versprechen, als es gibt.
 *
 * In Klartext ein gezeichneter Rahmen wie die Fortschritts-Karte, in den anderen Looks eine gestrichelte Linie in der
 * Stärke der Felder wie das Plus unter den Fotos (Form.tsx, `extraAdd`). Keine Fläche: Es ist noch nichts da.
 */
export function AddSlot({
  label,
  hint,
  onPress,
  seed = 0,
  style,
  tile,
}: {
  label: string;
  hint?: string;
  onPress: () => void;
  seed?: number;
  style?: StyleProp<ViewStyle>;
  /**
   * Kachel in einem Raster (2026-12-10, Sticker einer Kollektion): nur das Plus, so groß wie die Kacheln daneben
   * (`style`). Der Name steht dann nur für Screenreader da, wie beim Plus unter den Fotos.
   */
  tile?: boolean;
}) {
  const g = useColumnGap();
  if (tile) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(label)}
        onPress={onPress}
        style={({ pressed }) => [styles.slot, styles.tile, pressed && styles.pressed, style]}
      >
        {appLook.isKlartext ? <HandFrame fill="transparent" line={color.text.primary} seed={seed} dashed /> : null}
        <Icon name="plus" size={18} color={color.text.primary} />
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      onPress={onPress}
      style={({ pressed }) => [styles.slot, { padding: g.inset, gap: space[4] }, pressed && styles.pressed, style]}
    >
      {appLook.isKlartext ? <HandFrame fill="transparent" line={color.text.primary} seed={seed} dashed /> : null}
      <View style={styles.head}>
        <Icon name="plus" size={18} color={color.text.primary} />
        <Text style={styles.label}>{label}</Text>
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
  slot: appLook.isKlartext
    ? { justifyContent: 'center' }
    : {
        justifyContent: 'center',
        borderRadius: page.tileRadius,
        borderWidth: fields.line,
        borderStyle: 'dashed',
        borderColor: fields.inkLine ? color.text.primary : color.text.secondary,
      },
  pressed: { opacity: 0.6 },
  tile: { alignItems: 'center', borderRadius: radius.md },
  // Plus und Text auf einer Linie, Abstand wie zwischen Icon und Text in den Knöpfen
  head: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  label: { ...text.label, color: color.text.primary, flexShrink: 1 },
  // Bündig unter dem Text, nicht unter dem Plus
  hint: { ...text.reading, color: color.text.secondary, paddingLeft: 18 + space[8] },
}));
