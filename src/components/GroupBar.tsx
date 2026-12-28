import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Text } from '@kiezcoins/ui/components/T';

import { countsTowardLimit, leaderboard, MAX_GROUPS } from '../data/groups';
import type { Challenge, Group, User } from '../data/types';
import { joinedIds } from '../data/weChallenge';
import { showcaseOfGroup, useShowcaseEnabled } from '../data/showcase';
import { Avatar } from './AuthorRow';
import { themed, color, radius, size, space, text } from '@kiezcoins/ui/theme/tokens';
import { FeedStateMessage } from './FeedStateMessage';
import { Dropdown } from '@kiezcoins/ui/components/Dropdown';
import { BadgeButton } from '@kiezcoins/ui/components/ListToggle';
import { t } from '@kiezcoins/sprache/texts';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { DESKTOP_SWITCH_WIDTH, useDesktop, FEED_INSET } from '@kiezcoins/ui/theme/layout';

/** Schaufenster-Icon im Knopf: so hoch wie die Schrift, damit Baum und Häuser lesbar bleiben */
const WAY_ICON = 20;

type GroupBarProps = {
  groups: Group[];
  selectedId?: string;
  onSelect: (id: string) => void;
  /** Letzter Eintrag im Auswahlmenü */
  onCreate: () => void;
  /**
   * Klein im Erstellen-Blatt (Daria, 2026-11-14: „Ich muss sehen, welche Gruppe“): Name in Fließtextgröße mit „Gruppe:“
   * davor, ohne Zahnrad, ohne eigenen Rand links und rechts.
   */
  compact?: boolean;
  /**
   * Kopf der Gruppe im Feed (Daria, 2026-11-16, Mockup): Avatare, „x geschafft · Platz y“ und „1 Aufgabe wartet“.
   * Ohne diese Angaben nur die Auswahl wie bisher.
   */
  summary?: {
    users: User[];
    challenges: Challenge[];
    currentUserId?: string;
    /** Avatare antippen: Mitgliederliste */
    onMembers: () => void;
    /** „Aufgabe wartet“ antippen: zur ersten solchen Karte */
    onWaiting: (challengeId: string) => void;
    /** Zum Schaufenster der Gruppe, wenn sie eins hat (Daria, 2026-11-17) */
    onShowcase: (showcaseId: string) => void;
  };
};

/** Bis so viele Avatare, dann „+n“ */
const MAX_AVATARS = 5;

/** Gruppenaufgabe, die noch niemand übernommen hat */
const isWaiting = (c: Challenge, groupId: string) =>
  c.groupId === groupId && c.status === 'open' && c.type !== 'photo' && c.type !== 'before_after' && joinedIds(c).length === 0;

/**
 * Gruppenauswahl unter dem Umschalter „Im Kiez / In Gruppen“, im Feed und in „Was Du so machst“ (UX-Audit, Daria, 27.10.2026):
 * Rechts neben dem Namen der gewählten Gruppe „Gruppe verwalten“ mit Zahnrad (führt zur Gruppenseite), darunter
 * eine Reihe zum Wechseln und Ansehen: „Andere Gruppen zeigen“ klappt das Auswahlmenü mit allen Gruppen auf, unmittelbar
 * darunter „Neue Gruppe erstellen“; „Schaufenster“ führt zum Schaufenster der Gruppe. Dann Kurztext und Mitglieder.
 * Dieselbe Ordnung wie der Kopf des Schaufensters (Daria, 01.12.2026: „Layout macht nicht klar, was wozu gehört“).
 */
export function GroupBar({ groups, selectedId, onSelect, onCreate, compact = false, summary }: GroupBarProps) {
  const router = useRouter();
  const { desktop } = useDesktop();
  const [open, setOpen] = useState(false);
  const selected = groups.find((g) => g.id === selectedId) ?? groups[0];
  // Schaufenster der Gruppe ausgeschaltet (Gruppeneinstellungen, 2026-12-01): keine Pille „Schaufenster“
  const showcase = useGroupShowcase(summary && !compact && selected?.showcaseOn !== false ? selected?.id : undefined);
  if (!selected) return null;
  const toggle = () => setOpen((o) => !o);
  const create = () => {
    setOpen(false);
    if (groups.filter(countsTowardLimit).length >= MAX_GROUPS) {
      Alert.alert(
        t('Gruppen voll'),
        t('Du bist bereits in {MAX_GROUPS} Gruppen. Verlasse eine Gruppe, um einer neuen beizutreten oder eine neue zu gründen.', { MAX_GROUPS }),
      );
      return;
    }
    onCreate();
  };
  return (
    <View style={[styles.wrap, compact && styles.compact]}>
      {/* Aktionen als Pillen mit Text (Daria, 01.12.2026: „Verwalten bezieht sich auf den Namen, der Pfeil darauf, dass
          andere Gruppen vorhanden“): „Gruppe verwalten“ rechts neben dem Namen, „Andere Gruppen zeigen“ darunter. Vorher
          öffnete der Name mit Pfeil das Menü und ein Zahnrad daneben die Gruppe; was welches Zeichen tut, war nicht zu sehen. */}
      {/* Zurück zur Liste „Deine Gruppen“ über dem Namen (Daria, 02.12.2026: „‚Deine anderen Gruppen‘ und das ÜBER Maria
          Arkadieff“), Pfeil nach links vor dem Text. Im Erstellen-Blatt (compact) bleibt die Auswahl unten. */}
      {/* Direkt unter der Switch und so breit wie sie eine Spalte mit zwei Knöpfen (Daria, 02.12.2026: „in der gleichen
          Breite wie die Switch, direkt darunter ein flex-col mit beiden Buttons ‚< Deine anderen Gruppen‘ und ‚Party Party
          Schaufenster‘, das zweitere mit dem entsprechenden Icon“). Ohne Schaufenster steht nur der erste. */}
      {compact ? null : (
        <View style={[styles.ways, desktop && styles.waysDesktop, summary && styles.compact]}>
          <GroupWays
            backLabel={groups.length > 1 ? 'Deine anderen Gruppen' : 'Deine Gruppen'}
            groupName={selected.name}
            onBack={() => router.push('/groups')}
            onSettings={() => router.push(`/groups/${selected.id}`)}
          />
          {showcase && summary ? (
            <BadgeButton
              block
              label="{name} Schaufenster"
              name={showcase.name}
              glyph={<Icon name="village" size={WAY_ICON} color={color.text.primary} />}
              onPress={() => summary.onShowcase(showcase.id)}
            />
          ) : null}
        </View>
      )}
      {/* Im Feed steht der Kopf auf der Mitte der Switch, Name eine Stufe größer (Daria, 02.12.2026: „Titel größer und
          alles zentriert“), 24 unter den Knöpfen */}
      <View style={[styles.here, (compact || summary) && styles.compact, summary && !compact && styles.hereCentered]}>
        {compact ? (
          <Text style={styles.compactName} numberOfLines={1}>
            {t('Gruppe: {name}', { name: selected.name })}
          </Text>
        ) : (
          <>
            <Text noTranslate style={[styles.hereName, summary ? styles.hereNameCentered : [styles.flex, styles.shrinkName]]} numberOfLines={2} accessibilityRole="header">
              {selected.name}
            </Text>
            {/* „Gruppe verwalten“ stand bis 02.12.2026 hier; Verwalten steht jetzt in der Liste „Deine Gruppen“ */}
          </>
        )}
      </View>
      {/* Darunter: im Erstellen-Blatt die Auswahl (Dropdown, Daria, 01.12.2026: „möglich, dass der Button verformt wird,
          damit die Liste quasi im Button ist?“), im Feed „Schaufenster ›“ der Gruppe. Die Auswahl im Feed ersetzt seit
          02.12.2026 die Liste „Deine Gruppen“ (Daria: „Statt dieser beiden geht es dann wohl zurück zur neuen Übersichtsseite“). */}
      {compact && !summary ? (
      <View style={[styles.badges, (compact || summary) && styles.compact]}>
        {summary || !compact ? null : (
        <Dropdown
          open={open}
          onToggle={toggle}
          showLabel={groups.length > 1 ? 'Andere Gruppen zeigen' : 'Liste der Gruppen zeigen'}
          closeLabel="Liste der Gruppen schließen"
          options={[
            ...groups.map((g) => ({
              key: g.id,
              label: g.name,
              noTranslate: true,
              selected: g.id === selected.id,
              onPress: () => {
                setOpen(false);
                onSelect(g.id);
              },
            })),
            // Regelwerk: Plus heißt nur „Hinzufügen“; steht nach dem Text
            { key: 'neu', label: 'Neue Gruppe erstellen', icon: 'plus' as const, onPress: create },
          ]}
        />
        )}
      </View>
      ) : null}
      {summary && !compact && !open ? <GroupSummary group={selected} {...summary} /> : null}
    </View>
  );
}

/** Aufschriften der Abkürzung, längste zuerst; passt keine, bleibt das Zahnrad allein */
const SETTINGS_LABELS = ['Gruppeneinstellungen', 'Einstellungen'] as const;

/**
 * „‹ Deine anderen Gruppen“ und rechts daneben die Abkürzung zu den Einstellungen der gewählten Gruppe (Maria
 * Arkadieff, 28.12.2026: „kleinerer Knopf rechts davon mit dem Settings Icon - shortcut zu den Einstellungen“,
 * „Einstellungen (dieser Gruppe) wenn platz“). Zahnrad, weil der Knopf eine eigene Seite öffnet, dieselbe wie
 * „Gruppe verwalten ⚙“ in der Liste. Die Zeile misst sich selbst (Raumregel): Es steht die längste Aufschrift, mit der
 * beide Pillen nebeneinander passen, „Gruppeneinstellungen ⚙“, sonst „Einstellungen ⚙“, sonst der runde Knopf nur mit
 * Zahnrad. Zuerst „Gruppeneinstellungen“, weil der Gruppenname darunter nicht als genannt zählt (Texte.md, Regel 20);
 * so heißt auch der Abschnitt auf der Seite. Vorgelesen wird immer „{Name} verwalten“.
 */
function GroupWays({ backLabel, groupName, onBack, onSettings }: { backLabel: string; groupName: string; onBack: () => void; onSettings: () => void }) {
  const [space, setSpace] = useState(0);
  const [need, setNeed] = useState<Record<number, number>>({});
  const fit = space > 0 ? SETTINGS_LABELS.findIndex((_, i) => (need[i] ?? Infinity) <= space) : -1;
  const a11y = t('{name} verwalten', { name: groupName });
  return (
    <View style={styles.wayRow} onLayout={(e) => setSpace(e.nativeEvent.layout.width)}>
      <View style={styles.flex}>
        <BadgeButton block back label={backLabel} icon="chevron-left" onPress={onBack} />
      </View>
      <BadgeButton iconOnly={fit < 0} label={SETTINGS_LABELS[Math.max(fit, 0)]} icon="settings" accessibilityLabel={a11y} onPress={onSettings} />
      {/* Messung: je Aufschrift beide Pillen mit Wort in ihrer natürlichen Breite, unsichtbar außerhalb */}
      <View style={styles.probe} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
        {SETTINGS_LABELS.map((label, i) => (
          <View
            key={label}
            style={styles.probeRow}
            onLayout={(e) => {
              const w = Math.ceil(e.nativeEvent.layout.width);
              setNeed((all) => (all[i] === w ? all : { ...all, [i]: w }));
            }}
          >
            <BadgeButton back label={backLabel} icon="chevron-left" onPress={onBack} />
            <BadgeButton label={label} icon="settings" onPress={onSettings} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Schaufenster der Gruppe, für den Wechsel dorthin (Daria, 2026-11-17); ohne Gruppe nichts */
function useGroupShowcase(groupId: string | undefined): { id: string; name: string } | undefined {
  const showcaseOn = useShowcaseEnabled(groupId);
  const [showcase, setShowcase] = useState<{ id: string; name: string }>();
  useEffect(() => {
    let live = true;
    setShowcase(undefined);
    if (groupId && showcaseOn) showcaseOfGroup(groupId).then((s) => live && setShowcase(s ? { id: s.id, name: s.name } : undefined), () => {});
    return () => {
      live = false;
    };
  }, [groupId, showcaseOn]);
  return showcase;
}

/** Avatare, Zusammenfassung und wartende Aufgabe unter dem Namen (Daria, 2026-11-16) */
function GroupSummary({
  group,
  users,
  challenges,
  currentUserId,
  onMembers,
  onWaiting,
}: { group: Group } & NonNullable<GroupBarProps['summary']>) {
  const userOf = (id: string): User => users.find((u) => u.id === id) ?? { id, name: '?', firstName: '?' };
  // Du zuletzt, damit die anderen vorn stehen
  const members = [...group.members].sort((a, b) => Number(a.userId === currentUserId) - Number(b.userId === currentUserId));
  const shown = members.slice(0, MAX_AVATARS);
  const more = members.length - shown.length;
  const board = leaderboard(group, challenges);
  const done = challenges.filter((c) => c.groupId === group.id && c.status === 'confirmed').length;
  const mine = board.findIndex((e) => e.userId === currentUserId);
  // Platz nur mit Rangliste und wenn Du schon Edensteine hast
  const place = group.showLeaderboard && mine >= 0 && board[mine].edensteine > 0 ? mine + 1 : undefined;
  const waiting = challenges.filter((c) => isWaiting(c, group.id));
  // Was die Gruppe zusammen erledigt hat, ausgeschrieben; bei 0 nichts (Daria, 02.12.2026: „Wieso steht hier wie viel geschafft?“)
  const doneText = done === 0 ? undefined : done === 1 ? t('1 Aufgabe geschafft') : t('{done} Aufgaben geschafft', { done });
  const placeText = place ? t('Platz {place}', { place }) : undefined;
  const meta = [doneText, placeText].filter(Boolean).join(' · ');
  return (
    <View style={styles.summary}>
      {group.motto ? (
        <Text noTranslate style={styles.motto}>
          {group.motto}
        </Text>
      ) : null}
      <View style={styles.summaryRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Mitglieder von {name}', { name: group.name })}
          onPress={onMembers}
          hitSlop={8}
          style={({ pressed }) => [styles.avatars, pressed && styles.pressed]}
        >
          {shown.map((m, i) => (
            <View key={m.userId} style={[styles.avatar, i > 0 && styles.avatarOverlap]}>
              <Avatar user={userOf(m.userId)} diameter={26} badge={false} />
            </View>
          ))}
          {more > 0 ? <Text style={styles.more}>+{more}</Text> : null}
        </Pressable>
        {meta ? (
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      {waiting.length ? (
        <View style={styles.chips}>
          {waiting.length ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onWaiting(waiting[0].id)}
              style={({ pressed }) => [styles.waiting, pressed && styles.pressed]}
            >
              <Text style={styles.waitingText}>
                {waiting.length === 1 ? t('1 Aufgabe wartet') : t('{n} Aufgaben warten', { n: waiting.length })}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Ohne Gruppe: Cat The Käptn mit Titel und Knöpfen, wie der leere Reiter „Gruppen“ im Feed (Daria, 29.10.2026).
 * Genutzt in „Was Du so machst“, im Profil des Fashionable Look und im Erstellen-Blatt.
 */
export function GroupsEmpty({ onCreate, onJoin }: { onCreate: () => void; onJoin?: () => void }) {
  return (
    <FeedStateMessage
      variant="empty"
      body="Erstelle Deine erste Gruppe"
      action="Gruppe gründen"
      onAction={onCreate}
      secondary={onJoin ? { label: 'Mit Passcode beitreten', onPress: onJoin } : undefined}
    />
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { gap: space[8], paddingHorizontal: FEED_INSET },
  // Name und Pfeil auf einer Linie mit dem Text im Hinweis darüber und in der Liste darunter (Daria, 30.10.2026)
  here: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingTop: space[4], paddingBottom: space[4], paddingHorizontal: space[16] },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8], paddingHorizontal: FEED_INSET },
  // Spalte unter der Switch: am Handy so breit wie sie, am Desktop höchstens wie sie (DESKTOP_SWITCH_WIDTH)
  ways: { gap: space[8], paddingHorizontal: FEED_INSET },
  // Zurück zur Liste und Zahnrad nebeneinander, 8 dazwischen wie zwischen den Knöpfen der Spalte
  wayRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  // Weit links außerhalb, ohne Breitengrenze, dieselbe Lücke wie die Zeile
  probe: { position: 'absolute', left: -10000, top: 0, width: 5000, alignItems: 'flex-start', opacity: 0 },
  probeRow: { flexDirection: 'row', gap: space[8] },
  waysDesktop: { width: '100%', maxWidth: DESKTOP_SWITCH_WIDTH, alignSelf: 'center' },
  hereName: { ...text.displaySm, color: color.text.primary, flexShrink: 1 },
  hereCentered: { justifyContent: 'center', paddingTop: 0, marginTop: space[16] },
  hereNameCentered: { ...text.displayLarge, textAlign: 'center' },
  // Gesichter nah am Kurztext, mehr Luft zum Inhalt darunter (Daria, 02.12.2026: „Gap zum Titel bisschen kleiner, Gap zum Kater-Avatar bisschen größer“)
  summary: { gap: space[8], paddingBottom: space[24], alignItems: 'center' },
  // Avatare und Zählung nebeneinander, nicht auf die Ränder verteilt (Daria, 2026-11-29)
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  avatars: { flexDirection: 'row', alignItems: 'center' },
  avatar: { borderRadius: 999, borderWidth: 2, borderColor: color.bg.screen },
  avatarOverlap: { marginLeft: -8 },
  more: { ...text.bodySm, color: color.text.secondary, marginLeft: space[6] },
  meta: { ...text.bodyLarge, color: color.text.secondary, flexShrink: 1 },
  // So hoch wie der Chip daneben (size.touchTarget, 2026-11-30)
  waiting: { minHeight: size.touchTarget, justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.routine.task, paddingHorizontal: space[16] },
  waitingText: { ...text.bodySm, color: color.routine.ink },
  // Der Kurztext steht jetzt nach der Reihe der Pillen: 16 Abstand wie im Schaufenster-Kopf (8 aus wrap + 8)
  motto: { ...text.bodyLarge, color: color.text.primary, textAlign: 'center', marginTop: space[8] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[8] },
  compact: { paddingHorizontal: 0 },
  compactName: { ...text.bodyStrong, color: color.text.primary, flexShrink: 1 },
  flex: { flex: 1 },
  shrinkName: { minWidth: 0 },
  pressed: { opacity: 0.7 },
}));
