import { SectionLabel } from './Content';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { BADGES, badgeSteps, badgeTitle, useMyBadges } from '../data/badges';
import { themed, color, space, text } from '../theme/tokens';
import { useColumnGap } from '../theme/layout';
import { BadgeIcon } from './BadgeIcon';
import { ProgressBar, ProgressCard, ProgressCardList } from './ProgressCard';
import { Text } from './T';

/** Fortschritt eines offenen Abzeichens im Detail: Balken mit „9 von 15“ am Ende, wie auf der Karte */
export function BadgeStepsBar({ steps }: { steps: { have: number; need: number } }) {
  return <ProgressBar have={steps.have} need={steps.need} />;
}

/**
 * Abzeichen in „Me“ (Daria, 2026-11-01): erhaltene und offene mit Fortschritt. Ein Tipp auf ein Abzeichen
 * öffnet sein Detail (`badges/[kind]`, 2026-11-02).
 * `part`: nur die erhaltenen oder nur die offenen, wenn die Seite beide an verschiedenen Stellen zeigt.
 * `gutter`: seitlicher Rand der Seite, falls die Liste ihn selbst braucht (Fashionable-Profil).
 */
export function BadgeOverview({ gutter = 0, part, first }: { gutter?: number; part?: 'earned' | 'open'; /** Erster Abschnitt der Seite: ohne Linie darüber */ first?: boolean }) {
  const router = useRouter();
  const g = useColumnGap();
  const { mine } = useMyBadges();
  if (!mine) return null;
  const show = (which: 'earned' | 'open') => !part || part === which;
  const earned = BADGES.map((meta) => ({ meta, own: mine.badges.find((b) => b.badge === meta.kind) })).filter((x) => !!x.own);
  const open = BADGES.filter((meta) => !mine.badges.some((b) => b.badge === meta.kind) && meta.kind !== 'pionier');
  return (
    <View style={[styles.wrap, { paddingHorizontal: gutter, gap: g.block }]}>
      {earned.length && show('earned') ? (
        <View style={[styles.block, { gap: g.item }]}>
          <SectionLabel>Deine Abzeichen</SectionLabel>
          <View style={styles.medals}>
            {earned.map(({ meta, own }) => (
              <Pressable
                key={meta.kind}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/badges/[kind]', params: { kind: meta.kind, von: 'me' } })}
                style={({ pressed }) => [styles.medal, pressed && styles.pressed]}
              >
                <BadgeIcon kind={meta.kind} number={own!.number} size={76} muted={!own!.visible} lines />
                <Text noTranslate style={styles.medalName} numberOfLines={2}>
                  {badgeTitle(meta.kind, own!.number)}
                </Text>
                {own!.selected ? <Text style={styles.sub}>Am Avatar</Text> : !own!.visible ? <Text style={styles.sub}>Ausgeblendet</Text> : null}
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {open.length && show('open') ? (
        <View style={[styles.block, { gap: g.item }]}>
          <SectionLabel first={first}>Das gibt es zu gewinnen</SectionLabel>
          {/* Fortschritts-Karten in einer Spalte (Muster in ProgressCard.tsx, 2026-11-29) */}
          <ProgressCardList>
            {open.map((meta, i) => (
              <ProgressCard
                key={meta.kind}
                id={meta.kind}
                seed={i}
                image={<BadgeIcon kind={meta.kind} size={56} muted />}
                title={meta.name}
                rule={meta.rule}
                steps={badgeSteps(meta.kind, mine.progress)}
                onPress={() => router.push({ pathname: '/badges/[kind]', params: { kind: meta.kind, von: 'me' } })}
              />
            ))}
          </ProgressCardList>
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: {},
  block: {},
  sub: { ...text.reading, color: color.text.secondary },
  pressed: { opacity: 0.8 },
  // Geholte Abzeichen als Reihe großer Medaillen (Daria, 2026-11-28), offene als Fortschritts-Karten (2026-11-29)
  medals: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[16], rowGap: space[16] },
  medal: { width: 104, alignItems: 'center', gap: space[8] },
  medalName: { ...text.label, color: color.text.primary, textAlign: 'center' },
}));
