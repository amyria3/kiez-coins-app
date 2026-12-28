import { useState } from 'react';

import { countsTowardLimit } from '../../data/groups';
import { peekShowcasePost, setShowcasePostInGroup } from '../../data/showcase';
import { useStore } from '../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { SwitchRow } from '@kiezcoins/ui/components/Form';

/**
 * „Auch in unserer Gruppe ‹Name› posten“ (Daria, 02.12.2026, Regel-Doc S10): Ein Post des Schaufensters steht nur mit
 * diesem Schalter auch im Feed seiner Gruppe. Startet aus. Ohne sichtbare Gruppe (Schaufenster allein angelegt, S2)
 * gibt es den Schalter nicht. Derselbe Schalter auf „Post erstellen“ im Schaufenster und im Erstellen-Blatt.
 */
export function ShowcaseGroupSwitch({ groupId, value, onValueChange }: { groupId?: string; value: boolean; onValueChange: (on: boolean) => void }) {
  const { groups } = useStore();
  const group = groupId ? groups.find((g) => g.id === groupId) : undefined;
  if (!group || !countsTowardLimit(group)) return null;
  return (
    <SwitchRow
      label={t('Auch in unserer Gruppe {name} posten', { name: group.name })}
      description={value ? t('Der Post steht auch im Feed der Gruppe.') : t('Der Post steht nur im Schaufenster.')}
      value={value}
      onValueChange={onValueChange}
    />
  );
}

/** Im Erstellen-Blatt: gilt für den Post, der gerade fürs Schaufenster entsteht (setShowcasePost) */
export function ShowcaseGroupRow() {
  const target = peekShowcasePost();
  const [on, setOn] = useState(!!target?.inGroup);
  if (!target) return null;
  return (
    <ShowcaseGroupSwitch
      groupId={target.groupId}
      value={on}
      onValueChange={(next) => {
        setOn(next);
        setShowcasePostInGroup(next);
      }}
    />
  );
}
