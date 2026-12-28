import { BlurView } from 'expo-blur';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, type StyleProp, type TextStyle } from 'react-native';

import { veil } from '../data/digitalCard.mjs';
import { t } from '@kiezcoins/sprache/texts';
import { themed, radius, space } from '@kiezcoins/ui/theme/tokens';
import { Text } from '@kiezcoins/ui/components/T';

/** So lange steht „Kopiert“ statt der Überschrift der Zeile */
const COPIED_MS = 2000;

/**
 * Verdeckte Angaben (Daria, 07.12.2026, nach einer kurz öffentlichen Karte: „Adresse, Telefonnummer und Email geblurrd
 * darstellen und nur auf Klick kopieren“; „Wieso … in der Karte aber im Schaufenster nicht?“). Gilt überall, wo Adresse,
 * Mail oder Telefon stehen: Digitale Visitenkarte und „Gut zu wissen“ im Schaufenster.
 *
 * `reveal(row, value)` deckt die Angabe auf und kopiert sie; `copied` nennt die Zeile, deren Überschrift kurz „Kopiert“
 * sagt. `display(value)` ist, was dasteht: aufgedeckt die Angabe, sonst der Platzhalter (veil).
 */
// `veiled` false: Das Schaufenster zeigt seine Angaben klar (Schalter, Migration 20261227000100); dann ist alles aufgedeckt
export function useReveal(veiled = true) {
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => (timer.current ? clearTimeout(timer.current) : undefined), []);
  const reveal = (row: string, value: string) => {
    setShown((v) => ({ ...v, [value]: true }));
    Clipboard.setStringAsync(value).catch(() => {});
    setCopied(row);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), COPIED_MS);
  };
  const isShown = (value: string) => !veiled || !!shown[value];
  const display = (value: string) => (isShown(value) ? value : veil(value));
  const heading = (row: string, label: string) => (copied === row ? t('Kopiert') : label);
  return { reveal, isShown, display, heading };
}

/**
 * Verschwommener Platzhalter in der Schrift der Zeile (`style`), antippbar. Die echte Angabe steht bis zum Antippen weder
 * im Bild noch im Text der Seite. Im Web und unter Android zeichnet der Filter die Unschärfe, auf dem iPhone ein
 * Weichzeichner darüber, weil iOS Text nicht filtert.
 */
export function Veiled({ value, label, style, onPress }: { value: string; label: string; style?: StyleProp<TextStyle>; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={t('{label} verdeckt. Tippen zeigt und kopiert sie.', { label })}
      style={styles.veil}
      hitSlop={space[8]}
    >
      <Text noTranslate style={[style, styles.veiled]} aria-hidden>
        {veil(value)}
      </Text>
      {Platform.OS === 'ios' ? <BlurView intensity={14} tint="light" style={StyleSheet.absoluteFill} /> : null}
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
  // Die Unschärfe läuft frei aus; nur auf dem iPhone begrenzt die Fläche den Weichzeichner
  veil: { alignSelf: 'flex-start', ...(Platform.OS === 'ios' ? { overflow: 'hidden' as const, borderRadius: radius.sm } : null) },
  veiled: Platform.select({
    web: { filter: 'blur(5px)', userSelect: 'none', cursor: 'pointer' } as object,
    android: { filter: [{ blur: 5 }] } as object,
    default: {},
  }),
}));
