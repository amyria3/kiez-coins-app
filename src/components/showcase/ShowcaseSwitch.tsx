import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Showcase } from '../../data/showcase';
import { themed, color, font, radius, size, space, stroke, text } from '../../theme/tokens';
import { Icon } from '../icons/Icon';
import { ListToggle } from '../ListToggle';
import { Text } from '../T';

/**
 * Wechsel zwischen den eigenen Schaufenstern (Daria, 01.12.2026: „Ich habe mehrere Schaufenster, da mehrere Gruppen,
 * sehe hier aber nur eins, und es ist null klar, dass ich auch andere habe“). Dasselbe Muster wie die Gruppenauswahl
 * (GroupBar): eine Pille „Andere Schaufenster zeigen“ mit Pfeil klappt die Liste auf, das gewählte trägt einen Haken.
 * Nur wer mehr als ein eigenes Schaufenster hat, sieht sie.
 *
 * `children`: die übrigen Pillen unter dem Namen (Folgen, Teilen, Digitale Visitenkarte). Sie stehen in derselben Reihe
 * wie der Wechsel, die Liste klappt darunter auf (Daria, 01.12.2026: „Still random Position“).
 */
export function ShowcaseSwitch({
  list,
  currentId,
  onSelect,
  children,
}: {
  list: Showcase[];
  currentId: string;
  onSelect: (id: string) => void;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const switchable = list.length > 1 && list.some((s) => s.id === currentId);
  if (!switchable && !children) return null;
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {switchable ? (
          <ListToggle open={open} showLabel="Andere Schaufenster zeigen" closeLabel="Liste der Schaufenster schließen" onPress={() => setOpen((o) => !o)} />
        ) : null}
        {children}
      </View>
      {switchable && open ? (
        <View style={styles.menu} accessibilityRole="menu">
          {list.map((s, i) => {
            const active = s.id === currentId;
            return (
              <Pressable
                key={s.id}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setOpen(false);
                  if (!active) onSelect(s.id);
                }}
                style={({ pressed }) => [styles.option, i > 0 && styles.optionDivider, pressed && styles.pressed]}
              >
                <Text noTranslate style={[styles.optionName, active && styles.optionNameActive]} numberOfLines={1}>
                  {s.name}
                </Text>
                {active ? <Icon name="check" size={size.icon} color={color.accent.confirmation} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

// Maße wie das Auswahlmenü in GroupBar
const styles = themed(() => StyleSheet.create({
  wrap: { gap: space[8] },
  // Wie die Pillen unter dem Gruppennamen (GroupBar): Abstand 8, bricht bei Bedarf um
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[8] },
  menu: { borderRadius: radius.md, backgroundColor: color.bg.surface, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: space[12], minHeight: 52, paddingVertical: space[8], paddingHorizontal: space[16] },
  optionDivider: { borderTopWidth: stroke.ultraThin, borderTopColor: color.line.hairline },
  optionName: { ...text.body, color: color.text.primary, flex: 1 },
  optionNameActive: { fontFamily: font.medium },
  pressed: { opacity: 0.7 },
}));
