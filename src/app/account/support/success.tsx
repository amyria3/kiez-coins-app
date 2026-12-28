import { useRouter } from 'expo-router';

import { ResultScreen } from '../../../components/Screen';
import { salutation } from '../../../data/format';
import { useStore } from '../../../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { useLook } from '@kiezcoins/ui/theme/look';
import { feedHref } from '../../../lib/feedLink';

/** Route `account/support/success`. Figma: `account/support/success`. */
export default function SupportSuccess() {
  useLook();
  const router = useRouter();
  const { profile } = useStore();
  return (
    <ResultScreen
      title="Anfrage gesendet"
      message={t('Danke, {anrede}. Wir melden uns per E-Mail bei Dir.', { anrede: salutation(profile) })}
      onFeedPress={() => router.dismissTo(feedHref())}
    />
  );
}
