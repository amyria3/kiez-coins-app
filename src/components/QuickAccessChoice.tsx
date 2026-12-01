import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { setQuickAccess, useQuickAccess, type QuickAccess } from '../data/features';
import { hasDigitalCard, myShowcases } from '../data/showcase';
import { useStore } from '../data/store';
import { loadOwnTeamCard } from '../data/teamCards';
import { t } from '../data/texts';
import { themed, color, space, text } from '../theme/tokens';
import { RadioOption } from './Form';
import { Text } from './T';

type Choice = { quick: QuickAccess; label: string };

/**
 * Schnellzugriff in der Leiste unten wählen (Dein Konto › Funktionen › Schaufenster, Daria, 01.12.2026). Angeboten wird
 * nur, was es gibt: das eigene Schaufenster, seine Karte, sobald es öffentlich und online ist, und die eigene Karte im
 * Team. Ist das Gewählte verschwunden, schaltet die Wahl auf „Aus“. Ohne Schaufenster zeigt der Abschnitt nichts.
 * Eine Gruppe wird auf ihrer Seite eingeschaltet; ist sie gewählt, steht sie hier als erste Wahl mit.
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
    <View style={styles.block}>
      <Text style={styles.label}>{t('Schnellzugriff in der Leiste unten')}</Text>
      <Text style={styles.meta}>{t('Ein Knopf zwischen Chats und Menü. Er führt mit einem Tipp dorthin.')}</Text>
      <View style={styles.options}>
        <RadioOption label={t('Aus')} selected={!quick} onPress={() => setQuickAccess(currentUserId, null)} />
        {shown.map((c) => (
          <RadioOption key={`${c.quick.kind}-${c.quick.id}`} label={c.label} selected={same(c.quick)} onPress={() => setQuickAccess(currentUserId, c.quick)} />
        ))}
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  block: { gap: space[8] },
  options: { gap: space[8], marginTop: space[8] },
  label: { ...text.bodyStrong, color: color.text.primary },
  meta: { ...text.caption, color: color.text.secondary },
}));
