import { useRouter } from 'expo-router';

import { ResultScreen } from '../../../../components/Screen';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref } from '../../../../lib/feedLink';

/** Route `user/[id]/report/success`. Figma: `user/report/success`. */
export default function UserReportSuccess() {
  useLook();
  const router = useRouter();
  return (
    <ResultScreen
      title="Danke, wir kümmern uns"
      message="Die Moderation prüft Deine Meldung und meldet sich bei Dir. Wer öfter mit falschen Versprechen lockt, darf keine Coins mehr anbieten."
      onFeedPress={() => router.dismissTo(feedHref())}
    />
  );
}
