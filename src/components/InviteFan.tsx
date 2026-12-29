import type { ComponentProps } from 'react';

import { InviteFan as SharedInviteFan } from '@kiezcoins/routine/InviteFan';
import { MAX_MEMBERS } from '../data/groups';

/** Einladen als Fan; das Bauteil liegt im Paket (Blatt E, 2026-12-29), hier mit der Grenze aus KiezCoins */
export function InviteFan(props: Omit<ComponentProps<typeof SharedInviteFan>, 'max'>) {
  return <SharedInviteFan {...props} max={MAX_MEMBERS} />;
}
