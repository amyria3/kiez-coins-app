import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { t } from '@kiezcoins/sprache/texts';
import { cancelSticker, openStickerSettings, stickerWritable, writeSticker, type StickerResult } from '../../lib/nfcSticker';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { Button } from '@kiezcoins/ui/components/Button';
import { Notice, QuestionHint } from '@kiezcoins/ui/components/Content';
import { SetupSteps } from '@kiezcoins/ui/components/SetupSteps';
import { Text } from '@kiezcoins/ui/components/T';

const NFC_QUESTION = 'Wie kommt die Visitenkarte auf einen NFC-Sticker?';
const NFC_INTRO =
  'Das Beschreiben umfasst 3 Schritte und setzt einen NFC-Sticker und die kostenlose App NFC Tools voraus. Sie gibt es für Android und iPhone. Möchtest Du jetzt loslegen?';
const NFC_STEPS = [
  '1. Kopiere oben den Link für den Sticker. Lade NFC Tools aus dem Play Store oder App Store und öffne die App.',
  '2. Tippe auf „Schreiben“, dann auf „Datensatz hinzufügen“ und wähle „URL / URI“. Füge den Link ein und bestätige.',
  '3. Tippe noch einmal auf „Schreiben“ und halte das Handy an den Sticker: das iPhone mit der Oberkante, Android meist mit der Mitte der Rückseite. Halte zum Test ein anderes Handy daran, dann öffnet sich die Visitenkarte.',
];
const STICKER_MESSAGES: Record<Exclude<StickerResult, 'cancel' | 'unsupported'>, string> = {
  ok: 'Der Sticker ist beschrieben. Halte zum Test ein anderes Handy daran.',
  off: 'NFC ist auf Deinem Handy ausgeschaltet.',
  readOnly: 'Dieser Sticker ist gesperrt und lässt sich nicht mehr beschreiben.',
  notNdef: 'Dieser Sticker passt nicht. Nimm einen mit dem Chip NTAG213, NTAG215 oder NTAG216.',
  tooSmall: 'Auf diesen Sticker passt der Link nicht. Nimm einen mit dem Chip NTAG213 oder größer.',
  error: 'Das hat nicht geklappt. Halte das Handy ruhig an den Sticker und versuch es noch einmal.',
};

/**
 * NFC-Sticker der Digitalen Visitenkarte (2026-12-01, To-do 7 der Visitenkarten-Liste), unter den Einstellungen des
 * Schaufensters (`schaufenster/[id]/einstellungen?bereich=nfc`; Daria, 2026-12-01: aus den Knöpfen der Karte dorthin). Auf den Sticker kommt derselbe
 * Link wie in den QR-Code (`codeLink`, mit `via=karte` und Schlüssel): Wer den Sticker antippt, hat das Team getroffen.
 * Ein Sticker gehört zu genau einer Karte; die Texte sagen „diese Karte“, damit sie auch für Karten einzelner Personen
 * stimmen. Kann das Gerät Sticker beschreiben (App mit NFC, Chrome auf Android), schreibt der Knopf den Link direkt
 * (lib/nfcSticker). Sonst: Link kopieren und Anleitung für NFC Tools als Chat wie beim Kalender-Abo (SetupSteps).
 * Ohne Schlüssel (`ready` false, etwa vor Migration 20261201000700) gibt es weder Knopf noch Link: Ein Sticker bleibt
 * lange hängen, und ohne Schlüssel fehlten darauf die Angaben, die nur auf der Karte stehen.
 */
export function NfcSticker({ link, getLink, ready }: { link: string; getLink?: () => Promise<string>; ready: boolean }) {
  const [copied, setCopied] = useState(false);
  const [writable, setWritable] = useState<boolean | undefined>(undefined);
  const [waiting, setWaiting] = useState(false);
  const [result, setResult] = useState<keyof typeof STICKER_MESSAGES | null>(null);
  useEffect(() => {
    stickerWritable().then(setWritable, () => setWritable(false));
    return () => {
      cancelSticker();
    };
  }, []);
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(getLink ? await getLink() : link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setResult('error');
    }
  };
  const write = async () => {
    setResult(null);
    setWaiting(true);
    let target = link;
    try {
      if (getLink) target = await getLink();
    } catch {
      setWaiting(false);
      setResult('error');
      return;
    }
    const r = await writeSticker(target, {
      hold: t('Halte die Oberkante Deines iPhones an den Sticker.'),
      done: t('Der Sticker ist beschrieben.'),
      failed: t('Das hat nicht geklappt.'),
    });
    setWaiting(false);
    if (r === 'unsupported') setWritable(false);
    else if (r !== 'cancel') setResult(r);
  };
  const stop = () => {
    cancelSticker();
    setWaiting(false);
  };
  if (writable === undefined) return null;
  return (
    <View style={styles.list}>
      <Text style={styles.body}>{t('Ein NFC-Sticker öffnet diese Digitale Visitenkarte, sobald jemand ein Handy daranhält. Der Link auf dem Sticker zeigt 2 Stunden lang alles, aber nur auf dem ersten Handy, das ihn öffnet. Danach und auf jedem anderen Handy zeigt er die Digitale Visitenkarte ohne ausgeblendete Angaben. Damit er wieder alles zeigt, beschreibst Du den Sticker neu.')}</Text>
      {!ready ? (
        <Notice variant="warning" message={t('Den Link für Sticker gibt es noch nicht, unserer Datenbank fehlt dafür ein Schritt. Das liegt bei uns, nicht an Dir.')} />
      ) : writable ? (
        <>
          <Button label="Jetzt auf Sticker schreiben" busy={waiting} onPress={write} />
          {/* Das iPhone zeigt sein eigenes Fenster mit Abbrechen; Android und Chrome warten still, darum der Hinweis */}
          {waiting && Platform.OS !== 'ios' ? (
            <>
              <Notice message={t('Halte den Sticker jetzt an die Rückseite Deines Handys, meist an die Mitte.')} />
              <Button label="Abbrechen" variant="ghost" onPress={stop} />
            </>
          ) : null}
          {result ? (
            <Notice
              variant={result === 'ok' ? undefined : 'warning'}
              message={t(STICKER_MESSAGES[result])}
              onClose={() => setResult(null)}
              action={result === 'off' && Platform.OS === 'android' ? { label: t('NFC einschalten'), onPress: () => openStickerSettings() } : undefined}
            />
          ) : null}
        </>
      ) : (
        <>
          <Button label={copied ? 'Link kopiert' : 'Link für den Sticker kopieren'} variant="secondary" iconEnd={copied ? 'check' : undefined} onPress={copy} />
          <SetupSteps question={NFC_QUESTION} intro={NFC_INTRO} steps={NFC_STEPS} />
        </>
      )}
      <QuestionHint
        question={t('Welcher Sticker passt?')}
        answer={t('Jeder NFC-Sticker mit dem Chip NTAG213, NTAG215 oder NTAG216. NTAG213 reicht für den Link. Auf Metall funktioniert nur ein Anti-Metall-Sticker.')}
      />
      <QuestionHint
        question={t('Kann jemand anderes den Sticker überschreiben?')}
        answer={t('Ja, solange er nicht geschützt ist. Mit der kostenlosen App NFC Tools schützt Du ihn mit einem Passwort. Sperren geht auch, ist aber endgültig: Danach lässt sich der Sticker nie wieder beschreiben.')}
      />
      <QuestionHint
        question={t('Welche Handys öffnen den Sticker?')}
        answer={t('Android-Handys mit eingeschaltetem NFC und iPhones ab XS und XR, ohne App. Ältere iPhones brauchen dafür eine App.')}
      />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  list: { gap: space[16] },
  body: { ...text.body, color: color.text.primary },
}));
