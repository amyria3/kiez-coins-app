import { Animated, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { themed, color, space, text } from '../theme/tokens';
import { t } from '../data/texts';
import type { Challenge, User } from '../data/types';
import { hiddenText, useHideName } from './AuthorRow';
import { useGalleryFramed } from './feed/GalleryFrame';
import { Text } from './T';

/** Stadtteil, sonst Adresse. Posts in öffentlichen Gruppen zeigen ihren Ort, falls angegeben (Daria, 2026-11-12). */
export const postPlace = (c: Challenge) => (c.groupId && c.location.trim() ? c.location : (c.kiez?.split(',')[0] ?? c.location));

/**
 * Wer, wo, wann: eine Zeile unter jeder Post-Karte (Daria, 2026-11-29: „Können wir einen Ort für den Namen finden,
 * der für Text-Posts und Challenges gleichermaßen gilt“). Name, Ort und Zeit stehen nur hier, nie auf dem Foto.
 *
 * - Reihenfolge fest: Name · Ort · Zeit, danach was dazugehört (Entfernung, „2 von 5 dabei“). Passt die Zeile nicht,
 *   kürzt sie am Ende; die drei festen Angaben stehen vorn.
 * - Posts zeigen die Zeile immer ganz. Challenges blenden den Namen aus und beginnen beim Ort, weil dort der Ort im
 *   Vordergrund steht (Daria, 2026-11-29). Das erste Tippen auf die Karte (`reveal` 0 → 1) blendet den Namen ein.
 * - Der Name führt zum Profil.
 *
 * Bei Challenges liegen zwei Fassungen übereinander und blenden ineinander. Die volle steht im Fluss und gibt die Höhe
 * vor, so springt beim Tippen nichts.
 */
export function PostMeta({
  author,
  challengeId,
  place,
  time,
  extra = [],
  nameAtRest,
  reveal,
  revealed,
}: {
  author: User;
  challengeId: string;
  place?: string;
  time?: string;
  /** Angaben nach der Zeit, z. B. Entfernung und Plätze */
  extra?: (string | undefined)[];
  /** Name im Ruhezustand: bei Posts ja (dann steht die Zeile immer ganz), bei Challenges nein */
  nameAtRest: boolean;
  /** Nur Challenges: 0 Ruhezustand, 1 nach dem ersten Tippen */
  reveal?: Animated.Value;
  /** Stand von `reveal` als Wahrheitswert: Nur die sichtbare Fassung nimmt Tipps an */
  revealed?: boolean;
}) {
  const router = useRouter();
  const hideName = useHideName(author);
  // Unter einem Abzug bündig mit seiner Kante, sonst wie der Text unter Fotos 4 pt eingerückt
  const flush = useGalleryFramed() ? styles.flush : null;
  // Geschützte Leerzeichen: Umbruch nie mitten in „vor 4 Std.“
  const rest = [place, time, ...extra]
    .map((p) => p?.trim())
    .filter(Boolean)
    .map((p) => p!.replace(/ /g, ' '));
  const tail = rest.join(' · ');
  const openProfile = () => router.push({ pathname: '/user/[id]', params: { id: author.id, challengeId } });
  const name = (
    <Text
      noTranslate
      style={[styles.name, hideName ? hiddenText : null]}
      onPress={openProfile}
      accessibilityRole="link"
      accessibilityLabel={t('Profil von {name}', { name: author.name })}
    >
      {author.name}
    </Text>
  );
  const full = (
    <Text style={styles.line} numberOfLines={1}>
      {name}
      {tail ? ` · ${tail}` : null}
    </Text>
  );
  if (nameAtRest || !reveal) return <View style={[styles.row, flush]}>{full}</View>;
  const atRest = (
    <Text style={styles.line} numberOfLines={1}>
      {tail}
    </Text>
  );
  return (
    <View style={[styles.row, flush]}>
      <Animated.View pointerEvents={revealed ? 'auto' : 'none'} style={{ opacity: reveal }}>
        {full}
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.layer, flush && styles.layerFlush, { opacity: reveal.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}
      >
        {atRest}
      </Animated.View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  // Bündig mit dem Text darunter; Abstand zur Karte gibt die Karte, zum Text darunter diese Zeile
  row: { paddingHorizontal: space[4], paddingBottom: space[8] },
  layer: { position: 'absolute', top: 0, left: space[4], right: space[4] },
  flush: { paddingHorizontal: 0 },
  layerFlush: { left: 0, right: 0 },
  line: { ...text.meta, color: color.text.secondary },
  name: { ...text.meta, color: color.text.primary },
}));
