import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './T';

import { countsTowardLimit, leaderboard, MAX_GROUPS } from '../data/groups';
import type { Challenge, Group, User } from '../data/types';
import { joinedIds } from '../data/weChallenge';
import { showcaseOfGroup, useShowcaseEnabled } from '../data/showcase';
import { Avatar } from './AuthorRow';
import { themed, color, font, radius, size, space, stroke, text } from '../theme/tokens';
import { FeedStateMessage } from './FeedStateMessage';
import { BadgeButton, ListToggle } from './ListToggle';
import { Icon } from './icons/Icon';
import { t } from '../data/texts';

type GroupBarProps = {
  groups: Group[];
  selectedId?: string;
  onSelect: (id: string) => void;
  /** Zahnrad: Gruppenseite mit Einstellungen */
  onOpen: (id: string) => void;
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
export function GroupBar({ groups, selectedId, onSelect, onOpen, onCreate, compact = false, summary }: GroupBarProps) {
  const [open, setOpen] = useState(false);
  const selected = groups.find((g) => g.id === selectedId) ?? groups[0];
  // Schaufenster der Gruppe ausgeschaltet (Gruppeneinstellungen, 2026-12-01): keine Pille „Schaufenster“
  const showcaseId = useGroupShowcase(summary && !compact && selected?.showcaseOn !== false ? selected?.id : undefined);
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
      <View style={[styles.here, (compact || summary) && styles.compact]}>
        {compact ? (
          <Text style={styles.compactName} numberOfLines={1}>
            {t('Gruppe: {name}', { name: selected.name })}
          </Text>
        ) : (
          <>
            <Text noTranslate style={[styles.hereName, styles.flex, styles.shrinkName]} numberOfLines={2} accessibilityRole="header">
              {selected.name}
            </Text>
            {/* Verwalten rechts neben dem Namen, getrennt von Auswählen und Ansehen darunter (Daria, 01.12.2026: „Verwalten
                und Teilen sind zwei verschiedene Tätigkeiten“, „konsistenz across the app“). Die Aufschrift sagt, was
                verwaltet wird (Daria, 01.12.2026: „kann hier stehen, was genau verwalten?“). */}
            <BadgeButton icon="settings" label="Gruppe verwalten" onPress={() => onOpen(selected.id)} />
          </>
        )}
      </View>
      <View style={[styles.badges, (compact || summary) && styles.compact]}>
        <ListToggle
          open={open}
          showLabel={groups.length > 1 ? 'Andere Gruppen zeigen' : 'Liste der Gruppen zeigen'}
          closeLabel="Liste der Gruppen schließen"
          onPress={toggle}
        />
        {/* Schaufenster der Gruppe in derselben Reihe und Form, statt allein unter den Mitgliedern (Daria, 01.12.2026) */}
        {showcaseId && summary ? <BadgeButton label="Schaufenster" icon="chevron-right" onPress={() => summary.onShowcase(showcaseId)} /> : null}
      </View>
      {summary && !compact && !open ? <GroupSummary group={selected} {...summary} /> : null}
      {open ? (
        <View style={styles.menu} accessibilityRole="menu">
          {groups.map((g, i) => {
            const active = g.id === selected.id;
            return (
              <Pressable
                key={g.id}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setOpen(false);
                  onSelect(g.id);
                }}
                style={({ pressed }) => [styles.option, i > 0 && styles.optionDivider, pressed && styles.pressed]}
              >
                <Text noTranslate style={[styles.optionName, styles.flex, active && styles.optionNameActive]} numberOfLines={1}>
                  {g.name}
                </Text>
                {active ? <Icon name="check" size={size.icon} color={color.accent.confirmation} /> : null}
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="menuitem"
            onPress={create}
            style={({ pressed }) => [styles.option, styles.optionDivider, pressed && styles.pressed]}
          >
            {/* Regelwerk: Plus heißt nur „Hinzufügen“ */}
            <Icon name="plus" size={16} color={color.text.primary} />
            <Text style={styles.optionName}>Neue Gruppe erstellen</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** Schaufenster der Gruppe, für den Wechsel dorthin (Daria, 2026-11-17); ohne Gruppe nichts */
function useGroupShowcase(groupId: string | undefined): string | undefined {
  const showcaseOn = useShowcaseEnabled(groupId);
  const [showcaseId, setShowcaseId] = useState<string>();
  useEffect(() => {
    let live = true;
    setShowcaseId(undefined);
    if (groupId && showcaseOn) showcaseOfGroup(groupId).then((s) => live && setShowcaseId(s?.id ?? undefined));
    return () => {
      live = false;
    };
  }, [groupId, showcaseOn]);
  return showcaseId;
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
  const meta = place ? t('{done} geschafft · Platz {place}', { done, place }) : t('{done} geschafft', { done });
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
        <Text style={styles.meta} numberOfLines={1}>
          {meta}
        </Text>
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
  wrap: { gap: space[8], paddingHorizontal: space[16] },
  // Name und Pfeil auf einer Linie mit dem Text im Hinweis darüber und in der Liste darunter (Daria, 30.10.2026)
  here: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingTop: space[4], paddingBottom: space[4], paddingHorizontal: space[16] },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8], paddingHorizontal: space[16] },
  hereName: { ...text.displaySm, color: color.text.primary, flexShrink: 1 },
  summary: { gap: space[12], paddingBottom: space[8] },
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
  motto: { ...text.bodyLarge, color: color.text.primary, marginTop: space[8] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] },
  compact: { paddingHorizontal: 0 },
  compactName: { ...text.bodyStrong, color: color.text.primary, flexShrink: 1 },
  menu: { borderRadius: radius.md, backgroundColor: color.bg.surface, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: space[12], minHeight: 52, paddingVertical: space[8], paddingHorizontal: space[16] },
  optionDivider: { borderTopWidth: stroke.ultraThin, borderTopColor: color.line.hairline },
  optionName: { ...text.body, color: color.text.primary },
  optionNameActive: { fontFamily: font.medium },
  flex: { flex: 1 },
  shrinkName: { minWidth: 0 },
  pressed: { opacity: 0.7 },
}));
