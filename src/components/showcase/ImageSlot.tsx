import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import { t } from '@kiezcoins/sprache/texts';
import type { ImageSource } from '../../data/types';
import { themed, color, radius, space, text } from '@kiezcoins/ui/theme/tokens';
import { DropRing, useImageDrop } from '../ImageDrop';
import { Text } from '@kiezcoins/ui/components/T';

/**
 * Feld für ein Bild mit Namen darunter: rund (Logo, Foto der Visitenkarte) oder breit (Titelbild). Tippen wählt, im
 * Browser lässt sich ein Bild darauf ziehen (ImageDrop.tsx). Aus „Inhalte bearbeiten“ des Schaufensters, auch für
 * „Deine Visitenkarte“ (2026-12-01).
 */
export function ImageSlot({
  label,
  image,
  round,
  onPress,
  onDrop,
}: {
  label: string;
  image?: ImageSource;
  round?: boolean;
  onPress: () => void;
  /** Browser: Bild hierher ziehen (ImageDrop.tsx) */
  onDrop: (photo: ImageSource) => void;
}) {
  const drop = useImageDrop((dropped) => onDrop(dropped[0]));
  const box = round ? styles.slotRound : styles.slotWide;
  return (
    <Pressable ref={drop.dropRef} onPress={onPress} accessibilityRole="button" accessibilityLabel={t('{label} wählen', { label: t(label) })} style={styles.slot}>
      <View style={[box, styles.slotBox]}>
        {image ? <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Text style={styles.plus}>+</Text>}
        {drop.dragging ? <DropRing radius={box.borderRadius as number} /> : null}
      </View>
      <Text style={styles.meta}>{label}</Text>
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
  slot: { alignItems: 'center', gap: space[4] },
  slotBox: { overflow: 'hidden', backgroundColor: color.bg.surface, alignItems: 'center', justifyContent: 'center' },
  slotRound: { width: 80, height: 80, borderRadius: 40 },
  slotWide: { width: 160, height: 90, borderRadius: radius.md },
  plus: { ...text.title, color: color.text.secondary },
  meta: { ...text.caption, color: color.text.secondary },
}));
