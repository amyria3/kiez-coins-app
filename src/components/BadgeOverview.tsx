import { SectionLabel } from './Content';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { BADGES, badgeSteps, badgeTitle, useMyBadges } from '../data/badges';
import { t } from '../data/texts';
import { color, page, space, text } from '../theme/tokens';
import { BadgeIcon } from './BadgeIcon';
import { Text } from './T';

/** Fortschritt eines offenen Abzeichens: „9 von 15“ und Balken */
export function BadgeStepsBar({ steps }: { steps: { have: number; need: number } }) {
  return (
    <View style={styles.steps}>
      <View style={styles.track}>
        <View style={[styles.bar, { width: `${Math.round((steps.have / steps.need) * 100)}%` }]} />
      </View>
      <Text noTranslate style={styles.sub}>
        {t('{have} von {need}', steps)}
      </Text>
    </View>
  );
}

/**
 * Abzeichen in „Me“ (Daria, 2026-11-01): erhaltene und offene mit Fortschritt. Ein Tipp auf ein Abzeichen
 * öffnet sein Detail (`badges/[kind]`, 2026-11-02).
 * `part`: nur die erhaltenen oder nur die offenen, wenn die Seite beide an verschiedenen Stellen zeigt.
 * `gutter`: seitlicher Rand der Seite, falls die Liste ihn selbst braucht (Fashionable-Profil).
 */
export function BadgeOverview({ gutter = 0, part }: { gutter?: number; part?: 'earned' | 'open' }) {
  const router = useRouter();
  const { mine } = useMyBadges();
  if (!mine) return null;
  const show = (which: 'earned' | 'open') => !part || part === which;
  const earned = BADGES.map((meta) => ({ meta, own: mine.badges.find((b) => b.badge === meta.kind) })).filter((x) => !!x.own);
  const open = BADGES.filter((meta) => !mine.badges.some((b) => b.badge === meta.kind) && meta.kind !== 'pionier');
  return (
    <View style={[styles.wrap, { paddingHorizontal: gutter }]}>
      {earned.length && show('earned') ? (
        <View style={styles.block}>
          <SectionLabel>Deine Abzeichen</SectionLabel>
          <View style={styles.medals}>
            {earned.map(({ meta, own }) => (
              <Pressable
                key={meta.kind}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/badges/[kind]', params: { kind: meta.kind } })}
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
        <View style={styles.block}>
          <SectionLabel>Das gibt es zu gewinnen</SectionLabel>
          <View style={styles.grid}>
            {open.map((meta) => {
              const steps = badgeSteps(meta.kind, mine.progress);
              return (
                <Pressable
                  key={meta.kind}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/badges/[kind]', params: { kind: meta.kind } })}
                  style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
                >
                  <View style={styles.tileTop}>
                    <BadgeIcon kind={meta.kind} size={48} muted />
                    {steps ? (
                      <Text noTranslate style={styles.tileCount}>
                        {t('{have} von {need}', steps)}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.tileBottom}>
                    <Text style={styles.name}>{meta.name}</Text>
                    <Text style={styles.sub} numberOfLines={3}>
                      {meta.rule}
                    </Text>
                    {steps ? (
                      <View style={styles.track}>
                        <View style={[styles.bar, styles.tileBar, { width: `${Math.round((steps.have / steps.need) * 100)}%` }]} />
                      </View>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[24] },
  block: { gap: space[12] },
  name: { ...text.label, color: color.text.primary },
  sub: { ...text.caption, color: color.text.secondary },
  track: { height: 6, borderRadius: 3, backgroundColor: color.line.hairline, overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3, backgroundColor: color.text.secondary },
  pressed: { opacity: 0.8 },
  // Geholte Abzeichen als Reihe großer Medaillen, offene als Kacheln (Daria, 2026-11-28)
  medals: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[16], rowGap: space[16] },
  medal: { width: 96, alignItems: 'center', gap: space[6] },
  medalName: { ...text.captionStrong, color: color.text.primary, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] },
  tile: { flexBasis: '45%', flexGrow: 1, maxWidth: '49%', minHeight: 148, borderRadius: page.tileRadius, padding: space[12], justifyContent: 'space-between', gap: space[12], backgroundColor: color.bg.surface },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  tileBottom: { gap: space[6] },
  tileCount: { ...text.captionStrong, color: color.text.primary },
  tileBar: { backgroundColor: color.text.primary },
  steps: { gap: space[4] },
});
