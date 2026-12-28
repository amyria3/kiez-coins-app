import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { loadOwnTeamCard, loadTeamCards, setTeamCardEnabled } from '../../data/teamCards';
import type { TeamCardPerson } from '../../data/showcase';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { FieldGroup, Notice } from '@kiezcoins/ui/components/Content';
import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { NavList, NavRow } from '@kiezcoins/ui/components/Rows';
import { Text } from '@kiezcoins/ui/components/T';

/**
 * Eigene Karten im Team (Daria, 2026-12-01, Migration 20261201000800). Steht unter „Schaufenster verwalten“, unter der
 * Digitalen Visitenkarte, nicht in der Ansicht der Karte: Verwalten und Weitergeben sind getrennt (Daria, 01.12.2026:
 * „Ästhetisch ok und Text ok aber der Ort“). Jede Person im Team legt dort ihre eigene Karte an oder öffnet sie. Die
 * Gründer:in sieht alle Karten und schaltet einzelne aus; die Angaben ändert nur die Person selbst. Lädt die eigene
 * Karte nicht, bleibt der Abschnitt leer.
 */
export function TeamCards({ showcaseId, userId, founder }: { showcaseId: string; userId: string; founder: boolean }) {
  const router = useRouter();
  const [own, setOwn] = useState<TeamCardPerson | null | undefined>(undefined);
  const [all, setAll] = useState<TeamCardPerson[]>([]);
  const [failed, setFailed] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      loadOwnTeamCard(showcaseId, userId).then(setOwn, () => setOwn(undefined));
      if (founder) loadTeamCards(showcaseId).then(setAll, () => setAll([]));
    }, [showcaseId, userId, founder]),
  );

  // Nicht geladen (undefined): Der Abschnitt zeigt nichts
  if (own === undefined) return null;
  const others = all.filter((c) => c.id !== own?.id);
  const toggle = async (card: TeamCardPerson, on: boolean) => {
    setFailed(null);
    setAll((list) => list.map((c) => (c.id === card.id ? { ...c, enabled: on } : c)));
    try {
      await setTeamCardEnabled(card.id, on);
    } catch (error) {
      setFailed((error as Error).message);
      setAll((list) => list.map((c) => (c.id === card.id ? { ...c, enabled: !on } : c)));
    }
  };
  const open = () => router.push({ pathname: '/schaufenster/[id]/meine-karte', params: { id: showcaseId } });

  return (
    <FieldGroup heading label={t('Eigene Karten im Team')}>
      <View style={styles.list}>
        <Text style={styles.body}>
          {own
            ? t('Du hast eine eigene Karte mit Deinem Namen und Deinem Kontakt. Adresse, Öffnungszeiten und Logo kommen vom Schaufenster.')
            : t('Jede Person im Team kann eine eigene Karte haben, mit Namen, Rolle und eigenem Kontakt. Adresse, Öffnungszeiten und Logo kommen vom Schaufenster.')}
        </Text>
        <NavList>
          <NavRow label={own ? t('Deine Visitenkarte') : t('Eigene Visitenkarte anlegen')} onPress={open} />
        </NavList>
        {own && !own.enabled ? <Notice variant="warning" message={t('Deine Karte ist ausgeschaltet. Wer ihren Link öffnet, sieht die Karte des Schaufensters.')} /> : null}
        {founder && others.length ? (
          <View style={styles.rows}>
            {others.map((c) => (
              <SwitchRow
                key={c.id}
                label={c.name}
                description={c.role}
                value={c.enabled}
                onValueChange={(on) => toggle(c, on)}
              />
            ))}
            <Text style={styles.meta}>{t('Ausgeschaltet: Wer den Link der Karte öffnet, sieht die Karte des Schaufensters. Nur die Person selbst kann die Angaben ändern.')}</Text>
          </View>
        ) : null}
        {failed ? <Notice variant="warning" message={failed} onClose={() => setFailed(null)} /> : null}
      </View>
    </FieldGroup>
  );
}

const styles = themed(() => StyleSheet.create({
  list: { gap: space[16] },
  rows: { gap: space[8] },
  body: { ...text.body, color: color.text.primary },
  meta: { ...text.caption, color: color.text.secondary },
}));
