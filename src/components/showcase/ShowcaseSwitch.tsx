import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Showcase } from '../../data/showcase';
import { themed, space } from '../../theme/tokens';
import { Dropdown } from '../Dropdown';

/**
 * Wechsel zwischen den eigenen Schaufenstern (Daria, 01.12.2026: „Ich habe mehrere Schaufenster, da mehrere Gruppen,
 * sehe hier aber nur eins, und es ist null klar, dass ich auch andere habe“). Dasselbe Muster wie die Gruppenauswahl
 * (GroupBar): eine Pille „Andere Schaufenster zeigen“ mit Pfeil klappt die Liste auf, das gewählte trägt einen Haken.
 * Nur wer mehr als ein eigenes Schaufenster hat, sieht sie.
 *
 * `children`: die übrigen Pillen unter dem Namen (Folgen, Teilen, Digitale Visitenkarte). Sie stehen in derselben Reihe
 * wie der Wechsel; offen zieht sich die Pille über die Breite und trägt die Liste (Daria, 01.12.2026: „Still random Position“).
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
    <View style={styles.row}>
      {switchable ? (
        // Die Liste liegt in der aufgeklappten Pille (Dropdown), die übrigen Pillen rücken darunter (Daria, 01.12.2026)
        <Dropdown
          open={open}
          onToggle={() => setOpen((o) => !o)}
          showLabel="Andere Schaufenster zeigen"
          closeLabel="Liste der Schaufenster schließen"
          options={list.map((item) => ({
            key: item.id,
            label: item.name,
            noTranslate: true,
            selected: item.id === currentId,
            onPress: () => {
              setOpen(false);
              if (item.id !== currentId) onSelect(item.id);
            },
          }))}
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
