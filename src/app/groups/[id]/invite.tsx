import { useLocalSearchParams } from 'expo-router';

import { Notice } from '../../../components/Content';
import { GroupInvite } from '../../../components/GroupInvite';
import { SubScreen } from '../../../components/Screen';
import { useStore } from '../../../data/store';
import { useGoBack } from '../../../lib/goBack';
import { useLook } from '../../../theme/look';

/**
 * Route `groups/[id]/invite`: „Freunde und Familie einladen“ aus dem leeren Gruppenfeed (Daria, 08.11.2026).
 * Instant-Einladung oder Einladung per Link und Passcode.
 */
export default function GroupInviteScreen() {
  useLook();
  const { id } = useLocalSearchParams<{ id: string }>();
  const goBack = useGoBack();
  const { allGroups: groups } = useStore();
  const group = groups.find((g) => g.id === id);

  return (
    <SubScreen title="Freunde und Familie einladen" subtitle={group?.name} navigation="back" onLeadingPress={goBack}>
      {group ? <GroupInvite group={group} /> : <Notice message="Diese Gruppe gibt es nicht mehr, oder Du bist nicht mehr dabei." />}
    </SubScreen>
  );
}
