import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { inviteLink, inviteMessage, MAX_MEMBERS } from '../data/groups';
import type { Group } from '../data/types';
import { t } from '../data/texts';
import { shareText } from '../lib/share';
import { themed, color, space, text } from '../theme/tokens';
import { useDesktop } from '../theme/layout';
import { Fan, type FanPanel } from './Fan';
import { CopyField } from './Form';
import { InviteQr } from './InviteQr';
import { scrollIntoView } from './Nudge';
import { Text } from './T';

type Panel = 'qr' | 'code';

/**
 * „Einladen“ in die Gruppe als Fan (Daria, 02.12.2026: „Einladen genauso als Fan bauen, gleiches UI pattern?“), wie
 * das Teilen der Digitalen Visitenkarte. Der Hauptknopf öffnet nur. Reihenfolge wie dort: Teilen über andere Apps
 * direkt über dem Hauptknopf, dann QR-Code, Passcode, zuletzt „Link kopieren“. QR-Code und Passcode klappen als
 * Kasten im Fan auf, mit X oben rechts. Am Desktop beim Öffnen schon aufgefächert, 320 breit und mittig.
 */
export function InviteFan({ group }: { group: Group }) {
  const { desktop } = useDesktop();
  const [open, setOpen] = useState(desktop);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [copied, setCopied] = useState(false);
  const ref = useRef<View>(null);
  useEffect(() => {
    if (!panel) return;
    const timer = setTimeout(() => scrollIntoView(ref.current, 'start'), 80);
    return () => clearTimeout(timer);
  }, [panel]);

  if (group.members.length >= MAX_MEMBERS) {
    return <Text style={styles.meta}>{t('Die Gruppe ist voll. Mehr als {MAX_MEMBERS} Mitglieder geht nicht.', { MAX_MEMBERS })}</Text>;
  }
  const link = inviteLink(group.inviteCode);
  const pick = (run: () => void) => () => {
    setOpen(false);
    run();
  };
  const close = () => setPanel(null);
  const boxes: Record<Panel, FanPanel> = {
    qr: {
      key: 'qr',
      label: t('QR-Code zeigen'),
      onClose: close,
      content: (
        <>
          <Text style={styles.body}>{t('Wer den Code mit der Kamera scannt, kommt direkt zum Beitreten.')}</Text>
          <InviteQr value={link} label={t('Instant-Einladung zum Scannen')} />
        </>
      ),
    },
    code: {
      key: 'code',
      label: t('Passcode zeigen'),
      onClose: close,
      content: (
        <>
          <Text style={styles.body}>{t('Wer die App schon hat, tritt unter „Gruppen“ mit diesem Passcode bei.')}</Text>
          <CopyField label="Passcode" value={group.inviteCode} />
        </>
      ),
    },
  };

  return (
    <View ref={ref} collapsable={false} style={styles.column}>
      <Fan
        label={copied ? t('Link kopiert') : t('Einladen')}
        open={open}
        panel={panel ? boxes[panel] : null}
        // Mit offenem Kasten fächert der Hauptknopf die Wege wieder auf
        onToggle={() => (copied ? undefined : panel ? (setPanel(null), setOpen(true)) : setOpen(!open))}
        items={[
          { key: 'share', label: t('Über andere Apps teilen'), onPress: pick(() => shareText(inviteMessage(group))) },
          { key: 'qr', label: t('QR-Code zeigen'), onPress: pick(() => setPanel('qr')) },
          { key: 'code', label: t('Passcode zeigen'), onPress: pick(() => setPanel('code')) },
          {
            key: 'copy',
            label: t('Link kopieren'),
            onPress: pick(() =>
              Clipboard.setStringAsync(link).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }),
            ),
          },
        ]}
      />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  // Wie der Fan der Visitenkarte am Desktop: 320 breit, mittig
  column: { width: 320, maxWidth: '100%', alignSelf: 'center', gap: space[16] },
  body: { ...text.body, color: color.text.primary },
  meta: { ...text.caption, color: color.text.secondary, textAlign: 'center' },
}));
