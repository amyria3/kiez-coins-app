import { useRouter } from 'expo-router';

import { StatusBadge } from '../../../../components/Badges';
import { ResultScreen } from '../../../../components/Screen';
import { salutation } from '../../../../data/format';
import { useStore } from '../../../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref } from '../../../../lib/feedLink';

/** Route `challenge/[id]/received/success`. Figma: `challenge/payment/success`. Status paid. */
export default function PaymentSuccess() {
  useLook();
  const router = useRouter();
  const { profile } = useStore();
  return (
    <ResultScreen
      badge={<StatusBadge status="paid" />}
      title="Super, alles erledigt!"
      message={t('Die Coins sind angekommen. Danke, {anrede}!', { anrede: salutation(profile) })}
      onFeedPress={() => router.dismissTo(feedHref())}
    />
  );
}
