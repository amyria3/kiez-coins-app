import { BadgeIcon, BADGE_MIN } from './BadgeIcon';
import { useAvatarBadge } from '../data/badges';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@kiezcoins/ui/components/T';
import { Image } from 'expo-image';

import { useStore } from '../data/store';
import type { ImageSource, User } from '../data/types';
import { themed, color, font, radius, size, space, text, typeScale } from '@kiezcoins/ui/theme/tokens';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { ShowcaseLogo } from './ShowcasePlaceholder';
import { t } from '@kiezcoins/sprache/texts';

/**
 * Ohne Kiez (keine grobe Verortung) bleiben Namen und Profilbilder anderer Personen verdeckt.
 * Beispieldaten und das eigene Profil sind immer sichtbar.
 * Ohne Hinweistext (Daria, 29.10.2026): Der verdeckte Name ist für Screenreader ausgeblendet. Zum Ausschalten der
 * Regel `NAMEN_OHNE_KIEZ_VERDECKEN` auf false setzen.
 */
const HIDE_NAMES_WITHOUT_KIEZ = true;

export function useHideName(user: Pick<User, 'id'>): boolean {
  const { mode, profile, currentUserId, groups } = useStore();
  if (!HIDE_NAMES_WITHOUT_KIEZ) return false;
  if (mode !== 'live' || profile.kiez || user.id === currentUserId) return false;
  // Mitglieder gemeinsamer Gruppen kennt man, auch ohne Kiez
  return !groups.some((g) => g.members.some((m) => m.userId === user.id));
}

/** Verdeckter Text: nur ein unscharfer Schatten der Buchstaben bleibt sichtbar. */
export const hiddenText = {
  color: 'transparent',
  textShadowColor: 'rgba(240, 240, 240, 0.85)',
  textShadowOffset: { width: 0, height: 0 },
  textShadowRadius: 10,
} as const;

/** Figma „Avatar“: 36×36 (oder `diameter`), ohne Bild Initialen auf color/accent/primary. */
/**
 * Avatar mit Abzeichen unten rechts (Daria, 2026-10-31): ab 80 pt Durchmesser 32 pt, ab 36 pt 20 pt,
 * darunter nur ein Farbpunkt. `badge={false}` zeigt keins, z. B. auf dem Bildschirm zum Abzeichen selbst.
 */
export function Avatar({
  user,
  diameter,
  badge = true,
  badgeSide = 'right',
  badgeSize,
  ringColor,
}: {
  user: User;
  diameter?: number;
  /** Ring ums Abzeichen in der Farbe des Untergrunds, z. B. color.bg.surface auf Karten */
  ringColor?: string;
  badge?: boolean;
  /** Unten links, wenn rechts unten schon etwas sitzt (z. B. der Kamera-Knopf in Persönliche Angaben) */
  badgeSide?: 'left' | 'right';
  /** Eigene Größe des Abzeichens, z. B. größer in Persönliche Angaben */
  badgeSize?: number;
}) {
  const d = diameter ?? size.avatar;
  const shown = useAvatarBadge(badge ? user.id : undefined);
  const hidden = useHideName(user);
  if (!shown || hidden) return <AvatarImage user={user} diameter={diameter} />;
  const b = badgeSize ?? (d >= 80 ? 32 : d >= 36 ? BADGE_MIN : Math.max(10, Math.round(d * 0.34)));
  // Eigene Größe (Persönliche Angaben): etwas weiter zur Seite gerückt (Daria, 2026-11-02)
  const off = badgeSize ? -Math.round(badgeSize * 0.3) : d >= 80 ? -4 : d >= 36 ? -4 : -2;
  return (
    <View style={{ width: d, height: d }}>
      <AvatarImage user={user} diameter={diameter} />
      <View style={{ position: 'absolute', [badgeSide]: off, bottom: off }} pointerEvents="none">
        <BadgeIcon kind={shown.badge} number={shown.number} size={b} ring ringColor={ringColor} />
      </View>
    </View>
  );
}

function AvatarImage({ user, diameter }: { user: User; diameter?: number }) {
  const hidden = useHideName(user);
  const sizeStyle = diameter ? { width: diameter, height: diameter } : null;
  if (user.avatar) {
    return (
      <Image
        source={user.avatar}
        style={[styles.avatar, sizeStyle]}
        blurRadius={hidden ? 12 : 0}
        accessibilityIgnoresInvertColors
      />
    );
  }
  if (hidden) return <View style={[styles.avatar, styles.fallback, sizeStyle]} />;
  const initials = user.name
    .split(/[\s*]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  const d = diameter ?? size.avatar;
  return (
    <View style={[styles.avatar, styles.fallback, sizeStyle]}>
      {/* Fashionable Look: Verlauf wie im Mockup, 135° von Kiez-Lila #7E94FF nach Rosa #FFB2E5 (Daria, 24.10.2026) */}

      <Text style={[styles.initials, { fontSize: Math.round(d * 0.4) }]}>{initials}</Text>
    </View>
  );
}

type AuthorRowProps = {
  user: User;
  location?: string;
  trailing?: ReactNode;
  /** Öffnet das Profil der Person (`user/[id]`) */
  onPress?: () => void;
  /**
   * Post im Schaufenster (Daria, 2026-12-01): Logo und Name des Schaufensters vorn, die Person als „von …“ darunter.
   * Die Zeile öffnet das Schaufenster, der Name der Person ihr Profil (`onPress`).
   */
  showcase?: { name: string; logo?: ImageSource; onPress: () => void };
};

/** Figma „AuthorRow“: Profilbild, Name und Ort, rechts optional Badge. */
export function AuthorRow({ user, location, trailing, onPress, showcase }: AuthorRowProps) {
  const hidden = useHideName(user);
  if (showcase) {
    return (
      <Pressable style={styles.row} onPress={showcase.onPress} accessibilityRole="button" accessibilityHint="Schaufenster öffnen">
        <ShowcaseLogo image={showcase.logo} size={size.avatar} />
        <View style={styles.info}>
          <Text noTranslate style={styles.name} numberOfLines={1}>
            {showcase.name}
          </Text>
          <Text style={styles.location} numberOfLines={1}>
            {`${t('von')} `}
            <Text
              noTranslate
              style={[styles.location, styles.person, hidden && hiddenText]}
              onPress={onPress}
              accessibilityRole="link"
              accessibilityElementsHidden={hidden}
              importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
            >
              {user.name}
            </Text>
            {location ? ` · ${location}` : null}
          </Text>
        </View>
        {trailing}
      </Pressable>
    );
  }
  const Row = onPress ? Pressable : View;
  return (
    <Row
      style={styles.row}
      {...(onPress
        ? { onPress, accessibilityRole: 'button' as const, accessibilityHint: 'Profil öffnen' }
        : {})}
    >
      <Avatar user={user} />
      <View style={styles.info}>
        <Text noTranslate
          style={[styles.name, hidden && hiddenText]}
          numberOfLines={1}
          accessibilityElementsHidden={hidden}
          importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        >
          {user.name}
        </Text>
        {location ? (
          <View style={styles.locationRow}>
            <Icon name="map-pin" size={14} color={color.text.secondary} />
            <Text style={styles.location} numberOfLines={1}>
              {location}
            </Text>
          </View>
        ) : null}
      </View>
      {trailing}
    </Row>
  );
}

const styles = themed(() => StyleSheet.create({
  avatar: { width: size.avatar, height: size.avatar, borderRadius: radius.full },
  fallback: { backgroundColor: color.accent.primary, alignItems: 'center', justifyContent: 'center' },
  // Initialen passen sich der Größe des Kreises an, keine Textrolle. Der Wert hier gilt nur ohne Größenangabe.
  initials: { fontFamily: font.semiBold, fontSize: typeScale.small, color: color.text.onAccent },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[8],
    paddingTop: space[8],
    paddingBottom: space[12],
  },
  info: { flex: 1, gap: space[2] },
  name: { ...text.bodyStrong, color: color.text.primary },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  location: { ...text.caption, color: color.text.secondary, flex: 1 },
  person: { color: color.text.primary },
}));
