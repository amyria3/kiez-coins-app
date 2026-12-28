import { useEffect, useState } from 'react';

import { Notice } from '@kiezcoins/ui/components/Content';
import { MAX_MEMBERS } from '../data/groups';
import { inviteNotice } from '../data/inviteNotice';
import { groupInvitePreview, type GroupInvitePreview } from '../data/remote';
import { t } from '@kiezcoins/sprache/texts';

/** Was der Einladungscode verrät (Name, voll, unbekannt). Null, solange die Antwort fehlt. */
export function useGroupInvite(code: string | null): GroupInvitePreview | null {
  const [preview, setPreview] = useState<GroupInvitePreview | null>(null);
  useEffect(() => {
    setPreview(null);
    if (!code) return;
    let live = true;
    groupInvitePreview(code).then((p) => live && setPreview(p));
    return () => {
      live = false;
    };
  }, [code]);
  return preview;
}

/** Meldung vom System zum Einladungslink, auf der Startseite und auf „Gruppe beitreten“ gleich (Daria, 02.12.2026). */
export function GroupInviteNotice({ preview, where }: { preview: GroupInvitePreview | null; where: 'welcome' | 'join' }) {
  if (!preview) return null;
  const n = inviteNotice(preview, where, MAX_MEMBERS);
  return <Notice variant={n.variant} message={t(n.text, n.params)} />;
}
