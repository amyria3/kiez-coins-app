import { useLocalSearchParams } from 'expo-router';

import { KaterTalk } from '../components/KaterTalk';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `cat`: mit dem Kater sprechen (components/KaterTalk.tsx). Dasselbe Gespräch steht in den Chats als erste Zeile
 * (Maria Arkadieff, 2026-12-23); am Handy führt die Zeile hierher.
 */
export default function Kater() {
  useLook();
  const { von } = useLocalSearchParams<{ von?: string }>();
  return <KaterTalk von={von} />;
}
