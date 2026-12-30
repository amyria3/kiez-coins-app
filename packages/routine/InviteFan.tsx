import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { calendarInviteLink, calendarInviteMessage, inviteLink, inviteMessage } from '@kiezcoins/daten/data/groupInvite';
import { t } from '@kiezcoins/sprache/texts';
import { shareText } from '@kiezcoins/ui/lib/share';
import { themed, color, text } from '@kiezcoins/ui/theme/tokens';
import { Fan, type FanPanel } from '@kiezcoins/ui/components/Fan';
import { CopyField } from '@kiezcoins/ui/components/Form';
import { InviteQr } from '@kiezcoins/ui/components/InviteQr';
import { scrollIntoView } from '@kiezcoins/ui/components/Nudge';
import { Text } from '@kiezcoins/ui/components/T';

type Panel = 'qr' | 'code';

/**
 * „Einladen“ in die Gruppe als Fan (Daria, 02.12.2026: „Einladen genauso als Fan bauen, gleiches UI pattern?“), wie
 * das Teilen der Digitalen Visitenkarte. Der Hauptknopf öffnet nur. Reihenfolge wie dort: Teilen über andere Apps
 * direkt über dem Hauptknopf, dann QR-Code, Passcode, zuletzt „Link kopieren“. QR-Code und Passcode klappen als
 * Kasten im Fan auf, mit X oben rechts. Überall zu als Ausgangszustand. Breite und Lage regelt der Fan: am Handy
 * volle Breite, am Desktop 320 und mittig (Daria, 02.12.2026), in der Spalte einer Seite (`inColumn`) an der linken Linie wie
 * die übrigen Knöpfe dort. Steht im leeren Gruppenfeed unter dem Kater, auf der
 * Gruppenseite und unter „In die Gruppe einladen“ im Schaufenster (`inColumn`: dort steht der Hinweis „Die Gruppe ist
 * voll“ an der linken Linie wie der Text der Spalte). Im Paket seit 2026-12-29, damit auch der Kalender einlädt
 * (Blatt E); `max`: Mitglieder je Gruppe, in KiezCoins `MAX_MEMBERS`. `calendar`: Einladung aus dem Kalender, Link und Text
 * führen in den Kalender (Maria Arkadieff, 2026-12-30), in KiezCoins bleibt alles wie bisher.
 */
export function InviteFan({ group, max, inColumn = false, calendar = false }: { group: { name: string; inviteCode: string; members: unknown[] }; max: number; inColumn?: boolean; calendar?: boolean }) {
  // Überall zu als Ausgangszustand, auch am Desktop (Daria, 02.12.2026: „gern überall geschlossen als default zustand“)
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [copied, setCopied] = useState(false);
  const ref = useRef<View>(null);
  useEffect(() => {
    if (!panel) return;
    const timer = setTimeout(() => scrollIntoView(ref.current, 'start'), 80);
    return () => clearTimeout(timer);
  }, [panel]);

  if (group.members.length >= max) {
    return (
      <Text style={[styles.meta, inColumn && styles.metaStart]}>
        {calendar
          ? t('Der Kalender ist voll. Ein gemeinsamer Kalender hat höchstens {MAX_MEMBERS} Mitglieder.', { MAX_MEMBERS: max })
          : t('Die Gruppe ist voll. Eine Gruppe hat höchstens {MAX_MEMBERS} Mitglieder.', { MAX_MEMBERS: max })}
      </Text>
    );
  }
  const link = calendar ? calendarInviteLink(group.inviteCode) : inviteLink(group.inviteCode);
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
          <Text style={styles.body}>{calendar ? t('Wer KiezCoins Calendar schon nutzt, tritt unter „Deine Kalender“ mit diesem Passcode bei.') : t('Wer die App schon hat, tritt unter „Gruppen“ mit diesem Passcode bei.')}</Text>
          <CopyField label="Passcode" value={group.inviteCode} />
        </>
      ),
    },
  };

  return (
    // Breite und Lage regelt der Fan (Fan.tsx); die Hülle hier misst nur für das Scrollen und füllt die Zeile
    <View ref={ref} collapsable={false} style={styles.frame}>
      <Fan
        // In der Spalte einer Einstellungsseite an der linken Linie wie die Knöpfe darunter (Gruppe auflösen, Zurück zum
        // Feed): bewusste Abweichung vom mittigen Fan, damit eine Spalte nur eine Kante hat
        align={inColumn ? 'start' : 'center'}
        label={copied ? t('Link kopiert') : t('Einladen')}
        open={open}
        panel={panel ? boxes[panel] : null}
        // Mit offenem Kasten fächert der Hauptknopf die Wege wieder auf
        onToggle={() => (copied ? undefined : panel ? (setPanel(null), setOpen(true)) : setOpen(!open))}
        items={[
          { key: 'share', label: t('Über andere Apps teilen'), onPress: pick(() => shareText(calendar ? calendarInviteMessage(group) : inviteMessage(group))) },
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
  frame: { alignSelf: 'stretch' },
  body: { ...text.body, color: color.text.primary },
  meta: { ...text.caption, color: color.text.secondary, textAlign: 'center' },
  metaStart: { textAlign: 'left' },
}));
