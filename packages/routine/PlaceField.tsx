import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { TextField } from '@kiezcoins/ui/components/Form';
import { revealFocused } from '@kiezcoins/ui/components/Nudge';
import type { SaveState } from '@kiezcoins/ui/components/SaveMark';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Text } from '@kiezcoins/ui/components/T';
import { searchPlaces } from '@kiezcoins/daten/data/placeSearch';
import { useAccount } from '@kiezcoins/daten/lib/account';
import { t } from '@kiezcoins/sprache/texts';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';
import { themed, color, radius, space, stroke, text, groundStyle } from '@kiezcoins/ui/theme/tokens';

/**
 * Ort mit Vorschlägen beim Tippen (Daria, 2026-11-16). Vorschläge kommen erst, wenn man selbst tippt, nicht beim
 * Öffnen einer bestehenden Erinnerung.
 * - Der erste Treffer ist vorausgewählt und gefüllt. Enter, Tippen auf einen Treffer oder Verlassen des Felds
 *   übernimmt ihn als Text (Daria, 2026-11-16: „Enter tippen oder verlassen“). Ohne Treffer bleibt der getippte Text.
 * - Optik wie das Feld: Rahmen in der Fokusfarbe, Hintergrund wie die Seite, kein Grau.
 * - Steht schon Text im Feld, aber kein Ort aus OpenStreetMap, kommen die Vorschläge zu diesem Text beim erneuten
 *   Antippen wieder (Maria, 2026-12-30). Als fest gilt ein Ort, der hier gewählt wurde oder genau einem Treffer
 *   entspricht. Wer nur hineintippt und wieder geht, behält seinen Text: Übernommen wird dann nur, was man antippt.
 */
export function PlaceField({
  value,
  onChange,
  onFocus,
  onBlur,
  truncate,
  saveState,
  onPick,
  label = 'Ort',
  placeholder = 'Adresse oder Name',
}: {
  value: string;
  onChange: (place: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** Ohne Fokus zu langen Text mit „…“ kürzen (TextField) */
  truncate?: boolean;
  /** Live speichern: „✓ Gespeichert“ neben der Beschriftung */
  saveState?: SaveState;
  /** Ein Vorschlag wurde übernommen (auch nach dem Verlassen des Felds); fürs Live-Speichern */
  onPick?: () => void;
  /** Andere Beschriftung, z. B. „Startpunkt“ in der Frage der Krabbe (Kalender, 2026-12-30) */
  label?: string;
  placeholder?: string;
}) {
  const { kiez } = useAccount();
  const accent = useFocusColor();
  const [typed, setTyped] = useState(false);
  // Erneutes Antippen fragt noch einmal nach Vorschlägen zum stehenden Text
  const [again, setAgain] = useState(0);
  // Seit dem letzten Antippen selbst getippt: nur dann übernimmt das Verlassen den vorausgewählten Treffer
  const edited = useRef(false);
  // In diesem Formular schon ein Vorschlag übernommen
  const settled = useRef(false);
  const [hits, setHits] = useState<string[]>([]);
  const ask = useRef(0);
  // Tippen auf einen Treffer nimmt dem Feld erst den Fokus. Dann soll nicht der vorausgewählte gewinnen.
  const choosing = useRef(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const list = useRef<View>(null);

  useEffect(() => {
    if (!typed) return;
    const id = ++ask.current;
    const timer = setTimeout(() => {
      searchPlaces(value, kiez)
        // Entspricht der Text genau einem Treffer, ist der Ort schon fest: nichts vorschlagen
        .then((list) => id === ask.current && setHits(list.includes(value.trim()) ? [] : list))
        .catch(() => id === ask.current && setHits([]));
    }, 450);
    return () => clearTimeout(timer);
  }, [value, typed, kiez, again]);

  useEffect(() => () => clearTimeout(blurTimer.current), []);

  const pick = (place: string) => {
    ask.current++;
    choosing.current = false;
    clearTimeout(blurTimer.current);
    settled.current = true;
    setTyped(false);
    setHits([]);
    onChange(place);
    onPick?.();
  };
  const shown = typed && hits.length > 0;
  const close = () => {
    ask.current++;
    setTyped(false);
    setHits([]);
  };

  return (
    <View style={styles.wrap}>
      <TextField
        label={label}
        placeholder={placeholder}
        value={value}
        onChangeText={(place) => {
          setTyped(true);
          edited.current = true;
          settled.current = false;
          choosing.current = false;
          if (place.trim().length < 3) setHits([]);
          onChange(place);
        }}
        onSubmitEditing={() => (shown ? pick(hits[0]) : undefined)}
        onFocus={() => {
          onFocus?.();
          clearTimeout(blurTimer.current);
          edited.current = false;
          if (settled.current || value.trim().length < 3) return;
          setTyped(true);
          setAgain((n) => n + 1);
        }}
        truncate={truncate}
        saveState={saveState}
        onBlur={() => {
          onBlur?.();
          if (!shown) {
            if (!edited.current) close();
            return;
          }
          clearTimeout(blurTimer.current);
          blurTimer.current = setTimeout(() => {
            if (choosing.current) return;
            if (edited.current) pick(hits[0]);
            else close();
          }, 250);
        }}
        returnKeyType={shown ? 'done' : undefined}
        maxLength={200}
        textContentType="fullStreetAddress"
        autoComplete="street-address"
      />
      {shown ? (
        <View
          ref={list}
          // Kommen oder ändern sich die Vorschläge, stehen Beschriftung, Feld und Vorschläge über der Tastatur (Maria
          // Arkadieff, 2026-12-30: „Input, wenn Vorschläge, besser ausrichten“); passen nicht alle, bleibt das Feld oben
          onLayout={() => revealFocused(list.current)}
          style={[styles.list, { borderColor: accent }]}
          accessibilityRole="menu" accessibilityLabel={t('Vorschläge für den Ort')}>
          {hits.map((place, i) => {
            const chosen = i === 0;
            return (
              <Pressable
                key={place}
                onPressIn={() => (choosing.current = true)}
                onPress={() => pick(place)}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: chosen }}
                accessibilityHint={chosen ? t('Vorausgewählt, Enter übernimmt ihn') : undefined}
                style={({ pressed }) => [
                  styles.item,
                  i > 0 && styles.divider,
                  chosen && { backgroundColor: accent },
                  pressed && styles.pressed,
                ]}
              >
                <Icon name="map-pin" size={14} color={chosen ? color.text.onAccent : color.text.secondary} />
                <Text noTranslate style={[styles.name, chosen && styles.nameChosen]} numberOfLines={2}>
                  {place}
                </Text>
              </Pressable>
            );
          })}
          <Text style={styles.source}>{t('Vorschläge: OpenStreetMap')}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { gap: space[4] },
  list: { borderWidth: stroke.focus, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: color.bg.screen, ...groundStyle },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[8], paddingVertical: space[12], paddingHorizontal: space[16] },
  divider: { borderTopWidth: stroke.thin, borderTopColor: color.line.hairline },
  pressed: { opacity: 0.7 },
  name: { ...text.body, color: color.text.primary, flex: 1 },
  nameChosen: { color: color.text.onAccent },
  source: { ...text.caption, color: color.text.secondary, paddingHorizontal: space[16], paddingVertical: space[8] },
}));
