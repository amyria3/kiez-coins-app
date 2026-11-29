import { SectionLabel } from './Content';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { BADGES, badgeSteps, badgeTitle, useMyBadges } from '../data/badges';
import { t } from '../data/texts';
import { color, page, space, text } from '../theme/tokens';
import { useColumnGap } from '../theme/layout';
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
        <View style={[styles.block, { gap: g.item }]}>
          <SectionLabel>Das gibt es zu gewinnen</SectionLabel>
          {/* Raster zu zweit, Fuge `gutter`, Innenabstand `inset`: Beides wächst mit der Spalte (Daria, 2026-11-29:
              „Kann auf so nem großen Format Space vertragen“). Kacheln einer Reihe sind gleich breit und gleich hoch. */}
          <View style={[styles.grid, { gap: g.gutter }]}>
            {pairs(open).map((pair) => (
              <View key={pair[0].kind} style={[styles.gridRow, { gap: g.gutter }]}>
                {pair.map((meta) => {
                  const steps = badgeSteps(meta.kind, mine.progress);
                  return (
                    <Pressable
                      key={meta.kind}
                      accessibilityRole="button"
                      onPress={() => router.push({ pathname: '/badges/[kind]', params: { kind: meta.kind } })}
                      style={({ pressed }) => [styles.tile, { padding: g.inset, gap: g.item }, pressed && styles.pressed]}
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
                            <View style={[styles.bar, { width: `${Math.round((steps.have / steps.need) * 100)}%` }]} />
                          </View>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
                {/* Leerer Platz mit demselben Innenabstand, sonst wird die letzte Kachel breiter */}
                {pair.length < 2 ? <View style={[styles.tileSpacer, { paddingHorizontal: g.inset }]} /> : null}
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Je zwei Einträge in einer Reihe */
function pairs<T>(list: T[]): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < list.length; i += 2) rows.push(list.slice(i, i + 2));
  return rows;
}

const styles = StyleSheet.create({
  wrap: {},
  block: {},
  // Eine Hierarchie wie auf der ganzen Seite „Was Du so machst“ (Daria, 2026-11-29: „langweilige / schlechte
  // Typografie“): Name der Kachel `cardTitle`, Regel als Lesetext `reading`, Zählung `metricSm`
  name: { ...text.cardTitle, color: color.text.primary },
  sub: { ...text.reading, color: color.text.secondary },
  // Fortschritt in der Farbe des Bereichs, nicht in Grau (Designprinzipien 2026-11-29)
  track: { height: 8, borderRadius: 4, backgroundColor: color.progress.track, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4, backgroundColor: color.progress.fill },
  pressed: { opacity: 0.8 },
  // Geholte Abzeichen als Reihe großer Medaillen, offene als Kacheln (Daria, 2026-11-28)
  medals: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[16], rowGap: space[16] },
  medal: { width: 104, alignItems: 'center', gap: space[8] },
  medalName: { ...text.label, color: color.text.primary, textAlign: 'center' },
  grid: {},
  gridRow: { flexDirection: 'row' },
  tile: { flexGrow: 1, flexBasis: 0, minWidth: 0, minHeight: 172, borderRadius: page.tileRadius, justifyContent: 'space-between', backgroundColor: color.bg.surface },
  tileSpacer: { flexGrow: 1, flexBasis: 0 },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  tileBottom: { gap: space[8] },
  tileCount: { ...text.metricSm, color: color.text.primary },
  steps: { gap: space[4] },
});
