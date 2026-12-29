import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FloatingConversation as Conversation, type ConversationItem } from '@kiezcoins/ui/components/FloatingConversation';
import { space } from '@kiezcoins/ui/theme/tokens';
import { TAB_BAR_HEIGHT, tabBarBottom } from './TabBar';

export type { ConversationItem };

/** Konversation in KiezCoins: das gemeinsame Bauteil, am Handy unten über der Leiste */
export function FloatingConversation(props: Omit<Parameters<typeof Conversation>[0], 'bottom'>) {
  const insets = useSafeAreaInsets();
  return <Conversation {...props} bottom={tabBarBottom(insets.bottom) + TAB_BAR_HEIGHT + space[12]} />;
}
