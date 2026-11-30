import { useRouter } from 'expo-router';

import { ResultScreen } from '../../../../components/Screen';
import { useLook } from '../../../../theme/look';

/** Route `challenge/[id]/report/success`. */
export default function ChallengeFlagSuccess() {
  useLook();
  const router = useRouter();
  return (
    <ResultScreen
      title="Danke, wir kümmern uns"
      message="Die Moderation prüft diese Challenge. Wenn sie gegen die Community-Regeln verstößt, verschwindet sie aus dem Feed."
      onFeedPress={() => router.dismissTo('/feed')}
    />
  );
}
