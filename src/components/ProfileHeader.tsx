import { Pressable, StyleSheet, View } from 'react-native';

import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import type { User } from '../data/types';
import { t } from '@kiezcoins/sprache/texts';
import { Avatar } from './AuthorRow';
import { Text } from '@kiezcoins/ui/components/T';

type ProfileHeaderProps = {
  user: User;
  name: string;
  details: string[];
  onPress: () => void;
};

/**
 * Kopfbereich der Kontoseite ohne Karte (Daria, 2026-11-17, Entwurf A, „etwas größer“): großes Profilbild, Deckname,
 * persönliche Angaben in einer Zeile. Führt zum Bearbeiten; die Zeile „Dieses Profil bearbeiten“ steht darunter (21.12.2026).
 */
export function ProfileHeader({ user, name, details, onPress }: ProfileHeaderProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.profileHeader, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={t('Persönliche Angaben: {name}, {details}. Ändern', { name, details: details.join(', ') })}
      onPress={onPress}
    >
      <Avatar user={{ ...user, name }} diameter={PROFILE_AVATAR} ringColor={color.bg.screen} />
      <View style={styles.headerTexts}>
        <Text style={styles.headerName} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.headerDetails} numberOfLines={1}>
          {details.join(' · ')}
        </Text>
        {/* „Profil bearbeiten“ steht seit 21.12.2026 als eigene Zeile unter dem Kopf (Kontoseite, Maria) */}
      </View>
    </Pressable>
  );
}

const PROFILE_AVATAR = 80;

const styles = themed(() => StyleSheet.create({
  profileHeader: { flexDirection: 'row', alignItems: 'center', gap: space[16], paddingVertical: space[8] },
  headerTexts: { flex: 1, gap: space[4] },
  headerName: { ...text.profileName, color: color.icon.large },
  headerDetails: { ...text.bodySm, color: color.text.secondary },
  pressed: { opacity: 0.8 },
}));
