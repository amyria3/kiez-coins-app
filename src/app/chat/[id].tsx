import { useLocalSearchParams } from 'expo-router';

import { ChatThreadView } from '../../components/ChatThreadView';
import { useDesktop } from '../../theme/layout';
import { useLook } from '../../theme/look';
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
  return <ChatThreadView id={params.id} name={params.name} />;
}
