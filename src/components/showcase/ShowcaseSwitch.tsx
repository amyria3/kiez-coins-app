import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { themed, space } from '../../theme/tokens';
import { BadgeButton } from '../ListToggle';

/**
 * Reihe unter dem Namen eines eigenen Schaufensters oder einer Visitenkarte: vorn der Weg zur Liste, dahinter die
 * übrigen Pillen (Folgen, Teilen, Digitale Visitenkarte) in derselben Reihe (Daria, 01.12.2026: „Still random Position“).
 *
 * Seit 02.12.2026 kein Wechsel per Liste mehr in der Pille: Mit den Listen „Deine Schaufenster“ und „Deine digitalen
 * Visitenkarten“ geht es zur Übersicht zurück (Daria: „Statt dieser beiden geht es dann wohl zurück zur neuen
 * Übersichtsseite“). Den alten Wechsel mit Dropdown wollte Daria aufheben: `git show 5638594`.
 */
export function ShowcaseSwitch({
  own,
  to = 'showcases',
  children,
}: {
  /** Nur bei eigenen Schaufenstern steht der Weg zur Liste */
  own: boolean;
  to?: 'showcases' | 'cards';
  children?: ReactNode;
}) {
  const router = useRouter();
  if (!own && !children) return null;
  return (
    <View style={styles.row}>
      {own ? (
        <BadgeButton
          label={to === 'cards' ? 'Deine digitalen Visitenkarten' : 'Deine Schaufenster'}
          icon="chevron-right"
          onPress={() => router.push(to === 'cards' ? '/visitenkarten' : '/schaufenster/alle')}
        />
      ) : null}
      {children}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  // Wie die Pillen unter dem Gruppennamen (GroupBar): Abstand 8, bricht bei Bedarf um
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[8] },
}));
