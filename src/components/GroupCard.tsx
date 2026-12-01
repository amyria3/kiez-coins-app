import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './T';

import { myEdensteine } from '../data/groups';
import { useStore } from '../data/store';
import type { Group } from '../data/types';
import { t } from '../data/texts';
import { themed, color, markerShape, size, space, text, withAlpha } from '../theme/tokens';
import { LivingCrystal } from './icons/Brand';
import { PageHead, type PageMotif } from './Screen';
import { Icon } from './icons/Icon';
import { SvgXml } from 'react-native-svg';
import { phXml } from './icons/phosphor';
import { BadgeButton } from './ListToggle';
import { SortableList } from './SortableList';

/**
 * „Deine Gruppen“ als Register und als Index mit Fokus (Daria, 2026-11-30: „Den dritten finde ich am besten wo der
 * Platz reicht davor wahrscheinlich den ersten“). Vorbild ist die Referenz des Designers: ruhiges Raster, Trennlinien
 * statt Kästen, feine Mono-Beschriftungen, viel Luft. Schmal steht jede Gruppe als Zeile im Register (`GroupRow`),
 * breit links das Verzeichnis und rechts eine Gruppe groß (`GroupIndex`).
 */

/**
 * Abstand von oben für „— Gruppe 01“, damit es mittig auf der ersten Zeile des Titels steht. Breit beginnt der Titel
 * eine Spur über der Spalte (PageHead: marginTop −16, paddingTop 15 ohne Bild).
 */
const besideTitle = () => -1 + (text.pageTitle.lineHeight - text.meta.lineHeight) / 2;

/** Anteile der drei Felder unter dem Namen: Mitglieder, Edensteine, Rolle */
const FACT_SHARE = { members: 1, eden: 1.2, role: 1.4 };

/** Laufende Nummer „01“ */
const nr = (i: number) => String(i + 1).padStart(2, '0');

function useMembersLine(group: Group) {
  const { currentUserId } = useStore();
  const members = group.members.length === 1 ? t('1 Mitglied') : t('{members} Mitglieder', { members: group.members.length });
  return { members, founder: group.founderId === currentUserId };
}

/** Herz und Haus als ein Zeichen für den Feed der Gruppe (Daria, 2026-11-30: „1 Zeichen ist für 1 Sache“) */
function FeedSign({ iconSize = size.icon }: { iconSize?: number }) {
  return (
    <View style={styles.feedIcons}>
      <Icon name="feed" size={iconSize} color={color.text.primary} />
      <View style={styles.feedHouse}>
        <Icon name="behausung" size={iconSize} color={color.text.primary} />
      </View>
    </View>
  );
}

/** Dein Stand an Edensteinen in der Gruppe, danach ihr Stein */
function Eden({ group, height = 40, big = false }: { group: Group; height?: number; big?: boolean }) {
  const { challenges, currentUserId } = useStore();
  const value = myEdensteine(group, challenges, currentUserId);
  return (
    <View style={styles.eden} accessible accessibilityLabel={t('Du, {edensteine} Edensteine', { edensteine: value })}>
      {/* Zahl zuerst, der Stein danach (Daria, 2026-12-01: „Zahl zuerst“) */}
      <Text style={big ? styles.factValue : styles.edenValue}>{value}</Text>
      <LivingCrystal height={height} seed={group.id} />
    </View>
  );
}

type RowProps = { group: Group; index: number; onFeed: () => void; onManage: () => void };

/** Entwurf A „Register“: eine Gruppe als Zeile, getrennt durch eine Linie */
export function GroupRow({ group, index, onFeed, onManage }: RowProps) {
  const { members, founder } = useMembersLine(group);
  return (
    <View style={[styles.row, index === 0 && styles.rowFirst]}>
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
        {/* Pillen mit Rand, Zeichen nach dem Text, wie „Gruppe verwalten“ im Feed (Daria, 01.12.2026: „immer noch
            inkonsistenterweise ohne Stroke und ohne Icon“; „Icon immer nach Label“) */}
        <View style={styles.links}>
          <BadgeButton small label="Feed" glyph={<FeedSign iconSize={12} />} accessibilityLabel={t('Feed von {name}', { name: group.name })} onPress={onFeed} />
          <BadgeButton small label="Gruppe verwalten" icon="settings" accessibilityLabel={t('{name} verwalten', { name: group.name })} onPress={onManage} />
        </View>
      </View>
    </View>
  );
}

/**
 * Kopf über der Liste: links „— 3 Gruppen“. Schmal rechts „Reihenfolge ändern“ mit den drei Strichen des Griffs, im Modus
 * „Fertig“ mit Haken (Daria, 2026-12-01: „Also want to be able to re-order them“); breit ohne Knopf, dort steht der Griff
 * immer an der Zeile. Erst ab zwei Gruppen gibt es etwas zu sortieren.
 */
export function GroupsHead({ count, sorting = false, onSort }: { count: number; sorting?: boolean; onSort?: () => void }) {
  const sortable = count > 1 && onSort;
  return (
    <View style={[styles.indexHead, sortable && styles.headTall]}>
      <Text style={styles.indexHeadText}>{`— ${count === 1 ? t('1 Gruppe') : t('{n} Gruppen', { n: count })}`}</Text>
      {sortable ? (
        sorting ? (
          <BadgeButton label="Fertig" icon="check" onPress={onSort} />
        ) : (
          <BadgeButton label="Reihenfolge ändern" glyph={<SvgXml xml={phXml('list', color.text.primary)} width={14} height={14} accessible={false} />} onPress={onSort} />
        )
      ) : null}
    </View>
  );
}

/** Zeile im Index und im Sortiermodus: Nummer, Name, rechts der Griff, wenn sortiert wird */
function IndexLine({ index, name, on = false, handle }: { index: number; name: string; on?: boolean; handle?: ReactNode }) {
  return (
    <View style={styles.indexLine}>
      <Text style={styles.nr}>{nr(index)}</Text>
      <View style={styles.indexNameWrap}>
        <View style={[styles.indexName, on && styles.indexNameOn]}>
          <Text noTranslate style={[styles.indexText, on && styles.indexTextOn]} numberOfLines={1}>
            {name}
          </Text>
        </View>
      </View>
      {handle}
    </View>
  );
}

type SortProps = { groups: Group[]; onMove: (from: number, to: number) => void };

/** Sortiermodus schmal: jede Gruppe eine kurze Zeile wie im Index, damit der Weg beim Ziehen kurz bleibt */
export function GroupSortList({ groups, onMove }: SortProps) {
  return (
    <SortableList
      count={groups.length}
      gap={0}
      itemKey={(pos) => groups[pos].id}
      onMove={onMove}
      handleLabel={(pos) => t('{name} verschieben', { name: groups[pos].name })}
      renderItem={(pos, handle) => (
        <View style={styles.indexItem}>
          <IndexLine index={pos} name={groups[pos].name} handle={handle} />
        </View>
      )}
    />
  );
}

type IndexProps = {
  /** Seitentitel, steht hier statt im Kopf von SubScreen */
  title: string;
  motif?: PageMotif;
  groups: Group[];
  picked: string;
  onPick: (id: string) => void;
  onFeed: (id: string) => void;
  onManage: (id: string) => void;
  /** Griff an jeder Zeile: Gruppe von `from` nach `to` verschoben */
  onMove: (from: number, to: number) => void;
};

/** Entwurf C „Index und Fokus“: links das Verzeichnis, die gewählte Gruppe auf Lila, rechts sie groß */
export function GroupIndex({ title, motif, groups, picked, onPick, onFeed, onManage, onMove }: IndexProps) {
  const at = Math.max(0, groups.findIndex((g) => g.id === picked));
  const group = groups[at];
  const { founder } = useMembersLine(group);
  // Der Griff steht neben der Fläche zum Wählen, nicht darin: Loslassen nach dem Ziehen wählt sonst die Gruppe
  const item = (g: Group, i: number, handle?: ReactNode) => {
    const on = g.id === group.id;
    return (
      <View key={g.id} style={styles.indexItem}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: on }}
          onPress={() => onPick(g.id)}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.indexPick, pressed && styles.pressed, hovered && !on && styles.indexItemHover]}
        >
          <IndexLine index={i} name={g.name} on={on} />
        </Pressable>
        {handle}
      </View>
    );
  };
  return (
    <View style={styles.index}>
      {/* Der Titel steht links über dem Verzeichnis, damit rechts „— Gruppe 01“ auf seiner Linie beginnt (Daria,
          2026-12-01: „Titel und Gruppe 01 horizontal bündig“) */}
      <View style={styles.indexSide}>
      <PageHead title={t(title)} motif={motif} inset={0} />
      <View style={styles.indexList} accessibilityRole="tablist">
        {/* Breit ist die Zeile schon kurz: Der Griff steht immer da, ohne eigenen Modus (Daria, 2026-12-01: „Hier könnte
            man wohl mit Hilfe von drei Strichen die Reihenfolge der Gruppen ändern“) */}
        <GroupsHead count={groups.length} />
        <SortableList
          count={groups.length}
          gap={0}
          itemKey={(pos) => groups[pos].id}
          onMove={onMove}
          handleLabel={(pos) => t('{name} verschieben', { name: groups[pos].name })}
          renderItem={(pos, handle) => item(groups[pos], pos, handle)}
        />
      </View>
      </View>
      <View style={styles.focus}>
        <View style={styles.focusHead}>
          <Text style={[styles.meta, { marginTop: besideTitle() }]}>{`— ${t('Gruppe')} ${nr(at)}`}</Text>
          <Text noTranslate style={styles.focusName}>
            {group.name}
          </Text>
        </View>
        <View style={styles.facts}>
          <View style={[styles.fact, styles.factFirst]}>
            <Text style={styles.meta}>{t('Mitglieder')}</Text>
            <Text style={styles.factValue}>{String(group.members.length)}</Text>
          </View>
          <View style={[styles.fact, styles.factMid]}>
            <Text style={styles.meta}>{t('Deine Edensteine')}</Text>
            <Eden group={group} height={40} big />
          </View>
          <View style={[styles.fact, styles.factLast]}>
            <Text style={styles.meta}>{t('Rolle')}</Text>
            <Text style={styles.factText} numberOfLines={1}>
              {founder ? t('Gegründet von Dir') : t('Mitglied')}
            </Text>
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
  rowFirst: { borderTopWidth: 0 },
  rowMain: { flex: 1, gap: space[12] },
  rowHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space[16] },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[8] },
  // Herz und Haus rücken zusammen, das Wort steht deutlich weiter weg
  feedIcons: { flexDirection: 'row', alignItems: 'center' },
  feedHouse: { marginLeft: -space[4] },
  // C: zwei Spalten, getrennt durch eine Linie
  index: { flexDirection: 'row', alignItems: 'stretch', gap: space[48] },
  indexSide: { width: 260 },
  // Abstand unter dem Titel wie sonst im Kopf von SubScreen (16 zum Inhalt)
  indexList: { marginTop: space[16], gap: space[24] },
  // Kopf mit schwarzer Linie; die erste Zeile darunter braucht keine eigene
  indexHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[16], paddingBottom: space[12], borderBottomWidth: 1, borderBottomColor: color.text.primary },
  indexHeadText: { ...text.meta, color: color.text.secondary, flexShrink: 1 },
  indexItem: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderBottomWidth: 1, borderBottomColor: rule },
  indexItemHover: { opacity: 0.75 },
  indexPick: { flex: 1, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center' },
  indexLine: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  indexNameWrap: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  indexName: { maxWidth: '100%', paddingHorizontal: space[8], paddingVertical: space[4], marginLeft: -space[8], ...markerShape },
  indexNameOn: { backgroundColor: color.nav.markerGroups ?? color.nav.selectedFill },
  indexTextOn: { color: color.nav.onMarker ?? color.text.primary },
  indexText: { ...text.bodyLarge, color: color.text.primary },
  focus: { flex: 1, minWidth: 0, gap: space[32], paddingLeft: space[48], borderLeftWidth: 1, borderLeftColor: rule },
  focusHead: { gap: space[12] },
  // Kopf mit Knopf: so hoch wie der Knopf
  headTall: { minHeight: size.touchTarget },
  focusName: { fontFamily: text.headline.fontFamily, fontSize: 44, lineHeight: 48, letterSpacing: -1, color: color.text.primary },
  facts: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: color.text.primary },
  // Feste Anteile, damit die Trennlinien von Gruppe zu Gruppe am selben Platz stehen. Die Rolle bekommt mehr Platz als
  // eine Zahl, „Gegründet von Dir“ bleibt einzeilig und die Zeile immer gleich hoch (Daria, 2026-12-01: „keinen Grund,
  // dass die Gruppe ihre Höhe verändert“).
  fact: { flex: 1, minWidth: 0, gap: space[8], paddingVertical: space[16], paddingHorizontal: space[16], borderRightWidth: 1, borderRightColor: rule },
  factFirst: { paddingLeft: 0, flex: FACT_SHARE.members },
  factMid: { flex: FACT_SHARE.eden },
  factLast: { borderRightWidth: 0, flex: FACT_SHARE.role },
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
