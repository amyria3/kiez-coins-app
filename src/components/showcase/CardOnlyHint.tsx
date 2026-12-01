import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { isRtl, t } from '../../data/texts';
import { themed, color, size, space, text } from '../../theme/tokens';
import { FloatingMenu, type Rect } from '../FloatingMenu';
import { Icon } from '../icons/Icon';
import { Text } from '../T';

/**
 * Hinweis unter Adresse, E-Mail, Telefon und jedem Link im Formular des Schaufensters (Daria, 2026-12-01: „You should
 * be able to turn them to only visible via direct contact share / digital Business Card“). Er sagt, wer die Angabe
 * sieht, und ist zugleich die Wahl: Antippen öffnet ein kleines Menü mit „Seite und Visitenkarte“ und „Nur
 * Visitenkarte“. Pfeil nach dem Text (Regel: Icon immer nach dem Label).
 * `reach` ist der Satz für Seite und Karte (je nach Sichtbarkeit des Schaufensters), `cardReach` der für „nur Karte“.
 * `note` steht als eigener Satz dahinter (z. B. Adresse ohne Ort auf der Landkarte).
 */
export function CardOnlyHint({
  cardOnly,
  reach,
  cardReach,
  note,
  onChange,
}: {
  cardOnly: boolean;
  reach: string;
  cardReach: string;
  note?: string;
  onChange: (cardOnly: boolean) => void;
}) {
  const button = useRef<View>(null);
  const [anchor, setAnchor] = useState<Rect | null>(null);
  const open = () => button.current?.measureInWindow((x, y, w, h) => setAnchor({ x, y, w, h }));
  const close = () => setAnchor(null);
  const hint = cardOnly ? cardReach : reach;
  const options: { label: string; value: boolean }[] = [
    { label: 'Seite und Visitenkarte', value: false },
    { label: 'Nur Visitenkarte', value: true },
  ];
  return (
    <View style={styles.wrap}>
      <View ref={button} collapsable={false} style={styles.anchor}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${hint}. ${t('Ändern, wo die Angabe steht')}`}
          hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
          onPress={open}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <Text style={styles.hint}>{hint}</Text>
          <View style={styles.chevron}>
            <Icon name="chevron-right" size={10} color={color.text.secondary} flip={isRtl()} />
          </View>
        </Pressable>
      </View>
      {note ? <Text style={styles.hint}>{note}</Text> : null}
      <Modal visible={!!anchor} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={t('Menü schließen')} />
        {anchor ? (
          <FloatingMenu anchor={anchor} minWidth={220}>
            {options.map((o) => (
              <Pressable
                key={o.label}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: o.value === cardOnly }}
                onPress={() => {
                  close();
                  if (o.value !== cardOnly) onChange(o.value);
                }}
                style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
              >
                <Text style={styles.menuText}>{o.label}</Text>
                {o.value === cardOnly ? <Icon name="check" size={14} color={color.text.primary} /> : <View style={styles.checkSpace} />}
              </Pressable>
            ))}
          </FloatingMenu>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { gap: 0 },
  // Nur so breit wie Text und Pfeil, damit das Menü an ihnen ansetzt
  anchor: { alignSelf: 'flex-start', maxWidth: '100%' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  hint: { ...text.caption, color: color.text.secondary, flexShrink: 1 },
  // Pfeil nach unten: chevron-right um 90° gedreht wie in Content.tsx
  chevron: { transform: [{ rotate: '90deg' }] },
  pressed: { opacity: 0.6 },
  menuItem: { minHeight: size.touchTarget, flexDirection: 'row', alignItems: 'center', gap: space[12], paddingHorizontal: space[16] },
  menuText: { ...text.bodyLarge, color: color.text.primary, flexShrink: 1 },
  checkSpace: { width: 14 },
}));
