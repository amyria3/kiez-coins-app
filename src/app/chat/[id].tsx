import { useLocalSearchParams } from 'expo-router';

import { ChatThreadView } from '../../components/ChatThreadView';
import { useLook } from '../../theme/look';

/** Route `chat/[id]`: Unterhaltung mit einer Freund:in (components/ChatThreadView.tsx) */
export default function ChatThread() {
  useLook();
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  return <ChatThreadView id={params.id} name={params.name} />;
}
