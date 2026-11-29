import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './T';

import { myEdensteine } from '../data/groups';
import { useStore } from '../data/store';
import type { Group } from '../data/types';
import { t } from '../data/texts';
import { color, radius, size, space, text } from '../theme/tokens';
import { LivingCrystal } from './icons/Brand';
import { Icon } from './icons/Icon';

type GroupCardProps = {
  group: Group;
  /** Zeile unter dem Namen; ohne Angabe Mitglieder und, ob Du sie gegründet hast */
  meta?: string;
  onFeed: () => void;
  onManage: () => void;
};

/**
 * Eine Gruppe, überall gleich (Daria, 22.10.2026): oben Name, Zeile darunter und rechts der eigene Edenstein-Stand,
 * unten zwei Wege: Feed (Doppelherz und Haus nebeneinander, Daria, 27.10.2026) und Verwalten (Zahnrad).
 */
export function GroupCard({ group, meta, onFeed, onManage }: GroupCardProps) {
  const { challenges, currentUserId } = useStore();
  const members = group.members.length === 1 ? t('1 Mitglied') : t('{members} Mitglieder', { members: group.members.length });
  const line = meta ?? (group.founderId === currentUserId ? `${members} · ${t('Du hast sie gegründet')}` : members);
  return (
    <View style={styles.card}>
      {/* Tipp auf Name und Zeile öffnet den Feed der Gruppe (Daria, 24.10.2026) */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Feed von {name}', { name: group.name })}
        onPress={onFeed}
        style={({ pressed }) => [styles.top, pressed && styles.pressed]}
      >
        <View style={styles.flex}>
          <Text noTranslate style={styles.name} numberOfLines={1}>
            {group.name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {line}
          </Text>
        </View>
        <View style={styles.eden} accessible accessibilityLabel={t('Du, {edensteine} Edensteine', { edensteine: myEdensteine(group, challenges, currentUserId) })}>
          <View style={styles.crystal}>
            <View style={styles.crystalFloat}>
              <LivingCrystal height={52} seed={group.id} />
            </View>
          </View>
          <Text style={styles.edenValue}>{myEdensteine(group, challenges, currentUserId)}</Text>
        </View>
      </Pressable>
      <View style={styles.links}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Feed von {name}', { name: group.name })}
          onPress={onFeed}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}
        >
          <View style={styles.feedIcons}>
            <Icon name="feed" size={size.icon} color={color.text.primary} />
            <View style={styles.feedHouse}>
              <Icon name="behausung" size={size.icon} color={color.text.primary} />
            </View>
          </View>
          <Text style={styles.linkText}>Feed</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('{name} verwalten', { name: group.name })}
          onPress={onManage}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}
        >
          <Icon name="settings" size={size.icon} color={color.text.primary} />
          <Text style={styles.linkText}>Verwalten</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Nähe zeigt Zugehörigkeit (Daria, 2026-11-29: „Vertikal weniger platz zwischen getrennten absvhnitten als
  // vorizontal zwischen abschnitten der selben karte“): Jede Gruppe ist ein Objekt, heller als der Grund, ohne Linie.
  // Innen eng (4 bis 12), zwischen zwei Gruppen 32 (groups/index.tsx).
  card: { backgroundColor: color.bg.surface, borderRadius: radius.sm, padding: space[16], gap: space[12] },
  top: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  flex: { flex: 1, gap: space[4] },
  name: { ...text.cardTitle, color: color.text.primary },
  meta: { ...text.meta, color: color.text.secondary },
  eden: { flexDirection: 'row', alignItems: 'center', gap: space[6] },
  crystal: { width: 30, height: 24, alignItems: 'center' },
  crystalFloat: { position: 'absolute', top: (24 - 52) / 2 },
  edenValue: { ...text.metricSm, color: color.text.primary },
  // Wege direkt darunter, links bündig mit dem Namen, ohne Trennlinie
  links: { flexDirection: 'row', alignItems: 'center', gap: space[24] },
  link: { flexDirection: 'row', alignItems: 'center', gap: space[12], minHeight: size.touchTarget },
  // Herz und Haus sind ein Zeichen für eine Sache, den Feed der Gruppe: Sie rücken zusammen, das Wort steht deutlich
  // weiter weg (Daria, 2026-11-30: „Näher zusammen damit klar ist, dass das 1 Zeichen ist für 1 Sache“)
  feedIcons: { flexDirection: 'row', alignItems: 'center' },
  feedHouse: { marginLeft: -space[4] },
  linkText: { ...text.body, color: color.text.primary },
  pressed: { opacity: 0.7 },
});
