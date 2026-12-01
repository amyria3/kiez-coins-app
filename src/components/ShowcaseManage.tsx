import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { t } from '../data/texts';
import { themed, color, size, space, text } from '../theme/tokens';
import { FloatingMenu, type Rect } from './FloatingMenu';
import { Icon } from './icons/Icon';
import { BadgeButton } from './ListToggle';
import { Text } from './T';

export type ManageItem = { label: string; onPress: () => void };

/**
 * „Verwalten“ im Schaufenster (Daria, 2026-11-11): kleiner Knopf, öffnet ein Menü mit Post erstellen, Termin
 * erstellen und Schaufenster bearbeiten. Steht rechts in der Kopfzeile und ganz unten auf der Seite. Das Menü klappt
 * dahin auf, wo Platz ist (FloatingMenu).
 */
/** `dots`: drei Punkte statt „Verwalten“, z. B. auf den Aufgaben-Karten der Routine (Daria, 2026-11-13); Farbe der Punkte */
export function ManageButton({
  items,
  style,
  dots,
  label = 'Schaufenster verwalten',
  openRef,
}: {
  items: ManageItem[];
  style?: object;
  dots?: string;
  label?: string;
  /** Öffnet das Menü von außen, z. B. beim Tippen auf eine erledigte Karte (Daria, 2026-11-13) */
  openRef?: { current: (() => void) | null };
}) {
  const button = useRef<View>(null);
  const [anchor, setAnchor] = useState<Rect | null>(null);
  const open = () => button.current?.measureInWindow((x, y, w, h) => setAnchor({ x, y, w, h }));
  if (openRef) openRef.current = open;
  const close = () => setAnchor(null);
  if (!items.length) return null;
  return (
    <>
      <View ref={button} collapsable={false} style={style}>
        {dots ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(label)}
            hitSlop={8}
            onPress={open}
            style={({ pressed }) => [styles.dots, pressed && styles.pressed]}
          >
            {/* Überall `size.icon` wie Stift und Punkte in der Post-Ansicht (Daria, 01.12.2026: „Punkte kaum sichtbar“, „Der Stift
                ist etwas klein“); vorher 14 */}
            <Icon name="more" color={dots} size={size.icon} />
          </Pressable>
        ) : (
          // Pille mit Rand und Zeichen nach dem Text wie „Gruppe verwalten“; drei Punkte, weil sie ein Menü öffnet
          // (Daria, 01.12.2026: „immer noch inkonsistenterweise ohne Stroke und ohne Icon“). Die Aufschrift sagt, was
          // verwaltet wird, z. B. „Schaufenster verwalten“ (Daria, 01.12.2026: „kann hier stehen, was genau verwalten?“)
          <BadgeButton label={label} icon="more" onPress={open} />
        )}
      </View>
      <Modal visible={!!anchor} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={t('Menü schließen')} />
        {anchor ? (
          <FloatingMenu anchor={anchor} minWidth={220}>
            {items.map((item) => (
              <Pressable
                key={item.label}
                accessibilityRole="menuitem"
                onPress={() => {
                  close();
                  item.onPress();
                }}
                style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
              >
                <Text style={styles.menuText}>{item.label}</Text>
              </Pressable>
            ))}
          </FloatingMenu>
        ) : null}
      </Modal>
    </>
  );
}

/**
 * Stift für genau eine Aktion: dieses Element bearbeiten (Daria, 01.12.2026). Gleiche Fläche und Größe wie die drei
 * Punkte, damit beide an denselben Stellen sitzen. Regel: Stift = direkt bearbeiten, drei Punkte = Menü mit mehreren
 * Einträgen, Zahnrad = Einstellungen auf eigener Seite.
 */
export function EditButton({ ink, label, onPress, style }: { ink: string; label: string; onPress: () => void; style?: object }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.dots, style, pressed && styles.pressed]}
    >
      <Icon name="pencil" color={ink} size={size.icon} />
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
  dots: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  menuItem: { position: 'relative', minHeight: size.touchTarget, justifyContent: 'center', paddingHorizontal: space[16] },
  menuText: { ...text.bodyLarge, color: color.text.primary },
}));
