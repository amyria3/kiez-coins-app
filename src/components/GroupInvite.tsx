import { StyleSheet } from 'react-native';

import { Button } from './Button';
import { FieldGroup } from './Content';
import { CopyField } from './Form';
import { InviteQr } from './InviteQr';
import { Text } from './T';
import { inviteLink, inviteMessage, MAX_MEMBERS } from '../data/groups';
import type { Group } from '../data/types';
import { t } from '../data/texts';
import { shareText } from '../lib/share';
import { themed, color, text } from '../theme/tokens';

/**
 * Gruppeneinladung in zwei Wegen (Daria, 08.11.2026): Instant-Einladung (QR-Code) zum Scannen vor Ort, darunter Link und Passcode
 * zum Verschicken. Steht auf der Gruppenseite und unter „In die Gruppe einladen“ im Schaufenster. Im leeren Gruppenfeed stehen dieselben Wege als Fan (InviteFan).
 */
/** `heading`: als Abschnitte einer Einstellungsseite (SettingsSections), z. B. auf der Gruppenseite */
export function GroupInvite({ group, heading }: { group: Group; heading?: boolean }) {
  if (group.members.length >= MAX_MEMBERS) {
    return <Text style={styles.meta}>{t('Die Gruppe ist voll. Mehr als {MAX_MEMBERS} Mitglieder geht nicht.', { MAX_MEMBERS })}</Text>;
  }
  const link = inviteLink(group.inviteCode);
  return (
    <>
      <FieldGroup heading={heading} label="Instant-Einladung">
        <Text style={styles.meta}>Wer den Code mit der Kamera scannt, kommt direkt zum Beitreten.</Text>
        <InviteQr value={link} label={t('Instant-Einladung zum Scannen')} />
      </FieldGroup>
      <FieldGroup heading={heading} label="Einladung per Link und Passcode">
        <CopyField label="Einladungslink" value={link} />
        <CopyField label="Passcode" value={group.inviteCode} />
        <Button label="Einladung teilen" variant="secondary" icon="friends" onPress={() => shareText(inviteMessage(group))} />
      </FieldGroup>
    </>
  );
}

const styles = themed(() => StyleSheet.create({
  // Sätze stehen in der Schrift des Texts, Mono nur für Angaben wie Zeit, Ort und Zählung (Daria, 2026-11-29)
  meta: { ...text.caption, color: color.text.secondary },
}));
