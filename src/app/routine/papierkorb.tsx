import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FieldGroup, Notice } from '@kiezcoins/ui/components/Content';
import { HandButton } from '../../components/routine/cards';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { Text } from '@kiezcoins/ui/components/T';
import { bumpRoutine } from '../../data/routineView';
import { capitalize, loadEnded, restoreReminder, type EndedReminder } from '@kiezcoins/daten/data/reminders';
import { localeTag, t } from '@kiezcoins/sprache/texts';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';
import { DESKTOP_DAY_WIDTH, useColumnGap, useDesktop, usePageGutter } from '@kiezcoins/ui/theme/layout';
import { useDesktopContentWidth } from '@kiezcoins/ui/components/desktopColumns';

/**
 * Route `routine/papierkorb`, erst „Eimer“, dann „Papierkorb“ (Daria, 2026-11-30: „Wo sind die aufgegebenen Karten, wie wäre es mit nem kleinen Button mit
 * nem Eimer und da drin liegen die“). Unter dem Monat steht, wie viel aufgegeben, abgebrochen und abgesagt wurde; ein
 * Tipp darauf führt hierher. Jede Karte lässt sich zurückholen und läuft dann weiter, als wäre sie nie beendet worden.
 * Ein einmaliger Termin, dessen Tag vorbei ist, bleibt im Papierkorb: Zurückgeholt stünde er nur als überfällig da.
 */
const GROUPS: { how: EndedReminder['how']; label: string }[] = [
  { how: 'aufgegeben', label: 'Aufgegeben' },
  { how: 'abgebrochen', label: 'Abgebrochen' },
  { how: 'abgesagt', label: 'Abgesagt' },
];

export default function Papierkorb() {
  // Neu zeichnen, wenn der Look wechselt (refill.test.ts)
  useLook();
  const goBack = useGoBack();
  const g = useColumnGap();
  const gutter = usePageGutter();
  const { desktop } = useDesktop();
  // Schmale Vorlage wie der Tag (Daria, 2026-11-30: „Hier schmales Layout“): Name und „Zurückholen“ stehen nah
  // beieinander statt 400 px auseinander, die Luft geht nach außen
  // Seit 2026-12-01 („Immer noch zu viel Platz, brauchen wir ein weiteres Layout?“): Keine neue Vorlage, die Mitte
  // nimmt die gemessene Breite der Liste an, höchstens die des Tages. Ohne Mindestbreite (bis 2026-12-01 320): Die Liste ist schmaler, rechts lagen sonst 48 px
  // mehr Luft als links (Daria: „Trügt der Schein?“)
  const [listW, setListW] = useState(0);
  useDesktopContentWidth(desktop ? Math.min(DESKTOP_DAY_WIDTH, Math.ceil(listW) || DESKTOP_DAY_WIDTH) + 2 * gutter : undefined);
  const [items, setItems] = useState<EndedReminder[] | null | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    loadEnded().then(setItems, () => setItems(null));
  }, []);

  const restore = async (id: string) => {
    setBusy(id);
    setFailed(false);
    const ok = await restoreReminder(id);
    setBusy(null);
    if (!ok) return setFailed(true);
    bumpRoutine();
    setItems((list) => list?.filter((r) => r.id !== id));
  };

  const day = (d: string) => {
    const [y, m, dd] = d.split('-').map(Number);
    return new Intl.DateTimeFormat(localeTag(), { weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(y, m - 1, dd));
  };

  return (
    <SubScreen title="Papierkorb" navigation="back" onLeadingPress={goBack}>
      <View style={[{ gap: g.block }, desktop && styles.hug]} onLayout={desktop ? (e) => setListW(e.nativeEvent.layout.width) : undefined}>
        {items === null ? <Notice variant="warning" message="Der Papierkorb öffnet sich nicht. Das liegt bei uns, nicht an Dir." /> : null}
        {items && !items.length ? <Notice message="Der Papierkorb ist leer." /> : null}
        {GROUPS.map(({ how, label }) => {
          const list = items?.filter((r) => r.how === how) ?? [];
          if (!list.length) return null;
          return (
            <FieldGroup key={how} heading label={label}>
              {list.map((r) => (
                <View key={r.id} style={styles.row}>
                  <View style={styles.texts}>
                    <Text style={styles.name} numberOfLines={2}>
                      {capitalize(r.want)}
                    </Text>
                    <Text style={styles.when}>{r.over ? t('{day} · Tag ist vorbei', { day: day(r.endedOn) }) : day(r.endedOn)}</Text>
                  </View>
                  {r.over ? null : <HandButton label={busy === r.id ? 'Wird zurückgeholt …' : 'Zurückholen'} onPress={() => restore(r.id)} disabled={!!busy} />}
                </View>
              ))}
            </FieldGroup>
          );
        })}
        {failed ? <Notice variant="warning" message="Nicht zurückgeholt. Das liegt bei uns, nicht an Dir." /> : null}
      </View>
    </SubScreen>
  );
}

const styles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[16], paddingVertical: space[8] },
  // Desktop: Die Liste ist so breit wie ihre längste Zeile (Daria, 2026-12-01: „Immer noch zu viel Platz“). Die Knöpfe
  // stehen untereinander in einer Flucht, 32 px hinter dem längsten Namen, statt am Rand der Spalte.
  hug: { alignSelf: 'flex-start', maxWidth: '100%' },
  texts: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', gap: space[2], marginRight: space[16] },
  name: { ...text.body, color: color.text.primary },
  when: { ...text.bodySm, color: color.text.secondary },
}));
