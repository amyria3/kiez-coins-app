import { Pressable, StyleSheet, View } from 'react-native';

import { TextField } from './Form';
import type { SaveState } from './SaveMark';
import { Icon } from './icons/Icon';
import { ClampText } from './ClampText';
import { PlaceField } from './PlaceField';
import { t } from '../data/texts';
import { callPhone, openInMaps, openLink, shortLinkText } from '../lib/places';
import { themed, space, text } from '@kiezcoins/ui/theme/tokens';

export type Extras = { place: string; phone: string; link: string };

/**
 * Ort, Telefon und Link einer Erinnerung (Daria, 2026-11-13), alle freiwillig. Beim Anlegen und Bearbeiten
 * links neben der Beschreibung (Daria, 2026-11-30). `field`: Fokus melden und zu langen Text kürzen.
 */
export function ReminderExtrasFields({
  value,
  onChange,
  field,
  live,
  onPlacePick,
}: {
  value: Extras;
  onChange: (next: Extras) => void;
  field?: { onFocus?: () => void; onBlur?: () => void; truncate?: boolean };
  /** Beim Bearbeiten (live speichern): Verlassen des Felds speichert, daneben „✓ Gespeichert“ */
  live?: (key: keyof Extras) => { onBlur?: () => void; saveState?: SaveState };
  /** Ein vorgeschlagener Ort wurde übernommen */
  onPlacePick?: () => void;
}) {
  return (
    <>
      <PlaceField value={value.place} onChange={(place) => onChange({ ...value, place })} {...field} {...live?.('place')} onPick={onPlacePick} />
      <TextField
        {...field}
        {...live?.('phone')}
        label="Telefon"
        placeholder="+49 …"
        value={value.phone}
        onChangeText={(phone) => onChange({ ...value, phone })}
        maxLength={40}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
      />
      <TextField
        {...field}
        {...live?.('link')}
        label="Link"
        placeholder="z. B. auentee.de"
        value={value.link}
        onChangeText={(link) => onChange({ ...value, link })}
        maxLength={500}
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="URL"
      />
    </>
  );
}

/**
 * Auf der Karte: Ort öffnet die Karten-App, Telefon ruft an, Link öffnet die Seite. `ink`: Schriftfarbe der Karte.
 */
export function ReminderExtrasRow({ place, phone, link, ink }: { place?: string; phone?: string; link?: string; ink: string }) {
  if (!place && !phone && !link) return null;
  return (
    <View style={styles.row}>
      {place ? (
        <Pressable
          onPress={() => openInMaps(place)}
          accessibilityRole="link"
          accessibilityHint={t('Öffnet die Karten-App')}
          hitSlop={6}
          style={({ pressed }) => [styles.item, pressed && styles.pressed]}
        >
          <Icon name="map-pin" size={14} color={ink} />
          <ClampText noTranslate style={[styles.text, { color: ink }]} lines={1}>
            {place}
          </ClampText>
        </Pressable>
      ) : null}
      {phone ? (
        <Pressable
          onPress={() => callPhone(phone)}
          accessibilityRole="link"
          accessibilityLabel={t('{phone} anrufen', { phone })}
          hitSlop={6}
          style={({ pressed }) => [styles.item, pressed && styles.pressed]}
        >
          <ClampText noTranslate style={[styles.text, styles.underline, { color: ink }]} lines={1}>
            {phone}
          </ClampText>
        </Pressable>
      ) : null}
      {link ? (
        <Pressable onPress={() => openLink(link)} accessibilityRole="link" hitSlop={6} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
          <Icon name="link" size={14} color={ink} />
          <ClampText noTranslate style={[styles.text, { color: ink }]} lines={1}>
            {shortLinkText(link)}
          </ClampText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[16], rowGap: space[4] },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[4], maxWidth: '100%', flexShrink: 1 },
  text: { ...text.labelSm, flexShrink: 1 },
  underline: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
}));
