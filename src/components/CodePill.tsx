import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import { parseFriendCode } from '../data/friendInvites';
import { parseInviteCode } from '../data/groups';
import { t } from '@kiezcoins/sprache/texts';
import { useFocusColor } from '@kiezcoins/ui/theme/signal';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { usePillAnchor } from '@kiezcoins/ui/components/desktopColumns';
import { PillShell } from '@kiezcoins/ui/components/FloatingPill';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Text } from '@kiezcoins/ui/components/T';

/** Wohin ein Passcode führt: 7 Zeichen sind eine Freundschaft, 6 eine Gruppe (`friendInvites.ts`). */
export function codeTarget(input: string): string | null {
  const friend = parseFriendCode(input);
  if (friend) return `/friends/invite?code=${friend}`;
  const group = parseInviteCode(input);
  return group ? `/groups/join?code=${group}` : null;
}

/**
 * Schwebendes Feld für einen Passcode am Desktop (Maria Arkadieff, 2026-12-23: „Einladungscode eingeben können auf
 * Desktop, schwebender Input“). Dieselbe Pille wie „Weiterposten“ und „Kalender“ (`PillShell`), abgelegt über der
 * Hauptaktion der Seitenleiste (`DesktopPill`), nur steht rechts der Punkte ein Feld statt eines Knopfs.
 * Es nimmt beide Passcodes und auch den ganzen Link oder die ganze Nachricht: Freundschaft (7 Zeichen) öffnet
 * `friends/invite`, Gruppe (6 Zeichen) `groups/join`. Dort läuft alles Weitere wie beim Einladungslink (schon befreundet,
 * schon Mitglied, Vorschau der Gruppe), die Pille selbst nimmt nichts an.
 */
export function CodePill() {
  const router = useRouter();
  const focusColor = useFocusColor();
  const input = useRef<TextInput>(null);
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);
  // So breit wie die Hauptaktion darunter („Etwas posten“), nur die Lage ist versetzt (Maria Arkadieff, 2026-12-23: „In
  // der Breite muss das so sein wie der Knopf darunter (Position kann abweichen)“). Ein Feld wächst mit seinem Inhalt
  // nicht mit, darum misst es sich nicht wie die Pillen mit Knopf am eigenen Text.
  const width = usePillAnchor()?.width;
  // Passt „Passcode eingeben“ nicht ganz ins Feld, steht nur „Passcode“ (Raumregel: gemessen wird die Zeile, gekürzt
  // wird der Text, nie die Polsterung). Gemessen am ganzen Satz in derselben Schrift.
  const [need, setNeed] = useState(0);
  const [room, setRoom] = useState(0);
  const full = t('Passcode eingeben');
  const placeholder = need && room && need > room ? t('Passcode') : full;
  const target = codeTarget(value);

  const send = () => {
    if (!target) return;
    setValue('');
    input.current?.blur();
    router.push(target);
  };

  return (
    <PillShell label={full} dock="side" width={width} focus={focused ? focusColor : undefined}>
      <View style={styles.body}>
        <Text style={[styles.label, styles.measure]} onLayout={(e) => setNeed(Math.ceil(e.nativeEvent.layout.width))} aria-hidden>
          {full}
        </Text>
        <TextInput
          onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.width))}
          ref={input}
          style={[styles.label, styles.input, { outlineStyle: 'none' } as object]}
          placeholder={placeholder}
          placeholderTextColor={color.text.placeholder}
          value={value}
          // Eingefügter Link oder ganze Nachricht: nur den Code übernehmen
          onChangeText={(next) => setValue(parseFriendCode(next) ?? parseInviteCode(next) ?? next.toUpperCase().slice(0, 9))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={send}
          returnKeyType="go"
          submitBehavior="submit"
          autoCapitalize="characters"
          autoCorrect={false}
          spellCheck={false}
          selectionColor={focusColor}
          accessibilityLabel={t('Passcode einer Einladung')}
          accessibilityHint={t('6 Zeichen für eine Gruppe, 7 für eine Freundschaft. Du kannst auch den ganzen Link oder die Nachricht einfügen.')}
        />
        {/* Wie das Icon der übrigen Pillen: gleiche Größe, zuletzt. Ohne erkennbaren Code leise, weil er nichts tut */}
        <Pressable
          onPress={send}
          disabled={!target}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('Einladung öffnen')}
          accessibilityState={{ disabled: !target }}
          style={({ pressed }) => [styles.submit, pressed && styles.pressed]}
        >
          <Icon name="submit" size={14} color={target ? color.text.primary : color.text.placeholder} />
        </Pressable>
      </View>
    </PillShell>
  );
}

const styles = themed(() => StyleSheet.create({
  // Wie `body` in FloatingPill: 8 zwischen Text und Icon, 24 rechts
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[8], height: '100%', paddingRight: space[24] },
  label: { ...text.label, color: color.text.primary },
  measure: { position: 'absolute', opacity: 0, left: 0, top: 0 },
  input: { flex: 1, minWidth: 0, padding: 0, margin: 0, borderWidth: 0, backgroundColor: 'transparent' },
  submit: { cursor: 'pointer' } as object,
  pressed: { opacity: 0.6 },
}));
