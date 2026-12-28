import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';

import { KaterCard } from '@kiezcoins/ui/components/Content';
import { katerFocus, katerLine } from '../data/katerRoutine';
import { katerTone } from '../data/katerTone';
import { katerSoundsNow } from '../data/features';
import { NOTICE_DELAY_MS, playKaterSound } from '../lib/katerSound';
import { dueToday, loadReminders, nudgeAllowed } from '@kiezcoins/daten/data/reminders';
import { t } from '@kiezcoins/sprache/texts';
import { themed } from '@kiezcoins/ui/theme/tokens';
import { FEED_INSET } from '@kiezcoins/ui/theme/layout';

/**
 * Kater erinnert im Feed (Daria, 2026-11-10): vorerst nur in der App, zwischen 8 und 20 Uhr höchstens dreimal am Tag
 * (data/reminders.ts, nudgeAllowed). Nur, wenn heute etwas fällig ist. Ein Tipp öffnet die Routine.
 * Mit der Blase kommt ein Laut, solange die Katerlaute bei Erinnerungen an sind (Daria, 2026-11-30): leise beim
 * Erinnern, tief beim Drängeln.
 */
/**
 * `onOpen`: öffnet die Routine an Ort und Stelle, z. B. als Reiter im Feed; sonst die Seite `routine`.
 * `style`: Abstand zum Inhalt darunter. Er gehört an die Blase, damit er mit ihr verschwindet.
 */
export function RoutineNudge({ enabled, onOpen, style }: { enabled: boolean; onOpen?: () => void; style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    (async () => {
      const list = await loadReminders();
      const due = (list ?? []).filter((r) => dueToday(r));
      const focus = due.length ? katerFocus(due) : undefined;
      if (!alive || !focus || !(await nudgeAllowed(true))) return;
      if (!alive) return;
      setLine(katerLine(focus));
      if (katerSoundsNow().reminders) playKaterSound(katerTone(focus), NOTICE_DELAY_MS);
    })().catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [enabled]);
  if (!line) return null;
  return (
    // Als Sprechblase des Katers statt als Karte (Entwurf, Daria, 2026-11-11)
    <View style={[styles.wrap, style]}>
      <KaterCard accessibilityHint={t('Öffnet Deine Routine')} onPress={onOpen ?? (() => router.push('/routine'))} onClose={() => setLine(null)}>
        {line}
      </KaterCard>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { paddingHorizontal: FEED_INSET },
}));
