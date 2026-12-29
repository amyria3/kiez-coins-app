import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@kiezcoins/ui/components/T';
import { color, font, space, text, themed } from '@kiezcoins/ui/theme/tokens';

/** Abschnitt einer geöffneten Seite (Blatt G und H): Linie oben, Beschriftung klein und grau, Inhalt in Zeilengröße */
export function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={detail.section}>
      <Text style={detail.label}>{label}</Text>
      {children}
    </View>
  );
}

export const detail = themed(() =>
  StyleSheet.create({
    section: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line.hairline, paddingVertical: space[16], gap: space[4] },
    label: { ...text.small, color: color.text.secondary },
    // Werte in Lesegröße wie in Blatt G (15), Namen der Eingeladenen eine Stufe größer
    value: { ...text.body, color: color.text.primary },
    soft: { ...text.body, color: color.text.secondary },
    link: { ...text.body, fontFamily: font.medium, color: color.text.primary, textDecorationLine: 'underline' },
    pressed: { opacity: 0.6 },
  }),
);
