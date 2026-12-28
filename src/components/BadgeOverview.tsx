import { SectionLabel } from '@kiezcoins/ui/components/Content';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { BADGES, badgeSteps, badgeTitle, useMyBadges, type BadgeKind } from '../data/badges';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { useColumnGap } from '@kiezcoins/ui/theme/layout';
import { BadgeIcon } from './BadgeIcon';
import { BadgeStack } from './BadgeStack';
import { ProgressBar } from './ProgressCard';
import { Text } from '@kiezcoins/ui/components/T';

const MEDAL = 76;
/**
 * Waagerechte Mitte der gezeichneten Fläche im Icon „Small“ (120 × 120, gemessen mit getBBox, 2026-12-02): Der Kreis sitzt
 * oben links, der Gegenstand ragt rechts hinaus. Steuerrad und Anker füllen das Feld und stehen schon mittig, die Fassung für Ausgeblendete (Default) ebenso.
 */
const INK_CENTER: Partial<Record<BadgeKind, number>> = { pionier: 53.5, lotse: 53.2, macher: 49.1 };

/** Fortschritt eines offenen Abzeichens im Detail: Balken mit „9 von 15“ am Ende, wie auf der Karte */
export function BadgeStepsBar({ steps }: { steps: { have: number; need: number } }) {
  return <ProgressBar have={steps.have} need={steps.need} />;
}

/**
 * Abzeichen in „Me“ (Daria, 2026-11-01): erhaltene und offene mit Fortschritt. Ein Tipp auf ein Abzeichen
 * öffnet sein Detail (`badges/[kind]`, 2026-11-02). Offene liegen als Stapel aus Karten mit Animation (2026-12-02).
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
                {/* Mittig über dem Namen (Daria, 2026-12-02: „Abzeichen zentrieren“): Kreis und Gegenstand zusammen */}
                <View style={own!.visible ? { transform: [{ translateX: ((60 - (INK_CENTER[meta.kind] ?? 60)) * MEDAL) / 120 }] } : null}>
                  <BadgeIcon kind={meta.kind} number={own!.number} size={MEDAL} muted={!own!.visible} lines />
                </View>
                <Text noTranslate style={styles.medalName} numberOfLines={2}>
                  {badgeTitle(meta.kind, own!.number)}
                </Text>
                {/* Ohne „Am Avatar“ darunter (Daria, 2026-12-02, gestrichen); ausgeblendete bleiben gekennzeichnet */}
                {!own!.visible ? <Text style={styles.sub}>Ausgeblendet</Text> : null}
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {open.length && show('open') ? (
        <View style={[styles.block, { gap: g.item }]}>
          <SectionLabel first={first}>Das gibt es zu gewinnen</SectionLabel>
          {/* Gestapelte Karten mit der Animation (Daria, 2026-12-02), Stapel wie im Kalender */}
          <BadgeStack
            items={open.map((meta) => ({
              kind: meta.kind,
              title: meta.name,
              rule: meta.rule,
              steps: badgeSteps(meta.kind, mine.progress),
              onPress: () => router.push({ pathname: '/badges/[kind]', params: { kind: meta.kind, von: 'me' } }),
            }))}
          />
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
  // Mittig mit Luft (Daria, 2026-12-02: „zentrieren und mehr Space (beides)“)
  medals: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space[24], rowGap: space[24], paddingVertical: space[16] },
  medal: { width: 104, alignItems: 'center', gap: space[8] },
  medalName: { ...text.label, color: color.text.primary, textAlign: 'center' },
}));
