import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import { useRouter } from 'expo-router';

import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';

const LINKS = [
  { doc: 'bedingungen', label: 'Nutzungsbedingungen' },
  { doc: 'regeln', label: 'Community-Regeln' },
  { doc: 'datenschutz', label: 'Datenschutz' },
  { doc: 'impressum', label: 'Impressum' },
] as const;

/**
 * Kleine Textlinks zu den Rechtstexten, z. B. unter dem Anmeldeformular. KiezCoins öffnet die eigene Seite
 * `/legal/[doc]`; eine App ohne diese Seiten (Kalender) gibt `open` mit.
 */
export function LegalLinks({ open }: { open?: (doc: (typeof LINKS)[number]['doc']) => void } = {}) {
  const router = useRouter();
  return (
    <View style={styles.row}>
      {LINKS.map((link) => (
        <Pressable
          key={link.doc}
          accessibilityRole="link"
          hitSlop={8}
          onPress={() => (open ? open(link.doc) : router.push({ pathname: '/legal/[doc]', params: { doc: link.doc } }))}
        >
          <Text style={styles.link}>{link.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[16] },
  link: { ...text.caption, color: color.text.secondary, textDecorationLine: 'underline' },
}));
