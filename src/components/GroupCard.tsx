import { Children, Fragment, isValidElement, useState, type ReactElement, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import { unbreakablePieces, useWordFit } from '@kiezcoins/ui/components/WordFit';

import { myEdensteine } from '../data/groups';
import { useStore } from '../data/store';
import type { Group } from '../data/types';
import { LEVEL_WORD } from '../data/privacy';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, markerShape, nameFont, size, space, text, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { LivingCrystal } from '@kiezcoins/ui/components/icons/Brand';
import { PageHead, type PageMotif } from '@kiezcoins/ui/components/SubScreen';
import { HoverFill } from '@kiezcoins/ui/components/HoverFill';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { SvgXml } from 'react-native-svg';
import { phXml } from '@kiezcoins/ui/components/icons/phosphor';
import { BadgeButton } from '@kiezcoins/ui/components/ListToggle';
import { SortableList } from '@kiezcoins/ui/components/SortableList';

/**
 * „Deine Gruppen“ als Register und als Index mit Fokus (Daria, 2026-11-30: „Den dritten finde ich am besten wo der
 * Platz reicht davor wahrscheinlich den ersten“). Vorbild ist die Referenz des Designers: ruhiges Raster, Trennlinien
 * statt Kästen, feine Mono-Beschriftungen, viel Luft. Schmal steht jede Gruppe als Zeile im Register (`GroupRow`),
 * breit links das Verzeichnis und rechts eine Gruppe groß (`GroupIndex`).
 */

/**
 * Der große Name im Fokus steht auf der Grundlinie der letzten Titelzeile links, „— Gruppe 01“ darüber (Daria,
 * 02.12.2026: „diese Art Alignment wäre besser“). `titleBottom`: Unterkante des Titeltexts, gemessen vom Kopf der Spalte.
 * Die Zahlen sind die Abstände der Grundlinie zur Unterkante der Zeile: Titel (34 auf 38) und Name (44 auf 48).
 */
const TITLE_BASE_TO_BOTTOM = 10;
const NAME_TOP_TO_BASE = 37;
const nameAt = (titleBottom: number) => titleBottom - TITLE_BASE_TO_BOTTOM - NAME_TOP_TO_BASE;

/** Abstand zwischen Kopf, Feldern und Wegen im Fokus */
const FOCUS_GAP = space[32];
/** Kopf links: Polster unter dem Text und die Linie (indexHead) */
const HEAD_BELOW = space[12] + 1;

/**
 * Raster des Fokus aus dem Kopf der Liste links (`top` und `height` des Kopfs, gemessen ab der Spalte): Wo steht die Linie,
 * und wie weit ist die Unterzeile über ihr. Der Text im Kopf steht mittig über seinem Polster.
 */
function indexGrid(top: number, height: number) {
  // Die Linie links ist der untere Rand des Kopfs, liegt also im letzten Pixel seiner Höhe
  const ruleY = top + height - 1;
  const kickerTop = top + (height - HEAD_BELOW - text.meta.lineHeight) / 2;
  return { ruleY, kickerToRule: ruleY - kickerTop - text.meta.lineHeight };
}

/** Anteile der drei Felder unter dem Namen: Mitglieder, Edensteine, Rolle */
const FACT_SHARE = { members: 0.9, eden: 1.3, role: 1.4 };

/** Laufende Nummer „01“ */
const nr = (i: number) => String(i + 1).padStart(2, '0');

function useMembersLine(group: Group) {
  const { currentUserId } = useStore();
  const members = group.members.length === 1 ? t('1 Mitglied') : t('{members} Mitglieder', { members: group.members.length });
  return { members, founder: group.founderId === currentUserId };
}

/** Herz und Haus als ein Zeichen für den Feed der Gruppe (Daria, 2026-11-30: „1 Zeichen ist für 1 Sache“) */
export function FeedSign({ iconSize = size.icon }: { iconSize?: number }) {
  return (
    <View style={styles.feedIcons}>
      <Icon name="feed" size={iconSize} color={color.text.primary} />
      <Icon name="behausung" size={iconSize} color={color.text.primary} />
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

/**
 * Zeile im Register, gemeinsam für Gruppen, Schaufenster und Visitenkarten (Daria, 02.12.2026: „dasselbe UI Pattern für
 * Ansicht und Verwaltung nutzen, wie Gruppen“): Nummer, Name, Zeile darunter, rechts optional ein Zeichen, darunter die
 * Pillen für Ansicht und Verwaltung. Name und Zeile öffnen die Ansicht.
 */
export function RegisterRow({
  index,
  name,
  level,
  meta,
  side,
  openLabel,
  onOpen,
  links,
}: {
  index: number;
  name: string;
  /**
   * Stufe in einem Wort, vorn in der Zeile unter dem Namen (Daria, 03.12.2026: „per 1 Wort sehen, wo meine Daten sind
   * und von wem sie gelesen werden können“). Wort aus data/privacy.ts (LEVEL_WORD), in Tinte, der Rest grau.
   */
  level?: string;
  meta?: string;
  side?: ReactNode;
  openLabel: string;
  onOpen: () => void;
  links: ReactNode;
}) {
  // Namen werden nie getrennt (UX-Regeln). Passt das längste Wort nicht in die Zeile, etwa bei großer Systemschrift,
  // steht der Name eine Stufe kleiner (WordFit, 2026-12-24).
  const nameFit = useWordFit(unbreakablePieces(name, false), [styles.name, [styles.name, styles.nameSmall], [styles.name, styles.nameSmaller]]);
  return (
    <View style={[styles.row, index === 0 && styles.rowFirst]}>
      <Text style={styles.nr}>{nr(index)}</Text>
      <View style={styles.rowMain}>
        <Pressable accessibilityRole="button" accessibilityLabel={openLabel} onPress={onOpen} style={({ pressed }) => [styles.rowHead, pressed && styles.pressed]}>
          {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
          <>
          <HoverFill on={hovered} />
          <View style={styles.flex} onLayout={nameFit.onSpace}>
            {nameFit.probe}
            <Text noTranslate style={[styles.name, nameFit.rank === 1 && styles.nameSmall, nameFit.rank === 2 && styles.nameSmaller]} numberOfLines={2}>
              {name}
            </Text>
            {level || meta ? (
              <Text style={styles.meta} numberOfLines={2}>
                {level ? <Text style={styles.level}>{level}</Text> : null}
                {level && meta ? ' · ' : null}
                {meta}
              </Text>
            ) : null}
          </View>
          {side}
          </>
          )}
        </Pressable>
        {/* Pillen mit Rand, Zeichen nach dem Text, wie „Gruppe verwalten“ im Feed (Daria, 01.12.2026: „immer noch
            inkonsistenterweise ohne Stroke und ohne Icon“; „Icon immer nach Label“) */}
        <View style={styles.links}>{links}</View>
      </View>
    </View>
  );
}

/** Entwurf A „Register“: eine Gruppe als Zeile, getrennt durch eine Linie */
export function GroupRow({ group, index, onFeed, onManage }: RowProps) {
  const { members, founder } = useMembersLine(group);
  return (
    <RegisterRow
      index={index}
      name={group.name}
      level={LEVEL_WORD[group.visibility ?? 'hidden']}
      meta={founder ? `${members} · ${t('Du hast sie gegründet')}` : members}
      side={<Eden group={group} />}
      openLabel={t('Feed von {name}', { name: group.name })}
      onOpen={onFeed}
      links={
        <>
          <BadgeButton small label="Feed" glyph={<FeedSign iconSize={12} />} accessibilityLabel={t('Feed von {name}', { name: group.name })} onPress={onFeed} />
          <BadgeButton small label="Gruppe verwalten" icon="settings" accessibilityLabel={t('{name} verwalten', { name: group.name })} onPress={onManage} />
        </>
      }
    />
  );
}

/**
 * Kopf über der Liste: links „— 3 Gruppen“. Schmal rechts „Reihenfolge ändern“ mit den drei Strichen des Griffs, im Modus
 * „Fertig“ mit Haken (Daria, 2026-12-01: „Also want to be able to re-order them“); breit ohne Knopf, dort steht der Griff
 * immer an der Zeile. Erst ab zwei Gruppen gibt es etwas zu sortieren.
 */
export function GroupsHead({
  count,
  sorting = false,
  onSort,
  noun = { one: '1 Gruppe', many: '{n} Gruppen' },
}: {
  count: number;
  sorting?: boolean;
  onSort?: () => void;
  /** Zählwort, z. B. für „— 2 Schaufenster“ */
  noun?: { one: string; many: string };
}) {
  const sortable = count > 1 && onSort;
  return (
    <View style={[styles.indexHead, sortable && styles.headTall]}>
      <Text style={styles.indexHeadText}>{`— ${count === 1 ? t(noun.one) : t(noun.many, { n: count })}`}</Text>
      {sortable ? (
        sorting ? (
          <BadgeButton label="Fertig" icon="check" onPress={onSort} />
        ) : (
          <BadgeButton label="Reihenfolge ändern" glyph={<SvgXml xml={phXml('list', color.text.primary)} width={14} height={14} />} onPress={onSort} />
        )
      ) : null}
    </View>
  );
}

/**
 * Zeile im Index und im Sortiermodus: Nummer, Name, rechts der Griff, wenn sortiert wird. `meta`: Unterzeile wie in
 * RegisterRow am Handy, z. B. der Bezug einer Visitenkarte, wenn zwei Karten gleich heißen (Maria, 21.12.2026).
 */
function IndexLine({ index, name, meta, on = false, handle }: { index: number; name: string; meta?: string; on?: boolean; handle?: ReactNode }) {
  return (
    <View style={[styles.indexLine, !!meta && styles.indexLineMeta]}>
      <Text style={styles.nr}>{nr(index)}</Text>
      <View style={styles.indexNameWrap}>
        <View style={[styles.indexName, on && styles.indexNameOn]}>
          <Text noTranslate style={[styles.indexText, on && styles.indexTextOn]} numberOfLines={1}>
            {name}
          </Text>
        </View>
        {meta ? (
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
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

/** Ein Feld unter dem Namen im Fokus: Beschriftung, Wert, Anteil an der Breite */
export type IndexFact = { label: string; value: ReactNode; share: number };
/** Ein Weg im Fokus: Zeile mit Zeichen, Wort und Pfeil */
/** `name`: Eigenname, steht im übersetzten `label` als `{name}` und wird abgesetzt (`nameFont`) */
export type IndexWay = { label: string; name?: string; icon: ReactNode; onPress: () => void; accessibilityLabel?: string };

/** Was zu einem Eintrag gehört: Schaufenster, Gruppe, Visitenkarte, jeweils mit Namen und Weg dorthin */
type Kin = { name: string; onPress: () => void };
export type KinWays = {
  /** Welche Liste: Ihr eigenes Objekt wird verwaltet */
  kind: 'showcase' | 'group' | 'card';
  showcase?: Kin;
  group?: Kin;
  card?: Kin;
  /** Personenkarte, die aus den Angaben dieses Schaufensters abgeleitet wird */
  dependentCard?: Kin;
  /** Verwaltung des eigenen Objekts; der Name ist der des Objekts der Liste */
  manage: Kin;
};

/**
 * Wege eines Eintrags in „Deine Gruppen“, „Deine Schaufenster“ und „Deine Visitenkarten“ aus einer Stelle (Daria,
 * 02.12.2026: „Wenn ein Schaufenster eine Gruppe hat, dann sollte ich sie hier sehen: ‚Deine Maria Arkadieff Gruppe‘,
 * ‚Deine Maria Arkadieff Visitenkarte‘“, „Dein Maria Arkadieff Schaufenster verwalten“, „Auch hier, same“). Jede Zeile
 * trägt den Namen, Verwandtes steht mit darin, immer in derselben Reihenfolge: Schaufenster, Gruppe, Visitenkarte,
 * zuletzt Verwalten.
 */
/**
 * Beschriftung eines Wegs. Der Eigenname steht abgesetzt im Satz (Daria, 02.12.2026: „wäre kursiv hier möglich?“), damit
 * lange Namen das feste Wort nicht verschlucken. Ein einziger Text, damit die Zeile wie bisher umbricht.
 */
function WayText({ label, name }: { label: string; name?: string }) {
  if (!name) return <Text style={styles.wayText} noTranslate>{label}</Text>;
  const at = label.indexOf('{name}');
  if (at < 0) return <Text style={styles.wayText} noTranslate>{label}</Text>;
  return (
    <Text style={styles.wayText} noTranslate>
      {label.slice(0, at)}
      <Text style={styles.wayName} noTranslate>{name}</Text>
      {label.slice(at + '{name}'.length)}
    </Text>
  );
}

export function kinWays({ kind, showcase, group, card, dependentCard, manage }: KinWays): IndexWay[] {
  const icon = (name: 'village' | 'business-card' | 'settings') => <Icon name={name} size={size.icon} color={color.text.primary} />;
  const ways: IndexWay[] = [];
  if (showcase) ways.push({ label: t('Dein {name} Schaufenster'), name: showcase.name, icon: icon('village'), onPress: showcase.onPress });
  if (group) ways.push({ label: t('Deine {name} Gruppe'), name: group.name, icon: <FeedSign />, onPress: group.onPress });
  if (card) ways.push({ label: t('Deine {name} Visitenkarte'), name: card.name, icon: icon('business-card'), onPress: card.onPress });
  if (dependentCard) ways.push({ label: t('Abhängige Visitenkarte von {name}'), name: dependentCard.name, icon: icon('business-card'), onPress: dependentCard.onPress });
  ways.push({
    label:
      kind === 'showcase'
        ? t('Dein {name} Schaufenster verwalten')
        : kind === 'group'
          ? t('Deine {name} Gruppe verwalten')
          : t('Deine {name} Visitenkarte verwalten'),
    name: manage.name,
    icon: icon('settings'),
    onPress: manage.onPress,
  });
  return ways;
}

type RegisterIndexProps = {
  /** Seitentitel, steht hier statt im Kopf von SubScreen */
  title: string;
  motif?: PageMotif;
  /** Kopf über dem Verzeichnis, z. B. „2 Gruppen“ */
  head: ReactNode;
  /** Kicker über dem Namen im Fokus, z. B. „Gruppe“ (davor „— “, danach die Nummer) */
  noun: string;
  /** `meta`: Unterzeile unter dem Namen, wie in RegisterRow am Handy */
  items: { id: string; name: string; meta?: string }[];
  picked: string;
  onPick: (id: string) => void;
  /**
   * Öffnet den Eintrag (Gruppe: ihr Feed, Schaufenster: seine Seite). Mit Zeiger wählt dann schon das Überfahren aus und
   * der Klick öffnet (Daria, 02.12.2026: „Wechsel der dritten Spalte auf Hover, ein Klick aber zum Schaufenster“).
   * Ohne Zeiger (Tablet, Daria: „Auf Tablets müsste das natürlich angepasst werden“) wählt der erste Tipp aus, der
   * zweite auf den gewählten Eintrag öffnet. Entscheidend ist der Zeiger, nicht die Breite.
   */
  onOpen?: (id: string) => void;
  /** Griff an jeder Zeile: Eintrag von `from` nach `to` verschoben. Ohne: keine Griffe */
  onMove?: (from: number, to: number) => void;
  facts: (at: number) => IndexFact[];
  ways: (at: number) => IndexWay[];
  /**
   * Knöpfe unter dem Verzeichnis, z. B. „Neue Gruppe gründen“: in der Spalte der Liste und so breit wie sie (Daria,
   * 02.12.2026: „Könnte das hier logisch in der korrekten Spalte stehen?“), statt frei unter beiden Spalten.
   */
  actions?: ReactNode;
};

/**
 * Entwurf C „Index und Fokus“: links das Verzeichnis, der gewählte Eintrag auf Lila, rechts er groß. Gemeinsam für
 * Gruppen, Schaufenster und Visitenkarten (Daria, 02.12.2026: „dasselbe UI Pattern für Ansicht und Verwaltung … wie
 * Gruppen“).
 */
/** Echter Zeiger (Maus, Trackpad): nur dann kann Überfahren auswählen */
function canHover(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

/** Beschriftungen der Knöpfe in `actions`, auch in einem Fragment */
function labelsOf(nodes: ReactNode): string[] {
  return Children.toArray(nodes).flatMap((n) => {
    if (!isValidElement(n)) return [];
    const props = (n as ReactElement<{ label?: unknown; children?: ReactNode; variant?: string }>).props;
    if (n.type === Fragment) return labelsOf(props.children);
    return typeof props.label === 'string' && props.variant !== 'ghost' ? [props.label] : [];
  });
}

/** Breite der Spalte mit Titel und Verzeichnis, solange das längste Wort hineinpasst */
const INDEX_SIDE = 260;

export function RegisterIndex({ title, motif, head, noun, items, picked, onPick, onOpen, onMove, facts, ways, actions }: RegisterIndexProps) {
  const hoverOpens = !!onOpen && canHover();
  const at = Math.max(0, items.findIndex((g) => g.id === picked));
  const current = items[at];
  const shown = facts(at);
  // Unterkante des Titels: Höhe des Kopfs ohne seinen Rand unten (PageHead: paddingBottom 16, marginBottom 8)
  const [titleBottom, setTitleBottom] = useState<number>();
  // Lage von „— 4 Gruppen“ und der Linie darunter in der linken Spalte, für das Raster rechts
  const [listY, setListY] = useState<number>();
  const [headBox, setHeadBox] = useState<{ y: number; h: number }>();
  const grid = listY !== undefined && headBox ? indexGrid(listY + headBox.y, headBox.h) : undefined;
  // Ein Wort bricht nie mitten durch (Raumregel, 02.12.2026): Ist das längste Wort des Titels breiter als die Spalte,
  // etwa „Schaufenster“ in Mono, wird zuerst die Spalte breiter und nimmt sich Luft vom Fokus daneben. Gemessen wird
  // das Wort in der Schrift des Titels, nicht nach Zeichen.
  const [wordWidth, setWordWidth] = useState(0);
  const longestWord = t(title).split(' ').reduce((a, b) => (b.length > a.length ? b : a), '');
  // Ebenso die Knöpfe unter der Liste: Ihre Beschriftung bricht nicht um, die Spalte wird so breit wie der längste
  // Knopf mit seiner Polsterung (Raumregel, Daria 02.12.2026: „Könnte das hier logisch in der korrekten Spalte stehen?“)
  const [actionWidth, setActionWidth] = useState(0);
  const actionLabels = labelsOf(actions);
  const sideWidth = Math.max(INDEX_SIDE, Math.ceil(wordWidth), Math.ceil(actionWidth));
  // Der Griff steht neben der Fläche zum Wählen, nicht darin: Loslassen nach dem Ziehen wählt sonst den Eintrag
  const item = (g: { id: string; name: string; meta?: string }, i: number, handle?: ReactNode) => {
    const on = g.id === current.id;
    return (
      <View key={g.id} style={styles.indexItem}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: on }}
          onPress={() => (onOpen && (hoverOpens || on) ? onOpen(g.id) : onPick(g.id))}
          onHoverIn={hoverOpens ? () => onPick(g.id) : undefined}
          style={({ pressed }) => [styles.indexPick, pressed && styles.pressed]}
        >
          {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
            <>
              {/* Derselbe Hover wie alle Links (HoverFill, Daria, 02.12.2026) */}
              <HoverFill on={hovered && !on} />
              <IndexLine index={i} name={g.name} meta={g.meta} on={on} />
            </>
          )}
        </Pressable>
        {handle}
      </View>
    );
  };
  return (
    <View style={styles.index}>
      {/* Der Titel steht links über dem Verzeichnis, damit rechts „— Gruppe 01“ auf seiner Linie beginnt (Daria,
          2026-12-01: „Titel und Gruppe 01 horizontal bündig“) */}
      <View style={[styles.indexSide, { width: sideWidth }]}>
      <View style={styles.indexMeasure} pointerEvents="none" aria-hidden>
        <Text noTranslate style={styles.indexMeasureText} numberOfLines={1} onLayout={(e) => setWordWidth(e.nativeEvent.layout.width)}>
          {longestWord}
        </Text>
        {actionLabels.map((l) => (
          <View key={l} style={styles.indexMeasureButton} onLayout={(e) => { const w = e.nativeEvent.layout.width; setActionWidth((a) => Math.max(a, w)); }}>
            <Text style={text.buttonLightOnDark} numberOfLines={1}>
              {t(l)}
            </Text>
          </View>
        ))}
      </View>
      <View onLayout={(e) => setTitleBottom(e.nativeEvent.layout.height - space[16] - space[8])}>
        <PageHead title={t(title)} motif={motif} inset={0} />
      </View>
      <View style={styles.indexList} accessibilityRole="tablist" onLayout={(e) => setListY(e.nativeEvent.layout.y)}>
        <View onLayout={(e) => setHeadBox({ y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height })}>{head}</View>
        {/* Breit ist die Zeile schon kurz: Der Griff steht immer da, ohne eigenen Modus (Daria, 2026-12-01: „Hier könnte
            man wohl mit Hilfe von drei Strichen die Reihenfolge der Gruppen ändern“) */}
        {onMove ? (
          <SortableList
            count={items.length}
            gap={0}
            itemKey={(pos) => items[pos].id}
            onMove={onMove}
            handleLabel={(pos) => t('{name} verschieben', { name: items[pos].name })}
            renderItem={(pos, handle) => item(items[pos], pos, handle)}
          />
        ) : (
          <View>{items.map((g, i) => item(g, i))}</View>
        )}
      </View>
      {actions ? <View style={styles.indexActions}>{actions}</View> : null}
      </View>
      <View style={styles.focus}>
        {/* Raster über beide Spalten (Daria, 02.12.2026: „Align: Linie, obere Kante der Schrift (der kleinen Buchstaben),
            Positionierung der leisen Unterüberschrift“): Der große Name steht auf der Grundlinie der letzten Titelzeile,
            „— Gruppe 04“ auf der Höhe von „— 4 Gruppen“ und die Linie darunter auf der Höhe der Linie links. Ist der Name
            länger als der Platz, schiebt er Unterzeile und Linie nach unten. */}
        <View style={[styles.focusHead, grid ? { minHeight: grid.ruleY, paddingBottom: grid.kickerToRule, marginBottom: -FOCUS_GAP } : null]}>
          <Text noTranslate style={[styles.focusName, titleBottom !== undefined ? { marginTop: nameAt(titleBottom) } : null]}>
            {current.name}
          </Text>
          <View style={styles.focusSpacer} />
          <Text style={styles.meta}>{`— ${t(noun)} ${nr(at)}`}</Text>
        </View>
        <View style={styles.facts}>
          {shown.map((f, i) => (
            <View key={f.label} style={[styles.fact, { flex: f.share }, i === 0 && styles.factFirst, i === shown.length - 1 && styles.factLast]}>
              <Text style={styles.meta}>{t(f.label)}</Text>
              {typeof f.value === 'string' ? (
                <Text style={styles.factText} numberOfLines={1}>
                  {f.value}
                </Text>
              ) : (
                f.value
              )}
            </View>
          ))}
        </View>
        <View style={styles.ways}>
          {ways(at).map((w) => (
            <Pressable
              key={`${w.label}|${w.name ?? ''}`}
              accessibilityRole="button"
              accessibilityLabel={w.accessibilityLabel ?? (w.name ? w.label.replace('{name}', w.name) : undefined)}
              onPress={w.onPress}
              style={({ pressed }) => [styles.way, pressed && styles.pressed]}
            >
              {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
                <>
                  <HoverFill on={hovered} />
                  {/* Erst die Beschriftung, dann das Icon (Daria, 01.12.2026: „Icon immer nach Label“) */}
                  <View style={styles.wayLabel}>
                    <WayText label={w.label} name={w.name} />
                    {w.icon ? <View style={styles.wayIcon}>{w.icon}</View> : null}
                  </View>
                  <View style={styles.wayIcon}>
                    <Icon name="chevron-right" size={size.icon} color={color.text.primary} />
                  </View>
                </>
              )}
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

type IndexProps = {
  title: string;
  motif?: PageMotif;
  groups: Group[];
  picked: string;
  onPick: (id: string) => void;
  onFeed: (id: string) => void;
  onManage: (id: string) => void;
  onMove: (from: number, to: number) => void;
  /** Schaufenster der Gruppe, falls es eins gibt: steht dann mit in den Wegen */
  showcaseOf?: (groupId: string) => { name: string; onPress: () => void } | undefined;
  actions?: ReactNode;
};

/** Rolle der angemeldeten Person in einer Gruppe, als Wort für den Fokus */
function GroupRole({ group }: { group: Group }) {
  const { founder } = useMembersLine(group);
  return (
    <Text style={styles.factText} numberOfLines={1}>
      {founder ? t('Gegründet von Dir') : t('Mitglied')}
    </Text>
  );
}

/** „Deine Gruppen“ breit: Index und Fokus mit Mitgliedern, Edensteinen und Rolle */
export function GroupIndex({ title, motif, groups, picked, onPick, onFeed, onManage, onMove, showcaseOf, actions }: IndexProps) {
  return (
    <RegisterIndex
      title={title}
      motif={motif}
      head={<GroupsHead count={groups.length} />}
      noun="Gruppe"
      actions={actions}
      items={groups}
      picked={picked}
      onPick={onPick}
      onOpen={onFeed}
      onMove={onMove}
      facts={(at) => [
        { label: 'Mitglieder', value: <Text style={styles.factValue}>{String(groups[at].members.length)}</Text>, share: FACT_SHARE.members },
        { label: 'Deine Edensteine', value: <Eden group={groups[at]} height={40} big />, share: FACT_SHARE.eden },
        { label: 'Rolle', value: <GroupRole group={groups[at]} />, share: FACT_SHARE.role },
      ]}
      ways={(at) => {
        const g = groups[at];
        return kinWays({ kind: 'group', showcase: showcaseOf?.(g.id), group: { name: g.name, onPress: () => onFeed(g.id) }, manage: { name: g.name, onPress: () => onManage(g.id) } });
      }}
    />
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
  nameSmall: { ...text.cardTitleCompact },
  nameSmaller: { ...text.cardTitleSmall },
  meta: { ...text.meta, color: color.text.secondary },
  level: { ...text.meta, color: color.text.primary },
  eden: { flexDirection: 'row', alignItems: 'center', gap: space[8], minHeight: 40 },
  edenValue: { ...text.metricSm, color: color.text.primary },
  // A: Zeilen mit einer Linie darüber, innen eng (8 bis 16), zwischen zwei Einträgen 32 oben und unten (Daria, 02.12.2026:
  // „den Karten vertikal mehr Padding“, vorher 24)
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: space[32], borderTopWidth: 1, borderTopColor: rule },
  rowFirst: { borderTopWidth: 0 },
  rowMain: { flex: 1, gap: space[12] },
  rowHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space[16], zIndex: 0 },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[8] },
  // Herz und Haus rücken zusammen, das Wort steht deutlich weiter weg
  // Zwei Zeichen nebeneinander mit Lücke, nicht überlappend (Daria, 2026-12-02: „Not enough Spacing, nicht als flex gebaut“)
  feedIcons: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  // C: zwei Spalten, getrennt durch eine Linie
  index: { flexDirection: 'row', alignItems: 'stretch', gap: space[48] },
  indexSide: { width: INDEX_SIDE },
  // Unsichtbar, nur zum Messen des längsten Worts im Titel
  indexMeasure: { position: 'absolute', left: 0, top: 0, width: 2000, alignItems: 'flex-start', opacity: 0 },
  indexMeasureText: { ...text.pageTitle },
  // Polsterung wie Button `base`
  indexMeasureButton: { paddingHorizontal: space[24] },
  // Abstand unter dem Titel wie sonst im Kopf von SubScreen (16 zum Inhalt)
  indexList: { marginTop: space[16], gap: space[24] },
  // Abstand zur Liste wie zwischen Abschnitten (SECTION_GAP), Knöpfe untereinander wie in der unteren Spalte
  indexActions: { marginTop: space[40], gap: space[12] },
  // Kopf mit schwarzer Linie; die erste Zeile darunter braucht keine eigene
  indexHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[16], paddingBottom: space[12], borderBottomWidth: 1, borderBottomColor: color.text.primary },
  indexHeadText: { ...text.meta, color: color.text.secondary, flexShrink: 1 },
  indexItem: { flexDirection: 'row', alignItems: 'center', minHeight: size.control, borderBottomWidth: 1, borderBottomColor: rule },
  indexPick: { flex: 1, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', zIndex: 0 },
  indexLine: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  // Mit Unterzeile: Luft oben und unten wie in RegisterRow, Name und Unterzeile als ein Block
  indexLineMeta: { paddingVertical: space[8] },
  indexNameWrap: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  indexName: { maxWidth: '100%', paddingHorizontal: space[8], paddingVertical: space[4], marginLeft: -space[8], ...markerShape },
  indexNameOn: { backgroundColor: color.nav.markerGroups ?? color.nav.selectedFill },
  indexTextOn: { color: color.nav.onMarker ?? color.text.primary },
  indexText: { ...text.bodyLarge, color: color.text.primary },
  focus: { flex: 1, minWidth: 0, gap: FOCUS_GAP, paddingLeft: space[48], borderLeftWidth: 1, borderLeftColor: rule },
  focusHead: {},
  // Mindestens so viel Luft zwischen Name und Unterzeile wie bisher zwischen Unterzeile und Name
  focusSpacer: { flexGrow: 1, minHeight: space[12] },
  // Kopf mit Knopf: so hoch wie der Knopf
  headTall: { minHeight: size.touchTarget },
  focusName: { fontFamily: text.headline.fontFamily, fontSize: 44, lineHeight: 48, letterSpacing: -1, color: color.text.primary },
  facts: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: color.text.primary },
  // Feste Anteile, damit die Trennlinien von Gruppe zu Gruppe am selben Platz stehen. Die Rolle bekommt mehr Platz als
  // eine Zahl, „Gegründet von Dir“ bleibt einzeilig und die Zeile immer gleich hoch (Daria, 2026-12-01: „keinen Grund,
  // dass die Gruppe ihre Höhe verändert“).
  fact: { flex: 1, minWidth: 0, gap: space[8], paddingVertical: space[16], paddingHorizontal: space[16], borderRightWidth: 1, borderRightColor: rule },
  factFirst: { paddingLeft: 0 },
  factLast: { borderRightWidth: 0 },
  factValue: { ...text.metric, fontSize: 32, lineHeight: 40, color: color.text.primary },
  factText: { ...text.bodyLarge, color: color.text.primary, paddingTop: space[8] },
  ways: { borderTopWidth: 1, borderTopColor: rule },
  way: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 64, borderBottomWidth: 1, borderBottomColor: rule, zIndex: 0 },
  wayLabel: { flexDirection: 'row', alignItems: 'center', gap: space[12], flexShrink: 1 },
  // Beide Wörter beginnen auf einer Kante, auch wenn das Zeichen davor breiter ist
  // Bricht die Beschriftung um, schrumpft nur sie: Icons und Pfeil behalten ihre Größe (Daria, 09.12.2026: „die Größe
  // der Icons vereinheitlichen“; vorher drückte eine zweizeilige Beschriftung Icon und Pfeil zusammen)
  wayText: { ...text.bodyLarge, color: color.text.primary, flexShrink: 1 },
  wayIcon: { flexShrink: 0 },
  wayName: { fontFamily: nameFont(text.bodyLarge.fontFamily) },
});
});
