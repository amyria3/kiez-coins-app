import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './T';

import { myEdensteine } from '../data/groups';
import { useStore } from '../data/store';
import type { Group } from '../data/types';
import { t } from '../data/texts';
import { themed, color, markerShape, size, space, text, withAlpha } from '../theme/tokens';
import { LivingCrystal } from './icons/Brand';
import { Icon } from './icons/Icon';

/**
 * „Deine Gruppen“ als Register und als Index mit Fokus (Daria, 2026-11-30: „Den dritten finde ich am besten wo der
 * Platz reicht davor wahrscheinlich den ersten“). Vorbild ist die Referenz des Designers: ruhiges Raster, Trennlinien
 * statt Kästen, feine Mono-Beschriftungen, viel Luft. Schmal steht jede Gruppe als Zeile im Register (`GroupRow`),
 * breit links das Verzeichnis und rechts eine Gruppe groß (`GroupIndex`).
 */

/** Laufende Nummer „01“ */
const nr = (i: number) => String(i + 1).padStart(2, '0');

function useMembersLine(group: Group) {
  const { currentUserId } = useStore();
  const members = group.members.length === 1 ? t('1 Mitglied') : t('{members} Mitglieder', { members: group.members.length });
  return { members, founder: group.founderId === currentUserId };
}

/** Herz und Haus als ein Zeichen für den Feed der Gruppe (Daria, 2026-11-30: „1 Zeichen ist für 1 Sache“) */
function FeedSign() {
  return (
    <View style={styles.feedIcons}>
      <Icon name="feed" size={size.icon} color={color.text.primary} />
      <View style={styles.feedHouse}>
        <Icon name="behausung" size={size.icon} color={color.text.primary} />
      </View>
    </View>
  );
}

/** Edenstein der Gruppe mit Deinem Stand */
function Eden({ group, height = 40, big = false }: { group: Group; height?: number; big?: boolean }) {
  const { challenges, currentUserId } = useStore();
  const value = myEdensteine(group, challenges, currentUserId);
  return (
    <View style={styles.eden} accessible accessibilityLabel={t('Du, {edensteine} Edensteine', { edensteine: value })}>
      <LivingCrystal height={height} seed={group.id} />
      <Text style={big ? styles.factValue : styles.edenValue}>{value}</Text>
    </View>
  );
}

type RowProps = { group: Group; index: number; onFeed: () => void; onManage: () => void };

/** Entwurf A „Register“: eine Gruppe als Zeile, getrennt durch eine Linie */
export function GroupRow({ group, index, onFeed, onManage }: RowProps) {
  const { members, founder } = useMembersLine(group);
  return (
    <View style={styles.row}>
      <Text style={styles.nr}>{nr(index)}</Text>
      <View style={styles.rowMain}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Feed von {name}', { name: group.name })} onPress={onFeed} style={({ pressed }) => [styles.rowHead, pressed && styles.pressed]}>
          <View style={styles.flex}>
            <Text noTranslate style={styles.name} numberOfLines={2}>
              {group.name}
            </Text>
            <Text style={styles.meta} numberOfLines={2}>
              {founder ? `${members} · ${t('Du hast sie gegründet')}` : members}
            </Text>
          </View>
          <Eden group={group} />
        </Pressable>
        <View style={styles.links}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Feed von {name}', { name: group.name })} onPress={onFeed} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
            <FeedSign />
            <Text style={styles.linkText}>Feed</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('{name} verwalten', { name: group.name })} onPress={onManage} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
            <Icon name="settings" size={size.icon} color={color.text.primary} />
            <Text style={styles.linkText}>Verwalten</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

type IndexProps = {
  groups: Group[];
  picked: string;
  onPick: (id: string) => void;
  onFeed: (id: string) => void;
  onManage: (id: string) => void;
};

/** Entwurf C „Index und Fokus“: links das Verzeichnis, die gewählte Gruppe auf Lila, rechts sie groß */
export function GroupIndex({ groups, picked, onPick, onFeed, onManage }: IndexProps) {
  const at = Math.max(0, groups.findIndex((g) => g.id === picked));
  const group = groups[at];
  const { founder } = useMembersLine(group);
  return (
    <View style={styles.index}>
      <View style={styles.indexList} accessibilityRole="tablist">
        <Text style={styles.indexHead}>{`— ${groups.length === 1 ? t('1 Gruppe') : t('{n} Gruppen', { n: groups.length })}`}</Text>
        <View>
          {groups.map((g, i) => {
            const on = g.id === group.id;
            return (
              <Pressable
                key={g.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => onPick(g.id)}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.indexItem, pressed && styles.pressed, hovered && !on && styles.indexItemHover]}
              >
                <Text style={styles.nr}>{nr(i)}</Text>
                <View style={[styles.indexName, on && styles.indexNameOn]}>
                  <Text noTranslate style={[styles.indexText, on && styles.indexTextOn]} numberOfLines={1}>
                    {g.name}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={styles.focus}>
        <View style={styles.focusHead}>
          <Text style={styles.meta}>{`— ${t('Gruppe')} ${nr(at)}`}</Text>
          <Text noTranslate style={styles.focusName}>
            {group.name}
          </Text>
        </View>
        <View style={styles.facts}>
          <View style={[styles.fact, styles.factFirst]}>
            <Text style={styles.meta}>{t('Mitglieder')}</Text>
            <Text style={styles.factValue}>{String(group.members.length)}</Text>
          </View>
          <View style={styles.fact}>
            <Text style={styles.meta}>{t('Deine Edensteine')}</Text>
            <Eden group={group} height={40} big />
          </View>
          <View style={[styles.fact, styles.factLast]}>
            <Text style={styles.meta}>{t('Rolle')}</Text>
            <Text style={styles.factText}>{founder ? t('Gegründet von Dir') : t('Mitglied')}</Text>
          </View>
        </View>
        <View style={styles.ways}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Feed von {name}', { name: group.name })} onPress={() => onFeed(group.id)} style={({ pressed }) => [styles.way, pressed && styles.pressed]}>
            <View style={styles.wayLabel}>
              <View style={styles.wayIcon}>
                <FeedSign />
              </View>
              <Text style={styles.wayText}>{t('Feed der Gruppe')}</Text>
            </View>
            <Icon name="chevron-right" size={size.icon} color={color.text.primary} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('{name} verwalten', { name: group.name })} onPress={() => onManage(group.id)} style={({ pressed }) => [styles.way, pressed && styles.pressed]}>
            <View style={styles.wayLabel}>
              <View style={styles.wayIcon}>
                <Icon name="settings" size={size.icon} color={color.text.primary} />
              </View>
              <Text style={styles.wayText}>Verwalten</Text>
            </View>
            <Icon name="chevron-right" size={size.icon} color={color.text.primary} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = themed(() => {
  /** Feine Linie zwischen Zeilen und Feldern, auf dem Grund sichtbar */
  const rule = withAlpha(color.text.primary, 0.16);
  return StyleSheet.create({
  pressed: { opacity: 0.7 },
  flex: { flex: 1, gap: space[8] },
  nr: { ...text.meta, color: color.text.secondary, width: 32 },
  name: { ...text.cardTitle, color: color.text.primary },
  meta: { ...text.meta, color: color.text.secondary },
  eden: { flexDirection: 'row', alignItems: 'center', gap: space[8], minHeight: 40 },
  edenValue: { ...text.metricSm, color: color.text.primary },
  // A: Zeilen mit einer Linie darüber, innen eng (8 bis 16), zwischen zwei Gruppen 24 oben und unten
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: space[24], borderTopWidth: 1, borderTopColor: rule },
  rowMain: { flex: 1, gap: space[12] },
  rowHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space[16] },
  links: { flexDirection: 'row', alignItems: 'center', gap: space[32] },
  link: { flexDirection: 'row', alignItems: 'center', gap: space[12], minHeight: size.touchTarget },
  linkText: { ...text.body, color: color.text.primary },
  // Herz und Haus rücken zusammen, das Wort steht deutlich weiter weg
  feedIcons: { flexDirection: 'row', alignItems: 'center' },
  feedHouse: { marginLeft: -space[4] },
  // C: zwei Spalten, getrennt durch eine Linie
  index: { flexDirection: 'row', alignItems: 'stretch', gap: space[48] },
  indexList: { width: 260, gap: space[24] },
  indexHead: { ...text.meta, color: color.text.secondary, paddingBottom: space[12], borderBottomWidth: 1, borderBottomColor: color.text.primary },
  indexItem: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderBottomWidth: 1, borderBottomColor: rule },
  indexItemHover: { opacity: 0.75 },
  indexName: { flexShrink: 1, paddingHorizontal: space[8], paddingVertical: space[4], marginLeft: -space[8], ...markerShape },
  indexNameOn: { backgroundColor: color.nav.markerGroups ?? color.nav.selectedFill },
  indexTextOn: { color: color.nav.onMarker ?? color.text.primary },
  indexText: { ...text.bodyLarge, color: color.text.primary },
  focus: { flex: 1, minWidth: 0, gap: space[32], paddingLeft: space[48], borderLeftWidth: 1, borderLeftColor: rule },
  focusHead: { gap: space[12] },
  focusName: { fontFamily: text.headline.fontFamily, fontSize: 44, lineHeight: 48, letterSpacing: -1, color: color.text.primary },
  facts: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: color.text.primary },
  fact: { flex: 1, gap: space[8], paddingVertical: space[16], paddingHorizontal: space[16], borderRightWidth: 1, borderRightColor: rule },
  factFirst: { paddingLeft: 0 },
  factLast: { borderRightWidth: 0 },
  factValue: { ...text.metric, fontSize: 32, lineHeight: 40, color: color.text.primary },
  factText: { ...text.bodyLarge, color: color.text.primary, paddingTop: space[8] },
  ways: { borderTopWidth: 1, borderTopColor: rule },
  way: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 64, borderBottomWidth: 1, borderBottomColor: rule },
  wayLabel: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  // Beide Wörter beginnen auf einer Kante, auch wenn das Zeichen davor breiter ist
  wayIcon: { width: 72 },
  wayText: { ...text.bodyLarge, color: color.text.primary },
});
});
