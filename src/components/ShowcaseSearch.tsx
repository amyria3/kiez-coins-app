import { Pressable, StyleSheet, View } from 'react-native';

import type { ShowcaseHit } from '../data/showcase';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, emphasis, radius, space, stroke, text, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { ShowcaseLogo } from './ShowcasePlaceholder';
import { Text } from '@kiezcoins/ui/components/T';

/**
 * Treffer der Suche: darüber die Zahl, jeder Treffer eine eigene Karte mit feinem Rand (Daria, 2026-11-28: „nicht
 * zusammenfassen … das sind separate Entitäten“, „der Pfeil ist zu technisch“). Die ganze Karte öffnet das Schaufenster.
 */
export function ShowcaseHitList({ hits, onOpen }: { hits: ShowcaseHit[]; onOpen: (id: string) => void }) {
  // Nur Schaufenster: Digitale Visitenkarten sind ausschließlich über ihren Link erreichbar (Maria, 09.12.2026)
  return (
    <View style={styles.list}>
      {hits.length ? <Text style={styles.count}>{t('{n} Schaufenster', { n: hits.length })}</Text> : null}
      {hits.map((hit) => (
        <ShowcaseHitCard key={hit.id} hit={hit} onPress={() => onOpen(hit.id)} />
      ))}
    </View>
  );
}

/**
 * Ein Treffer als eigene Karte (Daria, 2026-11-28: „besser anordnen“): oben Logo, Name und Kiez wie
 * eine Visitenkarte, darunter „Über uns“ über die volle Breite in zurückgenommener Tinte. Antippen öffnet das
 * Schaufenster.
 */
function ShowcaseHitCard({ hit, onPress }: { hit: ShowcaseHit; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.head}>
        <ShowcaseLogo image={hit.logo} size={48} />
        <View style={styles.headText}>
          <Text style={styles.name} numberOfLines={2}>
            {hit.name}
          </Text>
          {hit.kiez ? (
            // Ohne Ortsmarke: Sie stand eingerückt neben der Schriftkante und war größer als die Schrift (Daria,
            // 2026-11-28: „Ist das gutes Design?“). Der Kiez fluchtet jetzt mit dem Namen.
            <Text style={styles.meta} numberOfLines={1}>
              {hit.kiez}
            </Text>
          ) : null}
        </View>
      </View>
      {hit.about ? (
        <Text style={styles.about} numberOfLines={3}>
          {hit.about}
        </Text>
      ) : null}
    </Pressable>
  );
}


const styles = themed(() => StyleSheet.create({
  list: { marginHorizontal: space[16], marginTop: space[8], gap: space[12] },
  count: { ...text.caption, color: color.text.secondary },
  // Zweite Zahl (Visitenkarten) mit Luft zur Schaufenster-Liste darüber
  card: {
    gap: space[12],
    padding: space[16],
    borderWidth: stroke.thin,
    borderColor: color.text.primary,
    borderRadius: radius.md,
    backgroundColor: color.bg.screen, ...groundStyle,
  },
  pressed: { opacity: 0.6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  headText: { flex: 1, gap: space[4] },
  name: { ...text.cardTitle, color: color.text.primary },
  meta: { ...text.small, color: color.text.secondary },
  about: { ...text.bodySm, color: color.text.primary, opacity: emphasis.humble },
}));
