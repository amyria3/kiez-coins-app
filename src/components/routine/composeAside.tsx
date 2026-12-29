import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';

import { setAsideExtra } from '@kiezcoins/ui/components/desktopColumns';
import { DESKTOP_ASIDE_WIDTH, DESKTOP_DAY_COMPOSE_WIDTH, DESKTOP_DAY_WIDTH } from '@kiezcoins/ui/theme/layout';
import { bumpRoutine, setComposeDay, useComposeDay, useDayHeadHeight } from '../../data/routineView';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, space } from '@kiezcoins/ui/theme/tokens';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Text } from '@kiezcoins/ui/components/T';
import { ReminderForm } from '@kiezcoins/routine/ReminderForm';
import { useReduceMotion } from '@kiezcoins/ui/lib/reduceMotion';
import { styles as routineStyles } from './styles';

/** Ganze Bewegung; Kater, Kalender und Formular laufen versetzt darin */
const SLIDE_MS = 620;
/** Luft der Rollfläche über die Spalte hinaus, für Schräges und Schatten */
const BLEED = space[16];
/** So weit fällt der Kalender nach unten hinaus */
const DROP = 520;

/**
 * Rechte Spalte am Desktop mit „Neue Erinnerung“ (Daria, 2026-11-30): Ein Tipp auf einen Tag im Monat schiebt den
 * Kater nach oben weg, der Kalender gleitet nach unten hinaus, und von außen (rechts) schiebt sich das Formular in die
 * Spalte. Gleichzeitig zeigt die Mitte den Tag mit aufgefächerten Karten. Schließen spielt dieselbe Bewegung zurück.
 * Ein Tipp auf einen anderen Tag, während das Formular offen ist, gibt es nicht: Der Kalender ist dann weg; den Tag
 * wechselt man im Formular unter „Wann?“.
 */
export function ComposeSlide({ kater, calendar }: { kater: ReactNode; calendar: ReactNode }) {
  const day = useComposeDay();
  const reduce = useReduceMotion();
  const p = useRef(new Animated.Value(day ? 1 : 0)).current;
  // Formular bleibt beim Zurückgleiten stehen, bis es draußen ist
  const [shownDay, setShownDay] = useState(day);
  const [width, setWidth] = useState(0);
  const formRef = useRef<View>(null);
  // Verlässt man die Seite oder schaltet auf den Monat, ist das Formular beim Zurückkommen zu
  useEffect(() => () => setComposeDay(null), []);
  // Die Mitte gibt Breite an das Formular ab (Daria, 2026-11-30: „Die Spalte mit dem Tag kann locker 40% schmaler
  // werden“): vom Tag (`DESKTOP_DAY_WIDTH`) auf die Breite beim Anlegen (`DESKTOP_DAY_COMPOSE_WIDTH`)
  useEffect(() => {
    setAsideExtra(day ? DESKTOP_DAY_WIDTH - DESKTOP_DAY_COMPOSE_WIDTH : 0);
  }, [day]);
  useEffect(() => () => setAsideExtra(0), []);
  useEffect(() => {
    if (day) setShownDay(day);
    const anim = Animated.timing(p, {
      toValue: day ? 1 : 0,
      duration: reduce ? 0 : SLIDE_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (!finished) return;
      if (!day) setShownDay(null);
      // Fokus erst, wenn das Formular angekommen ist: Ein Feld, das noch rechts außerhalb liegt, ließ den Browser die
      // ganze Seite seitlich verschieben, um es zu zeigen
      else (formRef.current as unknown as HTMLElement | null)?.querySelector?.('input')?.focus({ preventScroll: true });
    });
    return () => anim.stop();
  }, [day, p, reduce]);

  // Versetzt: erst der Kater, dann der Kalender, zuletzt kommt das Formular herein
  const katerStyle = {
    opacity: p.interpolate({ inputRange: [0, 0.45], outputRange: [1, 0], extrapolate: 'clamp' }),
    transform: [{ translateY: p.interpolate({ inputRange: [0, 0.45], outputRange: [0, -48], extrapolate: 'clamp' }) }],
  };
  const calendarStyle = {
    opacity: p.interpolate({ inputRange: [0.1, 0.7], outputRange: [1, 0], extrapolate: 'clamp' }),
    transform: [{ translateY: p.interpolate({ inputRange: [0.1, 0.7], outputRange: [0, DROP], extrapolate: 'clamp' }) }],
  };
  const formStyle = {
    opacity: p.interpolate({ inputRange: [0.35, 0.7], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [{ translateX: p.interpolate({ inputRange: [0.35, 1], outputRange: [width + space[48], 0], extrapolate: 'clamp' }) }],
  };

  return (
    <View style={styles.root} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
      {/* Rollt in sich, wenn die Spalte höher ist als das Fenster, mit Luft unter dem letzten Eintrag (Daria, 2026-11-30:
          „Padding unten, Scrollbarkeit“). Ohne eigenen Balken: Er stünde mitten im Raster neben dem Balken der Mitte. */}
      <ScrollView
        style={styles.base}
        contentContainerStyle={[routineStyles.desktopColumn, styles.baseContent]}
        showsVerticalScrollIndicator={false}
        pointerEvents={day ? 'none' : 'auto'}
        accessibilityElementsHidden={!!day}
        importantForAccessibility={day ? 'no-hide-descendants' : 'auto'}
      >
        {kater ? <Animated.View style={katerStyle}>{kater}</Animated.View> : null}
        <Animated.View style={[routineStyles.desktopColumn, calendarStyle]}>{calendar}</Animated.View>
      </ScrollView>
      {shownDay ? (
        <Animated.View ref={formRef} style={[styles.form, formStyle]} pointerEvents={day ? 'auto' : 'none'}>
          <ComposeForm key={shownDay} day={shownDay} />
        </Animated.View>
      ) : null}
    </View>
  );
}

function ComposeForm({ day }: { day: string }) {
  const close = () => setComposeDay(null);
  // Kopf so hoch wie der Kopf des Tages daneben: Titel und „Tag | Monat“ auf einer Mittellinie
  const headHeight = useDayHeadHeight();
  return (
    <ReminderForm
      day={day}
      autoFocus={false}
      onSaved={() => {
        bumpRoutine();
        close();
      }}
      shell={({ fields, save }) => (
        <ScrollView style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={[styles.head, headHeight ? { minHeight: headHeight } : null]} accessibilityRole="header">
            <Text style={[routineStyles.groupTitle, styles.lift]}>{t('Neue Erinnerung')}</Text>
            <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Schließen')} style={({ pressed }) => [styles.close, styles.lift, pressed && styles.pressed]}>
              <Icon name="close" size={18} color={color.text.primary} />
            </Pressable>
          </View>
          {fields}
          <View style={styles.save}>{save}</View>
        </ScrollView>
      )}
    />
  );
}

const styles = themed(() => StyleSheet.create({
  root: { flex: 1 },
  // Kater und Kalender behalten ihre Breite und ihre rechte Kante, während die Spalte für das Formular breiter wird:
  // Sie gleiten hinaus, ohne vorher größer umzubrechen
  // Rollfläche um `BLEED` breiter als die Spalte: Der schräge „Neu anfangen“ und die Schatten ragen über die Kante,
  // eine Rollfläche schneidet alles darüber hinaus ab
  base: { width: DESKTOP_ASIDE_WIDTH + 2 * BLEED, marginHorizontal: -BLEED, alignSelf: 'flex-end', flex: 1 },
  // Unten so viel Luft wie unter „Neue Erinnerung“ in der Seitenleiste
  baseContent: { paddingBottom: space[24] + space[4], paddingHorizontal: BLEED, paddingTop: BLEED, marginTop: -BLEED },
  flex: { flex: 1 },
  // Liegt über der Spalte, so hoch wie das Fenster; das Formular scrollt in sich
  form: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  // Gleiche Abstände wie das Formular als Seite (SubScreen)
  content: { gap: space[16], paddingBottom: space[48] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  // Grundlinie wie „Tag | Monat“ daneben (monthWide.tsx): Unterstrich unter dem Reiter (4 + 2) plus die halbe
  // Differenz der Zeilenhöhen (26 − 19) / 2
  // Gilt für Titel und X, so steht das X mittig zum Titel
  lift: { marginBottom: space[4] + 2 + (26 - 19) / 2 },
  close: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  save: { flexDirection: 'row', justifyContent: 'flex-end' },
}));
