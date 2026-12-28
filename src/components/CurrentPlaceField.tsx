import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { findPlace, roundCoords, type Coords } from '@kiezcoins/daten/data/location';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { Button } from '@kiezcoins/ui/components/Button';
import { QuestionHint } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import type { Nudge } from '@kiezcoins/ui/components/Nudge';
import { Text } from '@kiezcoins/ui/components/T';

/**
 * Ortsfeld mit „aktuellen Ort einsetzen“ (2026-12-08: ein Bauteil für Post im Kiez, Post in einer öffentlichen Gruppe
 * und Treffen auf der Digitalen Visitenkarte). Erst nach dem Tippen fragt das Gerät nach dem Standort, den Ort
 * liefert `findPlace` (data/location.ts). Das Feld bleibt änderbar.
 *
 * - `button`: Knopf „Aktuellen Standort verwenden“ unter dem Feld, darunter „Welchen Ort gebe ich an?“. Findet das
 *   Gerät keinen Ort, erklärt eine Rückfrage, was zu tun ist (`notFound`). Posts im Kiez und in Gruppen.
 * - `link`: Link „Aktuellen Ort einsetzen“ unter dem Feld, Stand und Fehler als kleiner Text darunter (Daria,
 *   2026-11-23). Treffen auf der Digitalen Visitenkarte.
 *
 * Ohne Rand: Abstände setzt der Container. `link` hält Feld, Link und Hinweis mit 8 zusammen.
 */
export function CurrentPlaceField({
  variant,
  label,
  value,
  onChangeText,
  onPlace,
  helperText,
  placeholder,
  required,
  nudge,
  maxLength,
  autoFocus,
  notFound = 'Gib den Ort von Hand ein oder erlaube den Standort in den Einstellungen.',
}: {
  variant: 'button' | 'link';
  label: string;
  value: string;
  /** Von Hand getippt */
  onChangeText: (value: string) => void;
  /** Vom Gerät gefunden: Straße oder Kiez, mit gerundetem Punkt */
  onPlace: (place: string, coords: Coords) => void;
  helperText?: string;
  placeholder?: string;
  required?: boolean;
  nudge?: Nudge;
  maxLength?: number;
  autoFocus?: boolean;
  /** Nur `button`: Text der Rückfrage, wenn kein Ort gefunden wurde */
  notFound?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState('');
  const locate = async () => {
    setBusy(true);
    if (variant === 'link') setHint(t('Ort wird ermittelt …'));
    try {
      const found = await findPlace();
      const place = found.street ?? found.kiez;
      // Beim Treffen auf 120 gekürzt wie das Feld, bei Posts ungekürzt
      onPlace(variant === 'link' && maxLength ? place.slice(0, maxLength) : place, roundCoords(found.coords));
      setHint('');
    } catch {
      if (variant === 'link') setHint(t('Kein Ort gefunden. Bitte von Hand eintragen.'));
      else Alert.alert('Standort nicht gefunden', notFound);
    } finally {
      setBusy(false);
    }
  };
  const field = (
    <TextField
      label={label}
      required={required}
      nudge={nudge}
      helperText={helperText}
      placeholder={placeholder}
      value={value}
      maxLength={maxLength}
      autoFocus={autoFocus}
      onChangeText={onChangeText}
    />
  );
  if (variant === 'link') {
    return (
      <View style={styles.link}>
        {field}
        <Pressable accessibilityRole="button" onPress={locate} disabled={busy} hitSlop={8}>
          <Text style={[styles.linkText, busy && styles.dim]}>{t('Aktuellen Ort einsetzen')}</Text>
        </Pressable>
        {hint ? <Text style={styles.meta}>{hint}</Text> : null}
      </View>
    );
  }
  return (
    <>
      {field}
      <Button
        busy={busy}
        label={busy ? 'Standort wird gesucht …' : 'Aktuellen Standort verwenden'}
        variant="secondary"
        onPress={locate}
        disabled={busy}
      />
      <QuestionHint
        question="Welchen Ort gebe ich an?"
        answer="Einen öffentlichen Ort, den viele kennen, zum Beispiel einen Platz, eine Straßenecke oder ein Geschäft. Gib nie eine Wohnadresse an. Achte auf die Sicherheit anderer Menschen."
      />
    </>
  );
}

const styles = themed(() => StyleSheet.create({
  link: { gap: space[8] },
  linkText: { ...text.caption, color: color.text.primary, textDecorationLine: 'underline' },
  meta: { ...text.caption, color: color.text.secondary },
  dim: { opacity: 0.5 },
}));
