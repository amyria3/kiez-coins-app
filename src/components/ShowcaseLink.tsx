import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';

import { Button } from '@kiezcoins/ui/components/Button';
import { FieldGroup, Notice, QuestionHint } from '@kiezcoins/ui/components/Content';
import { TextField } from '@kiezcoins/ui/components/Form';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Text } from '@kiezcoins/ui/components/T';
import { createShowcase, groupShowcaseOn, showcaseOfGroup, useShowcaseEnabled, VISIBILITY_LABELS, type Showcase } from '../data/showcase';
import type { Group } from '../data/types';
import { t } from '@kiezcoins/sprache/texts';
import { errorText } from '../data/remote';
import { themed, color, radius, space, text, groundStyle } from '@kiezcoins/ui/theme/tokens';

/**
 * Schaufenster auf der Gruppenseite (Daria, 2026-11-10): Die Gründer:in legt es an, alle Mitglieder öffnen es.
 * Feature `schaufenster` für diese Gruppe, für alle an (useShowcaseEnabled). Ist es für die Gruppe aus, legt sie keins an,
 * und ein bestehendes steht hier als „Offline“ (Daria, 2026-11-10).
 */
export function ShowcaseLink({ group, isFounder }: { group: Group; isFounder: boolean }) {
  const enabled = useShowcaseEnabled(group.id);
  const router = useRouter();
  // undefined: lädt oder keins
  const [showcase, setShowcase] = useState<Showcase | undefined>(undefined);
  // Grund, wenn das Laden scheitert (Daria, 2026-12-02: kein „Versuche es gleich noch mal“, wenn es an uns liegt)
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  // Schalter der Gruppe; undefined: keine Antwort, dann gilt `enabled`
  const [groupOn, setGroupOn] = useState<boolean | undefined>(undefined);
  const [name, setName] = useState(group.name);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!enabled || group.showcaseOn === false) return;
      Promise.all([showcaseOfGroup(group.id), groupShowcaseOn(group.id)]).then(
        ([s, on]) => {
          setShowcase(s);
          setGroupOn(on);
          setLoadError(null);
          setLoaded(true);
        },
        (error) => {
          setLoadError(errorText(error));
          setLoaded(true);
        },
      );
    }, [enabled, group.id, group.showcaseOn]),
  );

  // Schaufenster der Gruppe ausgeschaltet (Gruppeneinstellungen, Migration 20261201001000): kein Abschnitt
  if (group.showcaseOn === false || !enabled || !loaded) return null;
  if (loadError) {
    return (
      <FieldGroup heading label="Schaufenster">
        <Notice variant="warning" message={loadError} />
      </FieldGroup>
    );
  }
  if (showcase) {
    return (
      <FieldGroup heading label="Schaufenster">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Schaufenster „{name}“ öffnen', { name: showcase.name })}
          onPress={() => router.push({ pathname: '/schaufenster/[id]', params: { id: showcase.id } })}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          {showcase.logo ? <Image source={showcase.logo} style={styles.logo} contentFit="cover" /> : <View style={[styles.logo, styles.logoEmpty]} />}
          <View style={styles.flex}>
            <Text noTranslate style={styles.name} numberOfLines={1}>
              {showcase.name}
            </Text>
            <Text style={styles.meta}>
              {!showcase.switches.online ? 'Offline' : VISIBILITY_LABELS[showcase.visibility]}
            </Text>
          </View>
          <Icon name="chevron-right" size={20} color={color.icon.trail ?? color.text.secondary} />
        </Pressable>
      </FieldGroup>
    );
  }
  if (!isFounder || groupOn === false) return null;

  const create = async () => {
    setBusy(true);
    setFailed(null);
    try {
      const id = await createShowcase(group.id, name.trim());
      router.push({ pathname: '/schaufenster/[id]/bearbeiten', params: { id } });
    } catch (error) {
      setFailed((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <FieldGroup heading label="Schaufenster">
      {/* Erklärung als Frage zum Aufklappen, Name und Knopf mit mehr Luft (Daria, 2026-11-10) */}
      <QuestionHint
        question="Was ist ein Schaufenster?"
        answer="Die öffentliche Seite Eurer Gruppe, zum Beispiel für einen Laden, Verein oder Club. Dort zeigt Ihr Posts, Termine, Öffnungszeiten und Adresse. Andere folgen Euch und speichern Eure Termine. Ihr bestimmt, ob alle das Schaufenster sehen oder nur eingeladene Follower:innen des Schaufensters. Jede Gruppe hat höchstens ein Schaufenster."
      />
      <View style={styles.form}>
        <TextField label="Name" value={name} onChangeText={setName} maxLength={60} />
        <Button label="Schaufenster anlegen" variant="secondary" busy={busy} disabled={!name.trim()} onPress={create} />
        {failed ? <Notice variant="warning" message={failed} /> : null}
      </View>
    </FieldGroup>
  );
}

const styles = themed(() => StyleSheet.create({
  form: { gap: space[16], marginTop: space[16] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[12],
    padding: space[12],
    borderRadius: radius.md,
    backgroundColor: color.bg.surface,
  },
  pressed: { opacity: 0.7 },
  logo: { width: 40, height: 40, borderRadius: 20 },
  logoEmpty: { backgroundColor: color.bg.screen, ...groundStyle },
  flex: { flex: 1, gap: space[2] },
  name: { ...text.bodyLarge, color: color.text.primary },
  meta: { ...text.caption, color: color.text.secondary },
}));
