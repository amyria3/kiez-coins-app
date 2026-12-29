import { Pressable, StyleSheet, View } from 'react-native';

import { TextField } from '@kiezcoins/ui/components/Form';
import type { SaveState } from '@kiezcoins/ui/components/SaveMark';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { ClampText } from '@kiezcoins/ui/components/ClampText';
import { Text } from '@kiezcoins/ui/components/T';
import { PlaceField } from './PlaceField';
import { t } from '@kiezcoins/sprache/texts';
import { callPhone, openInMaps, openLink, shortLinkText } from '@kiezcoins/ui/lib/places';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';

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
  moreLinks,
  onMoreLinks,
  liveMore,
}: {
  value: Extras;
  onChange: (next: Extras) => void;
  field?: { onFocus?: () => void; onBlur?: () => void; truncate?: boolean };
  /** Beim Bearbeiten (live speichern): Verlassen des Felds speichert, daneben „✓ Gespeichert“ */
  live?: (key: keyof Extras) => { onBlur?: () => void; saveState?: SaveState };
  /** Ein vorgeschlagener Ort wurde übernommen */
  onPlacePick?: () => void;
  /**
   * Weitere Links (Blatt H, Maria 2026-12-28, 16:09: „Links zu Habits, z. B. Spotify, YouTube, beliebig“). Ohne
   * `onMoreLinks` gibt es nur den einen Link (gemeinsame Kalender).
   */
  moreLinks?: string[];
  onMoreLinks?: (next: string[]) => void;
  liveMore?: () => { onBlur?: () => void; saveState?: SaveState };
}) {
  const more = moreLinks ?? [];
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
      {onMoreLinks
        ? more.map((link, i) => (
            <TextField
              key={i}
              {...field}
              {...liveMore?.()}
              label="Weiterer Link"
              placeholder="z. B. open.spotify.com/…"
              value={link}
              onChangeText={(v) => onMoreLinks(more.map((x, j) => (j === i ? v : x)))}
              maxLength={500}
              keyboardType="url"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="URL"
            />
          ))
        : null}
      {/* Erst mit einem Link ein weiterer, höchstens 10 wie in der Datenbank */}
      {onMoreLinks && value.link.trim() && more.every((l) => l.trim()) && more.length < 9 ? (
        <Text style={styles.addLink} accessibilityRole="button" onPress={() => onMoreLinks([...more, ''])}>
          + {t('Weiterer Link')}
        </Text>
      ) : null}
    </>
  );
}

/**
 * Auf der Karte: Ort öffnet die Karten-App, Telefon ruft an, Link öffnet die Seite. `ink`: Schriftfarbe der Karte.
 */
/**
 * `online`: Link zum Videoanruf eines Kalendertermins, als eigene Zeile direkt unter dem Ort (Maria, 2026-12-28: „Den
 * Link für Online-Teilnehmen hätte ich gerne unter der Location“); ohne Ort steht er an dessen Stelle.
 */
export function ReminderExtrasRow({ place, phone, link, online, ink }: { place?: string; phone?: string; link?: string; online?: string; ink: string }) {
  if (!place && !phone && !link && !online) return null;
  // Derselbe Link zweimal (Termin-Adresse ist der Videoanruf): nur als „Online teilnehmen“
  const other = link && link !== online ? link : undefined;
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
      {online ? (
        <View style={styles.line}>
          <Pressable onPress={() => openLink(online)} accessibilityRole="link" hitSlop={6} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
            <Icon name="link" size={14} color={ink} />
            <Text style={[styles.text, styles.underline, { color: ink }]} numberOfLines={1}>
              {t('Online teilnehmen')}
            </Text>
          </Pressable>
        </View>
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
      {other ? (
        <Pressable onPress={() => openLink(other)} accessibilityRole="link" hitSlop={6} style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
          <Icon name="link" size={14} color={ink} />
          <ClampText noTranslate style={[styles.text, { color: ink }]} lines={1}>
            {shortLinkText(other)}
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
  line: { flexBasis: '100%', flexDirection: 'row' },
  pressed: { opacity: 0.6 },
  // Wie „+ Kalender teilen“ in der Seitenleiste des Kalenders
  addLink: { ...text.caption, color: color.text.secondary, paddingVertical: space[8], alignSelf: 'flex-start' },
}));
