import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { setQuickAccess, useQuickAccess, type QuickAccess } from '../data/features';
import { hasDigitalCard, myShowcases } from '../data/showcase';
import { useStore } from '../data/store';
import { loadOwnTeamCard } from '../data/teamCards';
import { t } from '@kiezcoins/sprache/texts';
import { themed, space } from '@kiezcoins/ui/theme/tokens';
import { RadioOption, SwitchRow } from '@kiezcoins/ui/components/Form';

type Choice = { quick: QuickAccess; label: string };

/**
 * Schnellzugriff in der Leiste unten wählen (Dein Konto › Funktionen › Schaufenster, Daria, 01.12.2026). Angeboten wird
 * nur, was es gibt: das eigene Schaufenster, seine Karte, sobald es öffentlich und online ist, und die eigene Karte im
 * Team. Ist das Gewählte verschwunden, schaltet die Wahl auf „Aus“. Ohne Schaufenster zeigt der Abschnitt nichts.
 * Eine Gruppe wird auf ihrer Seite eingeschaltet; ist sie gewählt, steht sie hier als erste Wahl mit.
 * Zwei Schritte (Daria, 01.12.2026: „Switch und Auswahl wenn an“): erst der Schalter, und nur wenn er an ist, die
 * Auswahl darunter. Einschalten legt die erste Wahl in die Leiste, so ist „an“ nie ohne Ziel.
 */
export function QuickAccessChoice() {
  const { currentUserId, mode, groups } = useStore();
  const quick = useQuickAccess();
  const [choices, setChoices] = useState<Choice[] | null>(null);

  useEffect(() => {
    if (!currentUserId || mode !== 'live') return;
    let alive = true;
    (async () => {
      const list = await myShowcases(currentUserId);
      const cards = await Promise.all(list.map((s) => loadOwnTeamCard(s.id, currentUserId).catch(() => undefined)));
      const many = list.length > 1;
      const out: Choice[] = list.flatMap((s, i) => {
        const of = many ? ` (${s.name})` : '';
        const items: Choice[] = [{ quick: { kind: 'showcase', id: s.id }, label: many ? t('Schaufenster {name}', { name: s.name }) : t('Dein Schaufenster') }];
        // Karten nur, wenn es sie gibt (hasDigitalCard: öffentlich, online, Karte an)
        if (hasDigitalCard(s)) items.push({ quick: { kind: 'card', id: s.id }, label: t('Digitale Visitenkarte') + of });
        if (cards[i] && hasDigitalCard(s)) items.push({ quick: { kind: 'person', id: s.id }, label: t('Deine Visitenkarte') + of });
        return items;
      });
      if (alive) setChoices(out);
    })().catch(() => alive && setChoices([]));
    return () => {
      alive = false;
    };
  }, [currentUserId, mode]);

  // Gewähltes gibt es nicht mehr: aus. Eine Gruppe (auf ihrer Seite gewählt) prüft die Leiste selbst.
  useEffect(() => {
    if (!choices || !quick || quick.kind === 'group' || !currentUserId) return;
    if (!choices.some((c) => c.quick.kind === quick.kind && c.quick.id === quick.id)) setQuickAccess(currentUserId, null);
  }, [choices, quick, currentUserId]);

  if (!choices?.length || !currentUserId) return null;
  // Gruppe als Schnellzugriff (Daria, 01.12.2026): steht hier mit, damit sichtbar ist, was den Platz belegt
  const group = quick?.kind === 'group' ? groups.find((g) => g.id === quick.id) : undefined;
  const shown: Choice[] = group ? [{ quick: { kind: 'group', id: group.id }, label: t('Gruppe {name}', { name: group.name }) }, ...choices] : choices;
  const same = (q: QuickAccess) => quick?.kind === q.kind && quick.id === q.id;
  return (
    <SwitchRow
      label={t('Schnellzugriff in der Leiste unten')}
      description={t('Am Handy ein Knopf zwischen Chats und Menü. Er führt mit einem Fingertipp dorthin.')}
      value={!!quick}
      onValueChange={(on) => setQuickAccess(currentUserId, on ? shown[0].quick : null)}
    >
      <View style={styles.options}>
        {shown.map((c) => (
          <RadioOption key={`${c.quick.kind}-${c.quick.id}`} label={c.label} selected={same(c.quick)} onPress={() => setQuickAccess(currentUserId, c.quick)} />
        ))}
      </View>
    </SwitchRow>
  );
}

const styles = themed(() => StyleSheet.create({
  options: { gap: space[8] },
}));
