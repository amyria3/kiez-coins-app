import { useLocalSearchParams } from 'expo-router';

import { ChatThreadView } from '../../components/ChatThreadView';
import { useDesktop } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { KATER_CHAT_ID } from '../../data/katerKi';
import { KaterTalk } from '../../components/KaterTalk';
import Chats from './index';

/**
 * Route `chat/[id]`: Unterhaltung mit einer Freund:in (components/ChatThreadView.tsx). Am Desktop dieselbe Seite wie
 * `chat`, mit dieser Unterhaltung rechts neben der Liste (Daria, 01.12.2026).
 */
export default function ChatThread() {
  useLook();
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  const { twoPane } = useDesktop();
  if (twoPane) return <Chats chosenId={params.id} />;
  // Der Kater in den Chats (Maria Arkadieff, 2026-12-23): am Handy dasselbe Gespräch wie auf der Seite `cat`
  if (params.id === KATER_CHAT_ID) return <KaterTalk />;
  return <ChatThreadView id={params.id} name={params.name} />;
}
