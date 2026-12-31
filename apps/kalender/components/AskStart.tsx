import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';

import { placePoint } from '@kiezcoins/daten/data/placeSearch';
import { canAskHere } from '@kiezcoins/daten/data/hereNow';
import { enableHereStart, markStartAsked, onAskForStart, setHereStart, setKiezStart, setStartArea, startAsked, useStartArea } from '@kiezcoins/daten/data/startArea';
import { useAccount } from '@kiezcoins/daten/lib/account';
import { PlaceField } from '@kiezcoins/routine/PlaceField';
import { t } from '@kiezcoins/sprache/texts';
import { FloatingConversation, type ConversationItem } from '@kiezcoins/ui/components/FloatingConversation';
import { KATER_AVATAR } from '@kiezcoins/ui/components/Content';
import { useDesktop } from '@kiezcoins/ui/theme/layout';
import { space } from '@kiezcoins/ui/theme/tokens';

/**
 * Die Krabbe fragt nach dem Startpunkt der Wegzeit; Wortlaut „losgehen oder losfahren müsstest“ von Maria (2026-12-31) (Maria Arkadieff, 2026-12-30: „Kiez nutzen und nach Deinen Orten
 * fragen? Mit fragen meine ich die interaktive Overlay-Komponente, die eine Funktion erklärt und um Erlaubnis bittet“).
 * Einmal je Konto und Gerät, beim ersten Antippen eines Wegs ohne Zuhause und eigene Orte (`askForStart` in
 * TravelFields).
 * - Mit Kiez im Profil: Der Kalender schätzt schon ab dem Kiez (Schalter ab Werk an, „Das ist ein Schalter, der an sein
 *   darf“). Die Krabbe erklärt das, zeigt den Schalter als Antwort zum An- und Ausschalten und bietet eigene Orte an.
 * - Ohne Kiez (nur Kalender): Sie fragt nach einem Ort, eine Straße oder ein Stadtteil genügt. Danach schätzt der
 *   Kalender sofort ab dort.
 * In beiden Fällen bietet sie den Standort an (Maria Arkadieff, 2026-12-31: „Ortungsdienst bei Verwendung
 *   einschalten?“): nur für Termine, die in den nächsten 12 Stunden beginnen, abgefragt erst beim Schätzen.
 * Dieselben Schalter und der Ort stehen dauerhaft unter „Deine Orte“.
 */
export function AskStart({
  userId,
  bottom,
  onOpenChange,
}: {
  userId: string;
  /** Abstand unten am Handy */
  bottom?: number;
  /** Offen oder zu, damit das Sprechen-Fenster solange Platz macht */
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { kiez } = useAccount();
  const { kiezOn, area, hereOn } = useStartArea();
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState('');
  const [result, setResult] = useState<'saved' | 'missing' | null>(null);
  const [busy, setBusy] = useState(false);
  const { desktop } = useDesktop();

  // Nur die sichtbare Seite antwortet: Formular am Handy als eigene Seite, am Desktop daneben
  useFocusEffect(
    useCallback(
      () =>
        onAskForStart(() => {
          void startAsked(userId).then((asked) => {
            if (asked) return;
            markStartAsked(userId);
            setOpen(true);
          });
        }),
      [userId],
    ),
  );

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  if (!open) return null;
  const close = () => setOpen(false);
  const toPlaces = () => {
    close();
    router.push('/orte');
  };
  const kiezName = kiez?.trim();
  const items: ConversationItem[] = [];
  const hereReply: ConversationItem | null = canAskHere()
    ? { reply: t('Kurz vorher vom Standort schätzen'), sent: hereOn, toggle: true, onPress: () => (hereOn ? setHereStart(false) : void enableHereStart()) }
    : null;
  if (kiezName) {
    items.push(
      {
        // Standort empfohlen, wo das Gerät ihn kann (Maria Arkadieff, 2026-12-31, Wortlaut)
        app: [
          t('Um Dir sagen zu können, wann Du zu einem Termin losgehen oder losfahren müsstest, braucht der Kalender einen Startpunkt.\n\nSolange Du keine eigenen Orte eingetragen hast, schätzt er ab Deinem Kiez {kiez}.', { kiez: kiezName }),
          ...(hereReply ? [t('Wir empfehlen, die Ortungsdienste bei Nutzung des Kalenders zu erlauben, damit wir Dir auch kurzfristig eine solide Empfehlung geben können.')] : []),
          t('Du kannst das jederzeit unter Deine Orte ändern.'),
        ].join('\n\n'),
        inline: { words: t('Deine Orte'), onPress: toPlaces },
      },
      { reply: t('Ab {kiez} schätzen', { kiez: kiezName }), sent: kiezOn, toggle: true, onPress: () => setKiezStart(!kiezOn) },
      ...(hereReply ? [hereReply] : []),
      { reply: t('Eigene Orte eintragen'), onPress: toPlaces },
    );
  } else {
    const save = async () => {
      const name = place.trim();
      if (busy || name.length < 3) return;
      setBusy(true);
      const point = await placePoint(name).catch(() => null);
      setBusy(false);
      if (!point) return setResult('missing');
      setStartArea({ name, point });
      setResult('saved');
    };
    items.push({
      app: t('Um Dir sagen zu können, wann Du zu einem Termin losgehen oder losfahren müsstest, braucht der Kalender einen Startpunkt.\n\nVon wo aus soll er schätzen? Eine Straße oder ein Stadtteil genügt.'),
    });
    if (result !== 'saved') {
      // Bündig mit den Blasen der Krabbe, nicht unter ihr
      items.push({
        field: (
          <View style={styles.field}>
            <PlaceField value={place} onChange={setPlace} label="Startpunkt" placeholder="Straße oder Stadtteil" />
          </View>
        ),
      });
      items.push({ reply: t('Ab hier schätzen'), onPress: () => void save() });
    }
    if (result === 'missing') items.push({ app: t('Diesen Ort findet die Ortssuche nicht. Versuch es mit einer Straße oder einem Stadtteil.') });
    if (result === 'saved' && area) items.push({ reply: area.name, sent: true, onPress: () => {} });
    if (result === 'saved' && area)
      items.push({ app: t('Ab jetzt schätzt der Kalender ab {name}. Ändern kannst Du das unter Deine Orte.', { name: area.name }), inline: { words: t('Deine Orte'), onPress: toPlaces } });
    if (hereReply) items.push(hereReply);
    if (result !== 'saved') items.push({ reply: t('Eigene Orte eintragen'), onPress: toPlaces });
  }
  const conversation = <FloatingConversation items={items} onClose={close} done={result === 'saved'} bottom={desktop ? 0 : (bottom ?? insets.bottom + space[16])} />;
  // Am Desktop rechts unten in der Spalte des Tags, so schmal wie die Konversationen in KiezCoins: Das Formular
  // daneben bleibt frei, das Sprechen-Fenster macht solange Platz
  return desktop ? <View style={styles.desk} pointerEvents="box-none">{conversation}</View> : conversation;
}

const styles = StyleSheet.create({
  field: { marginLeft: KATER_AVATAR + space[8] },
  desk: { position: 'absolute', right: space[24], bottom: space[24], width: KATER_AVATAR + space[8] + 320 + 2 * space[16], zIndex: 20 },
});
