import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { Redirect } from 'expo-router';

import { Notice } from '@kiezcoins/ui/components/Content';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useShowcaseRouteId, withShowcaseRoute } from '../../../components/showcase/ShowcaseRoute';
import { loadShowcase } from '../../../data/showcase';
import { useStore } from '../../../data/store';
import { loadOwnTeamCard } from '../../../data/teamCards';
import { t } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';
import { color } from '@kiezcoins/ui/theme/tokens';

/**
 * Route `schaufenster/[id]/meine-karte`: Die Karte gehört seit 02.12.2026 der Person, nicht dem Schaufenster (Regel-Doc
 * V1, Migration 20261202000300). Die Seite bleibt als Weg aus Schaufenster, Schnellzugriff und älteren Links und führt
 * zur eigenen Karte zur Gruppe dieses Schaufensters, ohne sie zum Anlegen mit dieser Gruppe als Bezug.
 */
export default withShowcaseRoute(OwnCardRedirect);

function OwnCardRedirect() {
  useLook();
  const id = useShowcaseRouteId();
  const goBack = useGoBack();
  const { currentUserId } = useStore();
  const [target, setTarget] = useState<{ card: string } | { group: string } | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    (async () => {
      const own = await loadOwnTeamCard(id, currentUserId);
      if (own) return { card: own.id };
      const d = await loadShowcase(id, currentUserId);
      return d ? { group: d.showcase.groupId } : null;
    })().then((x) => live && setTarget(x), () => live && setTarget(null));
    return () => {
      live = false;
    };
  }, [id, currentUserId]);

  if (target && 'card' in target) return <Redirect href={{ pathname: '/visitenkarten/[id]', params: { id: target.card } }} />;
  if (target) return <Redirect href={{ pathname: '/visitenkarten/[id]', params: { id: 'neu', gruppe: target.group } }} />;
  return (
    <SubScreen title={t('Deine Visitenkarte')} navigation="back" onLeadingPress={goBack}>
      {target === undefined ? <ActivityIndicator color={color.text.secondary} /> : <Notice message={t('Dieses Schaufenster gibt es nicht mehr.')} />}
    </SubScreen>
  );
}
