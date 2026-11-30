import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FieldGroup, Notice } from '../../components/Content';
import { HandButton } from '../../components/routine/cards';
import { SubScreen } from '../../components/Screen';
import { Text } from '../../components/T';
import { bumpRoutine } from '../../data/routineView';
import { capitalize, loadEnded, restoreReminder, type EndedReminder } from '../../data/reminders';
import { localeTag, t } from '../../data/texts';
import { useGoBack } from '../../lib/goBack';
import { color, space, text } from '../../theme/tokens';
import { DESKTOP_DAY_WIDTH, useColumnGap, useDesktop, usePageGutter } from '../../theme/layout';
import { useDesktopContentWidth } from '../../components/DesktopNav';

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
  const goBack = useGoBack();
  const g = useColumnGap();
  const gutter = usePageGutter();
  const { desktop } = useDesktop();
  // Schmale Vorlage wie der Tag (Daria, 2026-11-30: „Hier schmales Layout“): Name und „Zurückholen“ stehen nah
  // beieinander statt 400 px auseinander, die Luft geht nach außen
  useDesktopContentWidth(desktop ? DESKTOP_DAY_WIDTH + 2 * gutter : undefined);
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
      <View style={{ gap: g.block }}>
        {items === null ? <Notice variant="warning" message="Der Papierkorb lässt sich gerade nicht öffnen. Versuch es bitte gleich noch einmal." /> : null}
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
                  {r.over ? null : <HandButton label={busy === r.id ? 'Holt zurück …' : 'Zurückholen'} onPress={() => restore(r.id)} disabled={!!busy} />}
                </View>
              ))}
            </FieldGroup>
          );
        })}
        {failed ? <Notice variant="warning" message="Zurückholen hat nicht geklappt. Versuch es bitte noch einmal." /> : null}
      </View>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[16], paddingVertical: space[8] },
  texts: { flex: 1, gap: space[2] },
  name: { ...text.body, color: color.text.primary },
  when: { ...text.bodySm, color: color.text.secondary },
});
